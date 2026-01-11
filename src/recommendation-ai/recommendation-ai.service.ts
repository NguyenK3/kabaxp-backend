// import {
//   Inject,
//   Injectable,
//   InternalServerErrorException,
//   Logger,
// } from '@nestjs/common';
// import type { Cache } from 'cache-manager';
// import { CACHE_MANAGER } from '@nestjs/cache-manager';
//
// import { OpenRouterClient } from '../common-ai/openrouter.client';
// // import {
// //   ChatMessage,
// //   HuggingFaceClient,
// // } from '../common-ai/huggingface.client';
// import { PrismaService } from '../../prisma/prisma.service';
// import {
//   AiJobRecommendationOutput,
//   MarketDailySnapshot,
// } from './schema/recommendation-ai.schema';
// import {
//   aiJobRecommendationOutputSchema,
//   aiMarketDailyOutputSchema,
//   aiTopCompaniesOutputSchema,
//   marketDailySnapshotSchema,
// } from '../shared/zod';
// import { z } from 'zod';
// import { Prisma } from '../../generated/prisma/client';
// import { EmbeddingsClient } from '../common-ai/embeddings.client';
//
// type FeedbackRow = {
//   userFeedback: string | null;
//   recommendation: {
//     jobPostId: number | null;
//     jobPost: {
//       id: number;
//       company: {
//         name: string | null;
//         industryCompany: string | null;
//         typeCompany: string | null;
//         sizeCompany: number | null;
//       };
//       jobDescription: {
//         job: {
//           nameJob: string | null;
//           summaryJob: string | null;
//           typeJob: string | null;
//           domain: string | null;
//           major: string | null;
//           skills: unknown;
//         } | null;
//       } | null;
//     } | null;
//   } | null;
// };
//
// type AiTopCompaniesOutput = z.infer<typeof aiTopCompaniesOutputSchema>;
//
// type CompanySignals = {
//   views: number;
//   saves: number;
//   applies: number;
//   openJobs: number;
//   avgRating: number | null;
//   reviewCount: number;
//   featuredPartner: boolean;
//   completenessScore: number;
// };
//
// // Company prisma object + signals an toàn
// type CompanyWithSignals = {
//   id: number;
//   name: string | null;
//   industryCompany: string | null;
//   typeCompany: string | null;
//   sizeCompany: number | null;
//   summaryCompany: string | null;
//   overviewCompany: string | null;
//   descriptionCompany: string | null;
//   foundedYear: number | null;
//   location: unknown;
//   link: string | null;
//   emailCompany: string | null;
//   // bạn vẫn có thể có thêm field khác từ Prisma, type này chỉ yêu cầu tối thiểu
//   signals: CompanySignals;
// } & Record<string, unknown>;
//
// type FeedbackSummary = {
//   likes: FeedbackRow[];
//   dislikes: FeedbackRow[];
//   recentSignals: FeedbackRow[];
// };
//
// type BestJobGlobalCandidate = Prisma.JobPostGetPayload<{
//   select: {
//     id: true;
//     postedDate: true;
//     validUntil: true;
//     company: {
//       select: {
//         id: true;
//         name: true;
//         typeCompany: true;
//         industryCompany: true;
//         sizeCompany: true;
//         location: true; // Json?
//         summaryCompany: true;
//         logoCompany: true; // Json?
//       };
//     };
//     jobDescription: {
//       select: {
//         job: {
//           select: {
//             nameJob: true;
//             typeJob: true;
//             domain: true;
//             major: true;
//             skills: true; // Json?
//             experienceYearsMin: true;
//             experienceYearsMax: true;
//             salaryFrom: true;
//             salaryTo: true;
//             currency: true;
//             summaryJob: true;
//             numberOfHires: true;
//           };
//         };
//       };
//     };
//   };
// }>;
//
// type BestJobGlobalCandidateWithEmbedding = BestJobGlobalCandidate & {
//   embeddingScore: number;
// };
//
// type CompactJobForLLM = {
//   id: number;
//   postedDate: Date;
//   validUntil: Date | null;
//   embeddingScore: number;
//
//   company: {
//     id: number | null;
//     name: string;
//     industryCompany: string;
//     typeCompany: string;
//     sizeCompany: number | null;
//     location: string;
//   };
//
//   job: {
//     nameJob: string;
//     typeJob: string;
//     domain: string;
//     major: string;
//     summaryJob: string;
//     skills: string;
//     experienceYearsMin: number | null;
//     experienceYearsMax: number | null;
//     salaryFrom: number | null;
//     salaryTo: number | null;
//     currency: string;
//     numberOfHires: number | null;
//   };
// };
//
// @Injectable()
// export class RecommendationAIService {
//   private readonly logger = new Logger(RecommendationAIService.name);
//
//   // Chống cache stampede trong 1 instance
//   private readonly inFlightBestJobsGlobal = new Map<
//     string,
//     Promise<unknown[]>
//   >();
//
//   private readonly inFlightTopCompaniesFeatured = new Map<
//     string,
//     Promise<unknown[]>
//   >();
//
//   private readonly inFlightTopCompaniesReputable = new Map<
//     string,
//     Promise<unknown[]>
//   >();
//
//   private readonly inFlightMarketDaily = new Map<string, Promise<unknown>>();
//
//   private readonly inFlightRecommendJobsForUser = new Map<
//     string,
//     Promise<unknown[]>
//   >();
//   constructor(
//     private readonly prisma: PrismaService,
//     private readonly openrouter: OpenRouterClient,
//     private readonly embeddings: EmbeddingsClient,
//     // private readonly huggingFaceClient: HuggingFaceClient,
//     @Inject(CACHE_MANAGER) private readonly cache: Cache,
//   ) {}
//
//   // ============================================================
//   // Helpers — JSON robustness + score normalization + cache key
//   // ============================================================
//
//   private key(parts: Array<string | number>) {
//     return parts.join(':');
//   }
//
//   private async cacheGet<T>(key: string): Promise<T | null> {
//     const v = await this.cache.get<unknown>(key);
//     return (v as T) ?? null;
//   }
//
//   private async cacheSet<T>(key: string, val: T, ttlMs: number) {
//     await this.cache.set(key, val, ttlMs);
//   }
//
//   /** Normalize score về [0,1]. AI có thể trả 0-10 hoặc 0-100 */
//   private normalizeScore(x: unknown): number {
//     let n = typeof x === 'number' ? x : Number(x);
//
//     if (!Number.isFinite(n) || n < 0) return 0;
//
//     if (n > 1 && n <= 100) n = n / 100; // percent
//     if (n > 1 && n <= 10) n = n / 10; // 0-10 scale
//
//     if (n > 1) n = 1;
//     return n;
//   }
//
//   private isRecord(x: unknown): x is Record<string, unknown> {
//     return typeof x === 'object' && x !== null;
//   }
//
//   private normalizeRecommendationsScores(
//     input: unknown,
//     scoreKey: string = 'score',
//   ): unknown {
//     if (!this.isRecord(input)) return input;
//
//     const recsUnknown = input['recommendations'];
//     if (!Array.isArray(recsUnknown)) return input;
//
//     const recs = recsUnknown as unknown[];
//
//     const normalized: unknown[] = recs.map((r) => {
//       if (!this.isRecord(r)) return r;
//
//       const rawScore = r[scoreKey];
//       const next: Record<string, unknown> = {
//         ...r,
//         [scoreKey]: this.normalizeScore(rawScore),
//       };
//       return next;
//     });
//
//     return {
//       ...input,
//       recommendations: normalized,
//     };
//   }
//
//   /** Lấy JSON block đầu tiên trong response */
//   private extractFirstJsonObject(raw: string): string {
//     const s = raw.replace(/```json|```/g, '').trim();
//
//     const firstBrace = s.indexOf('{');
//     const firstBracket = s.indexOf('[');
//     const start =
//       firstBrace === -1
//         ? firstBracket
//         : firstBracket === -1
//           ? firstBrace
//           : Math.min(firstBrace, firstBracket);
//
//     if (start === -1) return s;
//
//     const endBrace = s.lastIndexOf('}');
//     const endBracket = s.lastIndexOf(']');
//     const end = Math.max(endBrace, endBracket);
//
//     if (end === -1 || end <= start) return s.slice(start);
//     return s.slice(start, end + 1);
//   }
//
//   /** Repair các lỗi JSON phổ biến */
//   private repairCommonJsonIssues(raw: string): string {
//     let s = raw.trim();
//
//     // remove trailing commas
//     s = s.replace(/,\s*([}\]])/g, '$1');
//
//     // add missing } / ]
//     const openCurly = (s.match(/{/g) ?? []).length;
//     const closeCurly = (s.match(/}/g) ?? []).length;
//     if (closeCurly < openCurly) s += '}'.repeat(openCurly - closeCurly);
//
//     const openSquare = (s.match(/\[/g) ?? []).length;
//     const closeSquare = (s.match(/]/g) ?? []).length;
//     if (closeSquare < openSquare) s += ']'.repeat(openSquare - closeSquare);
//
//     return s;
//   }
//
//   private salvagePartialJobsJson(raw: string): unknown {
//     // Bước 1: lấy block JSON chính & repair ngoặc
//     const extracted = this.extractFirstJsonObject(raw);
//     const repaired = this.repairCommonJsonIssues(extracted);
//
//     // Bước 2: match tất cả object có "jobPostId"
//     const jobObjRegex = /\{[^{}]*"jobPostId"[^{}]*\}/gs;
//     const matches = repaired.match(jobObjRegex);
//
//     if (!matches || matches.length === 0) {
//       // Không cứu được gì, quăng lỗi gốc như cũ
//       throw new InternalServerErrorException(
//         `AI returned invalid JSON (jobs) and salvage failed. Head: ${raw.slice(
//           0,
//           500,
//         )}`,
//       );
//     }
//
//     // Bước 3: ghép lại thành array JSON chuẩn
//     const arrText = `[${matches.join(',')}]`;
//
//     let arr: unknown;
//     try {
//       arr = JSON.parse(arrText) as unknown;
//     } catch {
//       throw new InternalServerErrorException(
//         `AI returned invalid JSON (jobs) and salvage parse failed. Head: ${raw.slice(
//           0,
//           500,
//         )}`,
//       );
//     }
//
//     // { recommendations: [...] } đúng schema expected phía sau
//     return { recommendations: arr };
//   }
//
//   /** Parse AI output (Jobs) */
//   private parseAiOutput(raw: string): AiJobRecommendationOutput {
//     let parsedJson: unknown;
//
//     const extracted = this.extractFirstJsonObject(raw);
//     const repaired = this.repairCommonJsonIssues(extracted);
//
//     try {
//       // Thử parse như cũ
//       parsedJson = JSON.parse(repaired) as unknown;
//     } catch {
//       // Nếu fail thì dùng salvage để cắt bỏ phần bị cụt ở cuối
//       parsedJson = this.salvagePartialJobsJson(raw);
//     }
//
//     // Nếu LLM trả về array thuần thì wrap lại
//     if (Array.isArray(parsedJson)) {
//       parsedJson = { recommendations: parsedJson };
//     } else if (this.isRecord(parsedJson)) {
//       const obj = parsedJson;
//       const altKeys = [
//         'results',
//         'items',
//         'data',
//         'recommendation',
//         'recs',
//       ] as const;
//
//       for (const k of altKeys) {
//         const v = obj[k];
//         if (Array.isArray(v)) {
//           parsedJson = { recommendations: v };
//           break;
//         }
//       }
//     }
//
//     // Chuẩn hóa score -> [0,1]
//     parsedJson = this.normalizeRecommendationsScores(parsedJson);
//
//     // Zod validate như cũ
//     return aiJobRecommendationOutputSchema.parse(parsedJson);
//   }
//
//   private salvagePartialCompaniesJson(raw: string): unknown {
//     // B1: lấy block có ngoặc + sửa ngoặc đơn giản
//     const extracted = this.extractFirstJsonObject(raw);
//     const repaired = this.repairCommonJsonIssues(extracted);
//
//     const companyObjRegex = /\{[^{}]*"companyId"[^{}]*\}/gs;
//
//     // matches bây giờ là string[] | null
//     let matches: string[] | null = repaired.match(companyObjRegex);
//
//     // Trường hợp LLaMA dùng single quote: {'companyId': 1, 'score': 0.9}
//     if (!matches || matches.length === 0) {
//       const singleQuoteRegex = /\{[^{}]*'companyId'[^{}]*\}/gs;
//       const sMatches = repaired.match(singleQuoteRegex);
//       if (sMatches && sMatches.length > 0) {
//         // chuyển ' thành " cho cả block
//         matches = sMatches.map((m) => m.replace(/'/g, '"'));
//       }
//     }
//
//     if (!matches || matches.length === 0) {
//       throw new InternalServerErrorException(
//         `AI returned invalid JSON (companies) and salvage failed. Head: ${raw.slice(0, 500)}`,
//       );
//     }
//
//     const arrText = `[${matches.join(',')}]`;
//
//     let arr: unknown;
//     try {
//       arr = JSON.parse(arrText);
//     } catch {
//       throw new InternalServerErrorException(
//         `AI returned invalid JSON (companies) and salvage parse failed. Head: ${raw.slice(0, 500)}`,
//       );
//     }
//
//     return { recommendations: arr };
//   }
//
//   /** Parse AI output (Companies) */
//   private parseAiCompaniesOutput(raw: string): AiTopCompaniesOutput {
//     let parsed: unknown;
//
//     const extracted = this.extractFirstJsonObject(raw);
//     const repaired = this.repairCommonJsonIssues(extracted);
//
//     try {
//       parsed = JSON.parse(repaired) as unknown;
//     } catch {
//       // NEW: thử cứu JSON từ các object chứa companyId
//       parsed = this.salvagePartialCompaniesJson(raw);
//     }
//
//     if (Array.isArray(parsed)) parsed = { recommendations: parsed };
//
//     if (this.isRecord(parsed)) {
//       const obj = parsed;
//       const altKeys = ['results', 'items', 'data', 'recs'] as const;
//       for (const k of altKeys) {
//         if (Array.isArray(obj[k])) {
//           parsed = { recommendations: obj[k] };
//           break;
//         }
//       }
//     }
//
//     parsed = this.normalizeRecommendationsScores(parsed);
//     return aiTopCompaniesOutputSchema.parse(parsed);
//   }
//
//   /** Dedupe ids but keep order */
//   private uniqInOrder<T>(arr: T[]): T[] {
//     const seen = new Set<T>();
//     const out: T[] = [];
//     for (const x of arr) {
//       if (!seen.has(x)) {
//         seen.add(x);
//         out.push(x);
//       }
//     }
//     return out;
//   }
//
//   /** Hydrate jobPost data for FE */
//   private async hydrateRecommendations(
//     recs: AiJobRecommendationOutput['recommendations'],
//     selectLocationAndSkills = false,
//   ) {
//     const topIds = this.uniqInOrder(recs.map((r) => r.jobPostId));
//
//     const topPosts = await this.prisma.jobPost.findMany({
//       where: { id: { in: topIds } },
//       select: {
//         id: true,
//         postedDate: true,
//         company: {
//           select: {
//             id: true,
//             name: true,
//             logoCompany: true,
//             ...(selectLocationAndSkills ? { location: true } : {}),
//           },
//         },
//         jobDescription: {
//           select: {
//             job: {
//               select: {
//                 nameJob: true,
//                 summaryJob: true,
//                 salaryFrom: true,
//                 salaryTo: true,
//                 currency: true,
//                 ...(selectLocationAndSkills
//                   ? { typeJob: true, skills: true }
//                   : {}),
//               },
//             },
//           },
//         },
//       },
//     });
//
//     const postMap = new Map(topPosts.map((p) => [p.id, p]));
//
//     return topIds.map((id) => {
//       const r = recs.find((x) => x.jobPostId === id)!;
//       return { ...r, jobPost: postMap.get(id) ?? null };
//     });
//   }
//
//   /** Hydrate full company records */
//   private async hydrateCompanies(
//     recs: AiTopCompaniesOutput['recommendations'],
//   ) {
//     const topIds = this.uniqInOrder(recs.map((r) => r.companyId));
//
//     const companies = await this.prisma.company.findMany({
//       where: { id: { in: topIds } },
//       include: {
//         CompanyReview: true,
//         EmployeeCompany: true,
//         CompanyPartner: true,
//         JobPost: true,
//       },
//     });
//
//     const map = new Map(companies.map((c) => [c.id, c]));
//
//     return topIds.map((id) => {
//       const r = recs.find((x) => x.companyId === id)!;
//       return { ...r, company: map.get(id) ?? null };
//     });
//   }
//
//   /**
//    * Load companies + compute signals (heavy)
//    * -> cache snapshot 2 phút để giảm DB
//    */
//   private async loadCompaniesWithSignalsCached(candidateLimit: number) {
//     const safeCandidateLimit = Math.min(candidateLimit, 80);
//     const cacheKey = this.key(['signals', 'companies', safeCandidateLimit]);
//
//     const cached = await this.cacheGet<CompanyWithSignals[]>(cacheKey);
//     if (cached) return cached;
//
//     const val = await this.loadCompaniesWithSignals(safeCandidateLimit);
//
//     await this.cacheSet(cacheKey, val, 2 * 60 * 1000);
//     return val;
//   }
//
//   /**
//    * Load companies + compute signals
//    * FIX: roll-up views/saves/applies qua jobPostId
//    */
//   private async loadCompaniesWithSignals(
//     candidateLimit: number,
//   ): Promise<CompanyWithSignals[]> {
//     const now = new Date();
//
//     const companies = await this.prisma.company.findMany({
//       where: { deletedDate: null },
//       orderBy: { addedDate: 'desc' },
//       take: candidateLimit,
//       include: {
//         CompanyReview: {
//           where: { deletedDate: null, status: 'APPROVED' },
//           select: { rating: true },
//         },
//         JobPost: {
//           where: { status: 'OPEN', validUntil: { gt: now } },
//           select: { id: true, postedDate: true, companyId: true },
//         },
//         CompanyPartner: { select: { isFeatured: true } },
//       },
//     });
//
//     const companyIds = companies.map((c) => c.id);
//
//     const jobPosts = await this.prisma.jobPost.findMany({
//       where: {
//         companyId: { in: companyIds },
//         status: 'OPEN',
//         validUntil: { gt: now },
//       },
//       select: { id: true, companyId: true },
//     });
//
//     const jobPostIds = jobPosts.map((j) => j.id);
//
//     const [viewsAgg, savesAgg, appliesAgg] = await Promise.all([
//       this.prisma.jobPostView.groupBy({
//         by: ['jobPostId'],
//         where: { jobPostId: { in: jobPostIds } },
//         _count: { _all: true },
//       }),
//       this.prisma.jobPostSave.groupBy({
//         by: ['jobPostId'],
//         where: { jobPostId: { in: jobPostIds } },
//         _count: { _all: true },
//       }),
//       this.prisma.resumePersonal.groupBy({
//         by: ['jobPostId'],
//         where: { jobPostId: { in: jobPostIds }, deletedDate: null },
//         _count: { _all: true },
//       }),
//     ]);
//
//     const viewByPost = new Map(
//       viewsAgg.map((x) => [x.jobPostId, x._count?._all ?? 0]),
//     );
//     const saveByPost = new Map(
//       savesAgg.map((x) => [x.jobPostId, x._count?._all ?? 0]),
//     );
//     const applyByPost = new Map(
//       appliesAgg.map((x) => [x.jobPostId, x._count?._all ?? 0]),
//     );
//
//     const viewMap = new Map<number, number>();
//     const saveMap = new Map<number, number>();
//     const applyMap = new Map<number, number>();
//
//     for (const jp of jobPosts) {
//       const v = viewByPost.get(jp.id) ?? 0;
//       const s = saveByPost.get(jp.id) ?? 0;
//       const a = applyByPost.get(jp.id) ?? 0;
//
//       viewMap.set(jp.companyId, (viewMap.get(jp.companyId) ?? 0) + v);
//       saveMap.set(jp.companyId, (saveMap.get(jp.companyId) ?? 0) + s);
//       applyMap.set(jp.companyId, (applyMap.get(jp.companyId) ?? 0) + a);
//     }
//
//     return companies.map((c) => {
//       const ratings = c.CompanyReview.map((r) => r.rating).filter(
//         (x): x is number => x != null,
//       );
//       const avgRating = ratings.length
//         ? ratings.reduce((a, b) => a + b, 0) / ratings.length
//         : null;
//
//       const openJobs = c.JobPost.length;
//       const featuredPartner = c.CompanyPartner.some((p) => p.isFeatured);
//
//       const importantFields: Array<unknown> = [
//         c.name,
//         c.logoCompany,
//         c.bannerCompany,
//         c.summaryCompany,
//         c.overviewCompany,
//         c.descriptionCompany,
//         c.industryCompany,
//         c.typeCompany,
//         c.sizeCompany,
//         c.foundedYear,
//         c.location,
//         c.link,
//         c.emailCompany,
//       ];
//
//       const filledCount = importantFields.filter((v) => {
//         if (v == null) return false;
//         if (typeof v === 'string') return v.trim().length > 0;
//         return true;
//       }).length;
//
//       const completenessScore = filledCount / importantFields.length;
//
//       return {
//         ...c,
//         signals: {
//           views: viewMap.get(c.id) ?? 0,
//           saves: saveMap.get(c.id) ?? 0,
//           applies: applyMap.get(c.id) ?? 0,
//           openJobs,
//           avgRating,
//           reviewCount: ratings.length,
//           featuredPartner,
//           completenessScore,
//         },
//       } satisfies CompanyWithSignals;
//     });
//   }
//   // NEW: build text cho 1 job
//   private buildJobText(p: {
//     company: {
//       name: string | null;
//       industryCompany: string | null;
//       location: unknown;
//     };
//     jobDescription: {
//       job: {
//         nameJob: string | null;
//         summaryJob: string | null;
//         typeJob: string | null;
//         domain: string | null;
//         major: string | null;
//         skills: unknown;
//         experienceYearsMin: number | null;
//         experienceYearsMax: number | null;
//       } | null;
//     } | null;
//   }): string {
//     const j = p.jobDescription?.job;
//     const c = p.company;
//
//     const skillsText = (() => {
//       const s = j?.skills;
//       if (!s) return '';
//
//       // skills là array string
//       if (Array.isArray(s)) {
//         return s
//           .filter((skill): skill is string => typeof skill === 'string')
//           .join(', ');
//       }
//
//       // skills là string
//       if (typeof s === 'string') return s;
//
//       // skills là object Json bất kỳ
//       if (this.isRecord(s)) {
//         const collected = Object.values(s).flatMap((value) =>
//           Array.isArray(value)
//             ? value.filter((item): item is string => typeof item === 'string')
//             : [],
//         );
//
//         if (!collected.length) return '';
//         return collected.join(', ');
//       }
//
//       return '';
//     })();
//
//     const parts = [
//       j?.nameJob,
//       j?.summaryJob,
//       `Type: ${j?.typeJob}`,
//       `Domain: ${j?.domain}`,
//       `Major: ${j?.major}`,
//       `Skills: ${skillsText}`,
//       `Experience: ${j?.experienceYearsMin ?? ''}-${j?.experienceYearsMax ?? ''} years`,
//       `Company: ${c?.name}`,
//       `Industry: ${c?.industryCompany}`,
//       `Location: ${JSON.stringify(c?.location ?? '')}`,
//     ];
//
//     return parts.filter((x) => x && String(x).trim().length > 0).join('\n');
//   }
//
//   // NEW: build text cho user
//   private buildUserText(
//     user: {
//       displayName: string | null;
//       email: string | null;
//       summaryPersonal: string | null;
//       descriptionPersonal: string | null;
//     },
//     feedbackSummary: FeedbackSummary | null,
//   ): string {
//     const likes = feedbackSummary?.likes ?? [];
//
//     const likedJobsText = (() => {
//       if (!likes.length) return '';
//
//       return likes
//         .map((f) => {
//           const job = f.recommendation?.jobPost?.jobDescription?.job;
//           const company = f.recommendation?.jobPost?.company;
//
//           const parts = [
//             'Liked job:',
//             job?.nameJob ?? '',
//             job?.summaryJob ?? '',
//             `Domain: ${job?.domain ?? ''}`,
//             `Major: ${job?.major ?? ''}`,
//             `Company: ${company?.name ?? ''}`,
//             `Industry: ${company?.industryCompany ?? ''}`,
//           ];
//
//           return parts.filter(Boolean).join(' ');
//         })
//         .join('\n');
//     })();
//
//     const userLabel =
//       user.displayName && user.displayName.trim().length > 0
//         ? user.displayName
//         : (user.email ?? '');
//
//     const parts = [
//       userLabel ? `User: ${userLabel}` : '',
//       user.summaryPersonal,
//       user.descriptionPersonal,
//       likedJobsText,
//     ];
//
//     return parts.filter((x) => x && String(x).trim().length > 0).join('\n\n');
//   }
//
//   // NEW: cosine similarity + EmbeddingsClient
//   private cosineSimilarity(a: number[], b: number[]): number {
//     if (!a.length || !b.length || a.length !== b.length) return 0;
//
//     let dot = 0;
//     let na = 0;
//     let nb = 0;
//
//     for (let i = 0; i < a.length; i++) {
//       const va = a[i];
//       const vb = b[i];
//       dot += va * vb;
//       na += va * va;
//       nb += vb * vb;
//     }
//
//     if (na === 0 || nb === 0) return 0;
//     return dot / (Math.sqrt(na) * Math.sqrt(nb)); // [-1,1]
//   }
//
//   // ============================================================
//   // Jobs APIs (with cache)
//   // ============================================================
//
//   async recommendJobsForUser(userId: number, limit = 10) {
//     const safeLimit = Math.min(limit, 20);
//     const cacheKey = this.key([
//       'ai',
//       'recommendJobsForUser',
//       userId,
//       safeLimit,
//     ]);
//
//     const cached = await this.cacheGet<unknown[]>(cacheKey);
//     if (cached !== null) return cached;
//
//     // single-flight: chống “spam” embeddings/LLM khi nhiều request đồng thời
//     const pending = this.inFlightRecommendJobsForUser.get(cacheKey);
//     if (pending) return pending;
//
//     const work = (async (): Promise<unknown[]> => {
//       const user = await this.prisma.user.findUnique({
//         where: { id: userId },
//         select: {
//           id: true,
//           firstName: true,
//           lastName: true,
//           displayName: true,
//           email: true,
//           summaryPersonal: true,
//           descriptionPersonal: true,
//         },
//       });
//
//       if (!user) {
//         await this.cacheSet(cacheKey, [], 30 * 1000);
//         return [];
//       }
//
//       const profileText = [user.summaryPersonal, user.descriptionPersonal]
//         .filter(Boolean)
//         .join('\n');
//
//       const preferencesFromProfile = profileText
//         ? {
//             profileSummary: user.summaryPersonal ?? null,
//             profileDescription: user.descriptionPersonal ?? null,
//             rawText: profileText,
//           }
//         : null;
//
//       const feedbacks = (await this.prisma.recommendationFeedback.findMany({
//         where: { recommendation: { userId } },
//         select: {
//           userFeedback: true,
//           recommendation: {
//             select: {
//               jobPostId: true,
//               jobPost: {
//                 select: {
//                   id: true,
//                   company: {
//                     select: {
//                       name: true,
//                       industryCompany: true,
//                       typeCompany: true,
//                       sizeCompany: true,
//                     },
//                   },
//                   jobDescription: {
//                     select: {
//                       job: {
//                         select: {
//                           nameJob: true,
//                           summaryJob: true,
//                           typeJob: true,
//                           domain: true,
//                           major: true,
//                           skills: true,
//                         },
//                       },
//                     },
//                   },
//                 },
//               },
//             },
//           },
//         },
//         orderBy: { feedbackAt: 'desc' },
//         take: 50,
//       })) satisfies FeedbackRow[];
//
//       const feedbackSummary: FeedbackSummary | null = feedbacks.length
//         ? {
//             likes: feedbacks
//               .filter((f) =>
//                 (f.userFeedback ?? '').toLowerCase().includes('like'),
//               )
//               .slice(0, 10),
//             dislikes: feedbacks
//               .filter((f) =>
//                 (f.userFeedback ?? '').toLowerCase().includes('dislike'),
//               )
//               .slice(0, 10),
//             recentSignals: feedbacks.slice(0, 10),
//           }
//         : null;
//
//       const candidates = await this.prisma.jobPost.findMany({
//         where: {
//           status: 'OPEN',
//           validUntil: { gt: new Date() },
//           ResumePersonal: { none: { userId } },
//         },
//         select: {
//           id: true,
//           postedDate: true,
//           validUntil: true,
//           company: {
//             select: {
//               id: true,
//               name: true,
//               typeCompany: true,
//               industryCompany: true,
//               sizeCompany: true,
//               location: true,
//               summaryCompany: true,
//             },
//           },
//           jobDescription: {
//             select: {
//               job: {
//                 select: {
//                   nameJob: true,
//                   typeJob: true,
//                   domain: true,
//                   major: true,
//                   skills: true,
//                   experienceYearsMin: true,
//                   experienceYearsMax: true,
//                   salaryFrom: true,
//                   salaryTo: true,
//                   currency: true,
//                   summaryJob: true,
//                 },
//               },
//             },
//           },
//         },
//         orderBy: { postedDate: 'desc' },
//         take: 100,
//       });
//
//       if (candidates.length === 0) {
//         await this.cacheSet(cacheKey, [], 60 * 1000);
//         return [];
//       }
//
//       const candidateIds = candidates.map((c) => c.id);
//       const companyIds = candidates.map((c) => c.company.id);
//
//       const [viewsAgg, savesAgg, appliesAgg] = await Promise.all([
//         this.prisma.jobPostView.groupBy({
//           by: ['jobPostId'],
//           where: { jobPostId: { in: candidateIds } },
//           _count: { _all: true },
//         }),
//         this.prisma.jobPostSave.groupBy({
//           by: ['jobPostId'],
//           where: { jobPostId: { in: candidateIds } },
//           _count: { _all: true },
//         }),
//         this.prisma.resumePersonal.groupBy({
//           by: ['jobPostId'],
//           where: { jobPostId: { in: candidateIds }, deletedDate: null },
//           _count: { _all: true },
//         }),
//       ]);
//
//       const viewMap = new Map(
//         viewsAgg.map((x) => [x.jobPostId, x._count._all]),
//       );
//       const saveMap = new Map(
//         savesAgg.map((x) => [x.jobPostId, x._count._all]),
//       );
//       const applyMap = new Map(
//         appliesAgg.map((x) => [x.jobPostId, x._count._all]),
//       );
//
//       const reviewAgg = await this.prisma.companyReview.groupBy({
//         by: ['companyId'],
//         where: {
//           companyId: { in: companyIds },
//           deletedDate: null,
//           status: 'APPROVED',
//         },
//         _avg: { rating: true },
//         _count: { _all: true },
//       });
//
//       const ratingMap = new Map(
//         reviewAgg.map((x) => [
//           x.companyId,
//           { avg: x._avg.rating ?? null, count: x._count._all },
//         ]),
//       );
//
//       const candidatesWithSignals = candidates.map((c) => ({
//         ...c,
//         signals: {
//           views: viewMap.get(c.id) ?? 0,
//           saves: saveMap.get(c.id) ?? 0,
//           applies: applyMap.get(c.id) ?? 0,
//           companyAvgRating: ratingMap.get(c.company.id)?.avg ?? null,
//           companyReviewCount: ratingMap.get(c.company.id)?.count ?? 0,
//         },
//       }));
//
//       // prefilter nhẹ (heuristic) để giảm token + giảm gọi embeddings/LLM cho noise
//       const scoredCandidates = candidatesWithSignals.map((p) => {
//         const j = p.jobDescription?.job;
//         const c = p.company;
//         const sig = p.signals;
//
//         let s = 0;
//         if (p.postedDate) {
//           const days =
//             (Date.now() - new Date(p.postedDate).getTime()) / 86400000;
//           if (days <= 3) s += 2;
//           else if (days <= 7) s += 1;
//         }
//         if (j?.salaryFrom != null || j?.salaryTo != null) s += 1;
//         if (j?.skills) s += 1;
//         if (c?.summaryCompany) s += 1;
//         if ((sig.views ?? 0) + (sig.saves ?? 0) + (sig.applies ?? 0) > 0)
//           s += 1;
//
//         return { p, s };
//       });
//
//       const prefiltered = scoredCandidates
//         .sort((a, b) => b.s - a.s)
//         .slice(0, 10)
//         .map((x) => x.p);
//
//       // ========= Embeddings layer (có fallback để tránh 503/local reload) =========
//       const userText = this.buildUserText(
//         {
//           displayName: user.displayName ?? null,
//           email: user.email ?? null,
//           summaryPersonal: user.summaryPersonal ?? null,
//           descriptionPersonal: user.descriptionPersonal ?? null,
//         },
//         feedbackSummary,
//       );
//
//       const jobTexts = prefiltered.map((p) => this.buildJobText(p));
//
//       // Default fallback: embeddings fail -> vẫn chạy LLM với embeddingScore trung tính
//       let prefilteredByEmbedding = prefiltered.map((p) => ({
//         ...p,
//         embeddingScore: 0.5,
//       }));
//
//       let embeddingScoreById = new Map<number, number>(
//         prefilteredByEmbedding.map((p) => [p.id, p.embeddingScore]),
//       );
//
//       try {
//         const [userVec] = await this.embeddings.embed([userText]);
//         const jobVecs = await this.embeddings.embed(jobTexts);
//
//         prefilteredByEmbedding = prefiltered.map((p, idx) => {
//           const v = jobVecs[idx] ?? [];
//           const rawSim = this.cosineSimilarity(userVec ?? [], v); // [-1,1]
//           const sim01 = (rawSim + 1) / 2; // [0,1]
//           return { ...p, embeddingScore: sim01 };
//         });
//
//         // sort theo embeddingScore trước khi gửi cho LLM
//         prefilteredByEmbedding.sort(
//           (a, b) => b.embeddingScore - a.embeddingScore,
//         );
//
//         embeddingScoreById = new Map<number, number>(
//           prefilteredByEmbedding.map((p) => [p.id, p.embeddingScore]),
//         );
//       } catch (err: unknown) {
//         const msg = err instanceof Error ? err.message : String(err);
//         this.logger.warn(
//           `Embeddings unavailable for recommendJobsForUser; fallback to embeddingScore=0.5. ${msg}`,
//         );
//       }
//
//       const system = {
//         role: 'system' as const,
//         content: [
//           'You are a PERSONALIZED job recommender for a recruiting platform.',
//           'Your task: rank candidate job posts specifically for THIS user.',
//           '',
//           'You MUST use personalization signals in this priority order:',
//           '1) Explicit preferencesFromFeedback (likes/dislikes/recentSignals).',
//           '2) preferencesFromProfile.rawText (infer goals, seniority, domain, skills).',
//           '3) candidateJobs[i].signals (hotness + social proof) as tie-breakers.',
//           '',
//           'You also receive candidateJobs[i].embeddingScore in [0,1].',
//           'This is a soft prior measuring semantic similarity between user context and job content.',
//           'Use embeddingScore as a supportive signal, not as the only factor.',
//           '',
//           'Personalization rubric (explain in matchedSignals):',
//           '- Skill match: overlap between user skills/goals and job.skills.',
//           '- Domain/Major match: user preferred domain/major vs job.domain/major.',
//           '- Level & experience fit: inferred seniority vs experienceYearsMin/Max.',
//           '- Salary fit: user expectation inferred from profile or past likes.',
//           '- Negative fit: avoid jobs similar to dislikes or already applied.',
//           '',
//           'Quality tie-breakers:',
//           '- Recency & still open.',
//           '- Clear salary range.',
//           '- Clear job summary.',
//           '- Company trust: rating, reviewCount, completeness.',
//           '',
//           'Output rules:',
//           '- score MUST be a float in [0,1].',
//           '- Return EXACTLY constraints.topK items.',
//           '- reasons: max 3 short bullets per job.',
//           '- matchedSignals: max 4 tags, include at least 2 personalization tags.',
//           '- DO NOT invent jobPostId. Use only from candidateJobs.',
//           '- Return ONLY a single valid JSON object. No markdown, no extra text.',
//           '',
//           'JSON schema:',
//           JSON.stringify({
//             recommendations: [
//               {
//                 jobPostId: 0,
//                 score: 0.0,
//                 reasons: ['string'],
//                 matchedSignals: ['string'],
//               },
//             ],
//           }),
//         ].join('\n'),
//       };
//
//       const userMsg = {
//         role: 'user' as const,
//         content: JSON.stringify(
//           {
//             userProfile: user,
//             preferencesFromProfile,
//             preferencesFromFeedback: feedbackSummary,
//             candidateJobs: prefilteredByEmbedding,
//             constraints: {
//               topK: safeLimit,
//               avoidApplied: true,
//               preferRecent: true,
//               maxReasons: 3,
//               maxMatchedSignals: 4,
//             },
//           },
//           null,
//           2,
//         ),
//       };
//
//       const raw = await this.openrouter.chat([system, userMsg]);
//       const validated = this.parseAiOutput(raw);
//       const hydrated = await this.hydrateRecommendations(
//         validated.recommendations,
//         false,
//       );
//
//       // Gắn embeddingScore vào response cuối
//       const enriched = hydrated.map((item) => ({
//         ...item,
//         embeddingScore: embeddingScoreById.get(item.jobPostId) ?? null,
//       }));
//
//       // log (best-effort)
//       try {
//         await this.prisma.recommendationLog.createMany({
//           data: enriched.map((r) => ({
//             userId,
//             jobPostId: r.jobPostId,
//             model: 'bge-m3 + openai/gpt-oss-20b:free',
//             embeddingScore: r.embeddingScore ?? null,
//             finalScore: r.score,
//           })),
//         });
//       } catch (e) {
//         const msg = e instanceof Error ? e.message : String(e);
//         this.logger.warn(`recommendationLog.createMany failed: ${msg}`);
//       }
//
//       await this.cacheSet(cacheKey, enriched, 45 * 1000);
//       return enriched;
//     })();
//
//     this.inFlightRecommendJobsForUser.set(cacheKey, work);
//     try {
//       return await work;
//     } finally {
//       this.inFlightRecommendJobsForUser.delete(cacheKey);
//     }
//   }
//
//   private truncate(s: unknown, max = 240): string {
//     if (typeof s !== 'string') return '';
//     const t = s.trim();
//     return t.length > max ? t.slice(0, max) + '…' : t;
//   }
//
//   private jsonToText(v: unknown): string {
//     if (v == null) return '';
//     if (typeof v === 'string') return v;
//
//     // Primitive (không phải object) -> String an toàn với rule no-base-to-string
//     if (
//       typeof v === 'number' ||
//       typeof v === 'boolean' ||
//       typeof v === 'bigint' ||
//       typeof v === 'symbol'
//     ) {
//       return String(v);
//     }
//
//     // Error -> lấy message để dễ debug
//     if (v instanceof Error) {
//       return v.message || 'Error';
//     }
//
//     // Object/Array -> stringify an toàn (xử lý circular)
//     if (typeof v === 'object') {
//       try {
//         const seen = new WeakSet<object>();
//         return JSON.stringify(v, (_key, value: unknown) => {
//           if (typeof value === 'object' && value !== null) {
//             if (seen.has(value)) return '[Circular]';
//             seen.add(value);
//           }
//           return value;
//         });
//       } catch {
//         return '[Unserializable object]';
//       }
//     }
//
//     // function / undefined (hiếm gặp nếu v: unknown)
//     return '';
//   }
//
//   private compactJobForLLM(
//     p: BestJobGlobalCandidateWithEmbedding,
//   ): CompactJobForLLM {
//     const company = p.company;
//     const job = p.jobDescription?.job;
//
//     return {
//       id: p.id,
//       postedDate: p.postedDate,
//       validUntil: p.validUntil ?? null,
//       embeddingScore: p.embeddingScore,
//
//       company: {
//         id: company?.id ?? null,
//         name: this.truncate(company?.name, 80),
//         industryCompany: this.truncate(company?.industryCompany, 80),
//         typeCompany: this.truncate(company?.typeCompany, 60),
//         sizeCompany: company?.sizeCompany ?? null,
//         // Company.location là Json? theo schema -> stringify rồi truncate
//         location: this.truncate(this.jsonToText(company?.location), 120),
//       },
//
//       job: {
//         nameJob: this.truncate(job?.nameJob, 90),
//         typeJob: this.truncate(job?.typeJob, 40),
//         domain: this.truncate(job?.domain, 60),
//         major: this.truncate(job?.major, 60),
//
//         summaryJob: this.truncate(job?.summaryJob, 320),
//
//         // Job.skills là Json? theo schema -> stringify rồi truncate
//         skills: this.truncate(this.jsonToText(job?.skills), 260),
//
//         experienceYearsMin: job?.experienceYearsMin ?? null,
//         experienceYearsMax: job?.experienceYearsMax ?? null,
//         salaryFrom: job?.salaryFrom ?? null,
//         salaryTo: job?.salaryTo ?? null,
//         currency: this.truncate(job?.currency, 10),
//         numberOfHires: job?.numberOfHires ?? null,
//       },
//     };
//   }
//
//   async bestJobsGlobal(limit = 10, candidateLimit = 200) {
//     const safeLimit = Math.min(limit, 20);
//     const safeCandidateLimit = Math.min(candidateLimit, 120);
//
//     const cacheKey = this.key([
//       'ai',
//       'bestJobsGlobal',
//       safeLimit,
//       safeCandidateLimit,
//     ]);
//
//     const cached = await this.cacheGet<unknown[]>(cacheKey);
//     if (cached !== null) return cached;
//
//     // single-flight: nếu đang có 1 request tính toán, các request khác chờ chung promise đó
//     const pending = this.inFlightBestJobsGlobal.get(cacheKey);
//     if (pending) return pending;
//
//     const work = (async (): Promise<unknown[]> => {
//       const now = new Date();
//
//       const candidates = await this.prisma.jobPost.findMany({
//         where: {
//           status: 'OPEN',
//           validUntil: { gt: now },
//           company: { deletedDate: null },
//           jobDescription: { job: { deletedDate: null } },
//         },
//         select: {
//           id: true,
//           postedDate: true,
//           validUntil: true,
//           company: {
//             select: {
//               id: true,
//               name: true,
//               typeCompany: true,
//               industryCompany: true,
//               sizeCompany: true,
//               location: true,
//               summaryCompany: true,
//               logoCompany: true,
//             },
//           },
//           jobDescription: {
//             select: {
//               job: {
//                 select: {
//                   nameJob: true,
//                   typeJob: true,
//                   domain: true,
//                   major: true,
//                   skills: true,
//                   experienceYearsMin: true,
//                   experienceYearsMax: true,
//                   salaryFrom: true,
//                   salaryTo: true,
//                   currency: true,
//                   summaryJob: true,
//                   numberOfHires: true,
//                 },
//               },
//             },
//           },
//         },
//         orderBy: { postedDate: 'desc' },
//         take: safeCandidateLimit,
//       });
//
//       // Nếu không có job, cache luôn để khỏi “spam” embeddings
//       if (candidates.length === 0) {
//         await this.cacheSet(cacheKey, [], 10 * 60 * 1000);
//         return [];
//       }
//
//       // ========= Embedding layer (có fallback) =========
//       const anchorText =
//         'A globally attractive, high-quality job post: clear responsibilities, strong and modern tech stack, competitive salary, reputable and stable company, clear location and requirements.';
//
//       // Default: embeddingScore neutral để LLM vẫn chạy được
//       let prefilteredByEmbedding: BestJobGlobalCandidateWithEmbedding[] =
//         candidates.map((p) => ({ ...p, embeddingScore: 0.5 }));
//
//       try {
//         const [anchorVec] = await this.embeddings.embed([anchorText]);
//         const jobTexts = candidates.map((p) => this.buildJobText(p));
//         const jobVecs = await this.embeddings.embed(jobTexts);
//
//         const candidatesWithEmbedding = candidates.map((p, idx) => {
//           const v = jobVecs[idx] ?? [];
//           const rawSim = this.cosineSimilarity(anchorVec, v); // [-1, 1]
//           const sim01 = (rawSim + 1) / 2; // [0, 1]
//           return { ...p, embeddingScore: sim01 };
//         });
//
//         prefilteredByEmbedding = candidatesWithEmbedding
//           .slice()
//           .sort((a, b) => b.embeddingScore - a.embeddingScore)
//           .slice(0, safeCandidateLimit);
//       } catch (err: unknown) {
//         const msg = err instanceof Error ? err.message : String(err);
//         this.logger.warn(
//           `bestJobsGlobal: embeddings unavailable, fallback to neutral embeddingScore. ${msg}`,
//         );
//         // giữ prefilteredByEmbedding = neutral
//       }
//
//       // ========= LLM ranking như cũ =========
//       const system = {
//         role: 'system' as const,
//         content: [
//           'You are ranking the BEST job posts across the entire platform.',
//           'This is GLOBAL (NON-PERSONALIZED) ranking.',
//           'Do NOT use any user-specific preferences.',
//           '',
//           'You also receive candidateJobs[i].embeddingScore which is a scalar in [0,1]',
//           'representing how similar the job content is to an ideal, globally attractive job post.',
//           'Use embeddingScore as a soft prior for job quality, but still apply the other pillars below.',
//           '',
//           'Global scoring pillars (explain in matchedSignals):',
//           '1) Job quality:',
//           '   - clear summaryJob, clear skills, role scope.',
//           '   - salary clarity and competitiveness vs role level.',
//           '2) Company trust:',
//           '   - reputable company profile, high completeness.',
//           '   - strong ratings & enough reviews.',
//           '3) Market demand & engagement:',
//           '   - jobs with higher views/saves/applies are more “validated by market”.',
//           '4) Freshness & availability:',
//           '   - recently posted and still open.',
//           '',
//           'Diversification rule:',
//           '- Prefer a healthy mix of domains/industries if scores are close.',
//           '',
//           'Output rules:',
//           '- score MUST be a float in [0,1].',
//           '- Return EXACTLY constraints.topK items.',
//           '- reasons: max 3 short bullets per job.',
//           '- matchedSignals: max 4 tags, only GLOBAL tags.',
//           '- DO NOT invent jobPostId. Use only from candidateJobs.',
//           '- Return ONLY a single valid JSON object. No markdown, no extra text.',
//           '',
//           'JSON schema:',
//           JSON.stringify({
//             recommendations: [
//               {
//                 jobPostId: 0,
//                 score: 0.0,
//                 reasons: ['string'],
//                 matchedSignals: ['string'],
//               },
//             ],
//           }),
//         ].join('\n'),
//       };
//
//       // const userMsg = {
//       //   role: 'user' as const,
//       //   content: JSON.stringify(
//       //     {
//       //       candidateJobs: prefilteredByEmbedding,
//       //       constraints: {
//       //         topK: safeLimit,
//       //         preferRecent: true,
//       //         preferClearSalary: true,
//       //         preferCompleteCompanyProfile: true,
//       //         maxReasons: 3,
//       //         maxMatchedSignals: 4,
//       //         diversifyDomains: true,
//       //       },
//       //     },
//       //     null,
//       //     2,
//       //   ),
//       // };
//       //
//       // const raw = await this.openrouter.chat([system, userMsg]);
//       // const validated = this.parseAiOutput(raw);
//       // const hydrated = await this.hydrateRecommendations(
//       //   validated.recommendations,
//       //   true,
//       // );
//       //
//       // // Tăng TTL để giảm tần suất gọi embeddings/LLM (tuỳ bạn, 10p thường đủ)
//       // await this.cacheSet(cacheKey, hydrated, 10 * 60 * 1000);
//       // return hydrated;
//       // ========= LLM ranking như cũ =========
//
//       // 1) CHỈ CHỌN ÍT CANDIDATES ĐỂ GỬI LLM
//       const llmCandidateLimit = Math.min(40, prefilteredByEmbedding.length);
//       const candidateJobsCompact: CompactJobForLLM[] = prefilteredByEmbedding
//         .slice(0, llmCandidateLimit)
//         .map((p) => this.compactJobForLLM(p));
//
//       const userMsg = {
//         role: 'user' as const,
//         content: JSON.stringify(
//           {
//             candidateJobs: candidateJobsCompact, // <-- COMPACT + LIMITED
//             constraints: {
//               topK: safeLimit,
//               preferRecent: true,
//               preferClearSalary: true,
//               preferCompleteCompanyProfile: true,
//               maxReasons: 3,
//               maxMatchedSignals: 4,
//               diversifyDomains: true,
//             },
//           },
//           null,
//           2,
//         ),
//       };
//
//       // 2) BỌC OPENROUTER BẰNG FALLBACK HEURISTIC
//       let validated: AiJobRecommendationOutput;
//
//       try {
//         const raw = await this.openrouter.chat([system, userMsg]);
//         validated = this.parseAiOutput(raw);
//       } catch (err: unknown) {
//         const msg = err instanceof Error ? err.message : String(err);
//         this.logger.warn(
//           `bestJobsGlobal: LLM unavailable, fallback ranking. ${msg}`,
//         );
//
//         // Fallback: score ưu tiên embeddingScore + freshness
//         const scored = prefilteredByEmbedding
//           .slice()
//           .sort((a, b) => {
//             // embeddingScore [0,1]
//             const sA = a.embeddingScore ?? 0.5;
//             const sB = b.embeddingScore ?? 0.5;
//
//             // freshness: postedDate càng mới càng tốt
//             const tA = a.postedDate?.getTime?.() ?? 0;
//             const tB = b.postedDate?.getTime?.() ?? 0;
//
//             // trọng số: 0.8 embedding + 0.2 freshness
//             const scoreA = sA * 0.8 + (tA / 1e13) * 0.2;
//             const scoreB = sB * 0.8 + (tB / 1e13) * 0.2;
//
//             return scoreB - scoreA;
//           })
//           .slice(0, safeLimit);
//
//         validated = {
//           recommendations: scored.map((x) => ({
//             jobPostId: x.id,
//             score: Math.max(0, Math.min(1, x.embeddingScore ?? 0.5)),
//             reasons: [
//               'High content quality prior',
//               'Recently posted',
//               'Still open',
//             ],
//             matchedSignals: ['global', 'recent', 'embedding_prior'],
//           })),
//         };
//       }
//
//       const hydrated = await this.hydrateRecommendations(
//         validated.recommendations,
//         true,
//       );
//
//       // TTL như bạn đang set
//       await this.cacheSet(cacheKey, hydrated, 10 * 60 * 1000);
//       return hydrated;
//     })().finally(() => {
//       this.inFlightBestJobsGlobal.delete(cacheKey);
//     });
//
//     this.inFlightBestJobsGlobal.set(cacheKey, work);
//     return work;
//   }
//
//   // ============================================================
//   // Companies APIs (with cache)
//   // ============================================================
//
//   // NEW: build text cho 1 company dùng cho embedding
//   private buildCompanyText(c: CompanyWithSignals): string {
//     const name = typeof c.name === 'string' ? c.name.trim() : '';
//     const industry =
//       typeof c.industryCompany === 'string' ? c.industryCompany.trim() : '';
//     const type = typeof c.typeCompany === 'string' ? c.typeCompany.trim() : '';
//     const summary =
//       typeof c.summaryCompany === 'string' ? c.summaryCompany.trim() : '';
//     const overview =
//       typeof c.overviewCompany === 'string' ? c.overviewCompany.trim() : '';
//     const description =
//       typeof c.descriptionCompany === 'string'
//         ? c.descriptionCompany.trim()
//         : '';
//
//     const locationKey = normalizeLocationKey(c.location);
//     const size =
//       typeof c.sizeCompany === 'number'
//         ? `Size: ${c.sizeCompany} employees`
//         : '';
//     const founded =
//       typeof c.foundedYear === 'number' ? `Founded year: ${c.foundedYear}` : '';
//
//     const sig = c.signals;
//
//     const engagementTotal = sig.views + sig.saves + sig.applies;
//     const engagement =
//       engagementTotal > 0
//         ? `Engagement: views=${sig.views}, saves=${sig.saves}, applies=${sig.applies}`
//         : '';
//
//     const rating =
//       typeof sig.avgRating === 'number'
//         ? `Average rating: ${sig.avgRating.toFixed(1)}`
//         : '';
//     const reviews = sig.reviewCount > 0 ? `Reviews: ${sig.reviewCount}` : '';
//     const openJobs = sig.openJobs > 0 ? `Open jobs: ${sig.openJobs}` : '';
//     const featured = sig.featuredPartner ? 'Featured partner company' : '';
//     const completeness = `Profile completeness: ${Math.round(
//       sig.completenessScore * 100,
//     )}%`;
//
//     const parts = [
//       name,
//       industry ? `Industry: ${industry}` : null,
//       type ? `Type: ${type}` : null,
//       locationKey ? `Location: ${locationKey}` : null,
//       size,
//       founded,
//       summary,
//       overview,
//       description,
//       rating,
//       reviews,
//       openJobs,
//       engagement,
//       featured,
//       completeness,
//     ];
//
//     return parts
//       .filter((x): x is string => !!x && x.trim().length > 0)
//       .join('\n');
//   }
//
//   async topCompaniesFeatured(limit = 10, candidateLimit = 200) {
//     const safeLimit = Math.min(limit, 20);
//     const safeCandidateLimit = Math.min(candidateLimit, 80);
//
//     const cacheKey = this.key([
//       'ai',
//       'topCompanies',
//       'featured',
//       safeLimit,
//       safeCandidateLimit,
//     ]);
//
//     const cached = await this.cacheGet<unknown[]>(cacheKey);
//     if (cached !== null) return cached;
//
//     const pending = this.inFlightTopCompaniesFeatured.get(cacheKey);
//     if (pending) return pending;
//
//     const work = (async (): Promise<unknown[]> => {
//       const companiesWithSignals =
//         await this.loadCompaniesWithSignalsCached(safeCandidateLimit);
//
//       const prefiltered = companiesWithSignals
//         .slice()
//         .sort((a, b) => {
//           const hotA = a.signals.views + a.signals.saves + a.signals.applies;
//           const hotB = b.signals.views + b.signals.saves + b.signals.applies;
//           return hotB - hotA;
//         })
//         .slice(0, 10);
//
//       // ========= NEW: Embedding layer cho featured companies =========
//       const anchorText =
//         'A highly featured, hot employer on a job platform: strong engagement, many active job openings, reputable brand, attractive benefits, and a clear, complete company profile.';
//
//       // Default fallback: nếu embeddings bị lỗi/timeout thì vẫn trả kết quả ổn định
//       let prefilteredWithEmbedding = prefiltered.map((c) => ({
//         ...c,
//         embeddingScore: 0.5,
//       }));
//
//       try {
//         const [anchorVec] = await this.embeddings.embed([anchorText]);
//
//         const companyTexts = prefiltered.map((c) => this.buildCompanyText(c));
//         const companyVecs = await this.embeddings.embed(companyTexts);
//
//         prefilteredWithEmbedding = prefiltered.map((c, idx) => {
//           const v = companyVecs[idx] ?? [];
//           const rawSim = this.cosineSimilarity(anchorVec ?? [], v); // [-1, 1]
//           const sim01 = (rawSim + 1) / 2; // [0, 1]
//           return { ...c, embeddingScore: sim01 };
//         });
//       } catch (err: unknown) {
//         const msg = err instanceof Error ? err.message : String(err);
//         this.logger.warn(
//           `Embeddings unavailable for topCompaniesFeatured; fallback to embeddingScore=0.5. ${msg}`,
//         );
//       }
//
//       const system = {
//         role: 'system' as const,
//         content: [
//           'You are ranking FEATURED/HOT companies across the platform.',
//           'Prioritize short-term “nổi bật” signals:',
//           '- high engagement: views, saves, applies',
//           '- many open jobs & recent hiring activity',
//           '- featured partners / marketing flags',
//           '- complete & attractive company profile.',
//           '',
//           'You also receive candidateCompanies[i].embeddingScore in [0,1].',
//           'This measures how similar the company profile text is to an ideal globally attractive featured employer.',
//           'Use embeddingScore as a soft prior in addition to engagement and signals, not as the only factor.',
//           '',
//           'IMPORTANT: score must be a float between 0 and 1 (inclusive).',
//           'Return ONLY valid JSON matching:',
//           JSON.stringify({
//             recommendations: [
//               {
//                 companyId: 0,
//                 score: 0.0,
//                 reasons: ['string'],
//                 matchedSignals: ['string'],
//               },
//             ],
//           }),
//         ].join('\n'),
//       };
//
//       const userMsg = {
//         role: 'user' as const,
//         content: JSON.stringify(
//           {
//             candidateCompanies: prefilteredWithEmbedding,
//             constraints: { topK: safeLimit },
//           },
//           null,
//           2,
//         ),
//       };
//
//       const raw = await this.openrouter.chat([system, userMsg]);
//       const validated = this.parseAiCompaniesOutput(raw);
//       const hydrated = await this.hydrateCompanies(validated.recommendations);
//
//       await this.cacheSet(cacheKey, hydrated, 5 * 60 * 1000);
//       return hydrated;
//     })();
//
//     this.inFlightTopCompaniesFeatured.set(cacheKey, work);
//     try {
//       return await work;
//     } finally {
//       this.inFlightTopCompaniesFeatured.delete(cacheKey);
//     }
//   }
//
//   async topCompaniesReputable(limit = 10, candidateLimit = 200) {
//     const safeLimit = Math.min(limit, 20);
//     const safeCandidateLimit = Math.min(candidateLimit, 80);
//
//     const cacheKey = this.key([
//       'ai',
//       'topCompanies',
//       'reputable',
//       safeLimit,
//       safeCandidateLimit,
//     ]);
//
//     const cached = await this.cacheGet<unknown[]>(cacheKey);
//     if (cached !== null) return cached;
//
//     const pending = this.inFlightTopCompaniesReputable.get(cacheKey);
//     if (pending) return pending;
//
//     const work = (async (): Promise<unknown[]> => {
//       const companiesWithSignals =
//         await this.loadCompaniesWithSignalsCached(safeCandidateLimit);
//
//       const prefiltered = companiesWithSignals
//         .slice()
//         .sort((a, b) => {
//           const ra = (a.signals.avgRating ?? 0) * 10 + a.signals.reviewCount;
//           const rb = (b.signals.avgRating ?? 0) * 10 + b.signals.reviewCount;
//           if (rb !== ra) return rb - ra;
//           return b.signals.completenessScore - a.signals.completenessScore;
//         })
//         .slice(0, 10);
//       const anchorText =
//         'A highly reputable, trustworthy long-term employer: strong employee reviews, positive workplace culture, stable operations, transparent policies, and a complete company profile.';
//
//       // Default fallback: nếu embeddings bị lỗi/timeout thì vẫn trả kết quả ổn định
//       let prefilteredWithEmbedding = prefiltered.map((c) => ({
//         ...c,
//         embeddingScore: 0.5,
//       }));
//
//       try {
//         const [anchorVec] = await this.embeddings.embed([anchorText]);
//
//         const companyTexts = prefiltered.map((c) => this.buildCompanyText(c));
//         const companyVecs = await this.embeddings.embed(companyTexts);
//
//         prefilteredWithEmbedding = prefiltered.map((c, idx) => {
//           const v = companyVecs[idx] ?? [];
//           const rawSim = this.cosineSimilarity(anchorVec ?? [], v); // [-1, 1]
//           const sim01 = (rawSim + 1) / 2; // [0, 1]
//           return { ...c, embeddingScore: sim01 };
//         });
//       } catch (err: unknown) {
//         const msg = err instanceof Error ? err.message : String(err);
//         this.logger.warn(
//           `Embeddings unavailable for topCompaniesReputable; fallback to embeddingScore=0.5. ${msg}`,
//         );
//       }
//
//       const system = {
//         role: 'system' as const,
//         content: [
//           'You are ranking REPUTABLE/TRUSTWORTHY companies across the platform.',
//           'Prioritize long-term “uy tín” signals:',
//           '- high average rating & many approved reviews',
//           '- stable profile: foundedYear, size, industry, clear descriptions',
//           '- completenessScore high',
//           '- consistent engagement over time.',
//           '',
//           'You also receive candidateCompanies[i].embeddingScore in [0,1].',
//           'This measures how similar the company profile text is to an ideal highly reputable employer.',
//           'Use embeddingScore as a soft prior in addition to ratings, reviews, completeness and engagement, not as the only factor.',
//           '',
//           'IMPORTANT: score must be a float between 0 and 1 (inclusive).',
//           'Return ONLY valid JSON matching:',
//           JSON.stringify({
//             recommendations: [
//               {
//                 companyId: 0,
//                 score: 0.0,
//                 reasons: ['string'],
//                 matchedSignals: ['string'],
//               },
//             ],
//           }),
//         ].join('\n'),
//       };
//
//       const userMsg = {
//         role: 'user' as const,
//         content: JSON.stringify(
//           {
//             candidateCompanies: prefilteredWithEmbedding,
//             constraints: { topK: safeLimit },
//           },
//           null,
//           2,
//         ),
//       };
//
//       const raw = await this.openrouter.chat([system, userMsg]);
//       const validated = this.parseAiCompaniesOutput(raw);
//       const hydrated = await this.hydrateCompanies(validated.recommendations);
//
//       await this.cacheSet(cacheKey, hydrated, 10 * 60 * 1000);
//       return hydrated;
//     })();
//
//     this.inFlightTopCompaniesReputable.set(cacheKey, work);
//     try {
//       return await work;
//     } finally {
//       this.inFlightTopCompaniesReputable.delete(cacheKey);
//     }
//   }
//
//   private async buildMarketDailySnapshot(candidateLimit: number) {
//     const now = new Date();
//
//     const startOfToday = new Date(now);
//     startOfToday.setHours(0, 0, 0, 0);
//
//     const start7d = new Date(now.getTime() - 7 * 86400000);
//     const start14d = new Date(now.getTime() - 14 * 86400000);
//     const start30d = new Date(now.getTime() - 30 * 86400000);
//     const in3Days = new Date(now.getTime() + 3 * 86400000);
//
//     /** ---------------- SUPPLY totals ---------------- */
//     const [
//       jobsOpen,
//       jobsNewToday,
//       jobsNew7d,
//       jobsNew30d,
//       jobsExpiringSoon3d,
//       jobsExpiredToday,
//     ] = await Promise.all([
//       this.prisma.jobPost.count({
//         where: { status: 'OPEN', validUntil: { gt: now } },
//       }),
//       this.prisma.jobPost.count({
//         where: { postedDate: { gte: startOfToday } },
//       }),
//       this.prisma.jobPost.count({
//         where: { postedDate: { gte: start7d } },
//       }),
//       this.prisma.jobPost.count({
//         where: { postedDate: { gte: start30d } },
//       }),
//       this.prisma.jobPost.count({
//         where: { status: 'OPEN', validUntil: { lte: in3Days, gt: now } },
//       }),
//       this.prisma.jobPost.count({
//         where: { validUntil: { gte: startOfToday, lt: now } },
//       }),
//     ]);
//
//     /** ---------------- DEMAND totals ---------------- */
//     const [
//       activeCandidates,
//       newCandidatesToday,
//       newCandidates7d,
//       appliesToday,
//       applies7d,
//       applies30d,
//     ] = await Promise.all([
//       this.prisma.user.count({
//         where: {
//           // TODO: fill theo hệ thống của bạn (candidate + active + not deleted)
//         },
//       }),
//       this.prisma.user.count({
//         where: { addedDate: { gte: startOfToday } },
//       }),
//       this.prisma.user.count({
//         where: { addedDate: { gte: start7d } },
//       }),
//       this.prisma.resumePersonal.count({
//         where: { addedDate: { gte: startOfToday }, deletedDate: null },
//       }),
//       this.prisma.resumePersonal.count({
//         where: { addedDate: { gte: start7d }, deletedDate: null },
//       }),
//       this.prisma.resumePersonal.count({
//         where: { addedDate: { gte: start30d }, deletedDate: null },
//       }),
//     ]);
//
//     const appliesPerJob = jobsOpen > 0 ? appliesToday / jobsOpen : 0;
//     const candidatesPerJob = jobsOpen > 0 ? activeCandidates / jobsOpen : 0;
//
//     /** ---------------- candidate jobs pool ---------------- */
//     const candidatePosts = (await this.prisma.jobPost.findMany({
//       where: { status: 'OPEN', validUntil: { gt: now } },
//       select: {
//         id: true,
//         postedDate: true,
//         validUntil: true,
//         company: {
//           select: {
//             id: true,
//             name: true,
//             industryCompany: true,
//             location: true,
//             logoCompany: true,
//             CompanyPartner: { select: { isFeatured: true } },
//           },
//         },
//         jobDescription: {
//           select: {
//             job: {
//               select: {
//                 typeJob: true,
//                 domain: true,
//                 major: true,
//                 skills: true,
//                 salaryFrom: true,
//                 salaryTo: true,
//                 currency: true,
//                 summaryJob: true,
//                 nameJob: true, // nếu schema có thì giữ, không có thì xóa
//               },
//             },
//           },
//         },
//       },
//       orderBy: { postedDate: 'desc' },
//       take: candidateLimit,
//     })) as CandidatePost[];
//
//     const postIds = candidatePosts.map((p) => p.id);
//
//     /** ---------------- engagement 24h ---------------- */
//     const [views24h, saves24h, applies24h] = await Promise.all([
//       this.prisma.jobPostView.groupBy({
//         by: ['jobPostId'],
//         where: { jobPostId: { in: postIds }, createdAt: { gte: startOfToday } },
//         _count: { _all: true },
//       }),
//       this.prisma.jobPostSave.groupBy({
//         by: ['jobPostId'],
//         where: { jobPostId: { in: postIds }, createdAt: { gte: startOfToday } },
//         _count: { _all: true },
//       }),
//       this.prisma.resumePersonal.groupBy({
//         by: ['jobPostId'],
//         where: {
//           jobPostId: { in: postIds },
//           addedDate: { gte: startOfToday },
//           deletedDate: null,
//         },
//         _count: { _all: true },
//       }),
//     ]);
//
//     const viewByPost = new Map(
//       views24h.map((x) => [x.jobPostId, x._count?._all ?? 0]),
//     );
//     const saveByPost = new Map(
//       saves24h.map((x) => [x.jobPostId, x._count?._all ?? 0]),
//     );
//     const applyByPost = new Map(
//       applies24h.map((x) => [x.jobPostId, x._count?._all ?? 0]),
//     );
//
//     const engagementTotals24h = {
//       views: [...viewByPost.values()].reduce((a, b) => a + b, 0),
//       saves: [...saveByPost.values()].reduce((a, b) => a + b, 0),
//       applies: [...applyByPost.values()].reduce((a, b) => a + b, 0),
//     };
//
//     /** ---------------- funnel rates ---------------- */
//     const viewed = engagementTotals24h.views;
//     const saved = engagementTotals24h.saves;
//     const applied = engagementTotals24h.applies;
//
//     const viewToApplyRate = viewed > 0 ? applied / viewed : 0;
//     const saveToApplyRate = saved > 0 ? applied / saved : 0;
//
//     /** ---------------- hotJobs24h (raw) ---------------- */
//     const hotJobsRaw: HotJobRaw[] = candidatePosts
//       .map((p) => {
//         const hotness24h =
//           (viewByPost.get(p.id) ?? 0) +
//           (saveByPost.get(p.id) ?? 0) +
//           (applyByPost.get(p.id) ?? 0);
//
//         return { jobPostId: p.id, hotness24h, deltaVsYesterday: 0 };
//       })
//       .sort((a, b) => b.hotness24h - a.hotness24h)
//       .slice(0, 10);
//
//     /** ---------------- hotCompanies24h (raw) ---------------- */
//     const hotnessByCompany = new Map<number, number>();
//     for (const p of candidatePosts) {
//       const hotness =
//         (viewByPost.get(p.id) ?? 0) +
//         (saveByPost.get(p.id) ?? 0) +
//         (applyByPost.get(p.id) ?? 0);
//
//       hotnessByCompany.set(
//         p.company.id,
//         (hotnessByCompany.get(p.company.id) ?? 0) + hotness,
//       );
//     }
//
//     const hotCompaniesRaw: HotCompanyRaw[] = [...hotnessByCompany.entries()]
//       .map(([companyId, hotness24h]) => ({
//         companyId,
//         hotness24h,
//         deltaVsYesterday: 0,
//       }))
//       .sort((a, b) => b.hotness24h - a.hotness24h)
//       .slice(0, 10);
//
//     /** ---------------- ĐỔ INFO HIỂN THỊ CHO HOT JOBS/COMPANIES ---------------- */
//     const hotJobIds = hotJobsRaw.map((h) => h.jobPostId);
//     const hotCompanyIds = hotCompaniesRaw.map((h) => h.companyId);
//
//     const [hotJobInfos, hotCompanyInfos] = await Promise.all([
//       this.prisma.jobPost.findMany({
//         where: { id: { in: hotJobIds } },
//         select: {
//           id: true,
//           postedDate: true,
//           validUntil: true,
//           company: {
//             select: {
//               id: true,
//               name: true,
//               logoCompany: true,
//               industryCompany: true,
//               location: true,
//               CompanyPartner: { select: { isFeatured: true } },
//             },
//           },
//           jobDescription: {
//             select: {
//               job: {
//                 select: {
//                   typeJob: true,
//                   domain: true,
//                   major: true,
//                   skills: true,
//                   salaryFrom: true,
//                   salaryTo: true,
//                   currency: true,
//                   summaryJob: true,
//                   nameJob: true,
//                 },
//               },
//             },
//           },
//         },
//       }),
//       this.prisma.company.findMany({
//         where: { id: { in: hotCompanyIds } },
//         select: {
//           id: true,
//           name: true,
//           logoCompany: true,
//           industryCompany: true,
//           location: true,
//           CompanyPartner: { select: { isFeatured: true } },
//         },
//       }),
//     ]);
//
//     const hotJobInfoMap = new Map(hotJobInfos.map((j) => [j.id, j]));
//     const hotCompanyInfoMap = new Map(hotCompanyInfos.map((c) => [c.id, c]));
//
//     const hotJobs24h = hotJobsRaw.map((h) => {
//       const info = hotJobInfoMap.get(h.jobPostId);
//       const job = info?.jobDescription?.job ?? null;
//
//       return {
//         ...h,
//         job: info
//           ? {
//               id: info.id,
//               title: job?.nameJob ?? job?.summaryJob ?? 'Untitled job',
//               postedDate: info.postedDate,
//               validUntil: info.validUntil,
//               typeJob: job?.typeJob ?? null,
//               domain: job?.domain ?? null,
//               major: job?.major ?? null,
//               skills: job?.skills ?? null,
//               salaryFrom: job?.salaryFrom ?? null,
//               salaryTo: job?.salaryTo ?? null,
//               currency: job?.currency ?? null,
//               summaryJob: job?.summaryJob ?? null,
//               company: {
//                 id: info.company.id,
//                 name: info.company.name ?? 'Unknown company',
//                 logo: pickLogoUrl(info.company.logoCompany),
//                 industry: info.company.industryCompany ?? 'Unknown industry',
//                 locationKey:
//                   normalizeLocationKey(info.company.location) ?? 'Unknown',
//                 featured: isCompanyFeatured(info.company.CompanyPartner),
//               },
//             }
//           : {
//               // fallback để Zod KHÔNG fail
//               id: h.jobPostId,
//               title: 'Untitled job',
//               postedDate: now,
//               validUntil: now,
//               typeJob: null,
//               domain: null,
//               major: null,
//               skills: null,
//               salaryFrom: null,
//               salaryTo: null,
//               currency: null,
//               summaryJob: null,
//               company: {
//                 id: 0,
//                 name: 'Unknown company',
//                 logo: null,
//                 industry: 'Unknown industry',
//                 locationKey: 'Unknown',
//                 featured: false,
//               },
//             },
//       };
//     });
//
//     const hotCompanies24h = hotCompaniesRaw.map((h) => {
//       const info = hotCompanyInfoMap.get(h.companyId);
//
//       return {
//         ...h,
//         company: info
//           ? {
//               id: info.id,
//               name: info.name ?? 'Unknown company',
//               logo: pickLogoUrl(info.logoCompany),
//               industry: info.industryCompany ?? 'Unknown industry',
//               locationKey: normalizeLocationKey(info.location) ?? 'Unknown',
//               featured: isCompanyFeatured(info.CompanyPartner),
//             }
//           : {
//               id: h.companyId,
//               name: 'Unknown company',
//               logo: null,
//               industry: 'Unknown industry',
//               locationKey: 'Unknown',
//               featured: false,
//             },
//       };
//     });
//
//     /** ---------------- segmentation counts ---------------- */
//     const byIndustry = rollupCount(
//       candidatePosts,
//       (p) => p.company.industryCompany,
//       'industry',
//     );
//
//     const byDomain = rollupCount(
//       candidatePosts,
//       (p) => p.jobDescription?.job?.domain,
//       'domain',
//     );
//
//     const byMajor = rollupCount(
//       candidatePosts,
//       (p) => p.jobDescription?.job?.major,
//       'major',
//     );
//
//     const byTypeJob = rollupCount(
//       candidatePosts,
//       (p) => p.jobDescription?.job?.typeJob,
//       'typeJob',
//     );
//
//     const byLocation = rollupCount(
//       candidatePosts,
//       (p) => normalizeLocationKey(p.company.location),
//       'locationKey',
//     );
//
//     /** ---------------- skills extraction ---------------- */
//     const skillsTokens = extractSkills(candidatePosts);
//     const topSkills = topKWithGrowth(skillsTokens, start7d);
//
//     /** ---------------- salary stats ---------------- */
//     const salaries = candidatePosts
//       .map((p) => p.jobDescription?.job)
//       .filter(
//         (j): j is NonNullable<CandidatePost['jobDescription']>['job'] => !!j,
//       )
//       .flatMap((j) => {
//         if (j.salaryFrom != null) return [j.salaryFrom];
//         if (j.salaryTo != null) return [j.salaryTo];
//         return [];
//       });
//     const marketCurrency = majorityCurrency(candidatePosts) ?? 'VND';
//     const salaryBands = makeSalaryBands(salaries, marketCurrency);
//     const salaryMediansByIndustry = medianBy(
//       candidatePosts,
//       (p) => p.company.industryCompany,
//     );
//     const salaryMediansByDomain = medianBy(
//       candidatePosts,
//       (p) => p.jobDescription?.job?.domain,
//     );
//
//     /** ---------------- quality & trust ---------------- */
//     const totalPosts = candidatePosts.length;
//
//     const pctJobsWithSalary = totalPosts
//       ? candidatePosts.filter((p) => {
//           const j = p.jobDescription?.job;
//           return j?.salaryFrom != null || j?.salaryTo != null;
//         }).length / totalPosts
//       : 0;
//
//     const pctJobsWithSkills = totalPosts
//       ? candidatePosts.filter((p) => !!p.jobDescription?.job?.skills).length /
//         totalPosts
//       : 0;
//
//     const pctJobsWithSummary = totalPosts
//       ? candidatePosts.filter((p) => !!p.jobDescription?.job?.summaryJob)
//           .length / totalPosts
//       : 0;
//
//     const companiesWithSignals = await this.loadCompaniesWithSignalsCached(80);
//
//     const pctCompaniesCompleteHigh = companiesWithSignals.length
//       ? companiesWithSignals.filter((c) => c.signals.completenessScore >= 0.7)
//           .length / companiesWithSignals.length
//       : 0;
//
//     const reputableCompaniesCount = companiesWithSignals.filter(
//       (c) => (c.signals.avgRating ?? 0) >= 4 && c.signals.reviewCount >= 5,
//     ).length;
//
//     const featuredCompaniesCount = companiesWithSignals.filter(
//       (c) => c.signals.featuredPartner,
//     ).length;
//
//     const avgCompanyRating = (() => {
//       const ratings = companiesWithSignals
//         .map((c) => c.signals.avgRating)
//         .filter((x): x is number => x != null);
//       return ratings.length
//         ? ratings.reduce((a, b) => a + b, 0) / ratings.length
//         : null;
//     })();
//
//     /** ---------------- anomalies 7d ---------------- */
//     const anomalies = await this.computeAnomalies7d({
//       start7d,
//       start14d,
//       now,
//     });
//
//     return {
//       date: now.toISOString(),
//       supply: {
//         jobsOpen,
//         jobsNewToday,
//         jobsNew7d,
//         jobsNew30d,
//         jobsExpiringSoon3d,
//         jobsExpiredToday,
//         byIndustry,
//         byDomain,
//         byMajor,
//         byTypeJob,
//         byLocation,
//       },
//       demand: {
//         activeCandidates,
//         newCandidatesToday,
//         newCandidates7d,
//         appliesToday,
//         applies7d,
//         applies30d,
//         appliesPerJob,
//         candidatesPerJob,
//         funnel: {
//           viewed,
//           saved,
//           applied,
//           viewToApplyRate,
//           saveToApplyRate,
//         },
//       },
//       heat: {
//         hotJobs24h,
//         hotCompanies24h,
//         engagementTotals24h,
//       },
//       skillsAndSalary: {
//         topSkills,
//         salaryBands,
//         salaryMediansByIndustry,
//         salaryMediansByDomain,
//       },
//       quality: {
//         pctJobsWithSalary,
//         pctJobsWithSkills,
//         pctJobsWithSummary,
//         pctCompaniesCompleteHigh,
//         avgCompanyRating,
//         reputableCompaniesCount,
//         featuredCompaniesCount,
//       },
//       anomalies,
//     };
//   }
//
//   // NEW: build text cho market snapshot dùng cho embedding
//   private buildMarketSnapshotText(snapshot: MarketDailySnapshot): string {
//     const { supply, demand, heat, skillsAndSalary, quality } = snapshot;
//
//     const supplyLines = [
//       `Jobs open: ${supply.jobsOpen}`,
//       `Jobs new today: ${supply.jobsNewToday}`,
//       `Jobs new 7d: ${supply.jobsNew7d}`,
//       `Jobs new 30d: ${supply.jobsNew30d}`,
//       `Jobs expiring soon (3d): ${supply.jobsExpiringSoon3d}`,
//       `Jobs expired today: ${supply.jobsExpiredToday}`,
//     ];
//
//     const demandLines = [
//       `Active candidates: ${demand.activeCandidates}`,
//       `New candidates today: ${demand.newCandidatesToday}`,
//       `New candidates 7d: ${demand.newCandidates7d}`,
//       `Applies today: ${demand.appliesToday}`,
//       `Applies 7d: ${demand.applies7d}`,
//       `Applies 30d: ${demand.applies30d}`,
//       `Applies per job: ${demand.appliesPerJob.toFixed(2)}`,
//       `Candidates per job: ${demand.candidatesPerJob.toFixed(2)}`,
//       `View→Apply rate: ${(demand.funnel.viewToApplyRate * 100).toFixed(1)}%`,
//       `Save→Apply rate: ${(demand.funnel.saveToApplyRate * 100).toFixed(1)}%`,
//     ];
//
//     const heatLines = [
//       `Hot jobs 24h: ${heat.hotJobs24h.length}`,
//       `Hot companies 24h: ${heat.hotCompanies24h.length}`,
//       `Engagement 24h: views=${heat.engagementTotals24h.views}, saves=${heat.engagementTotals24h.saves}, applies=${heat.engagementTotals24h.applies}`,
//     ];
//
//     const skillsLines = [
//       `Top skills: ${skillsAndSalary.topSkills
//         .slice(0, 10)
//         .map((s) => `${s.skill}(${s.jobsMentioned})`)
//         .join(', ')}`,
//     ];
//
//     const qualityLines = [
//       `Jobs with salary: ${(quality.pctJobsWithSalary * 100).toFixed(1)}%`,
//       `Jobs with skills: ${(quality.pctJobsWithSkills * 100).toFixed(1)}%`,
//       `Jobs with summary: ${(quality.pctJobsWithSummary * 100).toFixed(1)}%`,
//       `Companies with high completeness: ${(quality.pctCompaniesCompleteHigh * 100).toFixed(1)}%`,
//       `Avg company rating: ${
//         quality.avgCompanyRating != null
//           ? quality.avgCompanyRating.toFixed(2)
//           : 'n/a'
//       }`,
//       `Reputable companies: ${quality.reputableCompaniesCount}`,
//       `Featured companies: ${quality.featuredCompaniesCount}`,
//     ];
//
//     return [
//       'SUPPLY',
//       ...supplyLines,
//       '',
//       'DEMAND',
//       ...demandLines,
//       '',
//       'HEAT',
//       ...heatLines,
//       '',
//       'SKILLS',
//       ...skillsLines,
//       '',
//       'QUALITY',
//       ...qualityLines,
//     ]
//       .filter((line) => line && line.trim().length > 0)
//       .join('\n');
//   }
//
//   async marketDaily(candidateLimit = 200) {
//     const safeCandidateLimit = Math.min(candidateLimit, 400);
//     const cacheKey = this.key(['ai', 'marketDailyV2', safeCandidateLimit]);
//
//     const cached = await this.cacheGet<unknown>(cacheKey);
//     if (cached !== null) return cached;
//
//     const pending = this.inFlightMarketDaily.get(cacheKey);
//     if (pending) return pending;
//
//     const work = (async (): Promise<unknown> => {
//       const snapshot = await this.buildMarketDailySnapshot(safeCandidateLimit);
//       const validated = marketDailySnapshotSchema.parse(snapshot);
//
//       // ===== NEW: Embedding layer cho market health =====
//       const anchorText =
//         'A healthy, balanced labor market: enough open jobs, steady job creation, reasonable competition, strong engagement, clear skills and salary signals, and high data quality and employer trust.';
//
//       const marketText = this.buildMarketSnapshotText(validated);
//
//       // mặc định trung tính (0.5) và chỉ dùng embeddings như soft prior
//       let marketHealthEmbeddingScore = 0.5;
//
//       if (marketText.trim().length > 0) {
//         try {
//           const [anchorVec, marketVec] = await this.embeddings.embed([
//             anchorText,
//             marketText,
//           ]);
//
//           const rawSim = this.cosineSimilarity(
//             anchorVec ?? [],
//             marketVec ?? [],
//           ); // [-1,1]
//           marketHealthEmbeddingScore = (rawSim + 1) / 2; // [0,1]
//         } catch (err: unknown) {
//           const msg = err instanceof Error ? err.message : String(err);
//           this.logger.warn(
//             `Embeddings unavailable for marketDaily; keep marketHealthEmbeddingScore=0.5. ${msg}`,
//           );
//         }
//       }
//
//       const system = {
//         role: 'system' as const,
//         content: [
//           'You are a labor market analyst for a recruiting platform.',
//           'Given a rich market snapshot, produce marketScore, summary, alerts, recommendations.',
//           '',
//           'Scoring MUST consider these weighted pillars:',
//           '1) Supply health & growth (30%)',
//           '2) Demand & competition (25%)',
//           '3) Engagement heat & funnel (20%)',
//           '4) Skills/salary trends (15%)',
//           '5) Data quality & trust (10%)',
//           '',
//           'You also receive embeddingHint.marketHealthEmbeddingScore in [0,1].',
//           'This is a semantic similarity score between the current market snapshot and an ideal, healthy, well-balanced labor market.',
//           'Use it as a SOFT prior for marketScore (e.g. to choose between borderline cases), but always respect the numeric signals in snapshot as the primary source of truth.',
//           '',
//           'Return ONLY valid JSON matching schema:',
//           JSON.stringify(aiMarketDailyOutputSchema.shape, null, 2),
//         ].join('\n'),
//       };
//
//       const userMsg = {
//         role: 'user' as const,
//         content: JSON.stringify(
//           {
//             snapshot: validated,
//             embeddingHint: {
//               marketHealthEmbeddingScore,
//             },
//           },
//           null,
//           2,
//         ),
//       };
//
//       const raw = await this.openrouter.chat([system, userMsg]);
//       const ai = this.parseAiMarketDailyOutput(raw);
//
//       // Giữ nguyên payload trả về cho FE để không phá vỡ contract
//       const payload = { snapshot: validated, ai };
//
//       await this.cacheSet(cacheKey, payload, 10 * 60 * 1000);
//       return payload;
//     })();
//
//     this.inFlightMarketDaily.set(cacheKey, work);
//     try {
//       return await work;
//     } finally {
//       this.inFlightMarketDaily.delete(cacheKey);
//     }
//   }
//
//   private parseAiMarketDailyOutput(raw: string) {
//     const extracted = this.extractFirstJsonObject(raw);
//     const repaired = this.repairCommonJsonIssues(extracted);
//
//     let parsed: unknown;
//     try {
//       parsed = JSON.parse(repaired);
//     } catch {
//       throw new InternalServerErrorException(
//         `AI returned invalid JSON (marketDaily). Head: ${raw.slice(0, 500)}`,
//       );
//     }
//
//     // 👇 NEW: nếu LLM trả { snapshot, ai: { ...thật... } } thì unwrap ra
//     if (this.isRecord(parsed)) {
//       const obj = parsed;
//
//       if (obj.ai && this.isRecord(obj.ai)) {
//         parsed = obj.ai;
//       } else if (obj.data && this.isRecord(obj.data)) {
//         // phòng trường hợp nó dùng key 'data'
//         parsed = obj.data;
//       }
//     }
//
//     return aiMarketDailyOutputSchema.parse(parsed);
//   }
//
//   private async computeAnomalies7d(args: {
//     start7d: Date;
//     start14d: Date;
//     now: Date;
//   }) {
//     const { start7d, start14d, now } = args;
//
//     const [currIndustry, prevIndustry] = await Promise.all([
//       this.prisma.jobPost.groupBy({
//         by: ['companyId'],
//         where: { postedDate: { gte: start7d, lt: now } },
//         _count: { _all: true },
//       }),
//       this.prisma.jobPost.groupBy({
//         by: ['companyId'],
//         where: { postedDate: { gte: start14d, lt: start7d } },
//         _count: { _all: true },
//       }),
//     ]);
//
//     const companyIds = Array.from(
//       new Set([
//         ...currIndustry.map((x) => x.companyId),
//         ...prevIndustry.map((x) => x.companyId),
//       ]),
//     );
//
//     const companies = await this.prisma.company.findMany({
//       where: { id: { in: companyIds } },
//       select: { id: true, industryCompany: true },
//     });
//
//     const industryByCompany = new Map<number, string | null>(
//       companies.map((c) => [c.id, safeTrim(c.industryCompany)]),
//     );
//
//     const currIndustryRoll = rollupByLabel(currIndustry, industryByCompany);
//     const prevIndustryRoll = rollupByLabel(prevIndustry, industryByCompany);
//
//     const { spikes: spikeIndustries7d, drops: dropIndustries7d } =
//       detectSpikeDrop(currIndustryRoll, prevIndustryRoll);
//
//     // Skills anomalies
//     const [currSkillsPosts, prevSkillsPosts] = await Promise.all([
//       this.prisma.jobPost.findMany({
//         where: { postedDate: { gte: start7d, lt: now } },
//         select: {
//           jobDescription: { select: { job: { select: { skills: true } } } },
//         },
//       }),
//       this.prisma.jobPost.findMany({
//         where: { postedDate: { gte: start14d, lt: start7d } },
//         select: {
//           jobDescription: { select: { job: { select: { skills: true } } } },
//         },
//       }),
//     ]);
//
//     const toCandidatePosts = (rows: typeof currSkillsPosts): CandidatePost[] =>
//       rows.map((p) => ({
//         id: 0,
//         postedDate: now,
//         validUntil: now,
//         company: {
//           id: 0,
//           name: null,
//           industryCompany: null,
//           location: null,
//           logoCompany: null,
//           CompanyPartner: [],
//         },
//         jobDescription: p.jobDescription as CandidatePost['jobDescription'],
//       }));
//
//     const currSkills = extractSkills(toCandidatePosts(currSkillsPosts));
//     const prevSkills = extractSkills(toCandidatePosts(prevSkillsPosts));
//
//     const currSkillRoll = countTokens(currSkills);
//     const prevSkillRoll = countTokens(prevSkills);
//
//     const { spikes: skillsSpike7d } = detectSpikeDrop(
//       currSkillRoll,
//       prevSkillRoll,
//       { spikeThreshold: 1.5, dropThreshold: 0.5, minBase: 1 },
//     );
//
//     return {
//       spikeIndustries7d,
//       dropIndustries7d,
//       skillsSpike7d,
//     };
//   }
// }
//
// /** ====== helpers (pure TS, no libs) ====== */
// type JsonValue = Prisma.JsonValue;
// type CompanyPartnerRow = { isFeatured: boolean | null };
//
// // thay cho CandidatePost type thủ công hiện tại:
// type CandidatePost = Prisma.JobPostGetPayload<{
//   select: {
//     id: true;
//     postedDate: true;
//     validUntil: true;
//     company: {
//       select: {
//         id: true;
//         name: true;
//         industryCompany: true;
//         location: true;
//         logoCompany: true;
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
//             skills: true;
//             salaryFrom: true;
//             salaryTo: true;
//             currency: true;
//             summaryJob: true;
//             nameJob: true; // dùng nameJob thay vì title (xem mục 2)
//           };
//         };
//       };
//     };
//   };
// }>;
//
// type HotJobRaw = {
//   jobPostId: number;
//   hotness24h: number;
//   deltaVsYesterday: number;
// };
//
// type HotCompanyRaw = {
//   companyId: number;
//   hotness24h: number;
//   deltaVsYesterday: number;
// };
//
// type TokenCountMap = Map<string, number>;
//
// type HotCompanyInfo = Prisma.CompanyGetPayload<{
//   select: {
//     id: true;
//     name: true;
//     logoCompany: true;
//     industryCompany: true;
//     location: true;
//     CompanyPartner: { select: { isFeatured: true } };
//   };
// }>;
//
// /** Row cho groupBy count */
// type GroupByCompanyCountRow = { companyId: number; _count: { _all: number } };
//
// /** Row tối giản để extract skills */
// type SkillsPostRow = Prisma.JobPostGetPayload<{
//   select: {
//     jobDescription: {
//       select: { job: { select: { skills: true } } };
//     };
//   };
// }>;
//
// type RollupKey = 'industry' | 'domain' | 'major' | 'typeJob' | 'locationKey';
//
// function rollupCount<T>(
//   arr: T[],
//   keyFn: (x: T) => string | null | undefined,
//   outKey: RollupKey,
// ) {
//   const map = new Map<string, number>();
//   for (const x of arr) {
//     const raw = keyFn(x);
//     const k = typeof raw === 'string' ? raw.trim() : '';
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
//
// function toTrimmedString(x: unknown): string | null {
//   return typeof x === 'string' ? x.trim() || null : null;
// }
//
// const safeTrim = (v: unknown): string | null => {
//   if (typeof v !== 'string') return null;
//   const t = v.trim();
//   return t.length ? t : null;
// };
//
// const isCompanyFeatured = (partners?: CompanyPartnerRow[] | null): boolean =>
//   !!partners?.some((p) => p.isFeatured);
//
// function normalizeLocationKey(loc: unknown): string | null {
//   if (!loc) return null;
//
//   if (typeof loc === 'string') return safeTrim(loc);
//
//   if (typeof loc === 'object') {
//     const anyLoc = loc as {
//       city?: unknown;
//       province?: unknown;
//       country?: unknown;
//     };
//     return (
//       safeTrim(anyLoc.city) ||
//       safeTrim(anyLoc.province) ||
//       safeTrim(anyLoc.country) ||
//       null
//     );
//   }
//
//   return null;
// }
//
// /** logoCompany là JsonValue -> rút URL string nếu có */
// function pickLogoUrl(logoCompany: JsonValue | null): string | null {
//   if (!logoCompany) return null;
//
//   if (Array.isArray(logoCompany)) {
//     const first = logoCompany.find((x) => typeof x === 'string');
//     return typeof first === 'string' ? first : null;
//   }
//
//   if (isRecord(logoCompany)) {
//     const url = logoCompany['url'];
//     return typeof url === 'string' ? url : null;
//   }
//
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
//     if (Array.isArray(skills)) {
//       for (const s of skills) if (typeof s === 'string') out.push(s.trim());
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
//     if (typeof skills === 'object') {
//       for (const v of Object.values(skills as Record<string, unknown>)) {
//         if (Array.isArray(v)) {
//           for (const s of v) if (typeof s === 'string') out.push(s.trim());
//         }
//       }
//     }
//   }
//
//   return out;
// }
//
// function topKWithGrowth(tokens: string[], _start7d: Date) {
//   // tokens: list tất cả skills xuất hiện trong 7 ngày gần nhất.
//   // _start7d: chưa dùng tới, nhưng giữ lại để sau này nếu muốn so
//   // 7d vs 7d trước đó thì chỉ cần sửa logic ở đây.
//
//   const freq = new Map<string, number>();
//
//   for (const raw of tokens) {
//     const t = raw.trim();
//     if (!t) continue;
//     freq.set(t, (freq.get(t) ?? 0) + 1);
//   }
//
//   const entries = [...freq.entries()];
//   if (entries.length === 0) return [];
//
//   // Tính median làm baseline
//   const counts = entries.map(([, c]) => c).sort((a, b) => a - b);
//   const mid = Math.floor(counts.length / 2);
//   const median =
//     counts.length % 2 === 0 ? (counts[mid - 1] + counts[mid]) / 2 : counts[mid];
//
//   const baseline = median || 1; // tránh chia cho 0
//
//   return entries
//     .sort((a, b) => b[1] - a[1]) // sort theo jobsMentioned desc
//     .slice(0, 15)
//     .map(([skill, jobsMentioned]) => {
//       const growthRaw = jobsMentioned / baseline - 1;
//       // Làm mượt: round 2 decimal
//       const growth7d = Math.round(growthRaw * 100) / 100;
//
//       return {
//         skill,
//         jobsMentioned,
//         growth7d,
//       };
//     });
// }
//
// function majorityCurrency(posts: CandidatePost[]): string | null {
//   const counts = new Map<string, number>();
//
//   for (const p of posts) {
//     const cur = p.jobDescription?.job?.currency;
//     if (typeof cur !== 'string') continue;
//     const c = cur.trim();
//     if (!c) continue;
//     counts.set(c, (counts.get(c) ?? 0) + 1);
//   }
//
//   let best: string | null = null;
//   let bestCount = 0;
//   for (const [cur, n] of counts.entries()) {
//     if (n > bestCount) {
//       best = cur;
//       bestCount = n;
//     }
//   }
//   return best;
// }
//
// function makeSalaryBands(vals: number[], currency: string) {
//   // nếu là USD thì dùng ngưỡng USD khác
//   const bands =
//     currency === 'USD'
//       ? [
//           { band: '<1k', min: 0, max: 1000 },
//           { band: '1–2k', min: 1000, max: 2000 },
//           { band: '2–4k', min: 2000, max: 4000 },
//           { band: '4k+', min: 4000, max: Infinity },
//         ]
//       : [
//           { band: '<10m', min: 0, max: 10_000_000 },
//           { band: '10–20m', min: 10_000_000, max: 20_000_000 },
//           { band: '20–40m', min: 20_000_000, max: 40_000_000 },
//           { band: '40m+', min: 40_000_000, max: Infinity },
//         ];
//
//   const out = bands.map((b) => ({ band: b.band, jobsCount: 0 }));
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
// ) {
//   // groupKey -> currency -> salaries[]
//   const map = new Map<string, Map<string, number[]>>();
//
//   for (const p of posts) {
//     const rawKey = keyFn(p);
//     const k = typeof rawKey === 'string' ? rawKey.trim() : '';
//     if (!k) continue;
//
//     const j = p.jobDescription?.job;
//     const sal = j?.salaryFrom ?? j?.salaryTo;
//     const cur = typeof j?.currency === 'string' ? j.currency.trim() : null;
//
//     if (typeof sal !== 'number' || !cur) continue;
//
//     let curMap = map.get(k);
//     if (!curMap) {
//       curMap = new Map<string, number[]>();
//       map.set(k, curMap);
//     }
//
//     const arr = curMap.get(cur) ?? [];
//     arr.push(sal);
//     curMap.set(cur, arr);
//   }
//
//   const res: Array<{
//     industry?: string;
//     domain?: string;
//     medianSalary: number;
//     currency: string;
//   }> = [];
//
//   for (const [k, curMap] of map.entries()) {
//     // chọn currency nhiều job nhất trong group
//     let bestCur: string | null = null;
//     let bestCount = -1;
//
//     for (const [cur, arr] of curMap.entries()) {
//       if (arr.length > bestCount) {
//         bestCount = arr.length;
//         bestCur = cur;
//       }
//     }
//     if (!bestCur) continue;
//
//     const arr = curMap.get(bestCur)!;
//     arr.sort((a, b) => a - b);
//     const mid = Math.floor(arr.length / 2);
//     const median = arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
//
//     res.push({
//       industry: k,
//       domain: k,
//       medianSalary: median,
//       currency: bestCur,
//     });
//   }
//
//   return res.sort((a, b) => b.medianSalary - a.medianSalary).slice(0, 10);
// }
//
// // ===== helpers for anomalies =====
//
// function rollupByLabel(
//   rows: GroupByCompanyCountRow[],
//   labelByCompanyId: Map<number, string | null>,
// ): TokenCountMap {
//   const map: TokenCountMap = new Map();
//   for (const r of rows) {
//     const label = labelByCompanyId.get(r.companyId);
//     if (!label) continue;
//     map.set(label, (map.get(label) ?? 0) + r._count._all);
//   }
//   return map;
// }
//
// function countTokens(tokens: string[]): TokenCountMap {
//   const map: TokenCountMap = new Map();
//   for (const t of tokens) map.set(t, (map.get(t) ?? 0) + 1);
//   return map;
// }
//
// function detectSpikeDrop(
//   curr: TokenCountMap,
//   prev: TokenCountMap,
//   opts?: { spikeThreshold?: number; dropThreshold?: number; minBase?: number },
// ) {
//   const spikeThreshold = opts?.spikeThreshold ?? 2;
//   const dropThreshold = opts?.dropThreshold ?? 0.5;
//   const minBase = opts?.minBase ?? 2;
//
//   const spikes: string[] = [];
//   const drops: string[] = [];
//
//   const keys = new Set([...curr.keys(), ...prev.keys()]);
//   for (const k of keys) {
//     const c = curr.get(k) ?? 0;
//     const p = prev.get(k) ?? 0;
//
//     if (p >= minBase) {
//       const ratio = c / p;
//       if (ratio >= spikeThreshold) spikes.push(k);
//       if (ratio <= dropThreshold) drops.push(k);
//     } else if (p === 0 && c >= minBase) {
//       spikes.push(k); // new spike from zero base
//     }
//   }
//
//   return { spikes, drops };
// }
import {
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import type { Cache } from 'cache-manager';
import { CACHE_MANAGER } from '@nestjs/cache-manager';

import { OpenRouterClient } from '../common-ai/openrouter.client';
// import {
//   ChatMessage,
//   HuggingFaceClient,
// } from '../common-ai/huggingface.client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AiJobRecommendationOutput,
  MarketDailySnapshot,
} from './schema/recommendation-ai.schema';
import {
  aiJobRecommendationOutputSchema,
  aiMarketDailyOutputSchema,
  aiTopCompaniesOutputSchema,
  marketDailySnapshotSchema,
} from '../shared/zod';
import { z } from 'zod';
import { Prisma } from '../../generated/prisma/client';
import { EmbeddingsClient } from '../common-ai/embeddings.client';

