import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  addDays,
  formatDistanceToNowStrict,
  formatISO,
  isAfter,
} from 'date-fns';
import { SubscriptionStatus } from '../../generated/prisma/enums';
import { Prisma } from '../../generated/prisma/client';

type TxClient = Prisma.TransactionClient | PrismaService;

@Injectable()
export class SubscriptionsService {
  constructor(private readonly prisma: PrismaService) {}

  private get client(): PrismaService {
    return this.prisma;
  }

  async getActiveCompanySub(companyId: number, tx?: TxClient) {
    const now = new Date();
    const db = tx ?? this.client;
    return db.companySubscription.findFirst({
      where: { companyId, status: 'ACTIVE', endsAt: { gt: now } },
      include: {
        plan: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            displayName: true,
          },
        },
      },
    });
  }

  private getPlanCaps(plan: { features: Prisma.JsonValue | null }) {
    const f = (plan?.features ?? {}) as Record<string, unknown>;
    const maxActiveJobPosts =
      typeof f.maxActiveJobPosts === 'number' ? f.maxActiveJobPosts : null;
    return { maxActiveJobPosts };
  }

  async ensureCanPostOrThrow(companyId: number, tx?: TxClient) {
    const now = new Date();
    const db = tx ?? this.client;

    const sub = await this.getActiveCompanySub(companyId, db);
    if (!sub || !isAfter(sub.endsAt, now)) {
      throw new ForbiddenException('Gói đã hết hạn hoặc chưa kích hoạt.');
    } else {
      // 2) Không có gói active → lấy gói gần nhất để nói rõ hết hạn lúc nào
      const last = await db.companySubscription.findFirst({
        where: { companyId },
        orderBy: { endsAt: 'desc' },
        select: { endsAt: true, status: true },
      });
      if (last?.endsAt && !isAfter(last.endsAt, now)) {
        const expiredAt = formatISO(last.endsAt); // ISO string
        const expiredAgo = formatDistanceToNowStrict(last.endsAt, {
          addSuffix: true,
        });
        throw new ForbiddenException({
          code: 'SUBSCRIPTION_EXPIRED',
          message: 'Gói đã hết hạn.',
          expiredAt, // ví dụ: 2025-11-02T14:05:00+07:00
          expiredAgo, // ví dụ: '2 hours ago' / '3 days ago'
        });
      }
    }
    if (sub.jobPostsRemaining <= 0) {
      throw new ForbiddenException('Đã hết lượt đăng bài trong chu kỳ.');
    }

    const { maxActiveJobPosts } = this.getPlanCaps(sub.plan);
    if (typeof maxActiveJobPosts === 'number') {
      const activePosts = await db.jobPost.count({
        where: {
          companyId,
          OR: [{ validUntil: null }, { validUntil: { gt: now } }],
          NOT: { status: 'CLOSED' },
        },
      });
      if (activePosts >= maxActiveJobPosts) {
        throw new ForbiddenException(
          'Đã đạt giới hạn số bài đang mở theo gói.',
        );
      }
    }
    return sub;
  }

  async consumeOnePost(companyId: number, tx: Prisma.TransactionClient) {
    const now = new Date();
    const sub = await tx.companySubscription.findFirst({
      where: { companyId, status: 'ACTIVE', endsAt: { gt: now } },
      select: { id: true, jobPostsRemaining: true },
    });
    if (!sub) throw new ForbiddenException('Không có gói hợp lệ.');
    if (sub.jobPostsRemaining <= 0) {
      throw new ForbiddenException('Hết lượt đăng bài.');
    }
    if (sub.jobPostsRemaining == null) return; // không giới hạn

    await tx.companySubscription.update({
      where: { id: sub.id },
      data: { jobPostsRemaining: { decrement: 1 } },
    });
  }

  // async activateCompanySubscription(opts: {
  //   companyId: number;
  //   planCode: string;
  //   userId: number;
  //   paymentId?: number;
  // }) {
  //   const plan = await this.client.plan.findUnique({
  //     where: { code: opts.planCode },
  //   });
  //   if (!plan) throw new NotFoundException('Plan không tồn tại');
  //
  //   const now = new Date();
  //   const created = await this.client.companySubscription.create({
  //     data: {
  //       userId: opts.userId,
  //       companyId: opts.companyId,
  //       planId: plan.id,
  //       startsAt: now,
  //       endsAt: addDays(now, plan.durationDays),
  //       status: SubscriptionStatus.ACTIVE,
  //       jobPostsRemaining: plan.jobPostQuota,
  //       paymentRef:
  //         typeof opts.paymentId === 'number' ? String(opts.paymentId) : null,
  //       autoRenew: false,
  //     },
  //   });
  //
  //   // Link Payment → CompanySubscription nếu có paymentId
  //   if (typeof opts.paymentId === 'number') {
  //     await this.client.payment.update({
  //       where: { id: opts.paymentId },
  //       data: { companySubscriptionId: created.id },
  //     });
  //   }
  //
  //   return created;
  // }

  async activateCompanySubscription(opts: {
    companyId: number;
    planCode: string;
    userId: number;
    paymentId?: number;
    billing?: 'payment' | 'subscription'; // <-- add
  }) {
    const plan = await this.client.plan.findUnique({
      where: { code: opts.planCode },
    });
    if (!plan) throw new NotFoundException('Plan không tồn tại');

    const now = new Date();

    return this.client.$transaction(async (tx) => {
      const created = await tx.companySubscription.create({
        data: {
          userId: opts.userId,
          companyId: opts.companyId,
          planId: plan.id,
          startsAt: now,
          endsAt: addDays(now, plan.durationDays),
          status: SubscriptionStatus.ACTIVE,
          jobPostsRemaining: plan.jobPostQuota,
          paymentRef:
            typeof opts.paymentId === 'number' ? String(opts.paymentId) : null,
          autoRenew: false,
        },
      });

      if (typeof opts.paymentId === 'number') {
        await tx.payment.update({
          where: { id: opts.paymentId },
          data: { companySubscriptionId: created.id },
        });
      }

      // ✅ đổi role nếu là subscription
      if (opts.billing === 'subscription' || opts.billing === 'payment') {
        await this.upgradeUserToCompanyRole(opts.userId, tx);
      }

      return created;
    });
  }
  /** GIA HẠN gói: đóng ACTIVE hiện tại, mở ACTIVE mới với userId bắt buộc */
  // async renewCompanySubscription(
  //   companyId: number,
  //   userId: number,
  //   planCode?: string,
  // ) {
  //   const plan = planCode
  //     ? await this.client.plan.findUnique({ where: { code: planCode } })
  //     : await this.client.plan.findFirst({
  //         where: {
  //           CompanySubscriptions: { some: { companyId, status: 'ACTIVE' } },
  //         },
  //         orderBy: { updatedAt: 'desc' },
  //       });
  //
  //   if (!plan) throw new NotFoundException('Không tìm thấy plan để gia hạn');
  //
  //   const now = new Date();
  //   await this.client.companySubscription.updateMany({
  //     where: { companyId, status: 'ACTIVE' },
  //     data: { status: SubscriptionStatus.EXPIRED, endsAt: now },
  //   });
  //
  //   return this.client.companySubscription.create({
  //     data: {
  //       userId,
  //       companyId,
  //       planId: plan.id,
  //       startsAt: now,
  //       endsAt: addDays(now, plan.durationDays),
  //       status: SubscriptionStatus.ACTIVE,
  //       jobPostsRemaining: plan.jobPostQuota,
  //     },
  //   });
  // }

  async renewCompanySubscription(
    companyId: number,
    userId: number,
    planCode?: string,
    billing?: 'payment' | 'subscription',
  ) {
    const plan = planCode
      ? await this.client.plan.findUnique({ where: { code: planCode } })
      : await this.client.plan.findFirst({
          where: {
            CompanySubscriptions: { some: { companyId, status: 'ACTIVE' } },
          },
          orderBy: { updatedAt: 'desc' },
        });

    if (!plan) throw new NotFoundException('Không tìm thấy plan để gia hạn');

    const now = new Date();

    return this.client.$transaction(async (tx) => {
      await tx.companySubscription.updateMany({
        where: { companyId, status: 'ACTIVE' },
        data: { status: SubscriptionStatus.EXPIRED, endsAt: now },
      });

      const renewed = await tx.companySubscription.create({
        data: {
          userId,
          companyId,
          planId: plan.id,
          startsAt: now,
          endsAt: addDays(now, plan.durationDays),
          status: SubscriptionStatus.ACTIVE,
          jobPostsRemaining: plan.jobPostQuota,
        },
      });

      if (billing === 'subscription' || billing === 'payment') {
        await this.upgradeUserToCompanyRole(userId, tx);
      }

      return renewed;
    });
  }

  // subscriptions.service.ts
  private async upgradeUserToCompanyRole(userId: number, tx?: TxClient) {
    const db = tx ?? this.client;

    // 1) ensure role company tồn tại
    const companyRole = await db.role.upsert({
      where: { name: 'company' },
      update: {},
      create: { name: 'company' },
    });

    // 2) optional: ensure user role cũng có (nếu cần)
    const userRole = await db.role.findUnique({ where: { name: 'user' } });

    // 3) gán role company cho user (idempotent)
    await db.userRole.upsert({
      where: { userId_roleId: { userId, roleId: companyRole.id } },
      update: {},
      create: { userId, roleId: companyRole.id },
    });

    if (userRole) {
      await db.userRole.deleteMany({ where: { userId, roleId: userRole.id } });
    }

    return { ok: true };
  }

  async downgradeUserToUserRole(userId: number, tx?: TxClient) {
    const db = tx ?? this.client;

    const userRole = await db.role.upsert({
      where: { name: 'user' },
      update: {},
      create: { name: 'user' },
    });

    const companyRole = await db.role.findUnique({
      where: { name: 'company' },
    });

    // remove company role if exists
    if (companyRole) {
      await db.userRole.deleteMany({
        where: { userId, roleId: companyRole.id },
      });
    }

    // ensure user role
    await db.userRole.upsert({
      where: { userId_roleId: { userId, roleId: userRole.id } },
      update: {},
      create: { userId, roleId: userRole.id },
    });

    return { ok: true };
  }

  // expireCompanySubscription(
  //   companyId: number,
  //   userId?: number, // optional nếu bạn muốn hết hạn theo user cụ thể
  //   tx?: Prisma.TransactionClient,
  // ) {
  //   const db = tx ?? this.client;
  //   const now = new Date();
  //
  //   return db.$transaction(async (trx) => {
  //     // 1) tìm subscription đang ACTIVE và đã hết hạn
  //     const activeSub = await trx.companySubscription.findFirst({
  //       where: {
  //         companyId,
  //         ...(userId ? { userId } : {}),
  //         status: SubscriptionStatus.ACTIVE, // hoặc 'ACTIVE'
  //       },
  //       orderBy: { endsAt: 'desc' },
  //     });
  //
  //     if (!activeSub) {
  //       return { ok: true, reason: 'no_active_subscription' };
  //     }
  //
  //     if (activeSub.endsAt > now) {
  //       // chưa hết hạn thì thôi
  //       return {
  //         ok: true,
  //         reason: 'not_expired_yet',
  //         endsAt: activeSub.endsAt,
  //       };
  //     }
  //
  //     // 2) set status → EXPIRED (hoặc CANCELED tùy enum)
  //     const expired = await trx.companySubscription.update({
  //       where: { id: activeSub.id },
  //       data: {
  //         status: SubscriptionStatus.EXPIRED, // hoặc 'EXPIRED'
  //       },
  //     });
  //
  //     // 3) downgrade role (nếu bạn muốn auto quay lại user)
  //     await this.downgradeUserToUserRole(expired.userId, trx);
  //
  //     return { ok: true, expired };
  //   });
  // }
  async expireCompanySubscription(
    companyId: number,
    userId?: number, // optional nếu bạn muốn hết hạn theo user cụ thể
    tx?: Prisma.TransactionClient,
  ) {
    const now = new Date();

    // Logic chính chạy trên 1 transaction client cụ thể
    const run = async (trx: Prisma.TransactionClient) => {
      // 1) tìm subscription đang ACTIVE và đã hết hạn
      const activeSub = await trx.companySubscription.findFirst({
        where: {
          companyId,
          ...(userId ? { userId } : {}),
          status: SubscriptionStatus.ACTIVE,
        },
        orderBy: { endsAt: 'desc' },
      });

      if (!activeSub) {
        return { ok: true as const, reason: 'no_active_subscription' as const };
      }

      if (activeSub.endsAt > now) {
        // chưa hết hạn thì thôi
        return {
          ok: true as const,
          reason: 'not_expired_yet' as const,
          endsAt: activeSub.endsAt,
        };
      }

      // 2) set status → EXPIRED
      const expired = await trx.companySubscription.update({
        where: { id: activeSub.id },
        data: { status: SubscriptionStatus.EXPIRED },
      });

      // 3) downgrade role (auto quay lại user)
      await this.downgradeUserToUserRole(expired.userId, trx);

      return { ok: true as const, expired };
    };

    // Nếu đã có transaction bên ngoài → dùng luôn
    if (tx) {
      return run(tx);
    }

    // Nếu chưa có → tự mở transaction
    return this.client.$transaction((trx) => run(trx));
  }
}
