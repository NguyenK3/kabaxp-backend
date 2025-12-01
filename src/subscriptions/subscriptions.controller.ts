// src/subscriptions/subscriptions.controller.ts
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { StripeService } from './stripe.service';
import { PrismaService } from '../../prisma/prisma.service';
import { SubscriptionsService } from './subscriptions.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import * as subscriptionSchema from './schema/subscription.schema';
import { checkoutBodySchema, renewCheckoutBodySchema } from '../shared/zod';
import { Prisma, PaymentStatus } from '../../generated/prisma/client';
import type { Request as ExpressRequest } from 'express';
import Stripe from 'stripe';
import { z } from 'zod';

type StripeWebhookRequest = ExpressRequest & { body: Buffer };

@Controller('subscriptions')
export class SubscriptionsController {
  constructor(
    private readonly stripe: StripeService,
    private readonly prisma: PrismaService,
    private readonly subs: SubscriptionsService,
  ) {}

  /** Tạo Checkout Session.
   *  Body (schema mới) yêu cầu: planCode, userId, (optional companyId), successUrl, cancelUrl
   */
  // @Post('checkout')
  // async checkout(
  //   @Body(new ZodValidationPipe(checkoutBodySchema))
  //   body: subscriptionSchema.TCheckoutBody,
  // ) {
  //   const plan = await this.prisma.plan.findUnique({
  //     where: { code: body.planCode },
  //   });
  //   if (!plan) throw new BadRequestException('Plan không tồn tại');
  //
  //   const priceId =
  //     (plan as unknown as { stripePriceId?: string }).stripePriceId ??
  //     (plan.features as unknown as { stripePriceId?: string } | null)
  //       ?.stripePriceId;
  //   if (!priceId)
  //     throw new BadRequestException('Plan chưa được map với Stripe Price');
  //
  //   // 1) Tạo Payment (PENDING) – chưa gắn CompanySubscription
  //   const payment = await this.prisma.payment.create({
  //     data: {
  //       provider: 'stripe',
  //       providerPaymentId: 'checkout_session_pending',
  //       amount: plan.priceCents,
  //       currency: plan.currency,
  //       status: PaymentStatus.PENDING,
  //       raw: {} as Prisma.InputJsonValue,
  //     },
  //   });
  //
  //   // 2) Tạo Checkout Session + metadata cho webhook
  //   const session = await this.stripe.createCheckoutSession({
  //     priceId,
  //     successUrl: body.successUrl,
  //     cancelUrl: body.cancelUrl,
  //     metadata: {
  //       planCode: plan.code,
  //       paymentId: String(payment.id),
  //       companyId: body.companyId ? String(body.companyId) : '',
  //       userId: String(body.userId), // 👈 NEW: cần để tạo CompanySubscription theo schema mới
  //     },
  //   });
  //
  //   await this.prisma.payment.update({
  //     where: { id: payment.id },
  //     data: {
  //       providerPaymentId: session.id,
  //       raw: { url: session.url } as Prisma.InputJsonValue,
  //     },
  //   });
  //
  //   return { checkoutUrl: session.url };
  // }

