import {
  Inject,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import type { Cache } from 'cache-manager';
import { CACHE_MANAGER } from '@nestjs/cache-manager';

// import { OpenRouterClient } from '../common-ai/openrouter.client';
import {
  ChatMessage,
  HuggingFaceClient,
} from '../common-ai/huggingface.client';
import { PrismaService } from '../../prisma/prisma.service';
import { AiJobRecommendationOutput } from './schema/recommendation-ai.schema';
import {
  aiJobRecommendationOutputSchema,
  aiMarketDailyOutputSchema,
  aiTopCompaniesOutputSchema,
  marketDailySnapshotSchema,
} from '../shared/zod';
import { z } from 'zod';
import { Prisma } from '../../generated/prisma/client';

type FeedbackRow = {
  userFeedback: string | null;
  recommendation: {
    jobPostId: number | null;
    jobPost: {
      id: number;
      company: {
        industryCompany: string | null;
        typeCompany: string | null;
        sizeCompany: number | null;
      };
      jobDescription: {
        job: {
          typeJob: string | null;
          domain: string | null;
          major: string | null;
          skills: unknown;
        } | null;
      } | null;
    } | null;
  } | null;
};

type AiTopCompaniesOutput = z.infer<typeof aiTopCompaniesOutputSchema>;

type CompanySignals = {
  views: number;
  saves: number;
  applies: number;
  openJobs: number;
  avgRating: number | null;
  reviewCount: number;
  featuredPartner: boolean;
  completenessScore: number;
};

// Company prisma object + signals an toàn
type CompanyWithSignals = Record<string, unknown> & {
  id: number;
  signals: CompanySignals;
};

/** ========= Payload type cho candidatePosts (diệt gốc any) ========= */
// type CandidatePost = Prisma.JobPostGetPayload<{
//   select: {
//     id: true;
//     postedDate: true;
//     validUntil: true;
//     company: {
//       select: {
//         id: true;
//         industryCompany: true;
//         location: true;
//         CompanyPartner: { select: { isFeatured: true } };
//       };
//     };
//     jobDescription: {
//       select: {
//         job: {
//           select: {
//             typeJob: true;
//             domain: true;
//             major: true;
//             skills: true; // JsonB / string[] / string
//             salaryFrom: true;
//             salaryTo: true;
//             currency: true;
//             summaryJob: true;
//           };
//         };
//       };
//     };
//   };
// }>;

@Injectable()
export class RecommendationAIService {
  constructor(
    private readonly prisma: PrismaService,
    // private readonly openrouter: OpenRouterClient,
    private readonly huggingFaceClient: HuggingFaceClient,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  // ============================================================
  // Helpers — JSON robustness + score normalization + cache key
  // ============================================================

  private key(parts: Array<string | number>) {
    return parts.join(':');
  }

  private async cacheGet<T>(key: string): Promise<T | null> {
    const v = await this.cache.get<unknown>(key);
    return (v as T) ?? null;
  }

  private async cacheSet<T>(key: string, val: T, ttlMs: number) {
    await this.cache.set(key, val, ttlMs);
  }

  /** Normalize score về [0,1]. AI có thể trả 0-10 hoặc 0-100 */
  private normalizeScore(x: unknown): number {
    let n = typeof x === 'number' ? x : Number(x);

    if (!Number.isFinite(n) || n < 0) return 0;

    if (n > 1 && n <= 100) n = n / 100; // percent
    if (n > 1 && n <= 10) n = n / 10; // 0-10 scale

    if (n > 1) n = 1;
    return n;
  }

  private isRecord(x: unknown): x is Record<string, unknown> {
    return typeof x === 'object' && x !== null;
  }

  private normalizeRecommendationsScores(
    input: unknown,
    scoreKey: string = 'score',
  ): unknown {
    if (!this.isRecord(input)) return input;

    const recsUnknown = input['recommendations'];
    if (!Array.isArray(recsUnknown)) return input;

    const recs = recsUnknown as unknown[];

    const normalized: unknown[] = recs.map((r) => {
      if (!this.isRecord(r)) return r;

      const rawScore = r[scoreKey];
      const next: Record<string, unknown> = {
        ...r,
        [scoreKey]: this.normalizeScore(rawScore),
      };
      return next;
    });

    return {
      ...input,
      recommendations: normalized,
    };
  }

  /** Lấy JSON block đầu tiên trong response */
  private extractFirstJsonObject(raw: string): string {
    const s = raw.replace(/```json|```/g, '').trim();

    const firstBrace = s.indexOf('{');
    const firstBracket = s.indexOf('[');
    const start =
      firstBrace === -1
        ? firstBracket
        : firstBracket === -1
          ? firstBrace
          : Math.min(firstBrace, firstBracket);

    if (start === -1) return s;

    const endBrace = s.lastIndexOf('}');
    const endBracket = s.lastIndexOf(']');
    const end = Math.max(endBrace, endBracket);

    if (end === -1 || end <= start) return s.slice(start);
    return s.slice(start, end + 1);
  }

  /** Repair các lỗi JSON phổ biến */
  private repairCommonJsonIssues(raw: string): string {
    let s = raw.trim();

    // remove trailing commas
    s = s.replace(/,\s*([}\]])/g, '$1');

    // add missing } / ]
    const openCurly = (s.match(/{/g) ?? []).length;
    const closeCurly = (s.match(/}/g) ?? []).length;
    if (closeCurly < openCurly) s += '}'.repeat(openCurly - closeCurly);

    const openSquare = (s.match(/\[/g) ?? []).length;
    const closeSquare = (s.match(/]/g) ?? []).length;
    if (closeSquare < openSquare) s += ']'.repeat(openSquare - closeSquare);

    return s;
  }

  /** Parse AI output (Jobs) */
  private parseAiOutput(raw: string): AiJobRecommendationOutput {
    let parsedJson: unknown;

    const extracted = this.extractFirstJsonObject(raw);
    const repaired = this.repairCommonJsonIssues(extracted);

    try {
      parsedJson = JSON.parse(repaired) as unknown;
    } catch {
      throw new InternalServerErrorException(
        `AI returned invalid JSON (jobs) even after repair. Head: ${raw.slice(0, 500)}`,
      );
    }

    if (Array.isArray(parsedJson)) {
      parsedJson = { recommendations: parsedJson };
    } else if (this.isRecord(parsedJson)) {
      const obj = parsedJson;
      const altKeys = [
        'results',
        'items',
        'data',
        'recommendation',
        'recs',
      ] as const;

      for (const k of altKeys) {
        const v = obj[k];
        if (Array.isArray(v)) {
          parsedJson = { recommendations: v };
          break;
        }
      }
    }

    parsedJson = this.normalizeRecommendationsScores(parsedJson);
    return aiJobRecommendationOutputSchema.parse(parsedJson);
  }

  /** Parse AI output (Companies) */
  private parseAiCompaniesOutput(raw: string): AiTopCompaniesOutput {
    let parsed: unknown;

    const extracted = this.extractFirstJsonObject(raw);
    const repaired = this.repairCommonJsonIssues(extracted);

    try {
      parsed = JSON.parse(repaired) as unknown;
    } catch {
      throw new InternalServerErrorException(
        `AI returned invalid JSON (companies) even after repair. Head: ${raw.slice(0, 500)}`,
      );
    }

    if (Array.isArray(parsed)) parsed = { recommendations: parsed };

    if (this.isRecord(parsed)) {
      const obj = parsed;
      const altKeys = ['results', 'items', 'data', 'recs'] as const;
      for (const k of altKeys) {
        if (Array.isArray(obj[k])) {
          parsed = { recommendations: obj[k] };
          break;
        }
      }
    }

    parsed = this.normalizeRecommendationsScores(parsed);
    return aiTopCompaniesOutputSchema.parse(parsed);
  }

  /** Dedupe ids but keep order */
  private uniqInOrder<T>(arr: T[]): T[] {
    const seen = new Set<T>();
    const out: T[] = [];
    for (const x of arr) {
      if (!seen.has(x)) {
        seen.add(x);
        out.push(x);
      }
    }
    return out;
  }

  /** Hydrate jobPost data for FE */
  private async hydrateRecommendations(
    recs: AiJobRecommendationOutput['recommendations'],
    selectLocationAndSkills = false,
  ) {
    const topIds = this.uniqInOrder(recs.map((r) => r.jobPostId));

    const topPosts = await this.prisma.jobPost.findMany({
      where: { id: { in: topIds } },
      select: {
        id: true,
        postedDate: true,
        company: {
          select: {
            id: true,
            name: true,
            logoCompany: true,
            ...(selectLocationAndSkills ? { location: true } : {}),
          },
        },
        jobDescription: {
          select: {
            job: {
              select: {
                nameJob: true,
                summaryJob: true,
                salaryFrom: true,
                salaryTo: true,
                currency: true,
                ...(selectLocationAndSkills
                  ? { typeJob: true, skills: true }
                  : {}),
              },
            },
          },
        },
      },
    });

    const postMap = new Map(topPosts.map((p) => [p.id, p]));

    return topIds.map((id) => {
      const r = recs.find((x) => x.jobPostId === id)!;
      return { ...r, jobPost: postMap.get(id) ?? null };
    });
  }

  /** Hydrate full company records */
  private async hydrateCompanies(
    recs: AiTopCompaniesOutput['recommendations'],
  ) {
    const topIds = this.uniqInOrder(recs.map((r) => r.companyId));

    const companies = await this.prisma.company.findMany({
      where: { id: { in: topIds } },
      include: {
        CompanyReview: true,
        EmployeeCompany: true,
        CompanyPartner: true,
        JobPost: true,
      },
    });

    const map = new Map(companies.map((c) => [c.id, c]));

    return topIds.map((id) => {
      const r = recs.find((x) => x.companyId === id)!;
      return { ...r, company: map.get(id) ?? null };
    });
  }

  /**
   * Load companies + compute signals (heavy)
   * -> cache snapshot 2 phút để giảm DB
   */
  private async loadCompaniesWithSignalsCached(candidateLimit: number) {
    const safeCandidateLimit = Math.min(candidateLimit, 80);
    const cacheKey = this.key(['signals', 'companies', safeCandidateLimit]);

    const cached = await this.cacheGet<CompanyWithSignals[]>(cacheKey);
    if (cached) return cached;

    const val = await this.loadCompaniesWithSignals(safeCandidateLimit);

    await this.cacheSet(cacheKey, val, 2 * 60 * 1000);
    return val;
  }

  /**
   * Load companies + compute signals
   * FIX: roll-up views/saves/applies qua jobPostId
   */
  private async loadCompaniesWithSignals(
    candidateLimit: number,
  ): Promise<CompanyWithSignals[]> {
    const now = new Date();

    const companies = await this.prisma.company.findMany({
      where: { deletedDate: null },
      orderBy: { addedDate: 'desc' },
      take: candidateLimit,
      include: {
        CompanyReview: {
          where: { deletedDate: null, status: 'APPROVED' },
          select: { rating: true },
        },
        JobPost: {
          where: { status: 'OPEN', validUntil: { gt: now } },
          select: { id: true, postedDate: true, companyId: true },
        },
        CompanyPartner: { select: { isFeatured: true } },
      },
    });

    const companyIds = companies.map((c) => c.id);

    const jobPosts = await this.prisma.jobPost.findMany({
      where: {
        companyId: { in: companyIds },
        status: 'OPEN',
        validUntil: { gt: now },
      },
      select: { id: true, companyId: true },
    });

    const jobPostIds = jobPosts.map((j) => j.id);

    const [viewsAgg, savesAgg, appliesAgg] = await Promise.all([
      this.prisma.jobPostView.groupBy({
        by: ['jobPostId'],
        where: { jobPostId: { in: jobPostIds } },
        _count: { _all: true },
      }),
      this.prisma.jobPostSave.groupBy({
        by: ['jobPostId'],
        where: { jobPostId: { in: jobPostIds } },
        _count: { _all: true },
      }),
      this.prisma.resumePersonal.groupBy({
        by: ['jobPostId'],
        where: { jobPostId: { in: jobPostIds }, deletedDate: null },
        _count: { _all: true },
      }),
    ]);

    const viewByPost = new Map(
      viewsAgg.map((x) => [x.jobPostId, x._count?._all ?? 0]),
    );
    const saveByPost = new Map(
      savesAgg.map((x) => [x.jobPostId, x._count?._all ?? 0]),
    );
    const applyByPost = new Map(
      appliesAgg.map((x) => [x.jobPostId, x._count?._all ?? 0]),
    );

    const viewMap = new Map<number, number>();
    const saveMap = new Map<number, number>();
    const applyMap = new Map<number, number>();

    for (const jp of jobPosts) {
      const v = viewByPost.get(jp.id) ?? 0;
      const s = saveByPost.get(jp.id) ?? 0;
      const a = applyByPost.get(jp.id) ?? 0;

      viewMap.set(jp.companyId, (viewMap.get(jp.companyId) ?? 0) + v);
      saveMap.set(jp.companyId, (saveMap.get(jp.companyId) ?? 0) + s);
      applyMap.set(jp.companyId, (applyMap.get(jp.companyId) ?? 0) + a);
    }

    return companies.map((c) => {
      const ratings = c.CompanyReview.map((r) => r.rating).filter(
        (x): x is number => x != null,
      );
      const avgRating = ratings.length
        ? ratings.reduce((a, b) => a + b, 0) / ratings.length
        : null;

      const openJobs = c.JobPost.length;
      const featuredPartner = c.CompanyPartner.some((p) => p.isFeatured);

      const importantFields: Array<unknown> = [
        c.name,
        c.logoCompany,
        c.bannerCompany,
        c.summaryCompany,
        c.overviewCompany,
        c.descriptionCompany,
        c.industryCompany,
        c.typeCompany,
        c.sizeCompany,
        c.foundedYear,
        c.location,
        c.link,
        c.emailCompany,
      ];

      const filledCount = importantFields.filter((v) => {
        if (v == null) return false;
        if (typeof v === 'string') return v.trim().length > 0;
        return true;
      }).length;

      const completenessScore = filledCount / importantFields.length;

      return {
        ...c,
        signals: {
          views: viewMap.get(c.id) ?? 0,
          saves: saveMap.get(c.id) ?? 0,
          applies: applyMap.get(c.id) ?? 0,
          openJobs,
          avgRating,
          reviewCount: ratings.length,
          featuredPartner,
          completenessScore,
        },
      } satisfies CompanyWithSignals;
    });
  }

  // ============================================================
  // Jobs APIs (with cache)
  // ============================================================

  async recommendJobsForUser(userId: number, limit = 10) {
    const safeLimit = Math.min(limit, 20);
    const cacheKey = this.key([
      'ai',
      'recommendJobsForUser',
      userId,
      safeLimit,
    ]);

    const cached = await this.cacheGet<unknown[]>(cacheKey);
    if (cached) return cached;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        displayName: true,
        email: true,
        summaryPersonal: true,
        descriptionPersonal: true,
      },
    });

    const profileText = [user?.summaryPersonal, user?.descriptionPersonal]
      .filter(Boolean)
      .join('\n');

    const preferencesFromProfile = profileText
      ? {
          profileSummary: user?.summaryPersonal ?? null,
          profileDescription: user?.descriptionPersonal ?? null,
          rawText: profileText,
        }
      : null;

    const feedbacks = (await this.prisma.recommendationFeedback.findMany({
      where: { recommendation: { userId } },
      select: {
        userFeedback: true,
        recommendation: {
          select: {
            jobPostId: true,
            jobPost: {
              select: {
                id: true,
                company: {
                  select: {
                    industryCompany: true,
                    typeCompany: true,
                    sizeCompany: true,
                  },
                },
                jobDescription: {
                  select: {
                    job: {
                      select: {
                        typeJob: true,
                        domain: true,
                        major: true,
                        skills: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { feedbackAt: 'desc' },
      take: 50,
    })) satisfies FeedbackRow[];

    const feedbackSummary = feedbacks.length
      ? {
          likes: feedbacks
            .filter((f) =>
              (f.userFeedback ?? '').toLowerCase().includes('like'),
            )
            .slice(0, 10),
          dislikes: feedbacks
            .filter((f) =>
              (f.userFeedback ?? '').toLowerCase().includes('dislike'),
            )
            .slice(0, 10),
          recentSignals: feedbacks.slice(0, 10),
        }
      : null;

    const candidates = await this.prisma.jobPost.findMany({
      where: {
        status: 'OPEN',
        validUntil: { gt: new Date() },
        ResumePersonal: { none: { userId } },
      },
      select: {
        id: true,
        postedDate: true,
        validUntil: true,
        company: {
          select: {
            id: true,
            name: true,
            typeCompany: true,
            industryCompany: true,
            sizeCompany: true,
            location: true,
            summaryCompany: true,
          },
        },
        jobDescription: {
          select: {
            job: {
              select: {
                nameJob: true,
                typeJob: true,
                domain: true,
                major: true,
                skills: true,
                experienceYearsMin: true,
                experienceYearsMax: true,
                salaryFrom: true,
                salaryTo: true,
                currency: true,
                summaryJob: true,
              },
            },
          },
        },
      },
      orderBy: { postedDate: 'desc' },
      take: 100,
    });

    const candidateIds = candidates.map((c) => c.id);
    const companyIds = candidates.map((c) => c.company.id);

    const [viewsAgg, savesAgg, appliesAgg] = await Promise.all([
      this.prisma.jobPostView.groupBy({
        by: ['jobPostId'],
        where: { jobPostId: { in: candidateIds } },
        _count: { _all: true },
      }),
      this.prisma.jobPostSave.groupBy({
        by: ['jobPostId'],
        where: { jobPostId: { in: candidateIds } },
        _count: { _all: true },
      }),
      this.prisma.resumePersonal.groupBy({
        by: ['jobPostId'],
        where: { jobPostId: { in: candidateIds }, deletedDate: null },
        _count: { _all: true },
      }),
    ]);

    const viewMap = new Map(viewsAgg.map((x) => [x.jobPostId, x._count._all]));
    const saveMap = new Map(savesAgg.map((x) => [x.jobPostId, x._count._all]));
    const applyMap = new Map(
      appliesAgg.map((x) => [x.jobPostId, x._count._all]),
    );

    const reviewAgg = await this.prisma.companyReview.groupBy({
      by: ['companyId'],
      where: {
        companyId: { in: companyIds },
        deletedDate: null,
        status: 'APPROVED',
      },
      _avg: { rating: true },
      _count: { _all: true },
    });

    const ratingMap = new Map(
      reviewAgg.map((x) => [
        x.companyId,
        { avg: x._avg.rating ?? null, count: x._count._all },
      ]),
    );

    const candidatesWithSignals = candidates.map((c) => ({
      ...c,
      signals: {
        views: viewMap.get(c.id) ?? 0,
        saves: saveMap.get(c.id) ?? 0,
        applies: applyMap.get(c.id) ?? 0,
        companyAvgRating: ratingMap.get(c.company.id)?.avg ?? null,
        companyReviewCount: ratingMap.get(c.company.id)?.count ?? 0,
      },
    }));

    const scoredCandidates = candidatesWithSignals.map((p) => {
      const j = p.jobDescription?.job;
      const c = p.company;
      const sig = p.signals;

      let s = 0;
      if (p.postedDate) {
        const days = (Date.now() - new Date(p.postedDate).getTime()) / 86400000;
        if (days <= 3) s += 2;
        else if (days <= 7) s += 1;
      }
      if (j?.salaryFrom != null || j?.salaryTo != null) s += 1;
      if (j?.skills) s += 1;
      if (c?.summaryCompany) s += 1;
      if ((sig.views ?? 0) + (sig.saves ?? 0) + (sig.applies ?? 0) > 0) s += 1;

      return { p, s };
    });

    const prefiltered = scoredCandidates
      .sort((a, b) => b.s - a.s)
      .slice(0, 40)
      .map((x) => x.p);

    // const system = {
    //   role: 'system' as const,
    //   content: [
    //     'You are a job recommender for a recruiting platform.',
    //     'Rank given job posts for this user.',
    //     '',
    //     'Personalization signals:',
    //     '- Use preferencesFromFeedback as primary when available.',
    //     '- If feedback is sparse, infer preferences from preferencesFromProfile.rawText.',
    //     '- Match domain/major/skills/typeJob/experience/salary to inferred user goals.',
    //     '',
    //     'NEW signals available in candidateJobs[i].signals:',
    //     '- views, saves, applies => hotness',
    //     '- companyAvgRating, companyReviewCount => social proof',
    //     '',
    //     'IMPORTANT: score must be a float between 0 and 1 (inclusive).',
    //     'Return ONLY valid JSON matching:',
    //     JSON.stringify({
    //       recommendations: [
    //         {
    //           jobPostId: 0,
    //           score: 0.0,
    //           reasons: ['string'],
    //           matchedSignals: ['string'],
    //         },
    //       ],
    //     }),
    //   ].join('\n'),
    // };
    const system = {
      role: 'system' as const,
      content: [
        'You are a PERSONALIZED job recommender for a recruiting platform.',
        'Your task: rank candidate job posts specifically for THIS user.',
        '',
        'You MUST use personalization signals in this priority order:',
        '1) Explicit preferencesFromFeedback (likes/dislikes/recentSignals).',
        '2) preferencesFromProfile.rawText (infer goals, seniority, domain, skills).',
        '3) candidateJobs[i].signals (hotness + social proof) as tie-breakers.',
        '',
        'Personalization rubric (explain in matchedSignals):',
        '- Skill match: overlap between user skills/goals and job.skills.',
        '- Domain/Major match: user preferred domain/major vs job.domain/major.',
        '- Level & experience fit: inferred seniority vs experienceYearsMin/Max.',
        '- Salary fit: user expectation inferred from profile or past likes.',
        '- Negative fit: avoid jobs similar to dislikes or already applied.',
        '',
        'Quality tie-breakers:',
        '- Recency & still open.',
        '- Clear salary range.',
        '- Clear job summary.',
        '- Company trust: rating, reviewCount, completeness.',
        '',
        'Output rules:',
        '- score MUST be a float in [0,1].',
        '- Return EXACTLY constraints.topK items.',
        '- reasons: max 3 short bullets per job.',
        '- matchedSignals: max 4 tags, include at least 2 personalization tags.',
        '- DO NOT invent jobPostId. Use only from candidateJobs.',
        '- Return ONLY a single valid JSON object. No markdown, no extra text.',
        '',
        'JSON schema:',
        JSON.stringify({
          recommendations: [
            {
              jobPostId: 0,
              score: 0.0,
              reasons: ['string'],
              matchedSignals: ['string'],
            },
          ],
        }),
      ].join('\n'),
    };

    const userMsg = {
      role: 'user' as const,
      content: JSON.stringify(
        {
          userProfile: user,
          preferencesFromProfile,
          preferencesFromFeedback: feedbackSummary,
          candidateJobs: prefiltered,
          constraints: {
            topK: safeLimit,
            avoidApplied: true,
            preferRecent: true,
            maxReasons: 3,
            maxMatchedSignals: 4,
          },
        },
        null,
        2,
      ),
    };

    const raw = await this.huggingFaceClient.chat([system, userMsg]);
    const validated = this.parseAiOutput(raw);
    const hydrated = await this.hydrateRecommendations(
      validated.recommendations,
      false,
    );

    await this.cacheSet(cacheKey, hydrated, 45 * 1000);
    return hydrated;
  }

  async bestJobsGlobal(limit = 10, candidateLimit = 200) {
    const safeLimit = Math.min(limit, 20);
    const safeCandidateLimit = Math.min(candidateLimit, 120);

    const cacheKey = this.key([
      'ai',
      'bestJobsGlobal',
      safeLimit,
      safeCandidateLimit,
    ]);

    const cached = await this.cacheGet<unknown[]>(cacheKey);
    if (cached) return cached;

    const now = new Date();

    const candidates = await this.prisma.jobPost.findMany({
      where: {
        status: 'OPEN',
        validUntil: { gt: now },
        company: { deletedDate: null },
        jobDescription: { job: { deletedDate: null } },
      },
      select: {
        id: true,
        postedDate: true,
        validUntil: true,
        company: {
          select: {
            id: true,
            name: true,
            typeCompany: true,
            industryCompany: true,
            sizeCompany: true,
            location: true,
            summaryCompany: true,
            logoCompany: true,
          },
        },
        jobDescription: {
          select: {
            job: {
              select: {
                nameJob: true,
                typeJob: true,
                domain: true,
                major: true,
                skills: true,
                experienceYearsMin: true,
                experienceYearsMax: true,
                salaryFrom: true,
                salaryTo: true,
                currency: true,
                summaryJob: true,
                numberOfHires: true,
              },
            },
          },
        },
      },
      orderBy: { postedDate: 'desc' },
      take: safeCandidateLimit,
    });

    // const system = {
    //   role: 'system' as const,
    //   content: [
    //     'You are ranking the BEST job posts across the entire platform (not personalized).',
    //     'Use global quality signals only:',
    //     '- recency, still open',
    //     '- salary clarity/competitiveness',
    //     '- clear job summary & skills',
    //     '- reputable & complete company profile',
    //     '',
    //     'IMPORTANT: score must be a float between 0 and 1 (inclusive).',
    //     'Return ONLY valid JSON matching:',
    //     JSON.stringify({
    //       recommendations: [
    //         {
    //           jobPostId: 0,
    //           score: 0.0,
    //           reasons: ['string'],
    //           matchedSignals: ['string'],
    //         },
    //       ],
    //     }),
    //   ].join('\n'),
    // };
    const system = {
      role: 'system' as const,
      content: [
        'You are ranking the BEST job posts across the entire platform.',
        'This is GLOBAL (NON-PERSONALIZED) ranking.',
        'Do NOT use any user-specific preferences.',
        '',
        'Global scoring pillars (explain in matchedSignals):',
        '1) Job quality:',
        '   - clear summaryJob, clear skills, role scope.',
        '   - salary clarity and competitiveness vs role level.',
        '2) Company trust:',
        '   - reputable company profile, high completeness.',
        '   - strong ratings & enough reviews.',
        '3) Market demand & engagement:',
        '   - jobs with higher views/saves/applies are more “validated by market”.',
        '4) Freshness & availability:',
        '   - recently posted and still open.',
        '',
        'Diversification rule:',
        '- Prefer a healthy mix of domains/industries if scores are close.',
        '',
        'Output rules:',
        '- score MUST be a float in [0,1].',
        '- Return EXACTLY constraints.topK items.',
        '- reasons: max 3 short bullets per job.',
        '- matchedSignals: max 4 tags, only GLOBAL tags.',
        '- DO NOT invent jobPostId. Use only from candidateJobs.',
        '- Return ONLY a single valid JSON object. No markdown, no extra text.',
        '',
        'JSON schema:',
        JSON.stringify({
          recommendations: [
            {
              jobPostId: 0,
              score: 0.0,
              reasons: ['string'],
              matchedSignals: ['string'],
            },
          ],
        }),
      ].join('\n'),
    };

    const userMsg = {
      role: 'user' as const,
      content: JSON.stringify(
        {
          candidateJobs: candidates,
          constraints: {
            topK: safeLimit,
            preferRecent: true,
            preferClearSalary: true,
            preferCompleteCompanyProfile: true,
            maxReasons: 3,
            maxMatchedSignals: 4,
            diversifyDomains: true,
          },
        },
        null,
        2,
      ),
    };

    const raw = await this.huggingFaceClient.chat([system, userMsg]);
    const validated = this.parseAiOutput(raw);
    const hydrated = await this.hydrateRecommendations(
      validated.recommendations,
      true,
    );

    await this.cacheSet(cacheKey, hydrated, 3 * 60 * 1000);
    return hydrated;
  }

  // ============================================================
  // Companies APIs (with cache)
  // ============================================================

  async topCompaniesFeatured(limit = 10, candidateLimit = 200) {
    const safeLimit = Math.min(limit, 20);
    const safeCandidateLimit = Math.min(candidateLimit, 80);

    const cacheKey = this.key([
      'ai',
      'topCompanies',
      'featured',
      safeLimit,
      safeCandidateLimit,
    ]);

    const cached = await this.cacheGet<unknown[]>(cacheKey);
    if (cached) return cached;

    const companiesWithSignals =
      await this.loadCompaniesWithSignalsCached(safeCandidateLimit);

    const prefiltered = companiesWithSignals
      .slice()
      .sort((a, b) => {
        const hotA = a.signals.views + a.signals.saves + a.signals.applies;
        const hotB = b.signals.views + b.signals.saves + b.signals.applies;
        return hotB - hotA;
      })
      .slice(0, 50);

    const system = {
      role: 'system' as const,
      content: [
        'You are ranking FEATURED/HOT companies across the platform.',
        'Prioritize short-term “nổi bật” signals:',
        '- high engagement: views, saves, applies',
        '- many open jobs & recent hiring activity',
        '- featured partners / marketing flags',
        '- complete & attractive company profile.',
        '',
        'IMPORTANT: score must be a float between 0 and 1 (inclusive).',
        'Return ONLY valid JSON matching:',
        JSON.stringify({
          recommendations: [
            {
              companyId: 0,
              score: 0.0,
              reasons: ['string'],
              matchedSignals: ['string'],
            },
          ],
        }),
      ].join('\n'),
    };

    const userMsg = {
      role: 'user' as const,
      content: JSON.stringify(
        {
          candidateCompanies: prefiltered,
          constraints: { topK: safeLimit },
        },
        null,
        2,
      ),
    };

    const raw = await this.huggingFaceClient.chat([system, userMsg]);
    const validated = this.parseAiCompaniesOutput(raw);
    const hydrated = await this.hydrateCompanies(validated.recommendations);

    await this.cacheSet(cacheKey, hydrated, 5 * 60 * 1000);
    return hydrated;
  }

  async topCompaniesReputable(limit = 10, candidateLimit = 200) {
    const safeLimit = Math.min(limit, 20);
    const safeCandidateLimit = Math.min(candidateLimit, 80);

    const cacheKey = this.key([
      'ai',
      'topCompanies',
      'reputable',
      safeLimit,
      safeCandidateLimit,
    ]);

    const cached = await this.cacheGet<unknown[]>(cacheKey);
    if (cached) return cached;

    const companiesWithSignals =
      await this.loadCompaniesWithSignalsCached(safeCandidateLimit);

    const prefiltered = companiesWithSignals
      .slice()
      .sort((a, b) => {
        const ra = (a.signals.avgRating ?? 0) * 10 + a.signals.reviewCount;
        const rb = (b.signals.avgRating ?? 0) * 10 + b.signals.reviewCount;
        if (rb !== ra) return rb - ra;
        return b.signals.completenessScore - a.signals.completenessScore;
      })
      .slice(0, 50);

    const system = {
      role: 'system' as const,
      content: [
        'You are ranking REPUTABLE/TRUSTWORTHY companies across the platform.',
        'Prioritize long-term “uy tín” signals:',
        '- high average rating & many approved reviews',
        '- stable profile: foundedYear, size, industry, clear descriptions',
        '- completenessScore high',
        '- consistent engagement over time.',
        '',
        'IMPORTANT: score must be a float between 0 and 1 (inclusive).',
        'Return ONLY valid JSON matching:',
        JSON.stringify({
          recommendations: [
            {
              companyId: 0,
              score: 0.0,
              reasons: ['string'],
              matchedSignals: ['string'],
            },
          ],
        }),
      ].join('\n'),
    };

    const userMsg = {
      role: 'user' as const,
      content: JSON.stringify(
        {
          candidateCompanies: prefiltered,
          constraints: { topK: safeLimit },
        },
        null,
        2,
      ),
    };

    const raw = await this.huggingFaceClient.chat([system, userMsg]);
    const validated = this.parseAiCompaniesOutput(raw);
    const hydrated = await this.hydrateCompanies(validated.recommendations);

    await this.cacheSet(cacheKey, hydrated, 10 * 60 * 1000);
    return hydrated;
  }

  // private async buildMarketDailySnapshot(candidateLimit: number) {
  //   const now = new Date();
  //
  //   const startOfToday = new Date(now);
  //   startOfToday.setHours(0, 0, 0, 0);
  //
  //   const start7d = new Date(now.getTime() - 7 * 86400000);
  //   const start30d = new Date(now.getTime() - 30 * 86400000);
  //   const in3Days = new Date(now.getTime() + 3 * 86400000);
  //
  //   /** ---------------- SUPPLY totals ---------------- */
  //   const [
  //     jobsOpen,
  //     jobsNewToday,
  //     jobsNew7d,
  //     jobsNew30d,
  //     jobsExpiringSoon3d,
  //     jobsExpiredToday,
  //   ] = await Promise.all([
  //     this.prisma.jobPost.count({
  //       where: { status: 'OPEN', validUntil: { gt: now } },
  //     }),
  //     this.prisma.jobPost.count({
  //       where: { postedDate: { gte: startOfToday } },
  //     }),
  //     this.prisma.jobPost.count({
  //       where: { postedDate: { gte: start7d } },
  //     }),
  //     this.prisma.jobPost.count({
  //       where: { postedDate: { gte: start30d } },
  //     }),
  //     this.prisma.jobPost.count({
  //       where: { status: 'OPEN', validUntil: { lte: in3Days, gt: now } },
  //     }),
  //     this.prisma.jobPost.count({
  //       where: { validUntil: { gte: startOfToday, lt: now } },
  //     }),
  //   ]);
  //
  //   /** ---------------- DEMAND totals ---------------- */
  //   const [
  //     activeCandidates,
  //     newCandidatesToday,
  //     newCandidates7d,
  //     appliesToday,
  //     applies7d,
  //     applies30d,
  //   ] = await Promise.all([
  //     this.prisma.user.count({
  //       where: {
  //         // TODO: điền đúng theo schema User của bạn
  //         // ví dụ:
  //         // role: "CANDIDATE",
  //         // deletedDate: null,
  //         // isActive: true,
  //       },
  //     }),
  //     this.prisma.user.count({
  //       where: {
  //         // TODO: field ngày tạo của User (createdAt/addedDate...)
  //         // createdAt: { gte: startOfToday },
  //       },
  //     }),
  //     this.prisma.user.count({
  //       where: {
  //         // TODO: field ngày tạo của User (createdAt/addedDate...)
  //         // createdAt: { gte: start7d },
  //       },
  //     }),
  //     this.prisma.resumePersonal.count({
  //       where: { addedDate: { gte: startOfToday }, deletedDate: null },
  //     }),
  //     this.prisma.resumePersonal.count({
  //       where: { addedDate: { gte: start7d }, deletedDate: null },
  //     }),
  //     this.prisma.resumePersonal.count({
  //       where: { addedDate: { gte: start30d }, deletedDate: null },
  //     }),
  //   ]);
  //
  //   const appliesPerJob = jobsOpen > 0 ? appliesToday / jobsOpen : 0;
  //   const candidatesPerJob = jobsOpen > 0 ? activeCandidates / jobsOpen : 0;
  //
  //   /** ---------------- candidate jobs pool ---------------- */
  //   const candidatePosts = (await this.prisma.jobPost.findMany({
  //     where: { status: 'OPEN', validUntil: { gt: now } },
  //     select: {
  //       id: true,
  //       postedDate: true,
  //       validUntil: true,
  //       company: {
  //         select: {
  //           id: true,
  //           industryCompany: true,
  //           location: true,
  //           CompanyPartner: { select: { isFeatured: true } },
  //         },
  //       },
  //       jobDescription: {
  //         select: {
  //           job: {
  //             select: {
  //               typeJob: true,
  //               domain: true,
  //               major: true,
  //               skills: true,
  //               salaryFrom: true,
  //               salaryTo: true,
  //               currency: true,
  //               summaryJob: true,
  //             },
  //           },
  //         },
  //       },
  //     },
  //     orderBy: { postedDate: 'desc' },
  //     take: candidateLimit,
  //   })) satisfies CandidatePost[];
  //
  //   const postIds = candidatePosts.map((p) => p.id);
  //
  //   /** ---------------- engagement 24h ---------------- */
  //   const [views24h, saves24h, applies24h] = await Promise.all([
  //     this.prisma.jobPostView.groupBy({
  //       by: ['jobPostId'],
  //       where: { jobPostId: { in: postIds }, createdAt: { gte: startOfToday } },
  //       _count: { _all: true },
  //     }),
  //     this.prisma.jobPostSave.groupBy({
  //       by: ['jobPostId'],
  //       where: { jobPostId: { in: postIds }, createdAt: { gte: startOfToday } },
  //       _count: { _all: true },
  //     }),
  //     this.prisma.resumePersonal.groupBy({
  //       by: ['jobPostId'],
  //       where: {
  //         jobPostId: { in: postIds },
  //         addedDate: { gte: startOfToday },
  //         deletedDate: null,
  //       },
  //       _count: { _all: true },
  //     }),
  //   ]);
  //
  //   const viewByPost = new Map(
  //     views24h.map((x) => [x.jobPostId, x._count?._all ?? 0]),
  //   );
  //   const saveByPost = new Map(
  //     saves24h.map((x) => [x.jobPostId, x._count?._all ?? 0]),
  //   );
  //   const applyByPost = new Map(
  //     applies24h.map((x) => [x.jobPostId, x._count?._all ?? 0]),
  //   );
  //
  //   const engagementTotals24h = {
  //     views: [...viewByPost.values()].reduce((a, b) => a + b, 0),
  //     saves: [...saveByPost.values()].reduce((a, b) => a + b, 0),
  //     applies: [...applyByPost.values()].reduce((a, b) => a + b, 0),
  //   };
  //
  //   /** ---------------- funnel rates ---------------- */
  //   const viewed = engagementTotals24h.views;
  //   const saved = engagementTotals24h.saves;
  //   const applied = engagementTotals24h.applies;
  //
  //   const viewToApplyRate = viewed > 0 ? applied / viewed : 0;
  //   const saveToApplyRate = saved > 0 ? applied / saved : 0;
  //
  //   /** ---------------- hotJobs24h ---------------- */
  //   const hotJobs24h = candidatePosts
  //     .map((p) => {
  //       const hotness24h =
  //         (viewByPost.get(p.id) ?? 0) +
  //         (saveByPost.get(p.id) ?? 0) +
  //         (applyByPost.get(p.id) ?? 0);
  //       return { jobPostId: p.id, hotness24h, deltaVsYesterday: 0 };
  //     })
  //     .sort((a, b) => b.hotness24h - a.hotness24h)
  //     .slice(0, 10);
  //
  //   /** ---------------- hotCompanies24h ---------------- */
  //   const hotnessByCompany = new Map<number, number>();
  //   for (const p of candidatePosts) {
  //     const hotness =
  //       (viewByPost.get(p.id) ?? 0) +
  //       (saveByPost.get(p.id) ?? 0) +
  //       (applyByPost.get(p.id) ?? 0);
  //     hotnessByCompany.set(
  //       p.company.id,
  //       (hotnessByCompany.get(p.company.id) ?? 0) + hotness,
  //     );
  //   }
  //
  //   const hotCompanies24h = [...hotnessByCompany.entries()]
  //     .map(([companyId, hotness24h]) => ({
  //       companyId,
  //       hotness24h,
  //       deltaVsYesterday: 0,
  //     }))
  //     .sort((a, b) => b.hotness24h - a.hotness24h)
  //     .slice(0, 10);
  //
  //   /** ---------------- segmentation counts ---------------- */
  //   const byIndustry = rollupCount(
  //     candidatePosts,
  //     (p) => p.company.industryCompany,
  //     'industry',
  //   );
  //
  //   const byDomain = rollupCount(
  //     candidatePosts,
  //     (p) => p.jobDescription?.job?.domain,
  //     'domain',
  //   );
  //
  //   const byMajor = rollupCount(
  //     candidatePosts,
  //     (p) => p.jobDescription?.job?.major,
  //     'major',
  //   );
  //
  //   const byTypeJob = rollupCount(
  //     candidatePosts,
  //     (p) => p.jobDescription?.job?.typeJob,
  //     'typeJob',
  //   );
  //
  //   const byLocation = rollupCount(
  //     candidatePosts,
  //     (p) => normalizeLocationKey(p.company.location),
  //     'locationKey',
  //   );
  //
  //   /** ---------------- skills extraction ---------------- */
  //   const skillsTokens = extractSkills(candidatePosts);
  //   const topSkills = topKWithGrowth(skillsTokens, start7d);
  //
  //   /** ---------------- salary stats ---------------- */
  //   const salaries: number[] = candidatePosts.flatMap((p) => {
  //     const j = p.jobDescription?.job;
  //
  //     return [j?.salaryFrom, j?.salaryTo].filter(isNumber);
  //   });
  //
  //   const salaryBands = makeSalaryBands(salaries);
  //
  //   const salaryMediansByIndustry = medianBy(
  //     candidatePosts,
  //     (p) => p.company.industryCompany,
  //     'industry',
  //   );
  //
  //   const salaryMediansByDomain = medianBy(
  //     candidatePosts,
  //     (p) => p.jobDescription?.job?.domain,
  //     'domain',
  //   );
  //
  //   /** ---------------- quality & trust ---------------- */
  //   const totalPosts = candidatePosts.length;
  //
  //   const pctJobsWithSalary = totalPosts
  //     ? candidatePosts.filter((p) => {
  //         const j = p.jobDescription?.job;
  //         return j?.salaryFrom != null || j?.salaryTo != null;
  //       }).length / totalPosts
  //     : 0;
  //
  //   const pctJobsWithSkills = totalPosts
  //     ? candidatePosts.filter((p) => !!p.jobDescription?.job?.skills).length /
  //       totalPosts
  //     : 0;
  //
  //   const pctJobsWithSummary = totalPosts
  //     ? candidatePosts.filter((p) => !!p.jobDescription?.job?.summaryJob)
  //         .length / totalPosts
  //     : 0;
  //
  //   const companiesWithSignals = await this.loadCompaniesWithSignalsCached(80);
  //
  //   const pctCompaniesCompleteHigh = companiesWithSignals.length
  //     ? companiesWithSignals.filter((c) => c.signals.completenessScore >= 0.7)
  //         .length / companiesWithSignals.length
  //     : 0;
  //
  //   const reputableCompaniesCount = companiesWithSignals.filter(
  //     (c) => (c.signals.avgRating ?? 0) >= 4 && c.signals.reviewCount >= 5,
  //   ).length;
  //
  //   const featuredCompaniesCount = companiesWithSignals.filter(
  //     (c) => c.signals.featuredPartner,
  //   ).length;
  //
  //   const avgCompanyRating = (() => {
  //     const ratings = companiesWithSignals
  //       .map((c) => c.signals.avgRating)
  //       .filter((x): x is number => x != null);
  //     return ratings.length
  //       ? ratings.reduce((a, b) => a + b, 0) / ratings.length
  //       : null;
  //   })();
  //
  //   return {
  //     date: now.toISOString(),
  //     supply: {
  //       jobsOpen,
  //       jobsNewToday,
  //       jobsNew7d,
  //       jobsNew30d,
  //       jobsExpiringSoon3d,
  //       jobsExpiredToday,
  //       byIndustry,
  //       byDomain,
  //       byMajor,
  //       byTypeJob,
  //       byLocation,
  //     },
  //     demand: {
  //       activeCandidates,
  //       newCandidatesToday,
  //       newCandidates7d,
  //       appliesToday,
  //       applies7d,
  //       applies30d,
  //       appliesPerJob,
  //       candidatesPerJob,
  //       funnel: {
  //         viewed,
  //         saved,
  //         applied,
  //         viewToApplyRate,
  //         saveToApplyRate,
  //       },
  //     },
  //     heat: {
  //       hotJobs24h,
  //       hotCompanies24h,
  //       engagementTotals24h,
  //     },
  //     skillsAndSalary: {
  //       topSkills,
  //       salaryBands,
  //       salaryMediansByIndustry,
  //       salaryMediansByDomain,
  //     },
  //     quality: {
  //       pctJobsWithSalary,
  //       pctJobsWithSkills,
  //       pctJobsWithSummary,
  //       pctCompaniesCompleteHigh,
  //       avgCompanyRating,
  //       reputableCompaniesCount,
  //       featuredCompaniesCount,
  //     },
  //     anomalies: {
  //       spikeIndustries7d: [],
  //       dropIndustries7d: [],
  //       skillsSpike7d: [],
  //     },
  //   };
  // }

  private async buildMarketDailySnapshot(candidateLimit: number) {
    const now = new Date();

    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const start7d = new Date(now.getTime() - 7 * 86400000);
    const start14d = new Date(now.getTime() - 14 * 86400000);
    const start30d = new Date(now.getTime() - 30 * 86400000);
    const in3Days = new Date(now.getTime() + 3 * 86400000);

    /** ---------------- SUPPLY totals ---------------- */
    const [
      jobsOpen,
      jobsNewToday,
      jobsNew7d,
      jobsNew30d,
      jobsExpiringSoon3d,
      jobsExpiredToday,
    ] = await Promise.all([
      this.prisma.jobPost.count({
        where: { status: 'OPEN', validUntil: { gt: now } },
      }),
      this.prisma.jobPost.count({
        where: { postedDate: { gte: startOfToday } },
      }),
      this.prisma.jobPost.count({
        where: { postedDate: { gte: start7d } },
      }),
      this.prisma.jobPost.count({
        where: { postedDate: { gte: start30d } },
      }),
      this.prisma.jobPost.count({
        where: { status: 'OPEN', validUntil: { lte: in3Days, gt: now } },
      }),
      this.prisma.jobPost.count({
        where: { validUntil: { gte: startOfToday, lt: now } },
      }),
    ]);

    /** ---------------- DEMAND totals ---------------- */
    const [
      activeCandidates,
      newCandidatesToday,
      newCandidates7d,
      appliesToday,
      applies7d,
      applies30d,
    ] = await Promise.all([
      this.prisma.user.count({
        where: {
          // TODO: fill theo hệ thống của bạn (candidate + active + not deleted)
        },
      }),
      this.prisma.user.count({
        where: { addedDate: { gte: startOfToday } },
      }),
      this.prisma.user.count({
        where: { addedDate: { gte: start7d } },
      }),
      this.prisma.resumePersonal.count({
        where: { addedDate: { gte: startOfToday }, deletedDate: null },
      }),
      this.prisma.resumePersonal.count({
        where: { addedDate: { gte: start7d }, deletedDate: null },
      }),
      this.prisma.resumePersonal.count({
        where: { addedDate: { gte: start30d }, deletedDate: null },
      }),
    ]);

    const appliesPerJob = jobsOpen > 0 ? appliesToday / jobsOpen : 0;
    const candidatesPerJob = jobsOpen > 0 ? activeCandidates / jobsOpen : 0;

    /** ---------------- candidate jobs pool ---------------- */
    const candidatePosts = (await this.prisma.jobPost.findMany({
      where: { status: 'OPEN', validUntil: { gt: now } },
      select: {
        id: true,
        postedDate: true,
        validUntil: true,
        company: {
          select: {
            id: true,
            name: true,
            industryCompany: true,
            location: true,
            logoCompany: true,
            CompanyPartner: { select: { isFeatured: true } },
          },
        },
        jobDescription: {
          select: {
            job: {
              select: {
                typeJob: true,
                domain: true,
                major: true,
                skills: true,
                salaryFrom: true,
                salaryTo: true,
                currency: true,
                summaryJob: true,
                nameJob: true, // nếu schema có thì giữ, không có thì xóa
              },
            },
          },
        },
      },
      orderBy: { postedDate: 'desc' },
      take: candidateLimit,
    })) as CandidatePost[];

    const postIds = candidatePosts.map((p) => p.id);

    /** ---------------- engagement 24h ---------------- */
    const [views24h, saves24h, applies24h] = await Promise.all([
      this.prisma.jobPostView.groupBy({
        by: ['jobPostId'],
        where: { jobPostId: { in: postIds }, createdAt: { gte: startOfToday } },
        _count: { _all: true },
      }),
      this.prisma.jobPostSave.groupBy({
        by: ['jobPostId'],
        where: { jobPostId: { in: postIds }, createdAt: { gte: startOfToday } },
        _count: { _all: true },
      }),
      this.prisma.resumePersonal.groupBy({
        by: ['jobPostId'],
        where: {
          jobPostId: { in: postIds },
          addedDate: { gte: startOfToday },
          deletedDate: null,
        },
        _count: { _all: true },
      }),
    ]);

    const viewByPost = new Map(
      views24h.map((x) => [x.jobPostId, x._count?._all ?? 0]),
    );
    const saveByPost = new Map(
      saves24h.map((x) => [x.jobPostId, x._count?._all ?? 0]),
    );
    const applyByPost = new Map(
      applies24h.map((x) => [x.jobPostId, x._count?._all ?? 0]),
    );

    const engagementTotals24h = {
      views: [...viewByPost.values()].reduce((a, b) => a + b, 0),
      saves: [...saveByPost.values()].reduce((a, b) => a + b, 0),
      applies: [...applyByPost.values()].reduce((a, b) => a + b, 0),
    };

    /** ---------------- funnel rates ---------------- */
    const viewed = engagementTotals24h.views;
    const saved = engagementTotals24h.saves;
    const applied = engagementTotals24h.applies;

    const viewToApplyRate = viewed > 0 ? applied / viewed : 0;
    const saveToApplyRate = saved > 0 ? applied / saved : 0;

    /** ---------------- hotJobs24h (raw) ---------------- */
    const hotJobsRaw: HotJobRaw[] = candidatePosts
      .map((p) => {
        const hotness24h =
          (viewByPost.get(p.id) ?? 0) +
          (saveByPost.get(p.id) ?? 0) +
          (applyByPost.get(p.id) ?? 0);

        return { jobPostId: p.id, hotness24h, deltaVsYesterday: 0 };
      })
      .sort((a, b) => b.hotness24h - a.hotness24h)
      .slice(0, 10);

    /** ---------------- hotCompanies24h (raw) ---------------- */
    const hotnessByCompany = new Map<number, number>();
    for (const p of candidatePosts) {
      const hotness =
        (viewByPost.get(p.id) ?? 0) +
        (saveByPost.get(p.id) ?? 0) +
        (applyByPost.get(p.id) ?? 0);

      hotnessByCompany.set(
        p.company.id,
        (hotnessByCompany.get(p.company.id) ?? 0) + hotness,
      );
    }

    const hotCompaniesRaw: HotCompanyRaw[] = [...hotnessByCompany.entries()]
      .map(([companyId, hotness24h]) => ({
        companyId,
        hotness24h,
        deltaVsYesterday: 0,
      }))
      .sort((a, b) => b.hotness24h - a.hotness24h)
      .slice(0, 10);

    /** ---------------- ĐỔ INFO HIỂN THỊ CHO HOT JOBS/COMPANIES ---------------- */
    const hotJobIds = hotJobsRaw.map((h) => h.jobPostId);
    const hotCompanyIds = hotCompaniesRaw.map((h) => h.companyId);

    const [hotJobInfos, hotCompanyInfos] = await Promise.all([
      this.prisma.jobPost.findMany({
        where: { id: { in: hotJobIds } },
        select: {
          id: true,
          postedDate: true,
          validUntil: true,
          company: {
            select: {
              id: true,
              name: true,
              logoCompany: true,
              industryCompany: true,
              location: true,
              CompanyPartner: { select: { isFeatured: true } },
            },
          },
          jobDescription: {
            select: {
              job: {
                select: {
                  typeJob: true,
                  domain: true,
                  major: true,
                  skills: true,
                  salaryFrom: true,
                  salaryTo: true,
                  currency: true,
                  summaryJob: true,
                  nameJob: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.company.findMany({
        where: { id: { in: hotCompanyIds } },
        select: {
          id: true,
          name: true,
          logoCompany: true,
          industryCompany: true,
          location: true,
          CompanyPartner: { select: { isFeatured: true } },
        },
      }),
    ]);

    const hotJobInfoMap = new Map(hotJobInfos.map((j) => [j.id, j]));
    const hotCompanyInfoMap = new Map(hotCompanyInfos.map((c) => [c.id, c]));

    const hotJobs24h = hotJobsRaw.map((h) => {
      const info = hotJobInfoMap.get(h.jobPostId);
      const job = info?.jobDescription?.job ?? null;

      return {
        ...h,
        job: info
          ? {
              id: info.id,
              title: job?.nameJob ?? job?.summaryJob ?? 'Untitled job',
              postedDate: info.postedDate,
              validUntil: info.validUntil,
              typeJob: job?.typeJob ?? null,
              domain: job?.domain ?? null,
              major: job?.major ?? null,
              skills: job?.skills ?? null,
              salaryFrom: job?.salaryFrom ?? null,
              salaryTo: job?.salaryTo ?? null,
              currency: job?.currency ?? null,
              summaryJob: job?.summaryJob ?? null,
              company: {
                id: info.company.id,
                name: info.company.name ?? 'Unknown company',
                logo: pickLogoUrl(info.company.logoCompany),
                industry: info.company.industryCompany ?? 'Unknown industry',
                locationKey:
                  normalizeLocationKey(info.company.location) ?? 'Unknown',
                featured: isCompanyFeatured(info.company.CompanyPartner),
              },
            }
          : {
              // fallback để Zod KHÔNG fail
              id: h.jobPostId,
              title: 'Untitled job',
              postedDate: now,
              validUntil: now,
              typeJob: null,
              domain: null,
              major: null,
              skills: null,
              salaryFrom: null,
              salaryTo: null,
              currency: null,
              summaryJob: null,
              company: {
                id: 0,
                name: 'Unknown company',
                logo: null,
                industry: 'Unknown industry',
                locationKey: 'Unknown',
                featured: false,
              },
            },
      };
    });

    const hotCompanies24h = hotCompaniesRaw.map((h) => {
      const info = hotCompanyInfoMap.get(h.companyId);

      return {
        ...h,
        company: info
          ? {
              id: info.id,
              name: info.name ?? 'Unknown company',
              logo: pickLogoUrl(info.logoCompany),
              industry: info.industryCompany ?? 'Unknown industry',
              locationKey: normalizeLocationKey(info.location) ?? 'Unknown',
              featured: isCompanyFeatured(info.CompanyPartner),
            }
          : {
              id: h.companyId,
              name: 'Unknown company',
              logo: null,
              industry: 'Unknown industry',
              locationKey: 'Unknown',
              featured: false,
            },
      };
    });

    /** ---------------- segmentation counts ---------------- */
    const byIndustry = rollupCount(
      candidatePosts,
      (p) => p.company.industryCompany,
      'industry',
    );

    const byDomain = rollupCount(
      candidatePosts,
      (p) => p.jobDescription?.job?.domain,
      'domain',
    );

    const byMajor = rollupCount(
      candidatePosts,
      (p) => p.jobDescription?.job?.major,
      'major',
    );

    const byTypeJob = rollupCount(
      candidatePosts,
      (p) => p.jobDescription?.job?.typeJob,
      'typeJob',
    );

    const byLocation = rollupCount(
      candidatePosts,
      (p) => normalizeLocationKey(p.company.location),
      'locationKey',
    );

    /** ---------------- skills extraction ---------------- */
    const skillsTokens = extractSkills(candidatePosts);
    const topSkills = topKWithGrowth(skillsTokens, start7d);

    /** ---------------- salary stats ---------------- */
    const salaries = candidatePosts
      .map((p) => p.jobDescription?.job)
      .filter(
        (j): j is NonNullable<CandidatePost['jobDescription']>['job'] => !!j,
      )
      .flatMap((j) => {
        if (j.salaryFrom != null) return [j.salaryFrom];
        if (j.salaryTo != null) return [j.salaryTo];
        return [];
      });
    const marketCurrency = majorityCurrency(candidatePosts) ?? 'VND';
    const salaryBands = makeSalaryBands(salaries, marketCurrency);
    const salaryMediansByIndustry = medianBy(
      candidatePosts,
      (p) => p.company.industryCompany,
    );
    const salaryMediansByDomain = medianBy(
      candidatePosts,
      (p) => p.jobDescription?.job?.domain,
    );

    /** ---------------- quality & trust ---------------- */
    const totalPosts = candidatePosts.length;

    const pctJobsWithSalary = totalPosts
      ? candidatePosts.filter((p) => {
          const j = p.jobDescription?.job;
          return j?.salaryFrom != null || j?.salaryTo != null;
        }).length / totalPosts
      : 0;

    const pctJobsWithSkills = totalPosts
      ? candidatePosts.filter((p) => !!p.jobDescription?.job?.skills).length /
        totalPosts
      : 0;

    const pctJobsWithSummary = totalPosts
      ? candidatePosts.filter((p) => !!p.jobDescription?.job?.summaryJob)
          .length / totalPosts
      : 0;

    const companiesWithSignals = await this.loadCompaniesWithSignalsCached(80);

    const pctCompaniesCompleteHigh = companiesWithSignals.length
      ? companiesWithSignals.filter((c) => c.signals.completenessScore >= 0.7)
          .length / companiesWithSignals.length
      : 0;

    const reputableCompaniesCount = companiesWithSignals.filter(
      (c) => (c.signals.avgRating ?? 0) >= 4 && c.signals.reviewCount >= 5,
    ).length;

    const featuredCompaniesCount = companiesWithSignals.filter(
      (c) => c.signals.featuredPartner,
    ).length;

    const avgCompanyRating = (() => {
      const ratings = companiesWithSignals
        .map((c) => c.signals.avgRating)
        .filter((x): x is number => x != null);
      return ratings.length
        ? ratings.reduce((a, b) => a + b, 0) / ratings.length
        : null;
    })();

    /** ---------------- anomalies 7d ---------------- */
    const anomalies = await this.computeAnomalies7d({
      start7d,
      start14d,
      now,
    });

    return {
      date: now.toISOString(),
      supply: {
        jobsOpen,
        jobsNewToday,
        jobsNew7d,
        jobsNew30d,
        jobsExpiringSoon3d,
        jobsExpiredToday,
        byIndustry,
        byDomain,
        byMajor,
        byTypeJob,
        byLocation,
      },
      demand: {
        activeCandidates,
        newCandidatesToday,
        newCandidates7d,
        appliesToday,
        applies7d,
        applies30d,
        appliesPerJob,
        candidatesPerJob,
        funnel: {
          viewed,
          saved,
          applied,
          viewToApplyRate,
          saveToApplyRate,
        },
      },
      heat: {
        hotJobs24h,
        hotCompanies24h,
        engagementTotals24h,
      },
      skillsAndSalary: {
        topSkills,
        salaryBands,
        salaryMediansByIndustry,
        salaryMediansByDomain,
      },
      quality: {
        pctJobsWithSalary,
        pctJobsWithSkills,
        pctJobsWithSummary,
        pctCompaniesCompleteHigh,
        avgCompanyRating,
        reputableCompaniesCount,
        featuredCompaniesCount,
      },
      anomalies,
    };
  }

  async marketDaily(candidateLimit = 200) {
    const safeCandidateLimit = Math.min(candidateLimit, 400);
    const cacheKey = this.key(['ai', 'marketDailyV2', safeCandidateLimit]);

    const cached = await this.cacheGet<unknown>(cacheKey);
    if (cached) return cached;

    const snapshot = await this.buildMarketDailySnapshot(safeCandidateLimit);
    const validated = marketDailySnapshotSchema.parse(snapshot);

    const system = {
      role: 'system' as const,
      content: [
        'You are a labor market analyst for a recruiting platform.',
        'Given a rich market snapshot, produce marketScore, summary, alerts, recommendations.',
        '',
        'Scoring MUST consider these weighted pillars:',
        '1) Supply health & growth (30%)',
        '2) Demand & competition (25%)',
        '3) Engagement heat & funnel (20%)',
        '4) Skills/salary trends (15%)',
        '5) Data quality & trust (10%)',
        '',
        'Return ONLY valid JSON matching schema:',
        JSON.stringify(aiMarketDailyOutputSchema.shape, null, 2),
      ].join('\n'),
    };

    const userMsg = {
      role: 'user' as const,
      content: JSON.stringify({ snapshot: validated }, null, 2),
    };

    const raw = await this.huggingFaceClient.chat([system, userMsg]);
    const ai = this.parseAiMarketDailyOutput(raw);

    const payload = { snapshot: validated, ai };

    await this.cacheSet(cacheKey, payload, 10 * 60 * 1000);
    return payload;
  }

  // parse riêng cho market daily (reuse extract/repair)
  private parseAiMarketDailyOutput(raw: string) {
    const extracted = this.extractFirstJsonObject(raw);
    const repaired = this.repairCommonJsonIssues(extracted);

    let parsed: unknown;
    try {
      parsed = JSON.parse(repaired);
    } catch {
      throw new InternalServerErrorException(
        `AI returned invalid JSON (marketDaily). Head: ${raw.slice(0, 500)}`,
      );
    }
    return aiMarketDailyOutputSchema.parse(parsed);
  }

  private async computeAnomalies7d(args: {
    start7d: Date;
    start14d: Date;
    now: Date;
  }) {
    const { start7d, start14d, now } = args;

    const [currIndustry, prevIndustry] = await Promise.all([
      this.prisma.jobPost.groupBy({
        by: ['companyId'],
        where: { postedDate: { gte: start7d, lt: now } },
        _count: { _all: true },
      }),
      this.prisma.jobPost.groupBy({
        by: ['companyId'],
        where: { postedDate: { gte: start14d, lt: start7d } },
        _count: { _all: true },
      }),
    ]);

    const companyIds = Array.from(
      new Set([
        ...currIndustry.map((x) => x.companyId),
        ...prevIndustry.map((x) => x.companyId),
      ]),
    );

    const companies = await this.prisma.company.findMany({
      where: { id: { in: companyIds } },
      select: { id: true, industryCompany: true },
    });

    const industryByCompany = new Map<number, string | null>(
      companies.map((c) => [c.id, safeTrim(c.industryCompany)]),
    );

    const currIndustryRoll = rollupByLabel(currIndustry, industryByCompany);
    const prevIndustryRoll = rollupByLabel(prevIndustry, industryByCompany);

    const { spikes: spikeIndustries7d, drops: dropIndustries7d } =
      detectSpikeDrop(currIndustryRoll, prevIndustryRoll);

    // Skills anomalies
    const [currSkillsPosts, prevSkillsPosts] = await Promise.all([
      this.prisma.jobPost.findMany({
        where: { postedDate: { gte: start7d, lt: now } },
        select: {
          jobDescription: { select: { job: { select: { skills: true } } } },
        },
      }),
      this.prisma.jobPost.findMany({
        where: { postedDate: { gte: start14d, lt: start7d } },
        select: {
          jobDescription: { select: { job: { select: { skills: true } } } },
        },
      }),
    ]);

    const toCandidatePosts = (rows: typeof currSkillsPosts): CandidatePost[] =>
      rows.map((p) => ({
        id: 0,
        postedDate: now,
        validUntil: now,
        company: {
          id: 0,
          name: null,
          industryCompany: null,
          location: null,
          logoCompany: null,
          CompanyPartner: [],
        },
        jobDescription: p.jobDescription as CandidatePost['jobDescription'],
      }));

    const currSkills = extractSkills(toCandidatePosts(currSkillsPosts));
    const prevSkills = extractSkills(toCandidatePosts(prevSkillsPosts));

    const currSkillRoll = countTokens(currSkills);
    const prevSkillRoll = countTokens(prevSkills);

    const { spikes: skillsSpike7d } = detectSpikeDrop(
      currSkillRoll,
      prevSkillRoll,
      { spikeThreshold: 1.5, dropThreshold: 0.5, minBase: 1 },
    );

    return {
      spikeIndustries7d,
      dropIndustries7d,
      skillsSpike7d,
    };
  }
}

/** ====== helpers (pure TS, no libs) ====== */
// type RollupKey = 'industry' | 'domain' | 'major' | 'typeJob' | 'locationKey';
//
// function rollupCount(
//   arr: CandidatePost[],
//   keyFn: (x: CandidatePost) => string | null | undefined,
//   outKey: RollupKey,
// ) {
//   const map = new Map<string, number>();
//
//   for (const x of arr) {
//     const k = keyFn(x)?.trim();
//     if (!k) continue;
//     map.set(k, (map.get(k) ?? 0) + 1);
//   }
//
//   return [...map.entries()]
//     .sort((a, b) => b[1] - a[1])
//     .slice(0, 12)
//     .map(([k, jobsOpen]) => ({
//       [outKey]: k,
//       jobsOpen,
//       growth7d: 0,
//       growth30d: 0,
//     })) as Array<
//     { jobsOpen: number; growth7d: number; growth30d: number } & Record<
//       RollupKey,
//       string
//     >
//   >;
// }
//
// function isRecord(x: unknown): x is Record<string, unknown> {
//   return typeof x === 'object' && x !== null;
// }
// function isStringArray(x: unknown): x is string[] {
//   return Array.isArray(x) && x.every((v) => typeof v === 'string');
// }
// function isNumber(x: unknown): x is number {
//   return typeof x === 'number' && Number.isFinite(x);
// }
//
// type LocationJson = {
//   city?: unknown;
//   province?: unknown;
//   country?: unknown;
// };
//
// function normalizeLocationKey(loc: unknown): string | null {
//   if (!loc) return null;
//   if (typeof loc === 'string') return loc.trim() || null;
//
//   if (isRecord(loc)) {
//     const lj = loc as LocationJson;
//     for (const c of [lj.city, lj.province, lj.country]) {
//       if (typeof c === 'string' && c.trim()) return c.trim();
//     }
//   }
//   return null;
// }
//
// function extractSkills(posts: CandidatePost[]): string[] {
//   const out: string[] = [];
//
//   for (const p of posts) {
//     const skills = p.jobDescription?.job?.skills;
//     if (!skills) continue;
//
//     if (isStringArray(skills)) {
//       for (const s of skills) {
//         const t = s.trim();
//         if (t) out.push(t);
//       }
//       continue;
//     }
//
//     if (typeof skills === 'string') {
//       out.push(
//         ...skills
//           .split(',')
//           .map((x) => x.trim())
//           .filter(Boolean),
//       );
//       continue;
//     }
//
//     if (isRecord(skills)) {
//       for (const v of Object.values(skills)) {
//         if (isStringArray(v)) {
//           for (const s of v) {
//             const t = s.trim();
//             if (t) out.push(t);
//           }
//         }
//       }
//     }
//   }
//
//   return out;
// }
//
// function topKWithGrowth(tokens: string[], _start7d: Date) {
//   const map = new Map<string, number>();
//   for (const t of tokens) map.set(t, (map.get(t) ?? 0) + 1);
//
//   return [...map.entries()]
//     .sort((a, b) => b[1] - a[1])
//     .slice(0, 15)
//     .map(([skill, jobsMentioned]) => ({
//       skill,
//       jobsMentioned,
//       growth7d: 0,
//     }));
// }
//
// function makeSalaryBands(vals: number[]) {
//   const bands = [
//     { band: '<10m', min: 0, max: 10_000_000 },
//     { band: '10–20m', min: 10_000_000, max: 20_000_000 },
//     { band: '20–40m', min: 20_000_000, max: 40_000_000 },
//     { band: '40m+', min: 40_000_000, max: Infinity },
//   ];
//
//   const out = bands.map((b) => ({ band: b.band, jobsCount: 0 }));
//
//   for (const v of vals) {
//     const i = bands.findIndex((b) => v >= b.min && v < b.max);
//     if (i >= 0) out[i].jobsCount++;
//   }
//   return out;
// }
//
// function medianBy(
//   posts: CandidatePost[],
//   keyFn: (p: CandidatePost) => string | null | undefined,
//   outKey: 'industry' | 'domain',
// ) {
//   const map = new Map<string, number[]>();
//
//   for (const p of posts) {
//     const k = keyFn(p)?.trim();
//     if (!k) continue;
//
//     const j = p.jobDescription?.job;
//     const sal = j?.salaryFrom ?? j?.salaryTo;
//     if (!isNumber(sal)) continue;
//
//     const arr = map.get(k) ?? [];
//     arr.push(sal);
//     map.set(k, arr);
//   }
//
//   const res: Array<{ key: string; medianSalary: number }> = [];
//   for (const [k, arr] of map.entries()) {
//     arr.sort((a, b) => a - b);
//     const mid = Math.floor(arr.length / 2);
//     const median = arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
//     res.push({ key: k, medianSalary: median });
//   }
//
//   return res
//     .sort((a, b) => b.medianSalary - a.medianSalary)
//     .slice(0, 10)
//     .map((x) => ({
//       [outKey]: x.key,
//       medianSalary: x.medianSalary,
//       currency: 'VND' as const,
//     })) as Array<
//     Record<'industry' | 'domain', string> & {
//       medianSalary: number;
//       currency: 'VND';
//     }
//   >;
// }

type JsonValue = Prisma.JsonValue;
type CompanyPartnerRow = { isFeatured: boolean | null };

// thay cho CandidatePost type thủ công hiện tại:
type CandidatePost = Prisma.JobPostGetPayload<{
  select: {
    id: true;
    postedDate: true;
    validUntil: true;
    company: {
      select: {
        id: true;
        name: true;
        industryCompany: true;
        location: true;
        logoCompany: true;
        CompanyPartner: { select: { isFeatured: true } };
      };
    };
    jobDescription: {
      select: {
        job: {
          select: {
            typeJob: true;
            domain: true;
            major: true;
            skills: true;
            salaryFrom: true;
            salaryTo: true;
            currency: true;
            summaryJob: true;
            nameJob: true; // dùng nameJob thay vì title (xem mục 2)
          };
        };
      };
    };
  };
}>;

type HotJobRaw = {
  jobPostId: number;
  hotness24h: number;
  deltaVsYesterday: number;
};

type HotCompanyRaw = {
  companyId: number;
  hotness24h: number;
  deltaVsYesterday: number;
};

type TokenCountMap = Map<string, number>;

type HotCompanyInfo = Prisma.CompanyGetPayload<{
  select: {
    id: true;
    name: true;
    logoCompany: true;
    industryCompany: true;
    location: true;
    CompanyPartner: { select: { isFeatured: true } };
  };
}>;

/** Row cho groupBy count */
type GroupByCompanyCountRow = { companyId: number; _count: { _all: number } };

/** Row tối giản để extract skills */
type SkillsPostRow = Prisma.JobPostGetPayload<{
  select: {
    jobDescription: {
      select: { job: { select: { skills: true } } };
    };
  };
}>;

type RollupKey = 'industry' | 'domain' | 'major' | 'typeJob' | 'locationKey';

function rollupCount<T>(
  arr: T[],
  keyFn: (x: T) => string | null | undefined,
  outKey: RollupKey,
) {
  const map = new Map<string, number>();
  for (const x of arr) {
    const raw = keyFn(x);
    const k = typeof raw === 'string' ? raw.trim() : '';
    if (!k) continue;
    map.set(k, (map.get(k) ?? 0) + 1);
  }

  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([k, jobsOpen]) => ({
      [outKey]: k,
      jobsOpen,
      growth7d: 0,
      growth30d: 0,
    })) as Array<
    { jobsOpen: number; growth7d: number; growth30d: number } & Record<
      RollupKey,
      string
    >
  >;
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null;
}

function toTrimmedString(x: unknown): string | null {
  return typeof x === 'string' ? x.trim() || null : null;
}

const safeTrim = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t.length ? t : null;
};

const isCompanyFeatured = (partners?: CompanyPartnerRow[] | null): boolean =>
  !!partners?.some((p) => p.isFeatured);

function normalizeLocationKey(loc: unknown): string | null {
  if (!loc) return null;

  if (typeof loc === 'string') return safeTrim(loc);

  if (typeof loc === 'object') {
    const anyLoc = loc as {
      city?: unknown;
      province?: unknown;
      country?: unknown;
    };
    return (
      safeTrim(anyLoc.city) ||
      safeTrim(anyLoc.province) ||
      safeTrim(anyLoc.country) ||
      null
    );
  }

  return null;
}

/** logoCompany là JsonValue -> rút URL string nếu có */
function pickLogoUrl(logoCompany: JsonValue | null): string | null {
  if (!logoCompany) return null;

  if (Array.isArray(logoCompany)) {
    const first = logoCompany.find((x) => typeof x === 'string');
    return typeof first === 'string' ? first : null;
  }

  if (isRecord(logoCompany)) {
    const url = logoCompany['url'];
    return typeof url === 'string' ? url : null;
  }

  return null;
}

function extractSkills(posts: CandidatePost[]): string[] {
  const out: string[] = [];

  for (const p of posts) {
    const skills = p.jobDescription?.job?.skills;
    if (!skills) continue;

    if (Array.isArray(skills)) {
      for (const s of skills) if (typeof s === 'string') out.push(s.trim());
      continue;
    }

    if (typeof skills === 'string') {
      out.push(
        ...skills
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      );
      continue;
    }

    if (typeof skills === 'object') {
      for (const v of Object.values(skills as Record<string, unknown>)) {
        if (Array.isArray(v)) {
          for (const s of v) if (typeof s === 'string') out.push(s.trim());
        }
      }
    }
  }

  return out;
}

function topKWithGrowth(tokens: string[], _start7d: Date) {
  // tokens: list tất cả skills xuất hiện trong 7 ngày gần nhất.
  // _start7d: chưa dùng tới, nhưng giữ lại để sau này nếu muốn so
  // 7d vs 7d trước đó thì chỉ cần sửa logic ở đây.

  const freq = new Map<string, number>();

  for (const raw of tokens) {
    const t = raw.trim();
    if (!t) continue;
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }

  const entries = [...freq.entries()];
  if (entries.length === 0) return [];

  // Tính median làm baseline
  const counts = entries.map(([, c]) => c).sort((a, b) => a - b);
  const mid = Math.floor(counts.length / 2);
  const median =
    counts.length % 2 === 0 ? (counts[mid - 1] + counts[mid]) / 2 : counts[mid];

  const baseline = median || 1; // tránh chia cho 0

  return entries
    .sort((a, b) => b[1] - a[1]) // sort theo jobsMentioned desc
    .slice(0, 15)
    .map(([skill, jobsMentioned]) => {
      const growthRaw = jobsMentioned / baseline - 1;
      // Làm mượt: round 2 decimal
      const growth7d = Math.round(growthRaw * 100) / 100;

      return {
        skill,
        jobsMentioned,
        growth7d,
      };
    });
}

function majorityCurrency(posts: CandidatePost[]): string | null {
  const counts = new Map<string, number>();

  for (const p of posts) {
    const cur = p.jobDescription?.job?.currency;
    if (typeof cur !== 'string') continue;
    const c = cur.trim();
    if (!c) continue;
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }

  let best: string | null = null;
  let bestCount = 0;
  for (const [cur, n] of counts.entries()) {
    if (n > bestCount) {
      best = cur;
      bestCount = n;
    }
  }
  return best;
}

function makeSalaryBands(vals: number[], currency: string) {
  // nếu là USD thì dùng ngưỡng USD khác
  const bands =
    currency === 'USD'
      ? [
          { band: '<1k', min: 0, max: 1000 },
          { band: '1–2k', min: 1000, max: 2000 },
          { band: '2–4k', min: 2000, max: 4000 },
          { band: '4k+', min: 4000, max: Infinity },
        ]
      : [
          { band: '<10m', min: 0, max: 10_000_000 },
          { band: '10–20m', min: 10_000_000, max: 20_000_000 },
          { band: '20–40m', min: 20_000_000, max: 40_000_000 },
          { band: '40m+', min: 40_000_000, max: Infinity },
        ];

  const out = bands.map((b) => ({ band: b.band, jobsCount: 0 }));
  for (const v of vals) {
    const i = bands.findIndex((b) => v >= b.min && v < b.max);
    if (i >= 0) out[i].jobsCount++;
  }
  return out;
}

function medianBy(
  posts: CandidatePost[],
  keyFn: (p: CandidatePost) => string | null | undefined,
) {
  // groupKey -> currency -> salaries[]
  const map = new Map<string, Map<string, number[]>>();

  for (const p of posts) {
    const rawKey = keyFn(p);
    const k = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!k) continue;

    const j = p.jobDescription?.job;
    const sal = j?.salaryFrom ?? j?.salaryTo;
    const cur = typeof j?.currency === 'string' ? j.currency.trim() : null;

    if (typeof sal !== 'number' || !cur) continue;

    let curMap = map.get(k);
    if (!curMap) {
      curMap = new Map<string, number[]>();
      map.set(k, curMap);
    }

    const arr = curMap.get(cur) ?? [];
    arr.push(sal);
    curMap.set(cur, arr);
  }

  const res: Array<{
    industry?: string;
    domain?: string;
    medianSalary: number;
    currency: string;
  }> = [];

  for (const [k, curMap] of map.entries()) {
    // chọn currency nhiều job nhất trong group
    let bestCur: string | null = null;
    let bestCount = -1;

    for (const [cur, arr] of curMap.entries()) {
      if (arr.length > bestCount) {
        bestCount = arr.length;
        bestCur = cur;
      }
    }
    if (!bestCur) continue;

    const arr = curMap.get(bestCur)!;
    arr.sort((a, b) => a - b);
    const mid = Math.floor(arr.length / 2);
    const median = arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;

    res.push({
      industry: k,
      domain: k,
      medianSalary: median,
      currency: bestCur,
    });
  }

  return res.sort((a, b) => b.medianSalary - a.medianSalary).slice(0, 10);
}

// ===== helpers for anomalies =====

function rollupByLabel(
  rows: GroupByCompanyCountRow[],
  labelByCompanyId: Map<number, string | null>,
): TokenCountMap {
  const map: TokenCountMap = new Map();
  for (const r of rows) {
    const label = labelByCompanyId.get(r.companyId);
    if (!label) continue;
    map.set(label, (map.get(label) ?? 0) + r._count._all);
  }
  return map;
}

function countTokens(tokens: string[]): TokenCountMap {
  const map: TokenCountMap = new Map();
  for (const t of tokens) map.set(t, (map.get(t) ?? 0) + 1);
  return map;
}

function detectSpikeDrop(
  curr: TokenCountMap,
  prev: TokenCountMap,
  opts?: { spikeThreshold?: number; dropThreshold?: number; minBase?: number },
) {
  const spikeThreshold = opts?.spikeThreshold ?? 2;
  const dropThreshold = opts?.dropThreshold ?? 0.5;
  const minBase = opts?.minBase ?? 2;

  const spikes: string[] = [];
  const drops: string[] = [];

  const keys = new Set([...curr.keys(), ...prev.keys()]);
  for (const k of keys) {
    const c = curr.get(k) ?? 0;
    const p = prev.get(k) ?? 0;

    if (p >= minBase) {
      const ratio = c / p;
      if (ratio >= spikeThreshold) spikes.push(k);
      if (ratio <= dropThreshold) drops.push(k);
    } else if (p === 0 && c >= minBase) {
      spikes.push(k); // new spike from zero base
    }
  }

  return { spikes, drops };
}
