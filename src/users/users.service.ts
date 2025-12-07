import { Inject, Injectable } from '@nestjs/common';
import {
  AdminDashboardStats,
  AiAdminDashboardOutput,
  TAdminDashboardQuery,
} from './schema/user.schema';
import { PrismaService } from '../../prisma/prisma.service';
import { ChatMessage, OpenRouterClient } from '../common-ai/openrouter.client';
import {
  PaymentStatus,
  SubscriptionStatus,
} from '../../generated/prisma/enums';
import {
  adminDashboardStatsSchema,
  aiAdminDashboardOutputSchema,
} from '../shared/zod';
import type { Cache } from 'cache-manager';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { EmbeddingsClient } from '../common-ai/embeddings.client';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly openRouter: OpenRouterClient,
    private readonly embeddings: EmbeddingsClient,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  // create(createUserDto: CreateUserDto) {
  //   return 'This action adds a new user';
  // }
  //
  // findAll() {
  //   return `This action returns all users`;
  // }
  //
  // findOne(id: number) {
  //   return `This action returns a #${id} user`;
  // }
  //
  // update(id: number, updateUserDto: UpdateUserDto) {
  //   return `This action updates a #${id} user`;
  // }
  //
  // remove(id: number) {
  //   return `This action removes a #${id} user`;
  // }

  private startEndOfYear(year: number) {
    const from = new Date(year, 0, 1);
    const to = new Date(year + 1, 0, 1);
    return { from, to };
  }

  private groupByYearFromDates(
    dates: (Date | null | undefined)[],
  ): { year: number; count: number }[] {
    const map = new Map<number, number>();
    for (const d of dates) {
      if (!d) continue;
      const y = d.getFullYear();
      map.set(y, (map.get(y) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([year, count]) => ({ year, count }))
      .sort((a, b) => a.year - b.year);
  }

  private groupPaymentsByYear(
    payments: { amount: number; paidAt: Date | null }[],
  ): { year: number; amount: number }[] {
    const map = new Map<number, number>();
    for (const p of payments) {
      if (!p.paidAt) continue;
      const y = p.paidAt.getFullYear();
      map.set(y, (map.get(y) ?? 0) + p.amount);
    }
    return Array.from(map.entries())
      .map(([year, amount]) => ({ year, amount }))
      .sort((a, b) => a.year - b.year);
  }

  private calcArpuThisYear(
    thisYearRevenue: number,
    thisYearSubscribedCompanies: number,
  ): number | undefined {
    if (!thisYearSubscribedCompanies) return undefined;
    return thisYearRevenue / thisYearSubscribedCompanies;
  }

  /** Lấy số liệu thô từ DB, được chuẩn hóa bằng Zod trước khi trả ra */
  async getStats(query: TAdminDashboardQuery): Promise<AdminDashboardStats> {
    const now = new Date();
    const year = query.year ?? now.getFullYear();
    const { from, to } = this.startEndOfYear(year);

    // NOTE:
    // - Trong schema hiện tại:
    //   + Company: addedDate, updatedDate, deletedDate
    //   + User: addedDate, updatedDate, deletedDate, lastLoginAt
    //   + CompanySubscription: startsAt, endsAt, status, createdAt, updatedAt
    //   + Payment: amount, currency, status, paidAt, createdAt

    // Tách query ra cho rõ type, tránh any của $transaction
    const companies = await this.prisma.company.findMany({
      where: { deletedDate: null },
      select: {
        id: true,
        addedDate: true,
      },
    });

    const users = await this.prisma.user.findMany({
      where: { deletedDate: null },
      select: {
        id: true,
        addedDate: true,
        lastLoginAt: true,
      },
    });

    const subscriptions = await this.prisma.companySubscription.findMany({
      select: {
        id: true,
        companyId: true,
        planId: true,
        startsAt: true,
        endsAt: true,
        status: true,
        plan: { select: { code: true } },
      },
    });

    const paymentsPaid = await this.prisma.payment.findMany({
      where: { status: PaymentStatus.PAID },
      select: {
        id: true,
        amount: true,
        currency: true,
        paidAt: true,
      },
    });

    const paymentsThisYearPaid = await this.prisma.payment.findMany({
      where: {
        status: PaymentStatus.PAID,
        paidAt: { gte: from, lt: to },
      },
      select: {
        id: true,
        amount: true,
        currency: true,
        paidAt: true,
      },
    });

    /** ===== Companies ===== */
    const companiesTotal = companies.length;
    const companiesThisYear = companies.filter(
      (c) => c.addedDate && c.addedDate >= from && c.addedDate < to,
    ).length;
    const companiesByYear = this.groupByYearFromDates(
      companies.map((c) => c.addedDate),
    );

    const everSubscribedCompanyIds = new Set(
      subscriptions.map((s) => s.companyId),
    );
    const everSubscribed = everSubscribedCompanyIds.size;

    const withActiveSubscription = new Set(
      subscriptions
        .filter(
          (s) =>
            s.status === SubscriptionStatus.ACTIVE &&
            s.endsAt &&
            s.endsAt > now,
        )
        .map((s) => s.companyId),
    ).size;

    /** ===== Users ===== */
    const usersTotal = users.length;
    const usersThisYear = users.filter(
      (u) => u.addedDate && u.addedDate >= from && u.addedDate < to,
    ).length;
    const usersByYear = this.groupByYearFromDates(
      users.map((u) => u.addedDate),
    );

    const last30d = new Date(now);
    last30d.setDate(last30d.getDate() - 30);
    const activeLast30d = users.filter(
      (u) => u.lastLoginAt && u.lastLoginAt >= last30d,
    ).length;

    /** ===== Subscriptions ===== */
    const activeSubs = subscriptions.filter(
      (s) =>
        s.status === SubscriptionStatus.ACTIVE && s.endsAt && s.endsAt > now,
    ).length;
    const expiredSubs = subscriptions.filter(
      (s) => s.status === SubscriptionStatus.EXPIRED,
    ).length;

    const subsByYear = this.groupByYearFromDates(
      subscriptions.map((s) => s.startsAt),
    );

    const planMap = new Map<
      string,
      { activeCount: number; totalCount: number }
    >();
    for (const s of subscriptions) {
      const code = s.plan?.code ?? 'UNKNOWN';
      const prev = planMap.get(code) ?? { activeCount: 0, totalCount: 0 };
      prev.totalCount += 1;
      if (
        s.status === SubscriptionStatus.ACTIVE &&
        s.endsAt &&
        s.endsAt > now
      ) {
        prev.activeCount += 1;
      }
      planMap.set(code, prev);
    }
    const byPlan = Array.from(planMap.entries()).map(
      ([planCode, { activeCount, totalCount }]) => ({
        planCode,
        activeCount,
        totalCount,
      }),
    );

    /** ===== Revenue ===== */
    const revenueByYear = this.groupPaymentsByYear(
      paymentsPaid.map((p) => ({
        amount: p.amount,
        paidAt: p.paidAt,
      })),
    );

    const thisYearRevenue = paymentsThisYearPaid.reduce(
      (sum, p) => sum + p.amount,
      0,
    );

    const currency = paymentsPaid[0]?.currency?.toUpperCase?.() ?? 'VND'; // đơn giản hoá

    // số công ty có subscription bắt đầu trong năm -> dùng làm mẫu tính ARPU
    const thisYearSubsCompanyIds = new Set(
      subscriptions
        .filter((s) => s.startsAt && s.startsAt >= from && s.startsAt < to)
        .map((s) => s.companyId),
    );
    const arpuThisYear = this.calcArpuThisYear(
      thisYearRevenue,
      thisYearSubsCompanyIds.size,
    );

    const raw: AdminDashboardStats = {
      range: {
        year,
        from: from.toISOString(),
        to: to.toISOString(),
      },
      companies: {
        total: companiesTotal,
        thisYear: companiesThisYear,
        byYear: companiesByYear,
        everSubscribed,
        withActiveSubscription,
      },
      users: {
        total: usersTotal,
        thisYear: usersThisYear,
        byYear: usersByYear,
        activeLast30d,
      },
      subscriptions: {
        active: activeSubs,
        expired: expiredSubs,
        byYear: subsByYear,
        byPlan,
      },
      revenue: {
        currency,
        thisYear: thisYearRevenue,
        byYear: revenueByYear,
        arpuThisYear,
      },
    };

    // Chuẩn hóa lại bằng Zod (đảm bảo không sai shape, tránh trả any)
    const safeStats = adminDashboardStatsSchema.parse(raw);
    return safeStats;
  }

  private buildAdminDashboardEmbeddingText(stats: AdminDashboardStats): string {
    const { range, companies, users, subscriptions, revenue } = stats;

    return [
      `Admin dashboard year=${range.year} [${range.from} -> ${range.to}].`,
      `Companies: total=${companies.total}, thisYear=${companies.thisYear}, everSubscribed=${companies.everSubscribed}, activeSubs=${companies.withActiveSubscription}.`,
      `Users: total=${users.total}, thisYear=${users.thisYear}, activeLast30d=${users.activeLast30d}.`,
      `Subscriptions: active=${subscriptions.active}, expired=${subscriptions.expired}.`,
      `Revenue: thisYear=${revenue.thisYear} ${revenue.currency}, arpuThisYear=${revenue.arpuThisYear ?? 'N/A'}.`,
    ].join(' ');
  }

  /** Gửi thống kê sang OpenRouter để lấy phân tích AI */
  async getAiSummary(
    stats: AdminDashboardStats,
  ): Promise<AiAdminDashboardOutput> {
    // 1) Tạo text gọn cho embedding
    const embeddingText = this.buildAdminDashboardEmbeddingText(stats);
    // 2) Gọi service embedding (bge-m3 trên Hugging Face / server của anh)
    const [statsEmbedding] = await this.embeddings.embed([embeddingText]);

    const messages: ChatMessage[] = [
      {
        role: 'system',
        content: [
          'You are an analytics assistant for an admin dashboard of a recruitment platform.',
          'Return ONLY a JSON object with keys: "highlights", "growthInsights", "risks", "recommendations", "tags" (do NOT translate the key names).',
          'Use short bullet-style Vietnamese sentences.',
          'You will also receive an embedding vector of the dashboard snapshot; use it as an additional signal when reasoning about trends and anomalies.',
        ].join(' '),
      },
      {
        role: 'user',
        content: JSON.stringify({
          stats,
          embedding: statsEmbedding ?? null,
          embeddingMeta: {
            model: 'bge-m3',
            source: 'ai-admin-dashboard',
          },
          instructions:
            'Hãy phân tích xu hướng, cảnh báo rủi ro và đề xuất hành động cụ thể cho admin. Trả về JSON đúng schema.',
        }),
      },
    ];

    // Fallback an toàn nếu AI trả JSON lỗi
    const fallback: AiAdminDashboardOutput = {
      highlights: [
        'Không phân tích được dữ liệu từ AI (JSON không hợp lệ hoặc sai schema).',
        'Vui lòng thử lại sau hoặc kiểm tra cấu hình OpenRouter.',
        'Hiện tại chỉ hiển thị số liệu thống kê thô, chưa có tóm tắt AI.',
      ],
      growthInsights: [],
      risks: [],
      recommendations: [],
      tags: [],
    };

    const raw = await this.openRouter.chat(messages);

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // JSON parse lỗi → trả fallback để tránh 500
      return fallback;
    }

    if (
      parsed === null ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed)
    ) {
      // Root không phải object → fallback
      return fallback;
    }

    // Làm việc trên bản copy, kiểu an toàn
    const obj = { ...(parsed as Record<string, unknown>) };

    const pickStringArray = (value: unknown): string[] | undefined => {
      if (!Array.isArray(value)) return undefined;
      if (value.every((v) => typeof v === 'string')) {
        return value;
      }
      return undefined;
    };

    // ===== Map các key tiếng Việt → key chuẩn =====
    if (!('highlights' in obj) || !Array.isArray(obj['highlights'])) {
      const vi = pickStringArray(
        obj['xuHướng'] ?? obj['xuHuong'] ?? obj['tổngQuan'],
      );
      if (vi) {
        obj['highlights'] = vi;
      }
    }

    if (!('growthInsights' in obj) || !Array.isArray(obj['growthInsights'])) {
      const vi = pickStringArray(obj['tăngTrưởng'] ?? obj['xuHướngTăngTrưởng']);
      if (vi) {
        obj['growthInsights'] = vi;
      }
    }

    if (!('risks' in obj) || !Array.isArray(obj['risks'])) {
      const vi = pickStringArray(obj['rủiRo'] ?? obj['ruiRo']);
      if (vi) {
        obj['risks'] = vi;
      }
    }

    if (!('recommendations' in obj) || !Array.isArray(obj['recommendations'])) {
      const vi = pickStringArray(obj['hànhĐộng'] ?? obj['hanhDong']);
      if (vi) {
        obj['recommendations'] = vi;
      }
    }

    // Xoá các key lạ để tránh lỗi "unrecognized_keys"
    for (const key of [
      'xuHướng',
      'xuHuong',
      'tổngQuan',
      'tangTruong',
      'tăngTrưởng',
      'xuHướngTăngTrưởng',
      'rủiRo',
      'ruiRo',
      'hànhĐộng',
      'hanhDong',
    ]) {
      delete (obj as Record<string, unknown>)[key];
    }

    // Đảm bảo luôn có highlights hợp lệ (ít nhất 3 dòng)
    if (
      !Array.isArray(obj['highlights']) ||
      obj['highlights'].length < 1 ||
      !obj['highlights'].every((v: unknown) => typeof v === 'string')
    ) {
      obj['highlights'] = fallback.highlights;
    }

    try {
      return aiAdminDashboardOutputSchema.parse(obj);
    } catch {
      // Nếu sau khi normalize vẫn fail Zod → trả fallback cho chắc
      return fallback;
    }
  }

  async getDashboard(query: TAdminDashboardQuery) {
    const key = `admin-dashboard:${JSON.stringify(query)}`;

    // 1) Thử lấy từ cache trước
    const cached = await this.cache.get<{
      stats: AdminDashboardStats;
      aiSummary: AiAdminDashboardOutput | null;
    }>(key);
    if (cached) {
      return cached;
    }

    // 2) Tính toán như bình thường
    const stats = await this.getStats(query);
    let aiSummary: AiAdminDashboardOutput | null = null;

    if (query.withAi !== false) {
      aiSummary = await this.getAiSummary(stats);
    }

    const result = { stats, aiSummary };

    // 3) Lưu lại cache (TTL tính theo config trong AppCacheModule)
    await this.cache.set(key, result /*, 60_000 */);

    return result;
  }
}