type FeedbackRow = {
  userFeedback: string | null;
  recommendation: {
    jobPostId: number | null;
    jobPost: {
      id: number;
      company: {
        name: string | null;
        industryCompany: string | null;
        typeCompany: string | null;
        sizeCompany: number | null;
      };
      jobDescription: {
        job: {
          nameJob: string | null;
          summaryJob: string | null;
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
type CompanyWithSignals = {
  id: number;
  name: string | null;
  industryCompany: string | null;
  typeCompany: string | null;
  sizeCompany: number | null;
  summaryCompany: string | null;
  overviewCompany: string | null;
  descriptionCompany: string | null;
  foundedYear: number | null;
  location: unknown;
  link: string | null;
  emailCompany: string | null;
  // bạn vẫn có thể có thêm field khác từ Prisma, type này chỉ yêu cầu tối thiểu
  signals: CompanySignals;
} & Record<string, unknown>;

type FeedbackSummary = {
  likes: FeedbackRow[];
  dislikes: FeedbackRow[];
  recentSignals: FeedbackRow[];
};

type BestJobGlobalCandidate = Prisma.JobPostGetPayload<{
  select: {
    id: true;
    postedDate: true;
    validUntil: true;
    company: {
      select: {
        id: true;
        name: true;
        typeCompany: true;
        industryCompany: true;
        sizeCompany: true;
        location: true; // Json?
        summaryCompany: true;
        logoCompany: true; // Json?
      };
    };
    jobDescription: {
      select: {
        job: {
          select: {
            nameJob: true;
            typeJob: true;
            domain: true;
            major: true;
            skills: true; // Json?
            experienceYearsMin: true;
            experienceYearsMax: true;
            salaryFrom: true;
            salaryTo: true;
            currency: true;
            summaryJob: true;
            numberOfHires: true;
          };
        };
      };
    };
  };
}>;

type BestJobGlobalCandidateWithEmbedding = BestJobGlobalCandidate & {
  embeddingScore: number;
};

type CompactJobForLLM = {
  id: number;
  postedDate: Date;
  validUntil: Date | null;
  embeddingScore: number;

  company: {
    id: number | null;
    name: string;
    industryCompany: string;
    typeCompany: string;
    sizeCompany: number | null;
    location: string;
  };

  job: {
    nameJob: string;
    typeJob: string;
    domain: string;
    major: string;
    summaryJob: string;
    skills: string;
    experienceYearsMin: number | null;
    experienceYearsMax: number | null;
    salaryFrom: number | null;
    salaryTo: number | null;
    currency: string;
    numberOfHires: number | null;
  };
};

@Injectable()
export class RecommendationAIService {
  private readonly logger = new Logger(RecommendationAIService.name);

  // Chống cache stampede trong 1 instance
  private readonly inFlightBestJobsGlobal = new Map<
    string,
    Promise<unknown[]>
  >();

  private readonly inFlightTopCompaniesFeatured = new Map<
    string,
    Promise<unknown[]>
  >();

  private readonly inFlightTopCompaniesReputable = new Map<
    string,
    Promise<unknown[]>
  >();

  private readonly inFlightMarketDaily = new Map<string, Promise<unknown>>();

  private readonly inFlightRecommendJobsForUser = new Map<
    string,
    Promise<unknown[]>
  >();
  constructor(
    private readonly prisma: PrismaService,
    private readonly openrouter: OpenRouterClient,
    private readonly embeddings: EmbeddingsClient,
    // private readonly huggingFaceClient: HuggingFaceClient,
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

  private clamp01(n: number): number {
    if (!Number.isFinite(n)) return 0;
    if (n < 0) return 0;
    if (n > 1) return 1;
    return n;
  }

  /**
   * Rescale value from [inMin,inMax] to [outMin,outMax] (defaults chosen so UI
   * doesn't collapse to a single ~50% line when we are in fallback mode).
   */
  private rescaleToRange(
    value: number,
    inMin: number,
    inMax: number,
    outMin = 0.35,
    outMax = 0.85,
  ): number {
    if (!Number.isFinite(value)) return (outMin + outMax) / 2;
    if (!Number.isFinite(inMin) || !Number.isFinite(inMax) || inMax <= inMin) {
      // no spread -> keep mid in the chosen range
      return (outMin + outMax) / 2;
    }
    const t = (value - inMin) / (inMax - inMin);
    return this.clamp01(outMin + t * (outMax - outMin));
  }

  /** Blend model score with a prior signal (e.g., embeddingScore). */
  private blendWithPrior(score: number, prior: number, priorWeight = 0.3) {
    const w = Math.max(0, Math.min(1, priorWeight));
    return this.clamp01(
      (1 - w) * this.clamp01(score) + w * this.clamp01(prior),
    );
  }

  /**
   * If scores are almost identical, spread them by rank (without re-ordering),
   * so FE will not show a constant ~50%.
   */
  private ensureScoreSpread<T extends { score: number }>(
    recs: T[],
    minSpread = 0.02,
    floor = 0.35,
    ceil = 0.95,
  ): T[] {
    if (recs.length <= 1) return recs;

    const scores = recs.map((r) => this.clamp01(r.score));
    const min = Math.min(...scores);
    const max = Math.max(...scores);

    if (max - min >= minSpread) return recs;

    const n = recs.length;
    return recs.map((r, i) => {
      // rank 0 -> ceil, last -> floor
      const t = n === 1 ? 0 : i / (n - 1);
      const nextScore = this.clamp01(ceil - t * (ceil - floor));
      return { ...r, score: nextScore };
    });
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

  private salvagePartialJobsJson(raw: string): unknown {
    // Bước 1: lấy block JSON chính & repair ngoặc
    const extracted = this.extractFirstJsonObject(raw);
    const repaired = this.repairCommonJsonIssues(extracted);

    // Bước 2: match tất cả object có "jobPostId"
    const jobObjRegex = /\{[^{}]*"jobPostId"[^{}]*\}/gs;
    const matches = repaired.match(jobObjRegex);

    if (!matches || matches.length === 0) {
      // Không cứu được gì, quăng lỗi gốc như cũ
      throw new InternalServerErrorException(
        `AI returned invalid JSON (jobs) and salvage failed. Head: ${raw.slice(
          0,
          500,
        )}`,
      );
    }

    // Bước 3: ghép lại thành array JSON chuẩn
    const arrText = `[${matches.join(',')}]`;

    let arr: unknown;
    try {
      arr = JSON.parse(arrText) as unknown;
    } catch {
      throw new InternalServerErrorException(
        `AI returned invalid JSON (jobs) and salvage parse failed. Head: ${raw.slice(
          0,
          500,
        )}`,
      );
    }

    // { recommendations: [...] } đúng schema expected phía sau
    return { recommendations: arr };
  }

  /** Parse AI output (Jobs) */
  private parseAiOutput(raw: string): AiJobRecommendationOutput {
    let parsedJson: unknown;

    const extracted = this.extractFirstJsonObject(raw);
    const repaired = this.repairCommonJsonIssues(extracted);

    try {
      // Thử parse như cũ
      parsedJson = JSON.parse(repaired) as unknown;
    } catch {
      // Nếu fail thì dùng salvage để cắt bỏ phần bị cụt ở cuối
      parsedJson = this.salvagePartialJobsJson(raw);
    }

    // Nếu LLM trả về array thuần thì wrap lại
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

    // Chuẩn hóa score -> [0,1]
    parsedJson = this.normalizeRecommendationsScores(parsedJson);

    // Zod validate như cũ
    return aiJobRecommendationOutputSchema.parse(parsedJson);
  }

  private salvagePartialCompaniesJson(raw: string): unknown {
    // B1: lấy block có ngoặc + sửa ngoặc đơn giản
    const extracted = this.extractFirstJsonObject(raw);
    const repaired = this.repairCommonJsonIssues(extracted);

    const companyObjRegex = /\{[^{}]*"companyId"[^{}]*\}/gs;

    // matches bây giờ là string[] | null
    let matches: string[] | null = repaired.match(companyObjRegex);

    // Trường hợp LLaMA dùng single quote: {'companyId': 1, 'score': 0.9}
    if (!matches || matches.length === 0) {
      const singleQuoteRegex = /\{[^{}]*'companyId'[^{}]*\}/gs;
      const sMatches = repaired.match(singleQuoteRegex);
      if (sMatches && sMatches.length > 0) {
        // chuyển ' thành " cho cả block
        matches = sMatches.map((m) => m.replace(/'/g, '"'));
      }
    }

    if (!matches || matches.length === 0) {
      throw new InternalServerErrorException(
        `AI returned invalid JSON (companies) and salvage failed. Head: ${raw.slice(0, 500)}`,
      );
    }

    const arrText = `[${matches.join(',')}]`;

    let arr: unknown;
    try {
      arr = JSON.parse(arrText);
    } catch {
      throw new InternalServerErrorException(
        `AI returned invalid JSON (companies) and salvage parse failed. Head: ${raw.slice(0, 500)}`,
      );
    }

    return { recommendations: arr };
  }

  /** Parse AI output (Companies) */
  private parseAiCompaniesOutput(raw: string): AiTopCompaniesOutput {
    let parsed: unknown;

    const extracted = this.extractFirstJsonObject(raw);
    const repaired = this.repairCommonJsonIssues(extracted);

    try {
      parsed = JSON.parse(repaired) as unknown;
    } catch {
      // NEW: thử cứu JSON từ các object chứa companyId
      parsed = this.salvagePartialCompaniesJson(raw);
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
  // NEW: build text cho 1 job
  private buildJobText(p: {
    company: {
      name: string | null;
      industryCompany: string | null;
      location: unknown;
    };
    jobDescription: {
      job: {
        nameJob: string | null;
        summaryJob: string | null;
        typeJob: string | null;
        domain: string | null;
        major: string | null;
        skills: unknown;
        experienceYearsMin: number | null;
        experienceYearsMax: number | null;
      } | null;
    } | null;
  }): string {
    const j = p.jobDescription?.job;
    const c = p.company;

    const skillsText = (() => {
      const s = j?.skills;
      if (!s) return '';

      // skills là array string
      if (Array.isArray(s)) {
        return s
          .filter((skill): skill is string => typeof skill === 'string')
          .join(', ');
      }

      // skills là string
      if (typeof s === 'string') return s;

      // skills là object Json bất kỳ
      if (this.isRecord(s)) {
        const collected = Object.values(s).flatMap((value) =>
          Array.isArray(value)
            ? value.filter((item): item is string => typeof item === 'string')
            : [],
        );

        if (!collected.length) return '';
        return collected.join(', ');
      }

      return '';
    })();

    const parts = [
      j?.nameJob,
      j?.summaryJob,
      `Type: ${j?.typeJob}`,
      `Domain: ${j?.domain}`,
      `Major: ${j?.major}`,
      `Skills: ${skillsText}`,
      `Experience: ${j?.experienceYearsMin ?? ''}-${j?.experienceYearsMax ?? ''} years`,
      `Company: ${c?.name}`,
      `Industry: ${c?.industryCompany}`,
      `Location: ${JSON.stringify(c?.location ?? '')}`,
    ];

    return parts.filter((x) => x && String(x).trim().length > 0).join('\n');
  }

  // NEW: build text cho user
  private buildUserText(
    user: {
      displayName: string | null;
      email: string | null;
      summaryPersonal: string | null;
      descriptionPersonal: string | null;
    },
    feedbackSummary: FeedbackSummary | null,
  ): string {
    const likes = feedbackSummary?.likes ?? [];

    const likedJobsText = (() => {
      if (!likes.length) return '';

      return likes
        .map((f) => {
          const job = f.recommendation?.jobPost?.jobDescription?.job;
          const company = f.recommendation?.jobPost?.company;

          const parts = [
            'Liked job:',
            job?.nameJob ?? '',
            job?.summaryJob ?? '',
            `Domain: ${job?.domain ?? ''}`,
            `Major: ${job?.major ?? ''}`,
            `Company: ${company?.name ?? ''}`,
            `Industry: ${company?.industryCompany ?? ''}`,
          ];

          return parts.filter(Boolean).join(' ');
        })
        .join('\n');
    })();

    const userLabel =
      user.displayName && user.displayName.trim().length > 0
        ? user.displayName
        : (user.email ?? '');

    const parts = [
      userLabel ? `User: ${userLabel}` : '',
      user.summaryPersonal,
      user.descriptionPersonal,
      likedJobsText,
    ];

    return parts.filter((x) => x && String(x).trim().length > 0).join('\n\n');
  }

  // NEW: cosine similarity + EmbeddingsClient
  private cosineSimilarity(a: number[], b: number[]): number {
    if (!a.length || !b.length || a.length !== b.length) return 0;

    let dot = 0;
    let na = 0;
    let nb = 0;

    for (let i = 0; i < a.length; i++) {
      const va = a[i];
      const vb = b[i];
      dot += va * vb;
      na += va * va;
      nb += vb * vb;
    }

    if (na === 0 || nb === 0) return 0;
    return dot / (Math.sqrt(na) * Math.sqrt(nb)); // [-1,1]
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
    if (cached !== null) return cached;

    // single-flight: chống “spam” embeddings/LLM khi nhiều request đồng thời
    const pending = this.inFlightRecommendJobsForUser.get(cacheKey);
    if (pending) return pending;

    const work = (async (): Promise<unknown[]> => {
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

      if (!user) {
        await this.cacheSet(cacheKey, [], 30 * 1000);
        return [];
      }

      const profileText = [user.summaryPersonal, user.descriptionPersonal]
        .filter(Boolean)
        .join('\n');

      const preferencesFromProfile = profileText
        ? {
            profileSummary: user.summaryPersonal ?? null,
            profileDescription: user.descriptionPersonal ?? null,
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
                      name: true,
                      industryCompany: true,
                      typeCompany: true,
                      sizeCompany: true,
                    },
                  },
                  jobDescription: {
                    select: {
                      job: {
                        select: {
                          nameJob: true,
                          summaryJob: true,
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

      const feedbackSummary: FeedbackSummary | null = feedbacks.length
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

      if (candidates.length === 0) {
        await this.cacheSet(cacheKey, [], 60 * 1000);
        return [];
      }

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

      const viewMap = new Map(
        viewsAgg.map((x) => [x.jobPostId, x._count._all]),
      );
      const saveMap = new Map(
        savesAgg.map((x) => [x.jobPostId, x._count._all]),
      );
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

      // prefilter nhẹ (heuristic) để giảm token + giảm gọi embeddings/LLM cho noise
      const scoredCandidates = candidatesWithSignals.map((p) => {
        const j = p.jobDescription?.job;
        const c = p.company;
        const sig = p.signals;

        let s = 0;
        if (p.postedDate) {
          const days =
            (Date.now() - new Date(p.postedDate).getTime()) / 86400000;
          if (days <= 3) s += 2;
          else if (days <= 7) s += 1;
        }
        if (j?.salaryFrom != null || j?.salaryTo != null) s += 1;
        if (j?.skills) s += 1;
        if (c?.summaryCompany) s += 1;
        if ((sig.views ?? 0) + (sig.saves ?? 0) + (sig.applies ?? 0) > 0)
          s += 1;

        return { p, s };
      });

      const prefiltered = scoredCandidates
        .sort((a, b) => b.s - a.s)
        .slice(0, 10)
        .map((x) => x.p);

      // ========= Embeddings layer (có fallback để tránh 503/local reload) =========
      const userText = this.buildUserText(
        {
          displayName: user.displayName ?? null,
          email: user.email ?? null,
          summaryPersonal: user.summaryPersonal ?? null,
          descriptionPersonal: user.descriptionPersonal ?? null,
        },
        feedbackSummary,
      );

      const jobTexts = prefiltered.map((p) => this.buildJobText(p));
      // Default fallback: nếu embeddings fail thì dùng heuristic (không để tất cả = 0.5)
      const heuristicById = new Map<number, number>(
        scoredCandidates.map((x) => [x.p.id, x.s]),
      );
      const heuristicVals = prefiltered.map(
        (p) => heuristicById.get(p.id) ?? 0,
      );
      const hMin = heuristicVals.length ? Math.min(...heuristicVals) : 0;
      const hMax = heuristicVals.length ? Math.max(...heuristicVals) : 1;

      let prefilteredByEmbedding = prefiltered.map((p) => ({
        ...p,
        // map heuristic -> [0.35,0.85] để UI có độ phân tán hợp lý khi fallback
        embeddingScore: this.rescaleToRange(
          heuristicById.get(p.id) ?? 0,
          hMin,
          hMax,
        ),
      }));

      let embeddingScoreById = new Map<number, number>(
        prefilteredByEmbedding.map((p) => [p.id, p.embeddingScore]),
      );

      try {
        const [userVec] = await this.embeddings.embed([userText]);
        const jobVecs = await this.embeddings.embed(jobTexts);

        prefilteredByEmbedding = prefiltered.map((p, idx) => {
          const v = jobVecs[idx] ?? [];
          const rawSim = this.cosineSimilarity(userVec ?? [], v); // [-1,1]
          const sim01 = (rawSim + 1) / 2; // [0,1]
          return { ...p, embeddingScore: sim01 };
        });

        // sort theo embeddingScore trước khi gửi cho LLM
        prefilteredByEmbedding.sort(
          (a, b) => b.embeddingScore - a.embeddingScore,
        );

        embeddingScoreById = new Map<number, number>(
          prefilteredByEmbedding.map((p) => [p.id, p.embeddingScore]),
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Embeddings unavailable for recommendJobsForUser; fallback to embeddingScore=0.5. ${msg}`,
        );
      }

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
          'You also receive candidateJobs[i].embeddingScore in [0,1].',
          'This is a soft prior measuring semantic similarity between user context and job content.',
          'Use embeddingScore as a supportive signal, not as the only factor.',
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
            candidateJobs: prefilteredByEmbedding,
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

      const raw = await this.openrouter.chat([system, userMsg]);
      const validated = this.parseAiOutput(raw);

      // Blend score với prior (embeddingScore). Nếu LLM trả điểm "phẳng" (thường 0.5),
      // thì prior sẽ tạo độ phân tán; sau đó ensureScoreSpread để tránh UI luôn ~50%.
      const blended = validated.recommendations.map((r) => ({
        ...r,
        score: this.blendWithPrior(
          r.score,
          embeddingScoreById.get(r.jobPostId) ?? 0.5,
          0.3,
        ),
      }));
      const adjustedRecommendations = this.ensureScoreSpread(blended);

      const hydrated = await this.hydrateRecommendations(
        adjustedRecommendations,
        false,
      );

      // Gắn embeddingScore vào response cuối
      const enriched = hydrated.map((item) => ({
        ...item,
        embeddingScore: embeddingScoreById.get(item.jobPostId) ?? null,
      }));

      // log (best-effort)
      try {
        await this.prisma.recommendationLog.createMany({
          data: enriched.map((r) => ({
            userId,
            jobPostId: r.jobPostId,
            model: 'bge-m3 + openai/gpt-oss-20b:free',
            embeddingScore: r.embeddingScore ?? null,
            finalScore: r.score,
          })),
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.warn(`recommendationLog.createMany failed: ${msg}`);
      }

      await this.cacheSet(cacheKey, enriched, 45 * 1000);
      return enriched;
    })();

    this.inFlightRecommendJobsForUser.set(cacheKey, work);
    try {
      return await work;
    } finally {
      this.inFlightRecommendJobsForUser.delete(cacheKey);
    }
  }

  private truncate(s: unknown, max = 240): string {
    if (typeof s !== 'string') return '';
    const t = s.trim();
    return t.length > max ? t.slice(0, max) + '…' : t;
  }

  private jsonToText(v: unknown): string {
    if (v == null) return '';
    if (typeof v === 'string') return v;

    // Primitive (không phải object) -> String an toàn với rule no-base-to-string
    if (
      typeof v === 'number' ||
      typeof v === 'boolean' ||
      typeof v === 'bigint' ||
      typeof v === 'symbol'
    ) {
      return String(v);
    }

    // Error -> lấy message để dễ debug
    if (v instanceof Error) {
      return v.message || 'Error';
    }

    // Object/Array -> stringify an toàn (xử lý circular)
    if (typeof v === 'object') {
      try {
        const seen = new WeakSet<object>();
        return JSON.stringify(v, (_key, value: unknown) => {
          if (typeof value === 'object' && value !== null) {
            if (seen.has(value)) return '[Circular]';
            seen.add(value);
          }
          return value;
        });
      } catch {
        return '[Unserializable object]';
      }
    }

    // function / undefined (hiếm gặp nếu v: unknown)
    return '';
  }

  private compactJobForLLM(
    p: BestJobGlobalCandidateWithEmbedding,
  ): CompactJobForLLM {
    const company = p.company;
    const job = p.jobDescription?.job;

    return {
      id: p.id,
      postedDate: p.postedDate,
      validUntil: p.validUntil ?? null,
      embeddingScore: p.embeddingScore,

      company: {
        id: company?.id ?? null,
        name: this.truncate(company?.name, 80),
        industryCompany: this.truncate(company?.industryCompany, 80),
        typeCompany: this.truncate(company?.typeCompany, 60),
        sizeCompany: company?.sizeCompany ?? null,
        // Company.location là Json? theo schema -> stringify rồi truncate
        location: this.truncate(this.jsonToText(company?.location), 120),
      },

      job: {
        nameJob: this.truncate(job?.nameJob, 90),
        typeJob: this.truncate(job?.typeJob, 40),
        domain: this.truncate(job?.domain, 60),
        major: this.truncate(job?.major, 60),

        summaryJob: this.truncate(job?.summaryJob, 320),

        // Job.skills là Json? theo schema -> stringify rồi truncate
        skills: this.truncate(this.jsonToText(job?.skills), 260),

        experienceYearsMin: job?.experienceYearsMin ?? null,
        experienceYearsMax: job?.experienceYearsMax ?? null,
        salaryFrom: job?.salaryFrom ?? null,
        salaryTo: job?.salaryTo ?? null,
        currency: this.truncate(job?.currency, 10),
        numberOfHires: job?.numberOfHires ?? null,
      },
    };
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
    if (cached !== null) return cached;

    // single-flight: nếu đang có 1 request tính toán, các request khác chờ chung promise đó
    const pending = this.inFlightBestJobsGlobal.get(cacheKey);
    if (pending) return pending;

    const work = (async (): Promise<unknown[]> => {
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

      // Nếu không có job, cache luôn để khỏi “spam” embeddings
      if (candidates.length === 0) {
        await this.cacheSet(cacheKey, [], 10 * 60 * 1000);
        return [];
      }

      // ========= Embedding layer (có fallback) =========
      const anchorText =
        'A globally attractive, high-quality job post: clear responsibilities, strong and modern tech stack, competitive salary, reputable and stable company, clear location and requirements.';
      // Default: nếu embeddings fail thì dùng heuristic (chất lượng + độ mới) thay vì 0.5 cố định
      const heuristicScores = candidates.map((p) => {
        const j = p.jobDescription?.job;
        const c = p.company;

        let s = 0;
        if (j?.summaryJob && String(j.summaryJob).trim().length > 30) s += 2;
        if (j?.skills) s += 1;
        if (j?.salaryFrom != null || j?.salaryTo != null) s += 1;
        if (c?.summaryCompany && String(c.summaryCompany).trim().length > 20)
          s += 1;

        const ageDays =
          (Date.now() - new Date(p.postedDate).getTime()) /
          (1000 * 60 * 60 * 24);
        // ưu tiên job mới hơn (0..~2 điểm)
        if (Number.isFinite(ageDays)) s += Math.max(0, 2 - ageDays / 15);

        return s;
      });

      const hsMin = heuristicScores.length ? Math.min(...heuristicScores) : 0;
      const hsMax = heuristicScores.length ? Math.max(...heuristicScores) : 1;

      let prefilteredByEmbedding: BestJobGlobalCandidateWithEmbedding[] =
        candidates.map((p, idx) => ({
          ...p,
          embeddingScore: this.rescaleToRange(
            heuristicScores[idx] ?? 0,
            hsMin,
            hsMax,
          ),
        }));

      try {
        const [anchorVec] = await this.embeddings.embed([anchorText]);
        const jobTexts = candidates.map((p) => this.buildJobText(p));
        const jobVecs = await this.embeddings.embed(jobTexts);

        const candidatesWithEmbedding = candidates.map((p, idx) => {
          const v = jobVecs[idx] ?? [];
          const rawSim = this.cosineSimilarity(anchorVec, v); // [-1, 1]
          const sim01 = (rawSim + 1) / 2; // [0, 1]
          return { ...p, embeddingScore: sim01 };
        });

        prefilteredByEmbedding = candidatesWithEmbedding
          .slice()
          .sort((a, b) => b.embeddingScore - a.embeddingScore)
          .slice(0, safeCandidateLimit);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `bestJobsGlobal: embeddings unavailable, fallback to neutral embeddingScore. ${msg}`,
        );
        // giữ prefilteredByEmbedding = neutral
      }

      // ========= LLM ranking như cũ =========
      const system = {
        role: 'system' as const,
        content: [
          'You are ranking the BEST job posts across the entire platform.',
          'This is GLOBAL (NON-PERSONALIZED) ranking.',
          'Do NOT use any user-specific preferences.',
          '',
          'You also receive candidateJobs[i].embeddingScore which is a scalar in [0,1]',
          'representing how similar the job content is to an ideal, globally attractive job post.',
          'Use embeddingScore as a soft prior for job quality, but still apply the other pillars below.',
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

      // const userMsg = {
      //   role: 'user' as const,
      //   content: JSON.stringify(
      //     {
      //       candidateJobs: prefilteredByEmbedding,
      //       constraints: {
      //         topK: safeLimit,
      //         preferRecent: true,
      //         preferClearSalary: true,
      //         preferCompleteCompanyProfile: true,
      //         maxReasons: 3,
      //         maxMatchedSignals: 4,
      //         diversifyDomains: true,
      //       },
      //     },
      //     null,
      //     2,
      //   ),
      // };
      //
      // const raw = await this.openrouter.chat([system, userMsg]);
      // const validated = this.parseAiOutput(raw);
      // const hydrated = await this.hydrateRecommendations(
      //   validated.recommendations,
      //   true,
      // );
      //
      // // Tăng TTL để giảm tần suất gọi embeddings/LLM (tuỳ bạn, 10p thường đủ)
      // await this.cacheSet(cacheKey, hydrated, 10 * 60 * 1000);
      // return hydrated;
      // ========= LLM ranking như cũ =========

      // 1) CHỈ CHỌN ÍT CANDIDATES ĐỂ GỬI LLM
      const llmCandidateLimit = Math.min(40, prefilteredByEmbedding.length);
      const candidateJobsCompact: CompactJobForLLM[] = prefilteredByEmbedding
        .slice(0, llmCandidateLimit)
        .map((p) => this.compactJobForLLM(p));

      const userMsg = {
        role: 'user' as const,
        content: JSON.stringify(
          {
            candidateJobs: candidateJobsCompact, // <-- COMPACT + LIMITED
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

      // 2) BỌC OPENROUTER BẰNG FALLBACK HEURISTIC
      let validated: AiJobRecommendationOutput;

      try {
        const raw = await this.openrouter.chat([system, userMsg]);
        validated = this.parseAiOutput(raw);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `bestJobsGlobal: LLM unavailable, fallback ranking. ${msg}`,
        );

        // Fallback: score ưu tiên embeddingScore + freshness
        const scored = prefilteredByEmbedding
          .slice()
          .sort((a, b) => {
            // embeddingScore [0,1]
            const sA = a.embeddingScore ?? 0.5;
            const sB = b.embeddingScore ?? 0.5;

            // freshness: postedDate càng mới càng tốt
            const tA = a.postedDate?.getTime?.() ?? 0;
            const tB = b.postedDate?.getTime?.() ?? 0;

            // trọng số: 0.8 embedding + 0.2 freshness
            const scoreA = sA * 0.8 + (tA / 1e13) * 0.2;
            const scoreB = sB * 0.8 + (tB / 1e13) * 0.2;

            return scoreB - scoreA;
          })
          .slice(0, safeLimit);

        validated = {
          recommendations: scored.map((x) => ({
            jobPostId: x.id,
            score: Math.max(0, Math.min(1, x.embeddingScore ?? 0.5)),
            reasons: [
              'High content quality prior',
              'Recently posted',
              'Still open',
            ],
            matchedSignals: ['global', 'recent', 'embedding_prior'],
          })),
        };
      }

      const priorById = new Map<number, number>(
        prefilteredByEmbedding.map((p) => [p.id, p.embeddingScore]),
      );

      const blended = validated.recommendations.map((r) => ({
        ...r,
        score: this.blendWithPrior(
          r.score,
          priorById.get(r.jobPostId) ?? 0.5,
          0.3,
        ),
      }));
      const adjustedRecommendations = this.ensureScoreSpread(blended);

      const hydrated = await this.hydrateRecommendations(
        adjustedRecommendations,
        true,
      );

      // TTL như bạn đang set
      await this.cacheSet(cacheKey, hydrated, 10 * 60 * 1000);
      return hydrated;
    })().finally(() => {
      this.inFlightBestJobsGlobal.delete(cacheKey);
    });

    this.inFlightBestJobsGlobal.set(cacheKey, work);
    return work;
  }

  // ============================================================
  // Companies APIs (with cache)
  // ============================================================

  // NEW: build text cho 1 company dùng cho embedding
  private buildCompanyText(c: CompanyWithSignals): string {
    const name = typeof c.name === 'string' ? c.name.trim() : '';
    const industry =
      typeof c.industryCompany === 'string' ? c.industryCompany.trim() : '';
    const type = typeof c.typeCompany === 'string' ? c.typeCompany.trim() : '';
    const summary =
      typeof c.summaryCompany === 'string' ? c.summaryCompany.trim() : '';
    const overview =
      typeof c.overviewCompany === 'string' ? c.overviewCompany.trim() : '';
    const description =
      typeof c.descriptionCompany === 'string'
        ? c.descriptionCompany.trim()
        : '';

    const locationKey = normalizeLocationKey(c.location);
    const size =
      typeof c.sizeCompany === 'number'
        ? `Size: ${c.sizeCompany} employees`
        : '';
    const founded =
      typeof c.foundedYear === 'number' ? `Founded year: ${c.foundedYear}` : '';

    const sig = c.signals;

    const engagementTotal = sig.views + sig.saves + sig.applies;
    const engagement =
      engagementTotal > 0
        ? `Engagement: views=${sig.views}, saves=${sig.saves}, applies=${sig.applies}`
        : '';

    const rating =
      typeof sig.avgRating === 'number'
        ? `Average rating: ${sig.avgRating.toFixed(1)}`
        : '';
    const reviews = sig.reviewCount > 0 ? `Reviews: ${sig.reviewCount}` : '';
    const openJobs = sig.openJobs > 0 ? `Open jobs: ${sig.openJobs}` : '';
    const featured = sig.featuredPartner ? 'Featured partner company' : '';
    const completeness = `Profile completeness: ${Math.round(
      sig.completenessScore * 100,
    )}%`;

    const parts = [
      name,
      industry ? `Industry: ${industry}` : null,
      type ? `Type: ${type}` : null,
      locationKey ? `Location: ${locationKey}` : null,
      size,
      founded,
      summary,
      overview,
      description,
      rating,
      reviews,
      openJobs,
      engagement,
      featured,
      completeness,
    ];

    return parts
      .filter((x): x is string => !!x && x.trim().length > 0)
      .join('\n');
  }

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
    if (cached !== null) return cached;

    const pending = this.inFlightTopCompaniesFeatured.get(cacheKey);
    if (pending) return pending;

    const work = (async (): Promise<unknown[]> => {
      const companiesWithSignals =
        await this.loadCompaniesWithSignalsCached(safeCandidateLimit);

      const prefiltered = companiesWithSignals
        .slice()
        .sort((a, b) => {
          const hotA = a.signals.views + a.signals.saves + a.signals.applies;
          const hotB = b.signals.views + b.signals.saves + b.signals.applies;
          return hotB - hotA;
        })
        .slice(0, 10);

      // ========= NEW: Embedding layer cho featured companies =========
      const anchorText =
        'A highly featured, hot employer on a job platform: strong engagement, many active job openings, reputable brand, attractive benefits, and a clear, complete company profile.';
      // Default fallback: nếu embeddings lỗi/timeout -> heuristic từ signals (không để tất cả = 0.5)
      const heuristicScores = prefiltered.map((c) => {
        const s = c.signals;
        const hot =
          Math.log1p(s.views) +
          1.5 * Math.log1p(s.saves) +
          2 * Math.log1p(s.applies) +
          0.5 * Math.log1p(s.openJobs);

        const rep =
          s.avgRating != null
            ? (s.avgRating / 5) * Math.log1p(s.reviewCount)
            : 0;

        const comp = 2 * s.completenessScore;
        const feat = s.featuredPartner ? 0.5 : 0;

        return hot + rep + comp + feat;
      });

      const hsMin = heuristicScores.length ? Math.min(...heuristicScores) : 0;
      const hsMax = heuristicScores.length ? Math.max(...heuristicScores) : 1;

      let prefilteredWithEmbedding = prefiltered.map((c, idx) => ({
        ...c,
        embeddingScore: this.rescaleToRange(
          heuristicScores[idx] ?? 0,
          hsMin,
          hsMax,
        ),
      }));

      try {
        const [anchorVec] = await this.embeddings.embed([anchorText]);

        const companyTexts = prefiltered.map((c) => this.buildCompanyText(c));
        const companyVecs = await this.embeddings.embed(companyTexts);

        prefilteredWithEmbedding = prefiltered.map((c, idx) => {
          const v = companyVecs[idx] ?? [];
          const rawSim = this.cosineSimilarity(anchorVec ?? [], v); // [-1, 1]
          const sim01 = (rawSim + 1) / 2; // [0, 1]
          return { ...c, embeddingScore: sim01 };
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Embeddings unavailable for topCompaniesFeatured; fallback to embeddingScore=0.5. ${msg}`,
        );
      }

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
          'You also receive candidateCompanies[i].embeddingScore in [0,1].',
          'This measures how similar the company profile text is to an ideal globally attractive featured employer.',
          'Use embeddingScore as a soft prior in addition to engagement and signals, not as the only factor.',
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
            candidateCompanies: prefilteredWithEmbedding,
            constraints: { topK: safeLimit },
          },
          null,
          2,
        ),
      };

      const raw = await this.openrouter.chat([system, userMsg]);
      const validated = this.parseAiCompaniesOutput(raw);

      const priorById = new Map<number, number>(
        prefilteredWithEmbedding.map((c) => [c.id, c.embeddingScore]),
      );

      const blended = validated.recommendations.map((r) => ({
        ...r,
        score: this.blendWithPrior(
          r.score,
          priorById.get(r.companyId) ?? 0.5,
          0.3,
        ),
      }));
      const adjustedRecommendations = this.ensureScoreSpread(blended);

      const hydrated = await this.hydrateCompanies(adjustedRecommendations);

      await this.cacheSet(cacheKey, hydrated, 5 * 60 * 1000);
      return hydrated;
    })();

    this.inFlightTopCompaniesFeatured.set(cacheKey, work);
    try {
      return await work;
    } finally {
      this.inFlightTopCompaniesFeatured.delete(cacheKey);
    }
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
    if (cached !== null) return cached;

    const pending = this.inFlightTopCompaniesReputable.get(cacheKey);
    if (pending) return pending;

    const work = (async (): Promise<unknown[]> => {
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
        .slice(0, 10);
      const anchorText =
        'A highly reputable, trustworthy long-term employer: strong employee reviews, positive workplace culture, stable operations, transparent policies, and a complete company profile.';
      // Default fallback: nếu embeddings lỗi/timeout -> heuristic từ signals (không để tất cả = 0.5)
      const heuristicScores = prefiltered.map((c) => {
        const s = c.signals;
        const hot =
          Math.log1p(s.views) +
          1.5 * Math.log1p(s.saves) +
          2 * Math.log1p(s.applies) +
          0.5 * Math.log1p(s.openJobs);

        const rep =
          s.avgRating != null
            ? (s.avgRating / 5) * Math.log1p(s.reviewCount)
            : 0;

        const comp = 2 * s.completenessScore;
        const feat = s.featuredPartner ? 0.5 : 0;

        return hot + rep + comp + feat;
      });

      const hsMin = heuristicScores.length ? Math.min(...heuristicScores) : 0;
      const hsMax = heuristicScores.length ? Math.max(...heuristicScores) : 1;

      let prefilteredWithEmbedding = prefiltered.map((c, idx) => ({
        ...c,
        embeddingScore: this.rescaleToRange(
          heuristicScores[idx] ?? 0,
          hsMin,
          hsMax,
        ),
      }));

      try {
        const [anchorVec] = await this.embeddings.embed([anchorText]);

        const companyTexts = prefiltered.map((c) => this.buildCompanyText(c));
        const companyVecs = await this.embeddings.embed(companyTexts);

        prefilteredWithEmbedding = prefiltered.map((c, idx) => {
          const v = companyVecs[idx] ?? [];
          const rawSim = this.cosineSimilarity(anchorVec ?? [], v); // [-1, 1]
          const sim01 = (rawSim + 1) / 2; // [0, 1]
          return { ...c, embeddingScore: sim01 };
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Embeddings unavailable for topCompaniesReputable; fallback to embeddingScore=0.5. ${msg}`,
        );
      }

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
          'You also receive candidateCompanies[i].embeddingScore in [0,1].',
          'This measures how similar the company profile text is to an ideal highly reputable employer.',
          'Use embeddingScore as a soft prior in addition to ratings, reviews, completeness and engagement, not as the only factor.',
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
            candidateCompanies: prefilteredWithEmbedding,
            constraints: { topK: safeLimit },
          },
          null,
          2,
        ),
      };

      const raw = await this.openrouter.chat([system, userMsg]);
      const validated = this.parseAiCompaniesOutput(raw);

      const priorById = new Map<number, number>(
        prefilteredWithEmbedding.map((c) => [c.id, c.embeddingScore]),
      );

      const blended = validated.recommendations.map((r) => ({
        ...r,
        score: this.blendWithPrior(
          r.score,
          priorById.get(r.companyId) ?? 0.5,
          0.3,
        ),
      }));
      const adjustedRecommendations = this.ensureScoreSpread(blended);

      const hydrated = await this.hydrateCompanies(adjustedRecommendations);

      await this.cacheSet(cacheKey, hydrated, 10 * 60 * 1000);
      return hydrated;
    })();

    this.inFlightTopCompaniesReputable.set(cacheKey, work);
    try {
      return await work;
    } finally {
      this.inFlightTopCompaniesReputable.delete(cacheKey);
    }
  }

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

  // NEW: build text cho market snapshot dùng cho embedding
  private buildMarketSnapshotText(snapshot: MarketDailySnapshot): string {
    const { supply, demand, heat, skillsAndSalary, quality } = snapshot;

    const supplyLines = [
      `Jobs open: ${supply.jobsOpen}`,
      `Jobs new today: ${supply.jobsNewToday}`,
      `Jobs new 7d: ${supply.jobsNew7d}`,
      `Jobs new 30d: ${supply.jobsNew30d}`,
      `Jobs expiring soon (3d): ${supply.jobsExpiringSoon3d}`,
      `Jobs expired today: ${supply.jobsExpiredToday}`,
    ];

    const demandLines = [
      `Active candidates: ${demand.activeCandidates}`,
      `New candidates today: ${demand.newCandidatesToday}`,
      `New candidates 7d: ${demand.newCandidates7d}`,
      `Applies today: ${demand.appliesToday}`,
      `Applies 7d: ${demand.applies7d}`,
      `Applies 30d: ${demand.applies30d}`,
      `Applies per job: ${demand.appliesPerJob.toFixed(2)}`,
      `Candidates per job: ${demand.candidatesPerJob.toFixed(2)}`,
      `View→Apply rate: ${(demand.funnel.viewToApplyRate * 100).toFixed(1)}%`,
      `Save→Apply rate: ${(demand.funnel.saveToApplyRate * 100).toFixed(1)}%`,
    ];

    const heatLines = [
      `Hot jobs 24h: ${heat.hotJobs24h.length}`,
      `Hot companies 24h: ${heat.hotCompanies24h.length}`,
      `Engagement 24h: views=${heat.engagementTotals24h.views}, saves=${heat.engagementTotals24h.saves}, applies=${heat.engagementTotals24h.applies}`,
    ];

    const skillsLines = [
      `Top skills: ${skillsAndSalary.topSkills
        .slice(0, 10)
        .map((s) => `${s.skill}(${s.jobsMentioned})`)
        .join(', ')}`,
    ];

    const qualityLines = [
      `Jobs with salary: ${(quality.pctJobsWithSalary * 100).toFixed(1)}%`,
      `Jobs with skills: ${(quality.pctJobsWithSkills * 100).toFixed(1)}%`,
      `Jobs with summary: ${(quality.pctJobsWithSummary * 100).toFixed(1)}%`,
      `Companies with high completeness: ${(quality.pctCompaniesCompleteHigh * 100).toFixed(1)}%`,
      `Avg company rating: ${
        quality.avgCompanyRating != null
          ? quality.avgCompanyRating.toFixed(2)
          : 'n/a'
      }`,
      `Reputable companies: ${quality.reputableCompaniesCount}`,
      `Featured companies: ${quality.featuredCompaniesCount}`,
    ];

    return [
      'SUPPLY',
      ...supplyLines,
      '',
      'DEMAND',
      ...demandLines,
      '',
      'HEAT',
      ...heatLines,
      '',
      'SKILLS',
      ...skillsLines,
      '',
      'QUALITY',
      ...qualityLines,
    ]
      .filter((line) => line && line.trim().length > 0)
      .join('\n');
  }

  async marketDaily(candidateLimit = 200) {
    const safeCandidateLimit = Math.min(candidateLimit, 400);
    const cacheKey = this.key(['ai', 'marketDailyV2', safeCandidateLimit]);

    const cached = await this.cacheGet<unknown>(cacheKey);
    if (cached !== null) return cached;

    const pending = this.inFlightMarketDaily.get(cacheKey);
    if (pending) return pending;

    const work = (async (): Promise<unknown> => {
      const snapshot = await this.buildMarketDailySnapshot(safeCandidateLimit);
      const validated = marketDailySnapshotSchema.parse(snapshot);

      // ===== NEW: Embedding layer cho market health =====
      const anchorText =
        'A healthy, balanced labor market: enough open jobs, steady job creation, reasonable competition, strong engagement, clear skills and salary signals, and high data quality and employer trust.';

      const marketText = this.buildMarketSnapshotText(validated);

      // mặc định: heuristic từ snapshot (để tránh score phẳng khi embeddings/LLM lỗi)
      let marketHealthEmbeddingScore = (() => {
        const q = validated.quality;
        const d = validated.demand;

        // 0..~6 (thô)
        let s = 0;
        s += q.pctJobsWithSalary + q.pctJobsWithSkills + q.pctJobsWithSummary;
        s += q.pctCompaniesCompleteHigh;

        if (q.avgCompanyRating != null) s += q.avgCompanyRating / 5;

        // balance: target candidatesPerJob ~ 5
        const target = 5;
        const c = d.candidatesPerJob;
        if (Number.isFinite(c) && c >= 0) {
          const dist = Math.abs(c - target) / (target + 10);
          s += Math.max(0, 1 - dist);
        }

        // cap
        return this.rescaleToRange(s, 0, 6.5, 0.35, 0.85);
      })();

      if (marketText.trim().length > 0) {
        try {
          const [anchorVec, marketVec] = await this.embeddings.embed([
            anchorText,
            marketText,
          ]);

          const rawSim = this.cosineSimilarity(
            anchorVec ?? [],
            marketVec ?? [],
          ); // [-1,1]
          marketHealthEmbeddingScore = (rawSim + 1) / 2; // [0,1]
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          this.logger.warn(
            `Embeddings unavailable for marketDaily; keep marketHealthEmbeddingScore=0.5. ${msg}`,
          );
        }
      }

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
          'You also receive embeddingHint.marketHealthEmbeddingScore in [0,1].',
          'This is a semantic similarity score between the current market snapshot and an ideal, healthy, well-balanced labor market.',
          'Use it as a SOFT prior for marketScore (e.g. to choose between borderline cases), but always respect the numeric signals in snapshot as the primary source of truth.',
          '',
          'Return ONLY valid JSON matching schema:',
          JSON.stringify(aiMarketDailyOutputSchema.shape, null, 2),
        ].join('\n'),
      };

      const userMsg = {
        role: 'user' as const,
        content: JSON.stringify(
          {
            snapshot: validated,
            embeddingHint: {
              marketHealthEmbeddingScore,
            },
          },
          null,
          2,
        ),
      };

      const raw = await this.openrouter.chat([system, userMsg]);
      const ai = this.parseAiMarketDailyOutput(raw);

      // Giữ nguyên payload trả về cho FE để không phá vỡ contract
      const payload = { snapshot: validated, ai };

      await this.cacheSet(cacheKey, payload, 10 * 60 * 1000);
      return payload;
    })();

    this.inFlightMarketDaily.set(cacheKey, work);
    try {
      return await work;
    } finally {
      this.inFlightMarketDaily.delete(cacheKey);
    }
  }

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

    // 👇 NEW: nếu LLM trả { snapshot, ai: { ...thật... } } thì unwrap ra
    if (this.isRecord(parsed)) {
      const obj = parsed;

      if (obj.ai && this.isRecord(obj.ai)) {
        parsed = obj.ai;
      } else if (obj.data && this.isRecord(obj.data)) {
        // phòng trường hợp nó dùng key 'data'
        parsed = obj.data;
      }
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
