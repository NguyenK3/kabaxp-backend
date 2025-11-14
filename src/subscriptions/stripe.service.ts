import { Injectable } from '@nestjs/common';
import Stripe from 'stripe';

type CheckoutMode = 'payment' | 'subscription';
@Injectable()
export class StripeService {
  private readonly stripe: Stripe;

  constructor() {
    this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string, {
      apiVersion: (process.env.STRIPE_API_VERSION ||
        '2025-10-29.clover') as Stripe.LatestApiVersion,
    });
  }

  // async createCheckoutSession(params: {
  //   priceId: string;
  //   successUrl: string;
  //   cancelUrl: string;
  //   metadata?: Record<string, string>;
  // }) {
  //   return this.stripe.checkout.sessions.create({
  //     mode: 'payment',
  //     line_items: [{ price: params.priceId, quantity: 1 }],
  //     success_url: params.successUrl,
  //     cancel_url: params.cancelUrl,
  //     metadata: params.metadata,
  //   });
  // }

  async createCheckoutSession(params: {
    priceId: string;
    successUrl: string;
    cancelUrl: string;
    mode: CheckoutMode; // ⬅️ NEW
    metadata?: Record<string, string>;
    subscriptionMetadata?: Record<string, string>; // ⬅️ NEW
  }) {
    const base: Stripe.Checkout.SessionCreateParams = {
      mode: params.mode,
      line_items: [{ price: params.priceId, quantity: 1 }],
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      metadata: params.metadata,
    };

    if (params.mode === 'subscription') {
      base.subscription_data = {
        metadata: params.subscriptionMetadata ?? params.metadata, // đảm bảo có metadata trên Subscription
      };
    }

    return this.stripe.checkout.sessions.create(base);
  }

  constructEventFromPayload(signature: string, payload: Buffer) {
    return this.stripe.webhooks.constructEvent(
      payload,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET as string,
    );
  }

  retrieveSubscription(subId: string) {
    return this.stripe.subscriptions.retrieve(subId);
  }

  // Thêm helper để lấy type của Price
  async getPriceType(priceId: string): Promise<'one_time' | 'recurring'> {
    const p = await this.stripe.prices.retrieve(priceId);
    return p.type; // 'one_time' | 'recurring'
  }
}
