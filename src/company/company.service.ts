import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ChatMessage, OpenRouterClient } from '../common-ai/openrouter.client';
import {
  aiCompanyDashboardAskOutputSchema,
  aiCompanyDashboardOutputSchema,
  aiCompanyJobIndexResponseSchema,
} from '../shared/zod';
import {
  AiCompanyDashboardAskInput,
  AiCompanyDashboardAskOutput,
  AiCompanyDashboardOutput,
  AiCompanyJobIndexRequest,
  AiCompanyJobIndexResponse,
} from './schema/company.schema';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { PartnershipType, ReviewStatus } from '../../generated/prisma/enums';
import { Prisma } from '../../generated/prisma/client';
import { EmbeddingsClient } from '../common-ai/embeddings.client';
// import {
//   ChatMessage,
//   HuggingFaceClient,
// } from '../common-ai/huggingface.client';

type IncludeFlags = Array<'reviews' | 'employees' | 'partners' | 'jobPosts'>;
@Injectable()
export class CompanyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly openRouterClient: OpenRouterClient,
    private readonly embeddings: EmbeddingsClient,
    // private readonly huggingFaceClient: HuggingFaceClient,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  private buildInclude(
    include?: IncludeFlags,
  ): Prisma.CompanyInclude | undefined {
    if (!include || include.length === 0) return undefined;
    return {
      CompanyReview: include.includes('reviews'),
      EmployeeCompany: include.includes('employees')
        ? { include: { user: true } }
        : false,
      CompanyPartner: include.includes('partners')
        ? { include: { partner: true } }
        : false,
      JobPost: include.includes('jobPosts'),
    };
  }

  async create(data: Prisma.CompanyCreateInput, include?: IncludeFlags) {
    return this.prisma.company.create({
      data,
      include: this.buildInclude(include),
    });
  }

  async list(params: {
    q?: string;
    industry?: string;
    sizeMin?: number;
    sizeMax?: number;
    foundedFrom?: number;
    foundedTo?: number;
    includeDeleted?: boolean;
    page: number;
    pageSize: number;
    sort: 'name:asc' | 'name:desc' | 'addedDate:asc' | 'addedDate:desc';
  }) {
    const {
      q,
      industry,
      sizeMin,
      sizeMax,
      foundedFrom,
      foundedTo,
      includeDeleted,
      page,
      pageSize,
      sort,
    } = params;

    const where: Prisma.CompanyWhereInput = {
      AND: [
        includeDeleted ? {} : { deletedDate: null },
        q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { overviewCompany: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {},
        industry ? { industryCompany: { equals: industry } } : {},
        sizeMin != null ? { sizeCompany: { gte: sizeMin } } : {},
        sizeMax != null ? { sizeCompany: { lte: sizeMax } } : {},
        foundedFrom != null ? { foundedYear: { gte: foundedFrom } } : {},
        foundedTo != null ? { foundedYear: { lte: foundedTo } } : {},
      ],
    };

    const orderBy =
      sort === 'name:asc'
        ? { name: 'asc' as const }
        : sort === 'name:desc'
          ? { name: 'desc' as const }
          : sort === 'addedDate:asc'
            ? { addedDate: 'asc' as const }
            : { addedDate: 'desc' as const };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.company.count({ where }),
      this.prisma.company.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          name: true,
          logoCompany: true,
          bannerCompany: true,
          emailCompany: true,
          industryCompany: true,
          sizeCompany: true,
          foundedYear: true,
          addedDate: true,
          deletedDate: true,
        },
      }),
    ]);

    return { total, page, pageSize, items };
  }

  async getById(id: number, include?: IncludeFlags) {
    const company = await this.prisma.company.findUnique({
      where: { id },
      include: this.buildInclude(include),
    });
    if (!company) throw new NotFoundException('Company không tồn tại');
    return company;
  }

  async update(
    id: number,
    data: Prisma.CompanyUpdateInput,
    include?: IncludeFlags,
  ) {
    if (!Number.isFinite(id) || id <= 0) {
      throw new BadRequestException('Invalid id');
    }
    await this.ensureCompany(id);
    return this.prisma.company.update({
      where: { id },
      data,
      include: this.buildInclude(include),
    });
  }

  async softDelete(id: number) {
    await this.ensureCompany(id);
    return this.prisma.company.update({
      where: { id },
      data: { deletedDate: new Date() },
      select: { id: true, deletedDate: true },
    });
  }

  async restore(id: number) {
    await this.ensureCompany(id);
    return this.prisma.company.update({
      where: { id },
      data: { deletedDate: null },
      select: { id: true, deletedDate: true },
    });
  }

  // ------- Reviews -------
  async listReviews(companyId: number) {
    await this.ensureCompany(companyId);
    return this.prisma.companyReview.findMany({
      where: { companyId, deletedDate: null, status: ReviewStatus.APPROVED },
      orderBy: { createdAt: 'desc' },
      include: {
        reviewer: {
          // <— JOIN user theo reviewerId
          select: {
            id: true,
            displayName: true,
            // tuỳ schema User của bạn có field gì thì select thêm ở đây
            // ví dụ: roleInCompany: true, email: true, avatarUrl: true
          },
        },
      },
    });
  }

  async createReview(
    companyId: number,
    dto: {
      reviewerId: number;
      rating?: number;
      title?: string;
      content?: string;
    },
  ) {
    await this.ensureCompany(companyId);
    return this.prisma.companyReview.create({
      data: { companyId, ...dto, status: ReviewStatus.PENDING },
    });
  }

  async updateReview(
    companyId: number,
    reviewId: number,
    data: Prisma.CompanyReviewUpdateInput,
  ) {
    await this.ensureCompany(companyId);
    return this.prisma.companyReview.update({
      where: { id: reviewId },
      data,
    });
  }

  async softDeleteReview(companyId: number, reviewId: number) {
    await this.ensureCompany(companyId);
    return this.prisma.companyReview.update({
      where: { id: reviewId },
      data: { deletedDate: new Date() },
      select: { id: true, deletedDate: true },
    });
  }

  // ------- Employees (bảng nối EmployeeCompany) -------
  async listEmployees(companyId: number) {
    await this.ensureCompany(companyId);
    return this.prisma.employeeCompany.findMany({
      where: { companyId },
      include: { user: true },
    });
  }

  async addEmployee(
    companyId: number,
    dto: { userId: number; roleInCompany?: string },
  ) {
    await this.ensureCompany(companyId);
    return this.prisma.employeeCompany.create({
      data: {
        companyId,
        userId: dto.userId,
        roleInCompany: dto.roleInCompany ?? null,
      },
    });
  }

  async removeEmployee(companyId: number, userId: number) {
    await this.ensureCompany(companyId);
    return this.prisma.employeeCompany.delete({
      where: { userId_companyId: { userId, companyId } }, // Prisma gen key từ @@id
    });
  }

  // ------- Partners (bảng nối CompanyPartner, composite PK) -------
  async listPartners(companyId: number) {
    await this.ensureCompany(companyId);
    return this.prisma.companyPartner.findMany({
      where: { companyId },
      include: { partner: true },
      orderBy: [
        { isFeatured: 'desc' },
        { sortOrder: 'asc' },
        { createdAt: 'desc' },
      ],
    });
  }

  async upsertPartner(
    companyId: number,
    dto: {
      // POST: tạo mới partner
      partner?: Prisma.PartnerCreateInput;
      // PATCH: cập nhật liên kết với partner đã có
      partnerId?: number;

      partnership?: PartnershipType;
      startedOn?: Date | null;
      endedOn?: Date | null;
      isActive?: boolean;
      isFeatured?: boolean;
      sortOrder?: number | null;
      notes?: string | null;
    },
  ) {
    await this.ensureCompany(companyId);

    return this.prisma.$transaction(async (tx) => {
      // 1) Xác định partnerId theo phương thức
      let partnerId = dto.partnerId;

      if (!partnerId) {
        // Flow POST: tạo Partner mới
        const created = await tx.partner.create({
          data: {
            name: dto.partner!.name,
            logoUrl: dto.partner!.logoUrl ?? null,
            website: dto.partner!.website ?? null,
            description: dto.partner!.description ?? null,
          },
        });
        partnerId = created.id; // Int autoincrement theo schema bạn đưa
      } else {
        // Flow PATCH: đảm bảo partner tồn tại
        const ok = await tx.partner.findUnique({
          where: { id: partnerId },
          select: { id: true },
        });
        if (!ok) throw new NotFoundException('Partner không tồn tại');
      }

      // 2) Upsert bản ghi liên kết theo composite key (companyId, partnerId)
      return tx.companyPartner.upsert({
        where: { companyId_partnerId: { companyId, partnerId: partnerId } },
        create: {
          companyId,
          partnerId: partnerId,
          partnership: dto.partnership,
          startedOn: dto.startedOn ?? null,
          endedOn: dto.endedOn ?? null,
          isActive: dto.isActive ?? true,
          isFeatured: dto.isFeatured ?? false,
          sortOrder: dto.sortOrder ?? null,
          notes: dto.notes ?? null,
        },
        update: {
          partnership: dto.partnership,
          startedOn: dto.startedOn ?? null,
          endedOn: dto.endedOn ?? null,
          isActive: dto.isActive ?? true,
          isFeatured: dto.isFeatured ?? false,
          sortOrder: dto.sortOrder ?? null,
          notes: dto.notes ?? null,
        },
        include: { partner: true },
      });
    });
  }

  async removePartner(companyId: number, partnerId: number) {
    await this.ensureCompany(companyId);
    await this.prisma.partner.delete({ where: { id: partnerId } });
    return this.prisma.companyPartner.delete({
      where: { companyId_partnerId: { companyId, partnerId } },
    });
  }

  // ------- JobPosts theo Company -------
  async listJobPosts(companyId: number) {
    await this.ensureCompany(companyId);
    return this.prisma.jobPost.findMany({
      where: { companyId },
      orderBy: { postedDate: 'desc' },
      include: {
        jobDescription: {
          include: {
            job: true,
          },
        },
        recruiter: true,
        hiringManager: true,
      },
    });
  }

  private async ensureCompany(id: number) {
    const ok = await this.prisma.company.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!ok) throw new NotFoundException('Company không tồn tại');
  }

  async buildCompanyDashboardSnapshot(
    companyId: number,
  ): Promise<CompanyDashboardSnapshot> {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        name: true,
        logoCompany: true,
        bannerCompany: true,
        emailCompany: true,
        industryCompany: true,
        typeCompany: true,
        sizeCompany: true,
        foundedYear: true,
        location: true,
        summaryCompany: true,
        descriptionCompany: true,
        addedDate: true,
      },
    });

    if (!company) {
      throw new NotFoundException('Company not found');
    }

    const jobPosts = await this.prisma.jobPost.findMany({
      where: { companyId },
      select: {
        id: true,
        status: true,
        postedDate: true,
        validUntil: true,
        jobDescription: {
          select: {
            job: {
              select: {
                salaryFrom: true,
                salaryTo: true,
                currency: true,
                // các trường khác có thể đã select: không sao
              },
            },
          },
        },
      },
    });

    const reviews = await this.prisma.companyReview.findMany({
      where: { companyId },
      select: {
        id: true,
        rating: true,
        status: true,
        title: true,
        content: true,
        createdAt: true,
      },
    });

    const employees = await this.prisma.employeeCompany.findMany({
      where: { companyId },
      select: {
        userId: true,
        roleInCompany: true,
      },
    });

    const partners = await this.prisma.companyPartner.findMany({
      where: { companyId },
      select: {
        partnerId: true,
        partnership: true,
        isActive: true,
      },
    });

    return {
      company: company as CompanySnapshotCompany,
      jobPosts: jobPosts as JobPostSnapshot[],
      reviews: reviews as ReviewSnapshot[],
      employees,
      partners,
    };
  }

  // Tổng view/save/apply cho toàn bộ job của 1 company
  // Tổng view / save / apply + số lượng ứng viên unique cho toàn bộ job của 1 company
  private async computeCompanyEngagementStats(companyId: number): Promise<{
    totalViews: number;
    totalSaves: number;
    totalApplies: number; // tổng lượt apply (số record ResumePersonal)
    totalApplicants: number; // số người đã từng apply (userId distinct)
  }> {
    // 1) Lấy tất cả jobPost thuộc company
    const jobPosts = await this.prisma.jobPost.findMany({
      where: { companyId },
      select: { id: true },
    });

    if (jobPosts.length === 0) {
      return {
        totalViews: 0,
        totalSaves: 0,
        totalApplies: 0,
        totalApplicants: 0,
      };
    }

    const jobPostIds = jobPosts.map((jp) => jp.id);

    // 2) Đếm view / save / applies + lấy danh sách ứng viên
    const [totalViews, totalSaves, applications] = await Promise.all([
      // model JobPostView { jobPostId Int ... }
      this.prisma.jobPostView.count({
        where: { jobPostId: { in: jobPostIds } },
      }),

      // model JobPostSave { jobPostId Int ... }
      this.prisma.jobPostSave.count({
        where: { jobPostId: { in: jobPostIds } },
      }),

      // model ResumePersonal { jobPostId Int, userId Int, ... }
      // → mỗi record = 1 lượt ứng tuyển vào 1 jobPost
      this.prisma.resumePersonal.findMany({
        where: { jobPostId: { in: jobPostIds } },
        select: { userId: true },
      }),
    ]);

    const totalApplies = applications.length;
    const totalApplicants = new Set(applications.map((a) => a.userId)).size;

    return {
      totalViews,
      totalSaves,
      totalApplies,
      totalApplicants,
    };
  }

  // Thêm trong class CompanyService (trước getAiDashboardForCompany):

  private computeCompanyDashboardStats(
    snapshot: CompanyDashboardSnapshot,
    engagementExtra?: {
      totalViews?: number;
      totalSaves?: number;
      totalApplies?: number;
      totalApplicants?: number;
    },
  ): {
    jobPosts: {
      total: number;
      open: number;
      closed: number;
      avgSalaryFrom: number | null;
      avgSalaryTo: number | null;
      currencyHint: string | null;
    };
    reviews: {
      avgRating: number | null;
      count: number;
    };
    engagement: {
      totalViews: number | null;
      totalSaves: number | null;
      totalApplies: number | null;
      totalApplicants: number | null;
    };
    scores: {
      hiringHealthScore: number | null;
      employerBrandScore: number | null;
    };
  } {
    const jobPosts = snapshot.jobPosts ?? [];
    const now = new Date();

    const isOpen = (p: JobPostSnapshot): boolean => {
      const status = (p.status ?? '').toString().toUpperCase();
      const validUntil = p.validUntil != null ? new Date(p.validUntil) : null;

      const dateOk = !validUntil || validUntil >= now;

      if (
        status.includes('CLOSED') ||
        status.includes('FILLED') ||
        status.includes('ARCHIVED')
      ) {
        return false;
      }

      if (
        status.includes('OPEN') ||
        status.includes('ACTIVE') ||
        status.includes('PUBLISH')
      ) {
        return dateOk;
      }

      return dateOk;
    };

    const total = jobPosts.length;
    const open = jobPosts.filter(isOpen).length;
    const closed = total - open;

    const salariesFrom: number[] = [];
    const salariesTo: number[] = [];
    const currencyCounts: Record<string, number> = {};

    for (const p of jobPosts) {
      const job = p.jobDescription?.job;
      if (!job) continue;

      if (typeof job.salaryFrom === 'number') {
        salariesFrom.push(job.salaryFrom);
      }
      if (typeof job.salaryTo === 'number') {
        salariesTo.push(job.salaryTo);
      }

      if (job.currency) {
        const cur = String(job.currency).toUpperCase();
        currencyCounts[cur] = (currencyCounts[cur] ?? 0) + 1;
      }
    }

    const avg = (arr: number[]): number | null =>
      arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;

    let currencyHint: string | null = null;
    let maxCount = 0;
    for (const [cur, cnt] of Object.entries(currencyCounts)) {
      if (cnt > maxCount) {
        maxCount = cnt;
        currencyHint = cur;
      }
    }

    // ---- reviews ----
    const reviews = snapshot.reviews ?? [];
    const ratingValues: number[] = [];

    for (const r of reviews) {
      if (r.rating == null) continue;
      if (r.status && r.status !== ReviewStatus.APPROVED) continue;
      ratingValues.push(r.rating);
    }

    const avgRating = avg(ratingValues);
    const count = ratingValues.length;

    // ---- engagement (hiện tại chỉ có totalApplies từ extra, views/saves để null) ----
    const engagement = {
      totalViews: engagementExtra?.totalViews ?? null,
      totalSaves: engagementExtra?.totalSaves ?? null,
      totalApplies: engagementExtra?.totalApplies ?? null,
      totalApplicants: engagementExtra?.totalApplicants ?? null,
    };

    // ---- scores (tính rất đơn giản từ rating + tỉ lệ job open/closed) ----
    let hiringHealthScore: number | null = null;
    let employerBrandScore: number | null = null;

    if (total > 0) {
      const fillRate = closed / total; // 0–1
      const openRatio = open / total; // 0–1

      // ví dụ: 60% trọng số từ fillRate, 40% từ số job còn mở (ít quá hoặc nhiều quá đều không tốt)
      const health = 60 * fillRate + 40 * (1 - Math.abs(openRatio - 0.5) * 2); // openRatio ~0.5 là “cân bằng”
      hiringHealthScore = Math.round(Math.max(0, Math.min(100, health)));
    }

    if (avgRating != null) {
      // map rating 0–5 → 40–100, cộng thêm bonus nhẹ theo số review
      const base = (avgRating / 5) * 60; // 0–60
      const bonus = count > 0 ? Math.min(40, Math.log10(count + 1) * 20) : 0; // 0–~40
      employerBrandScore = Math.round(Math.max(0, Math.min(100, base + bonus)));
    }

    return {
      jobPosts: {
        total,
        open,
        closed,
        avgSalaryFrom: avg(salariesFrom),
        avgSalaryTo: avg(salariesTo),
        currencyHint,
      },
      reviews: {
        avgRating,
        count,
      },
      engagement,
      scores: {
        hiringHealthScore,
        employerBrandScore,
      },
    };
  }

  /**
   * Build 1 câu text giàu thông tin cho mỗi job để gửi sang BGE-M3 embed.
   */
  private buildJobEmbeddingText(
    jobPost: JobPostSnapshot,
    company: CompanySnapshotCompany | null,
  ): string {
    const job = jobPost.jobDescription?.job ?? {};

    const nameJob =
      typeof (job as Record<string, unknown>)['nameJob'] === 'string'
        ? ((job as Record<string, unknown>)['nameJob'] as string)
        : null;

    const summaryJob =
      typeof (job as Record<string, unknown>)['summaryJob'] === 'string'
        ? ((job as Record<string, unknown>)['summaryJob'] as string)
        : null;

    const typeJob =
      typeof (job as Record<string, unknown>)['typeJob'] === 'string'
        ? ((job as Record<string, unknown>)['typeJob'] as string)
        : null;

    const domain =
      typeof (job as Record<string, unknown>)['domain'] === 'string'
        ? ((job as Record<string, unknown>)['domain'] as string)
        : null;

    const major =
      typeof (job as Record<string, unknown>)['major'] === 'string'
        ? ((job as Record<string, unknown>)['major'] as string)
        : null;

    const salaryFrom =
      typeof (job as Record<string, unknown>)['salaryFrom'] === 'number'
        ? ((job as Record<string, unknown>)['salaryFrom'] as number)
        : null;

    const salaryTo =
      typeof (job as Record<string, unknown>)['salaryTo'] === 'number'
        ? ((job as Record<string, unknown>)['salaryTo'] as number)
        : null;

    const currency =
      typeof (job as Record<string, unknown>)['currency'] === 'string'
        ? ((job as Record<string, unknown>)['currency'] as string)
        : null;

    const parts: string[] = [];

    if (nameJob) parts.push(nameJob);
    if (summaryJob) parts.push(summaryJob);
    if (typeJob) parts.push(`Type: ${typeJob}`);
    if (domain) parts.push(`Domain: ${domain}`);
    if (major) parts.push(`Major: ${major}`);

    if (salaryFrom != null || salaryTo != null) {
      parts.push(
        `Salary: ${salaryFrom ?? '?'}–${salaryTo ?? '?'}${
          currency ? ` ${currency}` : ''
        }`,
      );
    }

    if (company?.industryCompany) {
      parts.push(`Industry: ${company.industryCompany}`);
    }
    if (company?.typeCompany) {
      parts.push(`CompanyType: ${company.typeCompany}`);
    }
    if (company?.sizeCompany != null) {
      parts.push(`CompanySize: ${company.sizeCompany}`);
    }

    return parts.join(' | ');
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    const len = Math.min(a.length, b.length);
    if (len === 0) return 0;

    let dot = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < len; i += 1) {
      const va = a[i] ?? 0;
      const vb = b[i] ?? 0;
      dot += va * vb;
      normA += va * va;
      normB += vb * vb;
    }

    if (normA === 0 || normB === 0) return 0;
    return dot / Math.sqrt(normA * normB);
  }

  private averagePairwiseSimilarity(vectors: number[][]): number | null {
    const n = vectors.length;
    if (n < 2) return null;

    let sum = 0;
    let count = 0;

    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        sum += this.cosineSimilarity(vectors[i], vectors[j]);
        count += 1;
      }
    }

    if (count === 0) return null;
    return sum / count;
  }

  // --- Helper xử lý JSON từ AI, tái sử dụng logic giống RecommendationAiService ---
  private extractFirstJsonObject(raw: string): string {
    const s = raw.replace(/```json|```/g, '').trim();

    // tìm vị trí bắt đầu của { hoặc [
    const firstBrace = s.indexOf('{');
    const firstBracket = s.indexOf('[');

    const start =
      firstBrace === -1
        ? firstBracket
        : firstBracket === -1
          ? firstBrace
          : Math.min(firstBrace, firstBracket);

    if (start === -1) {
      // không tìm thấy { hoặc [, trả lại nguyên chuỗi
      return s;
    }

    // tìm vị trí kết thúc gần cuối (} hoặc ])
    const endBrace = s.lastIndexOf('}');
    const endBracket = s.lastIndexOf(']');
    const end = Math.max(endBrace, endBracket);

    if (end === -1 || end <= start) {
      return s.slice(start);
    }

    return s.slice(start, end + 1);
  }

  private repairCommonJsonIssues(raw: string): string {
    let s = raw.trim();

    // 1) Bỏ dấu phẩy thừa trước } hoặc ]
    //    ví dụ:  "items": [1, 2, 3, ] -> "items": [1, 2, 3]
    s = s.replace(/,\s*([}\]])/g, '$1');

    // 2) Cân bằng dấu ngoặc nhọn {}
    const openCurly = (s.match(/{/g) ?? []).length;
    const closeCurly = (s.match(/}/g) ?? []).length;
    if (closeCurly < openCurly) {
      s += '}'.repeat(openCurly - closeCurly);
    }

    // 3) Cân bằng dấu ngoặc vuông []
    const openSquare = (s.match(/\[/g) ?? []).length;
    const closeSquare = (s.match(/]/g) ?? []).length;
    if (closeSquare < openSquare) {
      s += ']'.repeat(openSquare - closeSquare);
    }

    return s;
  }

  private isDashboardWrapped(
    value: unknown,
  ): value is { dashboard: Record<string, unknown> } {
    if (
      typeof value !== 'object' ||
      value === null ||
      !('dashboard' in value)
    ) {
      return false;
    }

    const v = (value as { dashboard: unknown }).dashboard;
    return typeof v === 'object' && v !== null;
  }

  private isDataWrapped(
    value: unknown,
  ): value is { data: Record<string, unknown> } {
    if (typeof value !== 'object' || value === null || !('data' in value)) {
      return false;
    }

    const v = (value as { data: unknown }).data;
    return typeof v === 'object' && v !== null;
  }

  private unwrapAiDashboardRoot(parsed: unknown): unknown {
    if (this.isDashboardWrapped(parsed)) {
      return parsed.dashboard;
    }

    if (this.isDataWrapped(parsed)) {
      return parsed.data;
    }

    return parsed;
  }
  private finalizeDashboardResult(
    companyId: number,
    snapshotDate: string,
    snapshot: CompanyDashboardSnapshot,
    stats: ReturnType<CompanyService['computeCompanyDashboardStats']>,
    aiResult: AiCompanyDashboardOutput,
  ): AiCompanyDashboardOutput {
    const company = snapshot.company ?? ({} as CompanySnapshotCompany);

    // ===== 1. Metadata =====
    const baseMeta = aiResult.metadata ?? {};
    const metadata = {
      ...baseMeta,
      companyId,
      snapshotDate,
      companyName: baseMeta.companyName ?? company.name ?? 'N/A',
      logo: baseMeta.logo ?? company.logoCompany ?? null,
      banner: baseMeta.banner ?? company.bannerCompany ?? null,
      email:
        baseMeta.email ??
        (company.emailCompany as string | null | undefined) ??
        null,
    };

    // ===== 2. Overview =====
    const baseOverview = aiResult.overview ?? {};

    const locationsFromCompany = Array.isArray(company.location)
      ? company.location
      : company.location
        ? [String(company.location)]
        : undefined;

    const locations =
      locationsFromCompany ??
      (Array.isArray(baseOverview.locations)
        ? baseOverview.locations
        : undefined);

    const overview = {
      ...baseOverview,

      name: company.name ?? baseOverview.name ?? 'N/A',
      industry: company.industryCompany ?? baseOverview.industry ?? null,
      typeCompany: company.typeCompany ?? baseOverview.typeCompany ?? null,
      sizeCompany: company.sizeCompany ?? baseOverview.sizeCompany ?? null,
      locations,

      // nếu DB đã có summary/description thì giữ nguyên; AI chỉ fill khi DB trống
      summaryCompany:
        company.summaryCompany ?? baseOverview.summaryCompany ?? null,
      descriptionCompany:
        company.descriptionCompany ?? baseOverview.descriptionCompany ?? null,
      foundedYear: company.foundedYear ?? baseOverview.foundedYear ?? null,
    };

    // ===== 3. Metrics (kpis tổng) =====
    const baseMetrics = aiResult.metrics ?? {};

    const metrics = {
      // cho phép AI thêm field lặt vặt khác, nhưng
      // tất cả field numeric quan trọng đều bị override bằng DB/stats
      ...baseMetrics,

      // 🔢 Job & lương – chỉ từ DB
      totalJobPosts: stats.jobPosts.total,
      openJobPosts: stats.jobPosts.open,
      closedJobPosts: stats.jobPosts.closed,
      avgSalaryFrom: stats.jobPosts.avgSalaryFrom,
      avgSalaryTo: stats.jobPosts.avgSalaryTo,
      currencyHint: stats.jobPosts.currencyHint,

      // ⭐ Review – chỉ từ DB
      avgRating: stats.reviews.avgRating,
      reviewCount: stats.reviews.count,

      // 📈 Engagement – chỉ từ DB (hiện tại có thể là null nếu chưa implement)
      totalViews: stats.engagement.totalViews,
      totalSaves: stats.engagement.totalSaves,
      totalApplies: stats.engagement.totalApplies,
      totalApplicants: stats.engagement.totalApplicants,

      // 🎯 Score – tính bằng thuật toán backend từ stats, không dùng số AI
      hiringHealthScore: stats.scores.hiringHealthScore,
      employerBrandScore: stats.scores.employerBrandScore,
    };

    // ===== 4. Insights & Recommendations =====
    const jobInsights = aiResult.jobInsights ?? {
      topJobsByEngagement: [],
      jobsNeedingAttention: [],
    };

    // Clone recommendations từ AI (nếu có)
    const baseRec = aiResult.recommendations ?? {
      quickWins: [],
      strategicMoves: [],
      risksToWatch: [],
    };

    const quickWins: string[] = [...(baseRec.quickWins ?? [])];
    const strategicMoves: string[] = [...(baseRec.strategicMoves ?? [])];
    const risksToWatch: string[] = [...(baseRec.risksToWatch ?? [])];

    // --- Fallback rule-based recommendations khi AI không gửi gì ---
    const totalJobPosts = stats.jobPosts.total;
    const openJobPosts = stats.jobPosts.open;
    const closedJobPosts = stats.jobPosts.closed;
    const rating = stats.reviews.avgRating;
    const reviewCount = stats.reviews.count;

    const snapshotJobPosts = snapshot.jobPosts ?? [];
    const now = new Date();

    // Quick wins
    if (quickWins.length === 0) {
      if (totalJobPosts === 0) {
        quickWins.push(
          'Hiện công ty chưa có tin tuyển dụng nào trên hệ thống – hãy đăng ít nhất 1 job để AI có dữ liệu phân tích.',
        );
      } else {
        // 1) Job thiếu dải lương
        const withSalary = snapshotJobPosts.filter((p) => {
          const job = p.jobDescription?.job;
          return (
            job &&
            typeof job.salaryFrom === 'number' &&
            typeof job.salaryTo === 'number'
          );
        }).length;

        if (withSalary < totalJobPosts) {
          quickWins.push(
            `Bổ sung dải lương rõ ràng cho ${
              totalJobPosts - withSalary
            }/${totalJobPosts} job để tăng tỷ lệ ứng tuyển.`,
          );
        }

        // 2) Job sắp hết hạn trong 7 ngày
        const expiringSoon = snapshotJobPosts.filter((p) => {
          if (!p.validUntil) return false;

          const d =
            p.validUntil instanceof Date
              ? p.validUntil
              : new Date(p.validUntil as Date | string);

          if (Number.isNaN(d.getTime())) return false;

          const diffDays =
            (d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
          return diffDays >= 0 && diffDays <= 7;
        }).length;

        if (expiringSoon > 0) {
          quickWins.push(
            `${expiringSoon} job sẽ hết hạn trong 7 ngày tới – xem xét gia hạn hoặc boost lại các job này.`,
          );
        }
      }
    }

    // Strategic moves
    if (strategicMoves.length === 0) {
      if (!reviewCount || reviewCount < 5) {
        strategicMoves.push(
          'Xây chương trình khuyến khích nhân viên và ứng viên để lại review, nhằm cải thiện độ tin cậy của hồ sơ công ty.',
        );
      }

      if (openJobPosts > 5) {
        strategicMoves.push(
          'Ưu tiên hoá các job quan trọng nhất (key roles) và thiết lập ngân sách quảng bá riêng cho nhóm này.',
        );
      }
    }

    // Risks to watch
    if (risksToWatch.length === 0) {
      if (rating != null && rating < 3.5) {
        risksToWatch.push(
          'Điểm đánh giá công ty đang ở mức khá thấp – cần rà soát lại trải nghiệm phỏng vấn và môi trường làm việc.',
        );
      }

      if (openJobPosts > 0 && closedJobPosts === 0) {
        risksToWatch.push(
          'Chưa có job nào được đánh dấu là đã tuyển xong – kiểm tra lại quy trình cập nhật trạng thái job để dữ liệu tuyển dụng phản ánh đúng thực tế.',
        );
      }
    }

    const recommendations = {
      quickWins,
      strategicMoves,
      risksToWatch,
    };

    // ===== 5. JobPostsList (luôn có, kể cả [] ) =====
    const jobPostsList = (snapshot.jobPosts ?? []).map((p) => {
      const job = p.jobDescription?.job ?? {};

      const toIso = (value: unknown, fallbackIso: string): string => {
        if (!value) return fallbackIso;

        let input: string | number | Date;
        if (value instanceof Date) {
          input = value;
        } else if (typeof value === 'string' || typeof value === 'number') {
          input = value;
        } else {
          return fallbackIso;
        }

        const d = new Date(input);
        if (Number.isNaN(d.getTime())) return fallbackIso;
        return d.toISOString();
      };

      return {
        id: p.id,
        status: p.status ?? 'OPEN',
        postedDate: toIso(p.postedDate, snapshotDate),
        validUntil: toIso(p.validUntil, snapshotDate),
        salaryFrom: typeof job.salaryFrom === 'number' ? job.salaryFrom : null,
        salaryTo: typeof job.salaryTo === 'number' ? job.salaryTo : null,
      };
    });

    // ===== 6. Charts =====

    // 6.1 Job status (open / closed) – dùng lại stats để đồng bộ
    const jobStatus = {
      open: stats.jobPosts.open,
      closed: stats.jobPosts.closed,
    };

    // 6.2 Posting timeline: { "YYYY-MM-DD": count }
    const postingTimeline: Record<string, number> = {};
    for (const p of snapshot.jobPosts ?? []) {
      const rawDate = p.postedDate;
      if (!rawDate) continue;

      let d: Date;
      if (rawDate instanceof Date) {
        d = rawDate;
      } else {
        {
          const parsed = new Date(rawDate);
          {
            if (Number.isNaN(parsed.getTime())) continue;
            d = parsed;
          }
        }
      }

      const key = d.toISOString().slice(0, 10); // YYYY-MM-DD
      postingTimeline[key] = (postingTimeline[key] ?? 0) + 1;
    }

    // 6.3 Salary distributions
    type SnapshotJob = {
      salaryFrom?: number | null;
      salaryTo?: number | null;
      currency?: string | null;
      [key: string]: unknown;
    };

    const collectSalaries = (
      selector: (job: SnapshotJob) => number | null | undefined,
    ): number[] => {
      const values: number[] = [];
      for (const p of snapshot.jobPosts ?? []) {
        const job = p.jobDescription?.job as SnapshotJob | null | undefined;
        if (!job) continue;
        const v = selector(job);
        if (typeof v === 'number' && Number.isFinite(v)) {
          values.push(v);
        }
      }
      return values;
    };

    const salaryFromValues = collectSalaries((job) => job.salaryFrom ?? null);
    const salaryToValues = collectSalaries((job) => job.salaryTo ?? null);

    type SalaryBucket = {
      bucket: string;
      count: number;
      avg: number;
    };

    const buildSalaryBuckets = (values: number[]): SalaryBucket[] => {
      if (!values.length) return [];

      const currency = stats.jobPosts.currencyHint ?? null;
      const label = (raw: string): string =>
        currency ? `${raw} ${currency}` : raw;

      // giống sample: <1000, 1000–2000, 2000+
      const defs = [
        {
          label: label('<1000'),
          min: Number.NEGATIVE_INFINITY,
          max: 1000,
        },
        {
          label: label('1000-2000'),
          min: 1000,
          max: 2000,
        },
        {
          label: label('2000+'),
          min: 2000,
          max: Number.POSITIVE_INFINITY,
        },
      ];

      const acc = defs.map((d) => ({
        label: d.label,
        min: d.min,
        max: d.max,
        sum: 0,
        count: 0,
      }));

      for (const v of values) {
        for (const bucket of acc) {
          if (v >= bucket.min && v < bucket.max) {
            bucket.sum += v;
            bucket.count += 1;
            break;
          }
        }
      }

      return acc
        .filter((b) => b.count > 0)
        .map((b) => ({
          bucket: b.label,
          count: b.count,
          avg: b.sum / b.count,
        }));
    };

    const salaryDistributionFrom = buildSalaryBuckets(salaryFromValues);
    const salaryDistributionTo = buildSalaryBuckets(salaryToValues);

    const charts = {
      jobStatus,
      salaryDistributionFrom,
      salaryDistributionTo,
      postingTimeline,
    };

    // ===== 7. Kết quả cuối cùng trả về FE =====
    return {
      ...aiResult,
      companyId,
      snapshotDate,
      overview,
      metrics,
      jobInsights,
      recommendations,
      metadata,
      jobPostsList,
      charts,
    };
  }

  async getAiDashboardForCompany(
    companyId: number,
  ): Promise<AiCompanyDashboardOutput> {
    const cacheKey = `company:ai-dashboard:v1:${companyId}`;

    // 0) Thử lấy từ cache trước
    const cached = await this.cache.get<AiCompanyDashboardOutput>(cacheKey);

    if (cached) {
      return cached;
    }

    // 1) Lấy snapshot dữ liệu thô của company
    const [snapshot, engagement] = await Promise.all([
      this.buildCompanyDashboardSnapshot(companyId),
      this.computeCompanyEngagementStats(companyId),
    ]);
    const snapshotDate = new Date().toISOString();
    const stats = this.computeCompanyDashboardStats(snapshot, engagement);

    // 1b) Tính thêm semantic stats bằng BGE-M3
    const jobEmbeddingTexts = snapshot.jobPosts
      .slice(0, 50) // tránh gọi embedding quá nhiều job 1 lần
      .map((p) => this.buildJobEmbeddingText(p, snapshot.company))
      .filter((t) => t.trim().length > 0);

    const semanticStats =
      jobEmbeddingTexts.length >= 2
        ? {
            jobEmbeddingAvgSimilarity: this.averagePairwiseSimilarity(
              await this.embeddings.embed(jobEmbeddingTexts),
            ),
          }
        : {
            jobEmbeddingAvgSimilarity: null,
          };

    // 2) Chuẩn bị prompt cho OpenRouter (system + user)
    const systemMessage: ChatMessage = {
      role: 'system',
      content: [
        'You are a senior HR-analytics and business-intelligence assistant for a recruitment platform.',
        'Your job: given data for ONE company, produce a rich, well-structured AI company dashboard JSON with insights and recommendations **only** based on that data.',
        '',
        'Input (user message) is a JSON object with this shape:',
        '{',
        '  companyId: number,',
        '  snapshotDate: string (ISO),',
        '  snapshot: {',
        '    company: {...},',
        '    jobPosts: JobPostSnapshot[],',
        '    reviews: ReviewSnapshot[],',
        '    employees: EmployeeSnapshot[],',
        '    partners: PartnerSnapshot[],',
        '  },',
        '  precomputedStats: {',
        '    jobPosts: {...},',
        '    reviews: {...},',
        '    engagement: {...},',
        '    scores: {...},',
        '    semantics?: {',
        '      jobEmbeddingAvgSimilarity: number | null',
        '    }',
        '  }',
        '',
        'DATA RULES (CRITICAL):',
        '- Treat `snapshot` and `precomputedStats` as the ONLY source of truth.',
        '- Do NOT invent, guess, or estimate any numeric values (counts, salaries, ratings, views, saves, applies, scores, etc.).',
        '- Whenever you need a numeric metric, read it directly from `snapshot` or `precomputedStats`.',
        '- If a numeric value is not present in the input, set the field to null or omit the field instead of guessing.',
        '- You may freely generate explanatory TEXT (insights, explanations, recommendations) as long as it is logically consistent with the input data.',
        '',
        'OUTPUT JSON RULES:',
        '- Return exactly ONE JSON object. No markdown, no ```json``` fences.',
        '- The root object must conform to `aiCompanyDashboardOutputSchema` (keys like `overview`, `metrics`, `jobInsights`, `recommendations`, `metadata`, `charts`, etc.).',
        '- Do NOT wrap the result inside extra keys such as `"data"` or `"dashboard"`.',
        '- Do NOT include comments.',
        '- Do NOT leave trailing commas.',
        '- All string values must be single line; use \\n for line breaks.',
        '',
        'CONTENT GUIDELINES:',
        '- Use `precomputedStats.jobPosts` to summarise total jobs, open vs closed roles, and salary bands.',
        '- Use `precomputedStats.reviews` and `snapshot.reviews` to talk about employer reputation, but never change numeric ratings or review counts.',
        '- Use `precomputedStats.engagement` and `precomputedStats.scores` only as-is; do not modify the numbers, only interpret them.',
        "- If `precomputedStats.semantics.jobEmbeddingAvgSimilarity` is present, interpret it as the average cosine similarity between job embeddings (0–1, higher = more similar portfolio). Use it to comment on how diverse or concentrated the company's roles are, but never change the number itself.",
        '- Use `snapshot.jobPosts` to highlight interesting jobs (e.g. very high/low salaries, roles close to expiry, jobs missing salary ranges).',
        '- Put high-level narrative and explanations into `jobInsights` (for example, clusters of roles, hiring trends, issues).',
        '- Put concrete next-step suggestions into `recommendations.quickWins`, `recommendations.strategicMoves`, and `recommendations.risksToWatch` as short, action-oriented strings.',
        '- Prefer concise, data-linked insights over generic HR advice.',
        '',
        'If a metric is missing in the input, leave it null or omit it, but still provide detailed, data-grounded insights and recommendations.',
      ].join('\n'),
    };

    const precomputedStats = {
      ...stats,
      semantics: semanticStats,
    };

    const userPayload = {
      companyId,
      snapshotDate,
      snapshot,
      precomputedStats,
    };

    const userMessage: ChatMessage = {
      role: 'user',
      content: JSON.stringify(userPayload, null, 2),
    };

    // 3) Gọi OpenRouter
    const raw = await this.openRouterClient.chat([systemMessage, userMessage]);

    // 4) Chuẩn hoá & "repair" JSON từ AI
    const extracted = this.extractFirstJsonObject(raw);

    let parsed: unknown;
    try {
      parsed = JSON.parse(extracted);
    } catch (err1) {
      const repaired = this.repairCommonJsonIssues(extracted);

      try {
        parsed = JSON.parse(repaired);
      } catch (err2) {
        // Fallback root: không dùng output AI, chỉ giữ meta cơ bản
        const fallbackRoot = {
          companyId,
          snapshotDate,
          overview: {},
          metrics: {},
          jobInsights: {},
          recommendations: {
            quickWins: [],
            strategicMoves: [],
            risksToWatch: [],
          },
          metadata: {},
        };

        const aiResult = aiCompanyDashboardOutputSchema.parse(fallbackRoot);
        const result = this.finalizeDashboardResult(
          companyId,
          snapshotDate,
          snapshot,
          stats,
          aiResult,
        );

        await this.cache.set<AiCompanyDashboardOutput>(cacheKey, result);
        return result;
      }
    }

    // 5) Normalize shape từ AI
    const unwrapped = this.unwrapAiDashboardRoot(parsed);

    const rootWithMeta =
      typeof unwrapped === 'object' && unwrapped !== null
        ? {
            ...(unwrapped as Record<string, unknown>),
            companyId,
            snapshotDate,
          }
        : {
            companyId,
            snapshotDate,
          };

    const aiResult = aiCompanyDashboardOutputSchema.parse(rootWithMeta);

    const result = this.finalizeDashboardResult(
      companyId,
      snapshotDate,
      snapshot,
      stats,
      aiResult,
    );

    await this.cache.set<AiCompanyDashboardOutput>(cacheKey, result);
    return result;
  }

  private vectorLiteral(vec: number[]): string {
    // pgvector accepts '[1,2,3]'::vector
    return `[${vec.map((n) => Number(n).toFixed(8)).join(',')}]`;
  }

  private normalizeText(v: unknown): string {
    return typeof v === 'string' ? v : '';
  }

  private buildJobRagText(row: {
    id: number;
    postedDate: Date;
    status: string | null;
    jobDescription: {
      id: number;
      primitiveSkills: string | null;
      requirementMandatory: string | null;
      describeJob: string | null;
      job: {
        id: number;
        nameJob: string | null;
        domain: string | null;
        major: string | null;
        skills: Prisma.JsonValue | null;
        summaryJob: string | null;
      } | null;
    } | null;
  }): string {
    const jd = row.jobDescription;
    const job = jd?.job;
    const skillsJson = job?.skills != null ? JSON.stringify(job.skills) : '';
    return [
      `JobPostId: ${row.id}`,
      `PostedDate: ${row.postedDate.toISOString()}`,
      `Status: ${row.status ?? ''}`,
      `Title: ${job?.nameJob ?? ''}`,
      `Domain: ${job?.domain ?? ''}`,
      `Major: ${job?.major ?? ''}`,
      `SkillsJson: ${skillsJson}`,
      `PrimitiveSkills: ${this.normalizeText(jd?.primitiveSkills)}`,
      `RequirementMandatory: ${this.normalizeText(jd?.requirementMandatory)}`,
      `DescribeJob: ${this.normalizeText(jd?.describeJob)}`,
      `SummaryJob: ${this.normalizeText(job?.summaryJob)}`,
    ]
      .filter((s) => s.trim().length > 0)
      .join('\n');
  }

  /**
   * AI Q&A cho dashboard:
   * - Nếu câu hỏi mơ hồ: trả `status=needs_clarification` + followUpQuestions.
   * - Nếu đủ rõ: trả `answer` + evidence (metric/job liên quan).
   */
  async indexCompanyJobsForAi(
    companyId: number,
    req: AiCompanyJobIndexRequest,
  ): Promise<AiCompanyJobIndexResponse> {
    const rebuild = Boolean(req.rebuild);
    const limit = req.limit ?? 2000;

    // Pull jobs for the company
    const jobPosts = await this.prisma.jobPost.findMany({
      where: { companyId },
      include: {
        jobDescription: {
          include: {
            job: true,
          },
        },
      },
      orderBy: { postedDate: 'desc' },
      take: limit,
    });

    const totalJobPosts = jobPosts.length;
    if (totalJobPosts === 0) {
      return aiCompanyJobIndexResponseSchema.parse({
        companyId,
        totalJobPosts: 0,
        indexed: 0,
        skipped: 0,
        updatedAt: new Date().toISOString(),
      });
    }

    // Decide which to embed
    const existing = rebuild
      ? new Set<number>()
      : new Set(
          (
            await this.prisma.jobPostEmbedding.findMany({
              where: { jobPost: { companyId } },
              select: { jobPostId: true },
            })
          ).map((r) => r.jobPostId),
        );

    const toIndex = jobPosts.filter((jp) => !existing.has(jp.id));
    const skipped = totalJobPosts - toIndex.length;

    // Embed in batches using embeddings service
    const texts = toIndex.map((jp) =>
      this.buildJobRagText({
        id: jp.id,
        postedDate: jp.postedDate,
        status: jp.status,
        jobDescription: jp.jobDescription
          ? {
              id: jp.jobDescription.id,
              primitiveSkills: jp.jobDescription.primitiveSkills,
              requirementMandatory: jp.jobDescription.requirementMandatory,
              describeJob: jp.jobDescription.describeJob,
              job: jp.jobDescription.job
                ? {
                    id: jp.jobDescription.job.id,
                    nameJob: jp.jobDescription.job.nameJob ?? null,
                    domain: jp.jobDescription.job.domain ?? null,
                    major: jp.jobDescription.job.major ?? null,
                    skills: jp.jobDescription.job.skills ?? null,
                    summaryJob: jp.jobDescription.job.summaryJob ?? null,
                  }
                : null,
            }
          : null,
      }),
    );

    const embeddings =
      texts.length > 0 ? await this.embeddings.embed(texts) : [];

    // Upsert embeddings (pgvector)
    for (let i = 0; i < toIndex.length; i++) {
      const jobPostId = toIndex[i].id;
      const vec = embeddings[i] ?? [];
      if (vec.length === 0) continue;
      const lit = this.vectorLiteral(vec);

      // Use raw SQL because vector type is Unsupported in Prisma
      await this.prisma.$executeRaw`
        INSERT INTO "JobPostEmbeddings" ("jobPostId", "embedding", "updatedAt")
        VALUES (${jobPostId}, ${lit}::vector, now())
        ON CONFLICT ("jobPostId") DO UPDATE
        SET "embedding" = EXCLUDED."embedding",
            "updatedAt" = now();
      `;
    }

    return aiCompanyJobIndexResponseSchema.parse({
      companyId,
      totalJobPosts,
      indexed: toIndex.length,
      skipped,
      updatedAt: new Date().toISOString(),
    });
  }

  private async retrieveTopJobsByEmbedding(
    companyId: number,
    queryVec: number[],
    k = 8,
  ) {
    const lit = this.vectorLiteral(queryVec);
    // Join to ensure only jobs of this company
    const rows = await this.prisma.$queryRaw<
      Array<{ jobPostId: number; distance: number }>
    >`
      SELECT e."jobPostId" as "jobPostId", (e."embedding" <=> ${lit}::vector) as "distance"
      FROM "JobPostEmbeddings" e
      JOIN "JobPosts" jp ON jp."id" = e."jobPostId"
      WHERE jp."companyId" = ${companyId}
      ORDER BY e."embedding" <=> ${lit}::vector
      LIMIT ${k};
    `;

    const ids = rows.map((r) => r.jobPostId);
    const jobPosts = ids.length
      ? await this.prisma.jobPost.findMany({
          where: { id: { in: ids }, companyId },
          include: {
            jobDescription: { include: { job: true } },
          },
        })
      : [];

    const byId = new Map(jobPosts.map((j) => [j.id, j] as const));
    return rows
      .map((r) => ({
        jobPost: byId.get(r.jobPostId) ?? null,
        similarity: 1 - Number(r.distance),
      }))
      .filter((x) => x.jobPost != null);
  }

  private isSchemaQuestion(questionRaw: string): boolean {
    const q = questionRaw.toLowerCase();
    return (
      q.includes('list of required skills') ||
      q.includes('required skills') ||
      (q.includes('where') && q.includes('skills')) ||
      (q.includes('field') && q.includes('skills')) ||
      (q.includes('kỹ năng') &&
        (q.includes('ở đâu') || q.includes('trường') || q.includes('field')))
    );
  }

  private tryParseRecentSkillQuestion(
    questionRaw: string,
  ): { days: number; skill: string } | null {
    const q = questionRaw.trim();
    const daysMatch = q.match(/(\d+)\s*ngày/iu);
    const days = daysMatch
      ? Math.min(Math.max(Number(daysMatch[1]), 1), 365)
      : /(gần đây|mới đây)/iu.test(q)
        ? 7
        : 0;
    if (!days) return null;

    const skillMatch =
      q.match(/skills?\s+([^?]+)$/iu) ?? q.match(/kỹ\s*năng\s+([^?]+)$/iu);
    if (!skillMatch) return null;

    let skill = skillMatch[1].replace(/không\??$/iu, '').trim();
    skill = skill.replace(/[.。!?]+$/u, '').trim();
    if (!skill) return null;
    return { days, skill };
  }

  private isRecord(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
  }

  async askAiDashboardQuestion(
    companyId: number,
    input: AiCompanyDashboardAskInput,
  ): Promise<AiCompanyDashboardAskOutput> {
    // 1) Deterministic: schema/data availability questions
    if (this.isSchemaQuestion(input.question)) {
      return aiCompanyDashboardAskOutputSchema.parse({
        status: 'answered',
        answer:
          'Skills/requirements are available per job post via JobDescription and Job models. ' +
          'In DB: Job.skills (Json array) and JobDescription.primitiveSkills / requirementMandatory / describeJob (text). ' +
          'You can query all job posts of a company through JobPost (companyId) joined with JobDescription -> Job.',
        evidence: [
          {
            source: 'schema.prisma',
            metricKey: 'Job.skills + JobDescription.*',
            value: null,
          },
        ],
        nextActions: [
          'Use /companies/:id/ai-index/jobs to index all job posts for semantic search.',
          'Ask: "7 ngày gần đây có job nào có skill PLC programming không?"',
        ],
      });
    }

    // 2) Deterministic: recent N days + skill keyword
    const parsedSkill = this.tryParseRecentSkillQuestion(input.question);
    if (parsedSkill) {
      const since = new Date(
        Date.now() - parsedSkill.days * 24 * 60 * 60 * 1000,
      );
      const posts = await this.prisma.jobPost.findMany({
        where: { companyId, postedDate: { gte: since } },
        include: { jobDescription: { include: { job: true } } },
        orderBy: { postedDate: 'desc' },
        take: 100,
      });

      const skillLower = parsedSkill.skill.toLowerCase();
      const matches = posts.filter((jp) => {
        const jd = jp.jobDescription;
        const job = jd?.job;

        // text fields
        const hay = [
          jd?.primitiveSkills,
          jd?.requirementMandatory,
          jd?.describeJob,
        ]
          .filter((x): x is string => typeof x === 'string')
          .join('\n')
          .toLowerCase();
        if (hay.includes(skillLower)) return true;

        // json skills
        const s = job?.skills;
        if (Array.isArray(s)) {
          return s.some(
            (x) =>
              typeof x === 'string' && x.toLowerCase().includes(skillLower),
          );
        }
        const sText = s != null ? JSON.stringify(s).toLowerCase() : '';
        return sText.includes(skillLower);
      });

      if (matches.length === 0) {
        return aiCompanyDashboardAskOutputSchema.parse({
          status: 'answered',
          answer: `Trong ${parsedSkill.days} ngày gần đây không thấy job nào có nhắc đến "${parsedSkill.skill}" trong skills/requirements/mô tả.`,
          evidence: [],
          nextActions: [
            'Bạn muốn mình tìm theo từ khoá gần giống (PLC, ladder logic, Siemens S7, TIA Portal) không?',
            'Bạn muốn mở rộng phạm vi sang 30 ngày không?',
          ],
        });
      }

      const lines = matches.slice(0, 20).map((jp) => {
        const title = jp.jobDescription?.job?.nameJob ?? `JobPost #${jp.id}`;
        const date = jp.postedDate.toISOString().slice(0, 10);
        return `- ${title} (JobPost #${jp.id}, posted ${date})`;
      });

      return aiCompanyDashboardAskOutputSchema.parse({
        status: 'answered',
        answer: `Có ${matches.length} job trong ${parsedSkill.days} ngày gần đây có nhắc đến "${parsedSkill.skill}":\n${lines.join('\n')}`,
        evidence: matches.map((jp) => ({
          source: 'JobDescription/Job.skills',
          metricKey: 'job_post_skill_match',
          value: parsedSkill.skill,
          relatedJobPostIds: [jp.id],
        })),
        nextActions: [
          'Bạn muốn lọc thêm theo status (OPEN/CLOSED) không?',
          'Bạn muốn xem đoạn text chứa từ khoá trong từng job không?',
        ],
      });
    }

    // 3) Retrieval (RAG) over all company jobs
    const queryEmbedding =
      (await this.embeddings.embed([input.question]))[0] ?? [];
    if (queryEmbedding.length === 0) {
      return aiCompanyDashboardAskOutputSchema.parse({
        status: 'needs_clarification',
        followUpQuestions: [
          'Mình không tạo được embedding cho câu hỏi này. Bạn có thể thử diễn đạt lại ngắn gọn hơn không?',
        ],
      });
    }

    const retrieved = await this.retrieveTopJobsByEmbedding(
      companyId,
      queryEmbedding,
      8,
    );
    const contexts = retrieved
      .map((r) => {
        const jp = r.jobPost;
        if (!jp) return null;
        const text = this.buildJobRagText({
          id: jp.id,
          postedDate: jp.postedDate,
          status: jp.status,
          jobDescription: jp.jobDescription
            ? {
                id: jp.jobDescription.id,
                primitiveSkills: jp.jobDescription.primitiveSkills,
                requirementMandatory: jp.jobDescription.requirementMandatory,
                describeJob: jp.jobDescription.describeJob,
                job: jp.jobDescription.job
                  ? {
                      id: jp.jobDescription.job.id,
                      nameJob: jp.jobDescription.job.nameJob ?? null,
                      domain: jp.jobDescription.job.domain ?? null,
                      major: jp.jobDescription.job.major ?? null,
                      skills: jp.jobDescription.job.skills ?? null,
                      summaryJob: jp.jobDescription.job.summaryJob ?? null,
                    }
                  : null,
              }
            : null,
        });
        return `SIMILARITY: ${r.similarity.toFixed(4)}\n${text}`;
      })
      .filter((x): x is string => typeof x === 'string');

    if (contexts.length === 0) {
      return aiCompanyDashboardAskOutputSchema.parse({
        status: 'needs_clarification',
        followUpQuestions: [
          'Mình chưa có index embedding cho job của công ty này hoặc không tìm được kết quả phù hợp.',
          'Bạn đã chạy POST /companies/:id/ai-index/jobs để index jobs chưa?',
        ],
      });
    }

    const systemMessage: ChatMessage = {
      role: 'system',
      content: [
        'You are a helpful recruiting analytics assistant.',
        'You will be given a USER QUESTION and a set of JOB DOCUMENTS (each includes JobPostId and fields).',
        'Answer ONLY using the provided JOB DOCUMENTS. If the answer is not present, say you cannot find it.',
        'Do not claim fields do not exist; if skills are asked, note skills may appear in SkillsJson and JobDescription fields.',
        '',
        'Output MUST be a single JSON object that conforms to aiCompanyDashboardAskOutputSchema.',
        'If you can answer: status="answered", include a concise answer string and evidence[] with relatedJobPostIds.',
        'If ambiguous: status="needs_clarification" and provide 1-3 followUpQuestions.',
        'No markdown.',
      ].join('\n'),
    };

    const userMessage: ChatMessage = {
      role: 'user',
      content: JSON.stringify(
        {
          question: input.question,
          context: input.context ?? null,
          jobDocuments: contexts,
        },
        null,
        2,
      ),
    };

    const raw = await this.openRouterClient.chat([systemMessage, userMessage]);
    const extracted = this.extractFirstJsonObject(raw);

    let parsed: unknown;
    try {
      parsed = JSON.parse(extracted);
    } catch {
      const repaired = this.repairCommonJsonIssues(extracted);
      parsed = JSON.parse(repaired);
    }

    const unwrapped = this.unwrapAiDashboardRoot(parsed);

    // Normalize to avoid nulls + satisfy lint
    const fallbackClarify = {
      status: 'needs_clarification' as const,
      followUpQuestions: [
        'Bạn muốn hỏi về job nào hoặc skill/từ khoá nào?',
        'Bạn muốn lọc theo thời gian (7/30/90 ngày) không?',
      ],
    };

    const normalized = (() => {
      if (!this.isRecord(unwrapped)) return fallbackClarify;
      const status =
        typeof unwrapped.status === 'string' ? unwrapped.status : '';

      if (status === 'answered') {
        const answer =
          typeof unwrapped.answer === 'string' ? unwrapped.answer.trim() : '';
        if (!answer) return fallbackClarify;
        return {
          status: 'answered' as const,
          answer,
          evidence: Array.isArray(unwrapped.evidence) ? unwrapped.evidence : [],
          assumptions: Array.isArray(unwrapped.assumptions)
            ? unwrapped.assumptions
            : undefined,
          nextActions: Array.isArray(unwrapped.nextActions)
            ? unwrapped.nextActions
            : undefined,
          followUpQuestions: Array.isArray(unwrapped.followUpQuestions)
            ? unwrapped.followUpQuestions
            : undefined,
        };
      }

      const followUps = Array.isArray(unwrapped.followUpQuestions)
        ? unwrapped.followUpQuestions
        : undefined;

      return {
        status: 'needs_clarification' as const,
        followUpQuestions:
          followUps && followUps.length > 0
            ? followUps
            : fallbackClarify.followUpQuestions,
        answer:
          typeof unwrapped.answer === 'string' ? unwrapped.answer : undefined,
        evidence: Array.isArray(unwrapped.evidence)
          ? unwrapped.evidence
          : undefined,
        assumptions: Array.isArray(unwrapped.assumptions)
          ? unwrapped.assumptions
          : undefined,
        nextActions: Array.isArray(unwrapped.nextActions)
          ? unwrapped.nextActions
          : undefined,
      };
    })();

    const safe = aiCompanyDashboardAskOutputSchema.safeParse(normalized);
    if (!safe.success)
      return aiCompanyDashboardAskOutputSchema.parse(fallbackClarify);
    return safe.data;
  }
}