  /** Mua mới qua Checkout (one-time hoặc recurring) */
  @Post('checkout')
  async checkout(
    @Body(new ZodValidationPipe(checkoutBodySchema))
    body: subscriptionSchema.TCheckoutBody,
  ) {
    const plan = await this.prisma.plan.findUnique({
      where: { code: body.planCode },
    });
    if (!plan) throw new BadRequestException('Plan không tồn tại');

    const priceId =
      (plan as unknown as { stripePriceId?: string }).stripePriceId ??
      (plan.features as unknown as { stripePriceId?: string } | null)
        ?.stripePriceId;
    if (!priceId) throw new BadRequestException('Plan chưa map Stripe Price');

    const payment = await this.prisma.payment.create({
      data: {
        provider: 'stripe',
        providerPaymentId: 'checkout_session_pending',
        amount: plan.priceCents,
        currency: plan.currency,
        status: PaymentStatus.PENDING,
        raw: {} as Prisma.InputJsonValue,
      },
    });

    const priceType = await this.stripe.getPriceType(priceId);
    const billing: 'payment' | 'subscription' =
      body.billing ?? (priceType === 'recurring' ? 'subscription' : 'payment');
    const session = await this.stripe.createCheckoutSession({
      priceId,
      successUrl: body.successUrl,
      cancelUrl: body.cancelUrl,
      mode: billing,
      metadata: {
        action: 'purchase', // ⬅️ NEW: phân biệt ở webhook
        planCode: plan.code,
        paymentId: String(payment.id),
        companyId: body.companyId ? String(body.companyId) : '',
        userId: String(body.userId),
        billing,
      },
      subscriptionMetadata:
        billing === 'subscription'
          ? {
              action: 'purchase',
              planCode: plan.code,
              paymentId: String(payment.id),
              companyId: body.companyId ? String(body.companyId) : '',
              userId: String(body.userId),
              billing,
            }
          : undefined,
    });

    await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        providerPaymentId: session.id,
        raw: { url: session.url } as Prisma.InputJsonValue,
      },
    });

    return { checkoutUrl: session.url };
  }

  /** Gia hạn: cần userId theo schema mới */
  // @Post('renew')
  // async renew(
  //   @Body(new ZodValidationPipe(renewBodySchema))
  //   body: subscriptionSchema.TRenewBody,
  // ) {
  //   return this.subs.renewCompanySubscription(
  //     body.companyId,
  //     body.userId,
  //     body.planCode,
  //   );
  // }

  /** Gia hạn qua Checkout (one-time hoặc recurring) */
  @Post('renew/checkout')
  async renewCheckout(
    @Body(new ZodValidationPipe(renewCheckoutBodySchema))
    body: z.infer<typeof renewCheckoutBodySchema>,
  ) {
    const plan = await this.prisma.plan.findUnique({
      where: { code: body.planCode },
    });
    if (!plan) throw new BadRequestException('Plan không tồn tại');

    const priceId =
      (plan as unknown as { stripePriceId?: string }).stripePriceId ??
      (plan.features as unknown as { stripePriceId?: string } | null)
        ?.stripePriceId;
    if (!priceId) throw new BadRequestException('Plan chưa map Stripe Price');

    const payment = await this.prisma.payment.create({
      data: {
        provider: 'stripe',
        providerPaymentId: 'checkout_session_pending',
        amount: plan.priceCents,
        currency: plan.currency,
        status: PaymentStatus.PENDING,
        raw: {} as Prisma.InputJsonValue,
      },
    });

    const billing = body.billing ?? 'payment';
    const session = await this.stripe.createCheckoutSession({
      priceId,
      successUrl: body.successUrl,
      cancelUrl: body.cancelUrl,
      mode: billing,
      metadata: {
        action: 'renew', // ⬅️ NEW
        planCode: plan.code,
        paymentId: String(payment.id),
        companyId: String(body.companyId),
        userId: String(body.userId),
      },
      subscriptionMetadata:
        billing === 'subscription'
          ? {
              action: 'renew',
              planCode: plan.code,
              paymentId: String(payment.id),
              companyId: String(body.companyId),
              userId: String(body.userId),
            }
          : undefined,
    });

    await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        providerPaymentId: session.id,
        raw: { url: session.url } as Prisma.InputJsonValue,
      },
    });

    return { checkoutUrl: session.url };
  }

  @Get('company/:companyId/active')
  async getActiveByPath(@Param('companyId') companyId: string) {
    const sub = await this.subs.getActiveCompanySub(Number(companyId));
    if (!sub) throw new NotFoundException('No active subscription');
    return sub;
  }

  @Get('active')
  async getActiveByQuery(@Query('companyId') companyId?: string) {
    if (!companyId) throw new NotFoundException('Missing companyId');
    const sub = await this.subs.getActiveCompanySub(Number(companyId));
    if (!sub) throw new NotFoundException('No active subscription');
    return sub;
  }

  // /** 🔔 Stripe Webhook: verify bằng Buffer (express.raw), kích hoạt gói & link Payment */
  // @Post('webhook/stripe')
  // async stripeWebhook(@Req() req: StripeWebhookRequest) {
  //   const sigHeader = req.headers['stripe-signature'];
  //   if (typeof sigHeader !== 'string')
  //     throw new BadRequestException('Missing stripe-signature');
  //
  //   let event: Stripe.Event;
  //   try {
  //     event = this.stripe.constructEventFromPayload(sigHeader, req.body);
  //   } catch (err: unknown) {
  //     const message = err instanceof Error ? err.message : String(err);
  //     throw new BadRequestException(message);
  //   }
  //
  //   if (event.type === 'checkout.session.completed') {
  //     const session = event.data.object;
  //     const meta = session.metadata ?? {};
  //     const paymentId = Number(meta.paymentId || 0);
  //     const companyId = Number(meta.companyId || 0);
  //     const userId = Number(meta.userId || 0);
  //     const planCode = meta.planCode || '';
  //
  //     const paymentIntentId =
  //       typeof session.payment_intent === 'string'
  //         ? session.payment_intent
  //         : session.payment_intent?.id;
  //
  //     // 1) Hoàn tất Payment
  //     if (paymentId) {
  //       await this.prisma.payment.update({
  //         where: { id: paymentId },
  //         data: {
  //           status: PaymentStatus.PAID,
  //           paidAt: new Date(),
  //           providerPaymentId: paymentIntentId ?? session.id,
  //         },
  //       });
  //     }
  //
  //     // 2) Kích hoạt gói cho công ty (+ link Payment.companySubscriptionId)
  //     if (companyId && planCode && userId) {
  //       await this.subs.activateCompanySubscription({
  //         companyId,
  //         planCode,
  //         userId,
  //         paymentId: paymentId || undefined,
  //       });
  //     }
  //   }
  //
  //   return { received: true, type: event.type };
  // }

  /** 🔔 Webhook Stripe */
  @Post('webhook/stripe')
  async stripeWebhook(@Req() req: StripeWebhookRequest) {
    const sigHeader = req.headers['stripe-signature'];
    if (typeof sigHeader !== 'string') {
      throw new BadRequestException('Missing stripe-signature');
    }

    // ✅ Khẳng định body là Buffer để thỏa ESLint "no-unsafe-argument"
    if (!Buffer.isBuffer(req.body)) {
      throw new BadRequestException(
        'Expected raw Buffer body for Stripe webhook',
      );
    }

    let event: Stripe.Event;
    try {
      // stripe.service.ts đã khai báo constructEventFromPayload(signature: string, payload: Buffer)
      event = this.stripe.constructEventFromPayload(sigHeader, req.body);
    } catch (err: unknown) {
      // ✅ Không gán "any"; narrow unknown → Error trước khi dùng
      const message =
        err instanceof Error ? err.message : 'Webhook verify failed';
      throw new BadRequestException(message);
    }

    /** =============== 1) Thanh toán qua Checkout (mua mới / renew) =============== */
    if (event.type === 'checkout.session.completed') {
      // ✅ Cast đúng kiểu theo event.type để TS biết có payment_intent/subscription/mode/metadata
      const session = event.data.object;

      const meta = session.metadata ?? {};

      const action = meta.action ?? 'purchase';
      const billing =
        (meta.billing as 'payment' | 'subscription' | undefined) ??
        (session.mode === 'subscription' ? 'subscription' : 'payment');

      const paymentId = Number(meta.paymentId || 0);
      const companyId = Number(meta.companyId || 0);
      const userId = Number(meta.userId || 0);
      const planCode = meta.planCode || '';

      // ✅ Lấy PaymentIntent ID an toàn (string | object | undefined)
      const paymentIntentId =
        typeof session.payment_intent === 'string'
          ? session.payment_intent
          : session.payment_intent?.id;

      // ✅ Lấy Subscription ID (nếu mode = subscription)
      const sessionSubId =
        typeof session.subscription === 'string'
          ? session.subscription
          : session.subscription?.id;

      // Cập nhật Payment = PAID + paidAt + providerPaymentId
      if (Number.isFinite(paymentId) && paymentId > 0) {
        await this.prisma.payment.update({
          where: { id: paymentId },
          data: {
            status: PaymentStatus.PAID,
            paidAt: new Date(),
            // ưu tiên subscription id cho recurring, nếu không có thì dùng PI/session id
            providerPaymentId:
              session.mode === 'subscription'
                ? (sessionSubId ?? paymentIntentId ?? session.id)
                : (paymentIntentId ?? session.id),
          },
        });
      }

      // Kích hoạt / Gia hạn
      const hasActive = await this.subs.getActiveCompanySub(companyId);
      if (companyId && planCode && userId) {
        const switching = !!hasActive && hasActive.plan?.code !== planCode; // đang đổi gói

        if (action === 'renew' || switching) {
          const created = await this.subs.renewCompanySubscription(
            companyId,
            userId,
            planCode,
            billing,
          );
          if (Number.isFinite(paymentId) && paymentId > 0) {
            await this.prisma.payment.update({
              where: { id: paymentId },
              data: { companySubscriptionId: created.id },
            });
          }
        } else {
          await this.subs.activateCompanySubscription({
            companyId,
            planCode,
            userId,
            paymentId: Number.isFinite(paymentId) ? paymentId : undefined,
            billing,
          });
        }
      }
    }

    /** =============== 2) Gia hạn tự động kỳ sau (Stripe Subscriptions) =============== */
    // if (event.type === 'invoice.payment_succeeded') {
    //   // ✅ Cast đúng kiểu để TS không báo TS2339
    //   const invoice = event.data.object;
    //
    //   // Lấy subscription id từ invoice (string | object | null)
    //   const subId =
    //     typeof invoice.parent?.subscription_details?.subscription === 'string'
    //       ? invoice.parent.subscription_details.subscription
    //       : invoice.parent?.subscription_details?.subscription?.id;
    //
    //   if (subId) {
    //     // Lấy metadata đã gắn ở subscription_data.metadata khi tạo Checkout (recurring)
    //     const subscription = await this.stripe.retrieveSubscription(subId);
    //     const m = subscription.metadata ?? {};
    //     const billing =
    //       (m.billing as 'payment' | 'subscription' | undefined) ??
    //       'subscription';
    //
    //     const action = m.action ?? 'renew';
    //     const companyId = Number(m.companyId || 0);
    //     const userId = Number(m.userId || 0);
    //     const planCode = m.planCode || '';
    //     const firstPayment = invoice.payments?.data?.[0]; // Stripe auto tạo 1 bản ghi mặc định
    //     const piId =
    //       typeof firstPayment?.payment?.payment_intent === 'string'
    //         ? firstPayment.payment.payment_intent
    //         : firstPayment?.payment?.payment_intent?.id;
    //     // ✅ Đảm bảo string
    //     const providerPaymentId: string = piId ?? invoice.id;
    //     // Tạo Payment mới từ invoice
    //     const createdPayment = await this.prisma.payment.create({
    //       data: {
    //         provider: 'stripe',
    //         // invoice.payment_intent có thể là string | object | null theo type Stripe
    //         providerPaymentId,
    //         amount: invoice.amount_paid ?? 0,
    //         currency: (invoice.currency || 'vnd').toUpperCase(),
    //         status: PaymentStatus.PAID,
    //         paidAt: new Date(),
    //         raw: invoice as unknown as Prisma.InputJsonValue,
    //       },
    //     });
    //
    //     if (companyId && planCode && userId) {
    //       const created = await this.subs.renewCompanySubscription(
    //         companyId,
    //         userId,
    //         planCode,
    //         billing,
    //       );
    //       await this.prisma.payment.update({
    //         where: { id: createdPayment.id },
    //         data: { companySubscriptionId: created.id },
    //       });
    //     }
    //   }
    // }
    if (event.type === 'invoice.payment_succeeded') {
      const invoice = event.data.object;

      // ✅ đọc subscription id an toàn dù type Stripe đang thiếu field
      const subAny = (
        invoice as unknown as {
          subscription?: string | { id: string } | null;
        }
      ).subscription;

      const subId = typeof subAny === 'string' ? subAny : subAny?.id;

      if (!subId) {
        return { received: true, type: event.type };
      }

      const subscription = await this.stripe.retrieveSubscription(subId);
      const m = subscription.metadata ?? {};
      const billing =
        (m.billing as 'payment' | 'subscription' | undefined) ?? 'subscription';

      const action = m.action ?? 'renew';
      const companyId = Number(m.companyId || 0);
      const userId = Number(m.userId || 0);
      const planCode = m.planCode || '';

      // ✅ Kỳ đầu purchase đã xử lý ở checkout.session.completed -> bỏ qua renew
      if (action === 'purchase') {
        return { received: true, type: event.type };
      }

      const firstPayment = invoice.payments?.data?.[0];
      const piId =
        typeof firstPayment?.payment?.payment_intent === 'string'
          ? firstPayment.payment.payment_intent
          : firstPayment?.payment?.payment_intent?.id;

      const providerPaymentId: string = piId ?? invoice.id;

      const createdPayment = await this.prisma.payment.create({
        data: {
          provider: 'stripe',
          providerPaymentId,
          amount: invoice.amount_paid ?? 0,
          currency: (invoice.currency || 'vnd').toUpperCase(),
          status: PaymentStatus.PAID,
          paidAt: new Date(),
          raw: invoice as unknown as Prisma.InputJsonValue,
        },
      });

      if (companyId && planCode && userId) {
        const created = await this.subs.renewCompanySubscription(
          companyId,
          userId,
          planCode,
          billing,
        );
        await this.prisma.payment.update({
          where: { id: createdPayment.id },
          data: { companySubscriptionId: created.id },
        });
      }
    }

    if (event.type === 'customer.subscription.deleted') {
      const sub = event.data.object;
      const m = sub.metadata;
      await this.subs.expireCompanySubscription(+m.companyId);
      await this.subs.downgradeUserToUserRole(+m.userId);
    }

    return { received: true, type: event.type };
  }

  /** 🧾 Lịch sử thanh toán theo companyId (join qua quan hệ Payment → CompanySubscription) */
  @Get('payments')
  async listPayments(@Query('companyId') companyId?: string) {
    if (!companyId) throw new BadRequestException('Missing companyId');
    const cid = Number(companyId);
    return this.prisma.payment.findMany({
      where: { CompanySubscription: { companyId: cid } },
      select: {
        id: true,
        amount: true,
        currency: true,
        status: true,
        paidAt: true,
        createdAt: true,
        CompanySubscription: {
          select: {
            user: {
              select: { firstName: true, lastName: true, displayName: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}
