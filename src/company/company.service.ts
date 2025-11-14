import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ReviewStatus, PartnershipType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

type IncludeFlags = Array<'reviews' | 'employees' | 'partners' | 'jobPosts'>;
@Injectable()
export class CompanyService {
  constructor(private readonly prisma: PrismaService) {}

  // async list(q: TCompaniesQuery) {
  //   // Xây mảng điều kiện thay vì nhét {} trống vào AND
  //   const and: Prisma.CompanyWhereInput[] = [];
  //
  //   if (q.q) {
  //     and.push({
  //       OR: [
  //         { name: { contains: q.q, mode: 'insensitive' } },
  //         { descriptionCompany: { contains: q.q, mode: 'insensitive' } },
  //         { overviewCompany: { contains: q.q, mode: 'insensitive' } },
  //         { emailCompany: { contains: q.q, mode: 'insensitive' } },
  //         { industryCompany: { contains: q.q, mode: 'insensitive' } },
  //         { summaryCompany: { contains: q.q, mode: 'insensitive' } },
  //       ],
  //     });
  //   }
  //
  //   if (!q.includeDeleted) {
  //     and.push({ deletedDate: null });
  //   }
  //
  //   // where có thể để undefined nếu không có filter
  //   const where: Prisma.CompanyWhereInput | undefined =
  //     and.length > 0 ? { AND: and } : undefined;
  //
  //   // Map sortBy=createdAt -> addedDate trong DB
  //   const orderBy: Prisma.CompanyOrderByWithRelationInput =
  //     q.sortBy === 'name'
  //       ? { name: q.sortOrder }
  //       : q.sortBy === 'foundedYear'
  //         ? { foundedYear: q.sortOrder }
  //         : ({
  //             addedDate: q.sortOrder,
  //           } as Prisma.CompanyOrderByWithRelationInput);
  //
  //   const [items, total] = await this.prisma.$transaction([
  //     this.prisma.company.findMany({
  //       where,
  //       orderBy,
  //       skip: (q.page - 1) * q.pageSize,
  //       take: q.pageSize,
  //       select: {
  //         id: true,
  //         name: true,
  //         emailCompany: true,
  //         typeCompany: true,
  //         industryCompany: true,
  //         sizeCompany: true,
  //         foundedYear: true,
  //         link: true,
  //         addedDate: true,
  //         updatedDate: true,
  //         deletedDate: true,
  //       },
  //     }),
  //     this.prisma.company.count({ where }),
  //   ]);
  //
  //   return {
  //     page: q.page,
  //     pageSize: q.pageSize,
  //     total,
  //     items,
  //   };
  // }
  //
  // async getById(id: number) {
  //   const company = await this.prisma.company.findUnique({ where: { id } });
  //   if (!company) throw new NotFoundException('Company not found');
  //   return company;
  // }
  //
  // async create(data: TCompanyCreate) {
  //   return this.prisma.company.create({ data });
  // }
  //
  // async update(id: number, data: TCompanyUpdate) {
  //   return this.prisma.company.update({ where: { id }, data });
  // }
  //
  // // Soft delete dùng deletedDate (không có isActive/deletedAt trong schema)
  // async softDelete(id: number) {
  //   return this.prisma.company.update({
  //     where: { id },
  //     data: { deletedDate: new Date() },
  //   });
  // }
  //
  // async restore(id: number) {
  //   return this.prisma.company.update({
  //     where: { id },
  //     data: { deletedDate: null },
  //   });
  // }
  //
  // async suggest(q: { q: string; limit: number }) {
  //   const items = await this.prisma.company.findMany({
  //     where: {
  //       deletedDate: null,
  //       name: { contains: q.q, mode: 'insensitive' },
  //     },
  //     orderBy: { name: 'asc' },
  //     take: q.limit,
  //     select: { id: true, name: true },
  //   });
  //   return { companies: items };
  // }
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
}