// ==== SNAPSHOT TYPES DÙNG CHO AI DASHBOARD ====

// JobPost chỉ cần các field có dùng trong computeCompanyDashboardStats & AI prompt
type JobPostSnapshot = {
  id: number;
  postedDate: Date | string | null;
  validUntil: Date | string | null;
  status: string | null;

  jobDescription: {
    job: {
      salaryFrom?: number | null;
      salaryTo?: number | null;
      currency?: string | null;
      // các field khác không dùng cho thống kê → để unknown
      [key: string]: unknown;
    } | null;
  } | null;
};

// Review chỉ cần rating + status
type ReviewSnapshot = {
  id: number;
  rating: number | null;
  status: ReviewStatus | null;
  // các field khác (title, content, ...) ta không dùng ở đây
  [key: string]: unknown;
};

// Company: chỉ giữ những field sẽ dùng để patch lại output của AI
type CompanySnapshotCompany = {
  id: number;
  name: string;
  logoCompany?: string | null;
  bannerCompany?: string | null;
  industryCompany?: string | null;
  typeCompany?: string | null;
  sizeCompany?: number | null;
  location?: string | string[] | null;
  summaryCompany?: string | null;
  descriptionCompany?: string | null;
  foundedYear?: number | null;
  // các field khác (logoCompany, bannerCompany, ...) không cần type chi tiết
  [key: string]: unknown;
};

type CompanyDashboardSnapshot = {
  company: CompanySnapshotCompany | null;
  jobPosts: JobPostSnapshot[];
  reviews: ReviewSnapshot[];
  employees: unknown[];
  partners: unknown[];
};
