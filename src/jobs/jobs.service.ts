// import { Injectable, NotFoundException } from '@nestjs/common';
// import { CreateJobDto } from './dto/create-job.dto';
// import { UpdateJobDto } from './dto/update-job.dto';
// import { PrismaService } from '../../prisma/prisma.service';
// import { Prisma } from '@prisma/client';
// import { expandLocationKeys, isNationwide } from '../common/untils/normalize';
// import { SearchFilterJobsInput } from './dto/search-filter-jobs.dto';
// import { JobDetailQuery } from './schema/job.schema';
//
// /** JSON (Prisma.JsonValue) -> string[] an toàn, không vi phạm no-base-to-string */
// function parseStringArrayFromJson(
//   json: Prisma.JsonValue | null | undefined,
// ): string[] {
//   if (!Array.isArray(json)) return [];
//   const out: string[] = [];
//   for (const item of json) {
//     switch (typeof item) {
//       case 'string':
//         out.push(item);
//         break;
//       case 'number':
//       case 'boolean':
//         out.push(String(item));
//         break;
//       case 'object':
//         if (item == null) break;
//         try {
//           out.push(JSON.stringify(item));
//         } catch {
//           /* noop */
//         }
//         break;
//       default:
//         break;
//     }
//   }
//   return out;
// }
//
// type JobCore = Prisma.JobGetPayload<{
//   select: {
//     id: true;
//     nameJob: true;
//     typeJob: true;
//     schedule: true;
//     skills: true;
//     domain: true;
//     major: true;
//     experienceYearsMin: true;
//     experienceYearsMax: true;
//     salaryFrom: true;
//     salaryTo: true;
//     currency: true;
//     summaryJob: true;
//     descriptionJob: true;
//   };
// }>;
//
// @Injectable()
// export class JobsService {
//   constructor(private prisma: PrismaService) {}
//
//   create(createJobDto: CreateJobDto) {
//     return 'This action adds a new job';
//   }
//
//   // findAll() {
//   //   return `This action returns all jobs`;
//   // }
//
//   findOne(id: number) {
//     return `This action returns a #${id} job`;
//   }
//
//   update(id: number, updateJobDto: UpdateJobDto) {
//     return `This action updates a #${id} job`;
//   }
//
//   remove(id: number) {
//     return `This action removes a #${id} job`;
//   }
//
//   private async findJobPostIdsByLocationKeys(keys: string[]) {
//     if (!keys.length) return [] as number[];
//
//     const rows = await this.prisma.$queryRaw<Array<{ id: number }>>`SELECT jp.id
//     FROM "JobPosts" jp
//     JOIN "Companies" c ON c.id = jp."companyId"
//     WHERE (
//       -- location từ JSON {city/address} HOẶC là string thuần
//       regexp_replace(
//         unaccent(lower(
//           coalesce(
//             case
//               when jsonb_typeof(c.location) = 'string' then btrim(c.location::text, '"')                -- "danang" -> danang
//               when jsonb_typeof(c.location) = 'object' then coalesce(c.location->>'city', c.location->>'address', '')
//               else coalesce(c.location::text, '')
//             end
//           )
//         )),
//         '[^a-z0-9]+', '', 'g'
//       ) = ANY (${keys})
//       OR regexp_replace(unaccent(lower(c."name")), '[^a-z0-9]+', '', 'g') = ANY (${keys})
//     )`;
//     return rows.map((r) => r.id);
//   }
//
//   async searchAndFilter(dto: SearchFilterJobsInput) {
//     const {
//       // search
//       q,
//       type,
//       domain,
//       major,
//       companyId,
//       statuses,
//       postedFrom,
//       postedTo,
//       onlyOpen = true,
//       location,
//       // filters
//       industries = [],
//       workTypes = [],
//       experienceMinYears,
//       experienceMaxYears,
//       salaryMin,
//       salaryMax,
//       benefits = [],
//       // paging + sort
//       page = 1,
//       limit = 20,
//       sort = 'newest',
//     } = dto;
//
//     const now = new Date();
//     const and: Prisma.JobPostWhereInput[] = [];
//
//     // Chỉ job còn mở
//     if (onlyOpen)
//       and.push({ OR: [{ validUntil: null }, { validUntil: { gte: now } }] });
//
//     // Tìm kiếm tự do theo nhiều trường
//     if (q) {
//       and.push({
//         OR: [
//           {
//             jobDescription: {
//               job: { nameJob: { contains: q, mode: 'insensitive' } },
//             },
//           },
//           {
//             jobDescription: {
//               job: { summaryJob: { contains: q, mode: 'insensitive' } },
//             },
//           },
//           {
//             jobDescription: {
//               job: { descriptionJob: { contains: q, mode: 'insensitive' } },
//             },
//           },
//           { company: { name: { contains: q, mode: 'insensitive' } } },
//         ],
//       });
//     }
//
//     // Bộ lọc trường đơn giản
//     if (type)
//       and.push({ jobDescription: { job: { typeJob: { equals: type } } } });
//     if (domain)
//       and.push({
//         jobDescription: {
//           job: { domain: { contains: domain, mode: 'insensitive' } },
//         },
//       });
//     if (major)
//       and.push({
//         jobDescription: {
//           job: { major: { contains: major, mode: 'insensitive' } },
//         },
//       });
//     if (companyId) and.push({ companyId });
//     if (postedFrom) and.push({ postedDate: { gte: postedFrom } });
//     if (postedTo) and.push({ postedDate: { lte: postedTo } });
//     if (statuses?.length) and.push({ status: { in: statuses } });
//
//     // Location → tìm id trước rồi where theo id
//     if (location && !isNationwide(location)) {
//       const keys = expandLocationKeys(location); // chuẩn hoá khóa tìm
//       const ids = await this.findJobPostIdsByLocationKeys(keys);
//       if (!ids.length) {
//         return { page, limit, total: 0, items: [] };
//       }
//       and.push({ id: { in: ids } });
//     }
//
//     // Facets nâng cao
//     if (industries.length)
//       and.push({ company: { industryCompany: { in: industries } } });
//     if (workTypes.length)
//       and.push({ jobDescription: { job: { typeJob: { in: workTypes } } } });
//
//     if (experienceMinYears !== undefined) {
//       // job phải chấp nhận ít nhất tới mốc min mong muốn
//       and.push({
//         OR: [
//           {
//             jobDescription: {
//               job: { experienceYearsMax: { gte: experienceMinYears } },
//             },
//           },
//           // nếu job không đặt trần (open-ended) thì coi như đạt
//           { jobDescription: { job: { experienceYearsMax: null } } },
//         ],
//       });
//     }
//
//     if (experienceMaxYears !== undefined) {
//       // yêu cầu tối thiểu của job không được vượt quá trần mong muốn
//       and.push({
//         OR: [
//           {
//             jobDescription: {
//               job: { experienceYearsMin: { lte: experienceMaxYears } },
//             },
//           },
//           // nếu job không đặt sàn thì coi như 0 → đạt
//           { jobDescription: { job: { experienceYearsMin: null } } },
//         ],
//       });
//     }
//
//     // if (salaryMin !== undefined || salaryMax !== undefined) {
//     //   and.push({
//     //     jobDescription: {
//     //       job: {
//     //         AND: [
//     //           salaryMin !== undefined
//     //             ? { salaryTo: { gte: salaryMin } }
//     //             : undefined,
//     //           salaryMax !== undefined
//     //             ? { salaryFrom: { lte: salaryMax } }
//     //             : undefined,
//     //         ].filter(Boolean) as any,
//     //       },
//     //     },
//     //   });
//     // }
//
//     if (salaryMin !== undefined || salaryMax !== undefined) {
//       // Các điều kiện mức lương ở level Job (kiểu tường minh)
//       const salaryClauses: Prisma.JobWhereInput[] = [];
//
//       if (salaryMin !== undefined) {
//         salaryClauses.push({ salaryTo: { gte: salaryMin } });
//       }
//       if (salaryMax !== undefined) {
//         salaryClauses.push({ salaryFrom: { lte: salaryMax } });
//       }
//
//       if (salaryClauses.length > 0) {
//         // Điều kiện cho JobPost.where với quan hệ tới JobDescription -> Job
//         // Dùng 'is' để ràng buộc quan hệ 1-1/1-n theo kiểu Prisma, tránh mọi 'any'
//         const condition: Prisma.JobPostWhereInput = {
//           jobDescription: {
//             is: {
//               job: {
//                 AND: salaryClauses,
//               },
//             },
//           },
//         };
//
//         // Bảo đảm 'and' được khai báo là Prisma.JobPostWhereInput[] ở nơi bạn build query:
//         //   const and: Prisma.JobPostWhereInput[] = [];
//         and.push(condition);
//       }
//     }
//
//     if (benefits.length) {
//       for (const code of benefits) {
//         and.push({
//           jobDescription: {
//             job: {
//               JobBenefit: { some: { benefit: { code } } }, // AND từng benefit
//             },
//           },
//         });
//       }
//     }
//
//     const where: Prisma.JobPostWhereInput = { AND: and };
//
//     // Sắp xếp hợp nhất
//     const orderBy: Prisma.JobPostOrderByWithRelationInput[] =
//       sort === 'salary_desc'
//         ? [{ jobDescription: { job: { salaryFrom: 'desc' } } }]
//         : sort === 'salary_asc'
//           ? [{ jobDescription: { job: { salaryFrom: 'asc' } } }]
//           : sort === 'postedDate_asc'
//             ? [{ postedDate: 'asc' }]
//             : sort === 'validUntil_asc'
//               ? [{ validUntil: 'asc' }]
//               : sort === 'validUntil_desc'
//                 ? [{ validUntil: 'desc' }]
//                 : /* 'newest' mặc định */ [{ postedDate: 'desc' }];
//
//     const [items, total] = await this.prisma.$transaction([
//       this.prisma.jobPost.findMany({
//         where,
//         orderBy,
//         skip: (page - 1) * limit,
//         take: limit,
//         select: {
//           id: true,
//           postedDate: true,
//           validUntil: true,
//           status: true,
//           company: {
//             select: {
//               id: true,
//               name: true,
//               industryCompany: true,
//               sizeCompany: true,
//               location: true,
//             },
//           },
//           jobDescription: {
//             select: {
//               id: true,
//               createdAt: true,
//               job: {
//                 select: {
//                   id: true,
//                   nameJob: true,
//                   typeJob: true,
//                   salaryFrom: true,
//                   salaryTo: true,
//                   currency: true,
//                   experienceYearsMin: true,
//                   experienceYearsMax: true,
//                   skills: true,
//                   schedule: true,
//                   domain: true,
//                   major: true,
//                   summaryJob: true,
//                   descriptionJob: true,
//                   startedDate: true,
//                   expiredDate: true,
//                   JobBenefit: {
//                     select: { benefit: { select: { code: true, name: true } } },
//                   },
//                 },
//               },
//             },
//           },
//         },
//       }),
//       this.prisma.jobPost.count({ where }),
//     ]);
//
//     return { page, limit, total, items };
//   }
//
//   async getDetail(id: number, q: JobDetailQuery) {
//     // (1) Job core
//     const job: JobCore | null = await this.prisma.job.findUnique({
//       where: { id },
//       select: {
//         id: true,
//         nameJob: true,
//         typeJob: true,
//         schedule: true,
//         skills: true,
//         domain: true,
//         major: true,
//         experienceYearsMin: true,
//         experienceYearsMax: true,
//         salaryFrom: true,
//         salaryTo: true,
//         currency: true,
//         summaryJob: true,
//         descriptionJob: true,
//       },
//     });
//     if (!job) {
//       throw new NotFoundException('Job not found');
//     }
//     const skills = parseStringArrayFromJson(job.skills);
//
//     // (2) Descriptions
//     const descriptions = q.includeDescriptions
//       ? await this.prisma.jobDescription.findMany({
//           where: { jobsId: id },
//           orderBy: { createdAt: 'desc' },
//           select: {
//             id: true,
//             content: true,
//             createdAt: true,
//             author: { select: { id: true, displayName: true, email: true } },
//           },
//         })
//       : [];
//
//     // (3) Lấy danh sách JobDescription.id để tái sử dụng (posts/benefits/counts)
//     const jdIdRows = await this.prisma.jobDescription.findMany({
//       where: { jobsId: id },
//       select: { id: true },
//     });
//     const jdIds = jdIdRows.map((r) => r.id);
//
//     // (4) Posts: findMany theo jobDescriptionId IN (...)
//     const postInclude: Prisma.JobPostInclude = {
//       company: q.includeCompany || undefined,
//       recruiter: q.includeRecruiter || undefined,
//       hiringManager: q.includeHiringManager || undefined,
//     };
//     type PostWithInc = Prisma.JobPostGetPayload<{
//       include: typeof postInclude;
//     }>;
//
//     const posts: PostWithInc[] =
//       q.includePosts && jdIds.length > 0
//         ? await this.prisma.jobPost.findMany({
//             where: { jobDescriptionId: { in: jdIds } },
//             include: postInclude,
//             orderBy: { postedDate: 'desc' },
//           })
//         : [];
//
//     const now = new Date();
//     const postsWithComputed = posts.map((p) => {
//       const validUntilOk = p.validUntil ? p.validUntil > now : true;
//       const statusOk =
//         typeof p.status === 'string'
//           ? p.status.toUpperCase() !== 'CLOSED'
//           : true;
//       return { ...p, isOpen: validUntilOk && statusOk };
//     });
//
//     // (5) Benefits: lấy từ JobBenefit theo jobDescriptionId
//     // BENEFITS — KHÔNG dùng jobDescriptionId; dùng tên quan hệ PascalCase
//     // Lấy benefit theo cả hai kiểu liên kết: trực tiếp qua Job hoặc qua JobDescription
//     const benefits = q.includeBenefits
//       ? await this.prisma.jobBenefit.findMany({
//           where: {
//             OR: [
//               { jobId: id }, // benefit gắn trực tiếp vào Job
//               { JobDescription: { jobsId: id } }, // benefit gắn vào 1 JD của Job
//             ],
//           },
//           include: {
//             benefit: true, // lấy thông tin Benefit (code, name, ...)
//             // job: false,   // bật nếu bạn cần
//             // JobDescription: false,
//           },
//         })
//       : undefined;
//
//     // COUNTS — đồng bộ điều kiện với trên
//     const counts = q.includeCounts
//       ? {
//           descriptions: jdIds.length,
//           posts: jdIds.length
//             ? await this.prisma.jobPost.count({
//                 where: { jobDescriptionId: { in: jdIds } },
//               })
//             : 0,
//           benefits: await this.prisma.jobBenefit.count({
//             where: {
//               OR: [{ jobId: id }, { JobDescription: { jobsId: id } }],
//             },
//           }),
//         }
//       : undefined;
//
//     return {
//       job: { ...job, skills }, // giữ nguyên như bạn đang có
//       descriptions, // nếu bạn đã truy vấn ở trên; nếu chưa thì [] cũng đúng
//       posts: postsWithComputed,
//       benefits,
//       counts,
//     };
//   }
// }

import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { expandLocationKeys, isNationwide } from '../common/untils/normalize';
import { SearchFilterJobsInput } from './dto/search-filter-jobs.dto';
import {
  CreateFullJobInput,
  JobDetailQuery,
  UpdateFullJobInput,
} from './schemas/job.schema';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { Prisma } from '../../generated/prisma/client';

/** JSON (Prisma.JsonValue) -> string[] an toàn, không vi phạm no-base-to-string */
function parseStringArrayFromJson(
  json: Prisma.JsonValue | null | undefined,
): string[] {
  if (!Array.isArray(json)) return [];
  const out: string[] = [];
  for (const item of json) {
    switch (typeof item) {
      case 'string':
        out.push(item);
        break;
      case 'number':
      case 'boolean':
        out.push(String(item));
        break;
      case 'object':
        if (item == null) break;
        try {
          out.push(JSON.stringify(item));
        } catch {
          /* noop */
        }
        break;
      default:
        break;
    }
  }
  return out;
}

type JobCore = Prisma.JobGetPayload<{
  select: {
    id: true;
    nameJob: true;
    typeJob: true;
    schedule: true;
    skills: true;
    domain: true;
    major: true;
    experienceYearsMin: true;
    experienceYearsMax: true;
    salaryFrom: true;
    salaryTo: true;
    currency: true;
    summaryJob: true;
  };
}>;

@Injectable()
export class JobsService {
  constructor(
    private prisma: PrismaService,
    private readonly subs: SubscriptionsService,
  ) {}

  /** ✅ Tạo đủ: Jobs → JobDescriptions → (JobBenefits) → auto JobPost */
  async create(input: CreateFullJobInput) {
    return this.prisma.$transaction(async (tx) => {
      await this.subs.ensureCanPostOrThrow(input.post.companyId, tx);
      // 0) Kiểm tra bắt buộc của JobPost
      const [company, recruiter, hiringManager] = await Promise.all([
        tx.company.findUnique({
          where: { id: input.post.companyId },
          select: { id: true },
        }),
        tx.user.findUnique({
          where: { id: input.post.recruiterId },
          select: { id: true },
        }),
        tx.user.findUnique({
          where: { id: input.post.hiringManagerId },
          select: { id: true },
        }),
      ]);
      if (!company) throw new NotFoundException('Company not found');
      if (!recruiter) throw new NotFoundException('Recruiter not found');
      if (!hiringManager)
        throw new NotFoundException('Hiring manager not found');

      // 1) Job
      const job = await tx.job.create({
        data: input.job, // JSON fields đã được Zod transform về InputJsonValue/JsonNull
        select: { id: true },
      });

      // 2) JobDescription (liên kết Job qua jobsId)
      const jd = await tx.jobDescription.create({
        data: {
          jobsId: job.id,
          describeJob: input.description.describeJob,
          requirementMandatory: input.description.requirementMandatory,
          primitiveSkills: input.description.primitiveSkills,
          createdBy: input.description.createdBy,
        },
        select: { id: true },
      });

      // 3) JobBenefits — attach ID có sẵn + tạo nếu chưa có (group by code)
      if (input.benefits?.length) {
        // 3.1) Nhóm { benefitId }: lọc tồn tại → attach; tránh FK
        const idItems = input.benefits.filter(
          (b): b is { benefitId: number } => 'benefitId' in b,
        );
        if (idItems.length) {
          const ids = Array.from(new Set(idItems.map((b) => b.benefitId)));
          if (ids.length) {
            const existed = await tx.benefit.findMany({
              where: { id: { in: ids } },
              select: { id: true },
            });
            const existedIds = new Set(existed.map((x) => x.id));
            const toAttach = ids
              .filter((id) => existedIds.has(id))
              .map((id) => ({ jobId: job.id, benefitId: id }));
            if (toAttach.length) {
              await tx.jobBenefit.createMany({
                data: toAttach,
                skipDuplicates: true,
              });
            }
          }
        }

        // 3.2) Nhóm { create: { code, titleBenefits?, icon?, subtitleBenefit? } }
        for (const b of input.benefits) {
          if (!('create' in b)) continue;

          const { code, titleBenefits, icon, subtitleBenefit } = b.create;

          // subtitleBenefit là JSON bắt buộc khi CREATE group → nếu không có, mặc định {}
          const subtitleValue: Prisma.InputJsonValue | typeof Prisma.JsonNull =
            subtitleBenefit === undefined ? {} : subtitleBenefit;

          // Upsert BenefitGroup theo code (unique)
          const group = await tx.benefitGroup.upsert({
            where: { code },
            update: {
              ...(titleBenefits ? { titleBenefits } : {}),
              ...(icon ? { icon } : {}),
              ...(subtitleBenefit !== undefined
                ? { subtitleBenefit: subtitleValue }
                : {}),
            },
            create: {
              code,
              titleBenefits: titleBenefits ?? code,
              subtitleBenefit: subtitleValue, // REQUIRED khi CREATE
              ...(icon ? { icon } : {}),
            },
            select: { id: true },
          });

          // Đảm bảo tồn tại ít nhất 1 Benefit trong group (model Benefit không có code/name)
          const existedBenefit = await tx.benefit.findFirst({
            where: { groupId: group.id },
            select: { id: true },
          });
          const benefit =
            existedBenefit ??
            (await tx.benefit.create({
              data: { groupId: group.id },
              select: { id: true },
            }));

          // Nối Job ↔ Benefit
          await tx.jobBenefit.create({
            data: { jobId: job.id, benefitId: benefit.id },
          });
        }
      }

      // 4) JobPost tự động
      await this.subs.consumeOnePost(input.post.companyId, tx);
      const post = await tx.jobPost.create({
        data: {
          jobDescriptionId: jd.id,
          companyId: input.post.companyId,
          recruiterId: input.post.recruiterId,
          hiringManagerId: input.post.hiringManagerId,
          status: input.post.status ?? 'OPEN',
          postedDate: input.post.postedDate ?? new Date(),
          validUntil: input.post.validUntil ?? null,
        },
        select: { id: true, status: true, postedDate: true, validUntil: true },
      });

      return {
        jobId: job.id,
        jobDescriptionId: jd.id,
        jobPostId: post.id,
      };
    });
  }

  async update(id: number, input: UpdateFullJobInput) {
    return this.prisma.$transaction(async (tx) => {
      // 0) Tồn tại Job?
      const existed = await tx.job.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existed) throw new NotFoundException('Job not found');

      // 1) Update core Job (nếu có)
      if (input.job && Object.keys(input.job).length) {
        await tx.job.update({
          where: { id },
          data: input.job,
        });
      }

      // 2) Append 1 JobDescription mới (nếu có)
      if (input.description && Object.keys(input.description).length) {
        await tx.jobDescription.create({
          data: {
            jobsId: id,
            describeJob: input.description.describeJob,
            requirementMandatory: input.description.requirementMandatory,
            primitiveSkills: input.description.primitiveSkills,
            createdBy: input.description.createdBy ?? undefined,
          },
        });
      }

      // Lấy danh sách JD của job (dùng cho post/benefit)
      const jdIdRows = await tx.jobDescription.findMany({
        where: { jobsId: id },
        select: { id: true },
      });
      const jdIds = jdIdRows.map((r) => r.id);

      // 3) Đồng bộ benefits (nếu có field benefits)
      if (input.benefits) {
        // Nếu [] → xoá hết benefit của Job
        if (input.benefits.length === 0) {
          await tx.jobBenefit.deleteMany({ where: { jobId: id } });
        } else {
          // tính tập benefitId đích dựa vào 2 nhánh: benefitId || create{...}
          const targetIds = new Set<number>();

          // Nhánh 3.1: benefitId
          for (const b of input.benefits) {
            if ('benefitId' in b) targetIds.add(b.benefitId);
          }

          // Nhánh 3.2: create → upsert BenefitGroup theo code và đảm bảo có Benefit con
          for (const b of input.benefits) {
            if (!('create' in b)) continue;
            const { code, titleBenefits, icon, subtitleBenefit } = b.create;

            const subtitleValue:
              | Prisma.InputJsonValue
              | typeof Prisma.JsonNull =
              subtitleBenefit === undefined ? {} : subtitleBenefit;

            const group = await tx.benefitGroup.upsert({
              where: { code },
              update: {
                ...(titleBenefits ? { titleBenefits } : {}),
                ...(icon ? { icon } : {}),
                ...(subtitleBenefit !== undefined
                  ? { subtitleBenefit: subtitleValue }
                  : {}),
              },
              create: {
                code,
                titleBenefits: titleBenefits ?? code,
                subtitleBenefit: subtitleValue,
                ...(icon ? { icon } : {}),
              },
              select: { id: true },
            });

            const existedBenefit = await tx.benefit.findFirst({
              where: { groupId: group.id },
              select: { id: true },
            });
            const ben =
              existedBenefit ??
              (await tx.benefit.create({
                data: { groupId: group.id },
                select: { id: true },
              }));

            targetIds.add(ben.id);
          }

          // Xoá những benefit không còn trong targetIds
          await tx.jobBenefit.deleteMany({
            where: { jobId: id, benefitId: { notIn: Array.from(targetIds) } },
          });

          // Tạo những liên kết còn thiếu
          if (targetIds.size) {
            const existing = await tx.jobBenefit.findMany({
              where: { jobId: id, benefitId: { in: Array.from(targetIds) } },
              select: { benefitId: true },
            });
            const existSet = new Set(existing.map((r) => r.benefitId));
            const toCreate = Array.from(targetIds)
              .filter((bid) => !existSet.has(bid))
              .map((bid) => ({ jobId: id, benefitId: bid }));

            if (toCreate.length) {
              await tx.jobBenefit.createMany({
                data: toCreate,
                skipDuplicates: true,
              });
            }
          }
        }
      }

      // 4) Update JobPost (nếu có) → áp cho tất cả post thuộc các JD của job
      if (input.post && Object.keys(input.post).length) {
        // Nếu đổi company/recruiter/hiringManager → kiểm tra tồn tại
        if (input.post.companyId) {
          const company = await tx.company.findUnique({
            where: { id: input.post.companyId },
            select: { id: true },
          });
          if (!company) throw new NotFoundException('Company not found');
        }
        if (input.post.recruiterId) {
          const recruiter = await tx.user.findUnique({
            where: { id: input.post.recruiterId },
            select: { id: true },
          });
          if (!recruiter) throw new NotFoundException('Recruiter not found');
        }
        if (input.post.hiringManagerId) {
          const hiring = await tx.user.findUnique({
            where: { id: input.post.hiringManagerId },
            select: { id: true },
          });
          if (!hiring) throw new NotFoundException('Hiring manager not found');
        }

        if (jdIds.length) {
          await tx.jobPost.updateMany({
            where: { jobDescriptionId: { in: jdIds } },
            data: {
              companyId: input.post.companyId ?? undefined,
              recruiterId: input.post.recruiterId ?? undefined,
              hiringManagerId: input.post.hiringManagerId ?? undefined,
              status: input.post.status ?? undefined,
              postedDate: input.post.postedDate ?? undefined,
              validUntil: input.post.validUntil ?? undefined,
            },
          });
        }
      }

      // Trả kết quả tối thiểu
      return { jobId: id, updated: true };
    });
  }

  // findAll() {
  //   return `This action returns all jobs`;
  // }

  findOne(id: number) {
    return `This action returns a #${id} job`;
  }

  async remove(id: number) {
    return this.prisma.$transaction(async (tx) => {
      // 0) Kiểm tra job tồn tại
      const job = await tx.job.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!job) throw new NotFoundException('Job not found');

      // 1) Lấy toàn bộ JobDescription của Job
      const jdIds = (
        await tx.jobDescription.findMany({
          where: { jobsId: id },
          select: { id: true },
        })
      ).map((r) => r.id);

      // 2) Lấy toàn bộ JobPost gắn với các JD trên
      const postIds = jdIds.length
        ? (
            await tx.jobPost.findMany({
              where: { jobDescriptionId: { in: jdIds } },
              select: { id: true },
            })
          ).map((p) => p.id)
        : [];

      // 3) (Nếu schema của bạn KHÔNG set onDelete: Cascade)
      //    Xoá các bảng phụ thuộc vào JobPost trước (nếu có thêm bảng phụ khác, xoá ở đây)
      //    Ví dụ:
      // await tx.candidateStage.deleteMany({ where: { jobPostId: { in: postIds } } });
      // await tx.jobRecommendation.deleteMany({ where: { jobPostId: { in: postIds } } });
      // await tx.jobOffer.deleteMany({ where: { jobPostId: { in: postIds } } });

      // 4) Xoá JobPost
      if (postIds.length) {
        await tx.jobPost.deleteMany({ where: { id: { in: postIds } } });
      }

      // 5) Xoá JobBenefit gắn với Job (nếu bạn lưu theo jobId)
      await tx.jobBenefit.deleteMany({ where: { jobId: id } });

      // (tuỳ cách bạn gắn JobBenefit theo JD thì có thể cần xoá theo jobDescriptionId nữa)
      if (jdIds.length) {
        await tx.jobBenefit.deleteMany({
          where: { jobDescriptionId: { in: jdIds } },
        });
      }

      // 6) Xoá JobDescription
      if (jdIds.length) {
        await tx.jobDescription.deleteMany({ where: { id: { in: jdIds } } });
      }

      // 7) Cuối cùng xoá Job
      await tx.job.delete({ where: { id } });

      return { jobId: id, deleted: true, deletedJobPostIds: postIds };
    });
  }

  private async findJobPostIdsByLocationKeys(keys: string[]) {
    if (!keys.length) return [] as number[];

    // Biến các key 'hochiminh' thành pattern '%hochiminh%'
    const patterns = keys.map((k) => `%${k}%`);

    const rows = await this.prisma.$queryRaw<Array<{ id: number }>>`SELECT jp.id
      FROM "JobPosts" jp
      JOIN "Companies" c ON c.id = jp."companyId"
      WHERE (
        -- match theo location (JSON city/address hoặc string)
        EXISTS (
          SELECT 1
          FROM unnest(${patterns}::text[]) AS pattern
          WHERE regexp_replace(
            unaccent(lower(
              coalesce(
                CASE
                  WHEN jsonb_typeof(c.location) = 'string'
                    THEN btrim(c.location::text, '"')  -- "danang" -> danang
                  WHEN jsonb_typeof(c.location) = 'object'
                    THEN coalesce(c.location->>'city', c.location->>'address', '')
                  ELSE coalesce(c.location::text, '')
                END
              )
            )),
            '[^a-z0-9]+', '', 'g'
          ) LIKE pattern
        )
        OR
        -- match theo tên công ty
        EXISTS (
          SELECT 1
          FROM unnest(${patterns}::text[]) AS pattern
          WHERE regexp_replace(
            unaccent(lower(c."name")),
            '[^a-z0-9]+', '', 'g'
          ) LIKE pattern
        )
      )`;

    return rows.map((r) => r.id);
  }

  async searchAndFilter(dto: SearchFilterJobsInput) {
    const {
      // search
      q,
      type,
      domain,
      major,
      companyId,
      statuses,
      postedFrom,
      postedTo,
      onlyOpen = true,
      location,
      // filters
      industries = [],
      workTypes = [],
      experienceMinYears,
      experienceMaxYears,
      salaryMin,
      salaryMax,
      benefits = [],
      // paging + sort
      page = 1,
      limit = 20,
      sort = 'newest',
    } = dto;

    const now = new Date();
    const and: Prisma.JobPostWhereInput[] = [];

    // Chỉ job còn mở
    if (onlyOpen) {
      and.push({
        OR: [{ validUntil: null }, { validUntil: { gte: now } }],
      });
      // Tùy schema status là string tự do, ta thêm điều kiện mở rộng:
      and.push({
        OR: [{ status: { equals: 'OPEN' } }, { status: null }],
      });
    }

    // Tìm kiếm tự do theo nhiều trường
    if (q) {
      and.push({
        OR: [
          {
            jobDescription: {
              job: { nameJob: { contains: q, mode: 'insensitive' } },
            },
          },
          {
            jobDescription: {
              job: { summaryJob: { contains: q, mode: 'insensitive' } },
            },
          },
          {
            jobDescription: {
              is: { describeJob: { contains: q, mode: 'insensitive' } },
            },
          },
          { company: { name: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }

    // Bộ lọc trường đơn giản
    if (type)
      and.push({ jobDescription: { job: { typeJob: { equals: type } } } });
    if (domain)
      and.push({
        jobDescription: {
          job: { domain: { contains: domain, mode: 'insensitive' } },
        },
      });
    if (major)
      and.push({
        jobDescription: {
          job: { major: { contains: major, mode: 'insensitive' } },
        },
      });
    if (companyId) and.push({ companyId });
    if (postedFrom) and.push({ postedDate: { gte: postedFrom } });
    if (postedTo) and.push({ postedDate: { lte: postedTo } });
    if (statuses?.length) and.push({ status: { in: statuses } });

    // Location → tìm id trước rồi where theo id
    if (location && !isNationwide(location)) {
      const keys = expandLocationKeys(location); // chuẩn hoá khóa tìm
      const ids = await this.findJobPostIdsByLocationKeys(keys);
      if (!ids.length) {
        return { page, limit, total: 0, items: [] };
      }
      and.push({ id: { in: ids } });
    }

    // Facets nâng cao
    // Facets nâng cao
    if (industries.length) {
      const normalized = industries
        .map((s) => s?.trim())
        .filter((s): s is string => !!s);

      if (normalized.length) {
        and.push({
          OR: normalized.map((name) => ({
            company: {
              industryCompany: {
                contains: name,
                mode: 'insensitive',
              },
            },
          })),
        });
      }
    }

    // workTypes: không phân biệt hoa/thường, cho phép nhiều giá trị
    if (workTypes.length) {
      const normalizedWorkTypes = workTypes
        .map((s) => s?.trim())
        .filter((s): s is string => !!s);

      if (normalizedWorkTypes.length) {
        and.push({
          OR: normalizedWorkTypes.map((wt) => ({
            jobDescription: {
              job: {
                typeJob: {
                  contains: wt, // hoặc equals nếu anh muốn khớp chính xác
                  mode: 'insensitive', // không phân biệt hoa/thường
                },
              },
            },
          })),
        });
      }
    }

    // Kinh nghiệm: yêu cầu khoảng kinh nghiệm của job phải NẰM TRONG [min, max]
    // if (experienceMinYears !== undefined || experienceMaxYears !== undefined) {
    //   const expClauses: Prisma.JobWhereInput[] = [];
    //
    //   // job.experienceYearsMin >= experienceMinYears
    //   if (experienceMinYears !== undefined) {
    //     expClauses.push({ experienceYearsMin: { gte: experienceMinYears } });
    //   }
    //
    //   // job.experienceYearsMax <= experienceMaxYears
    //   // (job không có trần max sẽ KHÔNG qua được khi bạn đặt filter max)
    //   if (experienceMaxYears !== undefined) {
    //     expClauses.push({ experienceYearsMax: { lte: experienceMaxYears } });
    //   }
    //
    //   if (expClauses.length > 0) {
    //     and.push({
    //       jobDescription: {
    //         is: {
    //           job: {
    //             AND: expClauses,
    //           },
    //         },
    //       },
    //     });
    //   }
    // }

    if (experienceMaxYears !== undefined) {
      // yêu cầu tối thiểu của job không được vượt quá trần mong muốn
      and.push({
        OR: [
          {
            jobDescription: {
              job: { experienceYearsMin: { lte: experienceMaxYears } },
            },
          },
          // nếu job không đặt sàn thì coi như 0 → đạt
          { jobDescription: { job: { experienceYearsMin: null } } },
        ],
      });
    }

    // if (salaryMin !== undefined || salaryMax !== undefined) {
    //   const salaryClauses: Prisma.JobWhereInput[] = [];
    //
    //   // Lương tối thiểu user yêu cầu:
    //   // job.salaryTo phải >= salaryMin  (job trả được tới mức min mong muốn)
    //   if (salaryMin !== undefined) {
    //     salaryClauses.push({ salaryTo: { gte: salaryMin } });
    //   }
    //
    //   // Lương tối đa user chấp nhận:
    //   // job.salaryTo phải <= salaryMax  (trần lương job không vượt quá trần mong muốn)
    //   if (salaryMax !== undefined) {
    //     salaryClauses.push({ salaryTo: { lte: salaryMax } });
    //     // Nếu bạn muốn hỗ trợ job chỉ có salaryFrom (không có salaryTo),
    //     // có thể dùng OR phức tạp hơn, nhưng đa số case có cả from/to là đủ.
    //   }
    //
    //   if (salaryClauses.length > 0) {
    //     const condition: Prisma.JobPostWhereInput = {
    //       jobDescription: {
    //         is: {
    //           job: {
    //             AND: salaryClauses,
    //           },
    //         },
    //       },
    //     };
    //     and.push(condition);
    //   }
    // }
    // Lương: yêu cầu khoảng lương của job phải NẰM TRONG [salaryMin, salaryMax]
    if (salaryMin !== undefined || salaryMax !== undefined) {
      const salaryClauses: Prisma.JobWhereInput[] = [];

      // job.salaryFrom >= salaryMin
      if (salaryMin !== undefined) {
        salaryClauses.push({ salaryFrom: { gte: salaryMin } });
      }

      // job.salaryTo <= salaryMax
      if (salaryMax !== undefined) {
        salaryClauses.push({ salaryTo: { lte: salaryMax } });
      }

      if (salaryClauses.length > 0) {
        const condition: Prisma.JobPostWhereInput = {
          jobDescription: {
            is: {
              job: {
                AND: salaryClauses,
              },
            },
          },
        };
        and.push(condition);
      }
    }

    if (benefits.length) {
      for (const code of benefits) {
        and.push({
          jobDescription: {
            job: {
              JobBenefit: { some: { benefit: { group: { code } } } }, // AND từng benefit
            },
          },
        });
      }
    }

    const where: Prisma.JobPostWhereInput = { AND: and };

    // Sắp xếp hợp nhất
    const orderBy: Prisma.JobPostOrderByWithRelationInput[] =
      sort === 'salary_desc'
        ? [{ jobDescription: { job: { salaryFrom: 'desc' } } }]
        : sort === 'salary_asc'
          ? [{ jobDescription: { job: { salaryFrom: 'asc' } } }]
          : sort === 'postedDate_asc'
            ? [{ postedDate: 'asc' }]
            : sort === 'validUntil_asc'
              ? [{ validUntil: 'asc' }]
              : sort === 'validUntil_desc'
                ? [{ validUntil: 'desc' }]
                : /* 'newest' mặc định */ [{ postedDate: 'desc' }];

    const [items, total] = await this.prisma.$transaction([
      this.prisma.jobPost.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          postedDate: true,
          validUntil: true,
          status: true,
          company: {
            select: {
              id: true,
              name: true,
              logoCompany: true,
              industryCompany: true,
              sizeCompany: true,
              location: true,
            },
          },
          jobDescription: {
            select: {
              id: true,
              createdAt: true,
              job: {
                select: {
                  id: true,
                  nameJob: true,
                  typeJob: true,
                  salaryFrom: true,
                  salaryTo: true,
                  currency: true,
                  experienceYearsMin: true,
                  experienceYearsMax: true,
                  skills: true,
                  schedule: true,
                  domain: true,
                  major: true,
                  summaryJob: true,
                  shiftHours: true,
                  shiftDates: true,
                  numberOfHires: true,
                  startedDate: true,
                  expiredDate: true,
                  JobBenefit: {
                    select: {
                      benefit: {
                        select: {
                          id: true,
                          group: {
                            select: { code: true, titleBenefits: true },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.jobPost.count({ where }),
    ]);

    return { page, limit, total, items };
  }

  async listIndustries(): Promise<string[]> {
    const rows = await this.prisma.company.findMany({
      where: { industryCompany: { not: null } },
      distinct: ['industryCompany'],
      select: { industryCompany: true },
      orderBy: { industryCompany: 'asc' },
    });

    return rows
      .map((r) => r.industryCompany)
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  }

  async getDetail(id: number, q: JobDetailQuery) {
    // (1) Job core
    const job: JobCore | null = await this.prisma.job.findUnique({
      where: { id },
      select: {
        id: true,
        nameJob: true,
        typeJob: true,
        schedule: true,
        skills: true,
        domain: true,
        major: true,
        experienceYearsMin: true,
        experienceYearsMax: true,
        salaryFrom: true,
        salaryTo: true,
        currency: true,
        summaryJob: true,
        shiftHours: true,
        shiftDates: true,
        numberOfHires: true,
      },
    });
    if (!job) {
      throw new NotFoundException('Job not found');
    }
    const skills = parseStringArrayFromJson(job.skills);

    // (2) Descriptions
    const descriptions = q.includeDescriptions
      ? await this.prisma.jobDescription.findMany({
          where: { jobsId: id },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            describeJob: true,
            requirementMandatory: true,
            primitiveSkills: true,
            createdAt: true,
            author: { select: { id: true, displayName: true, email: true } },
          },
        })
      : [];

    // (3) Lấy danh sách JobDescription.id để tái sử dụng (posts/benefits/counts)
    const jdIdRows = await this.prisma.jobDescription.findMany({
      where: { jobsId: id },
      select: { id: true },
    });
    const jdIds = jdIdRows.map((r) => r.id);

    // (4) Posts: findMany theo jobDescriptionId IN (...)
    // include tùy theo flags
    const postInclude: Prisma.JobPostInclude = {
      company: q.includeCompany || undefined,
      recruiter: q.includeRecruiter || undefined,
      hiringManager: q.includeHiringManager || undefined,
    };
    type PostWithInc = Prisma.JobPostGetPayload<{
      include: typeof postInclude;
    }>;

    // load posts nếu cần cho bất kỳ mục đích nào (company/recruiter/hiringManager/posts)
    const needAnyPost =
      jdIds.length > 0 &&
      (q.includePosts ||
        q.includeCompany ||
        q.includeRecruiter ||
        q.includeHiringManager);

    const posts: PostWithInc[] = needAnyPost
      ? await this.prisma.jobPost.findMany({
          where: { jobDescriptionId: { in: jdIds } },
          include: postInclude,
          orderBy: { postedDate: 'desc' },
        })
      : [];

    const now = new Date();
    const postsWithComputed = posts.map((p) => {
      const validUntilOk = p.validUntil ? p.validUntil > now : true;
      const statusOk =
        typeof p.status === 'string'
          ? p.status.toUpperCase() !== 'CLOSED'
          : true;
      return { ...p, isOpen: validUntilOk && statusOk };
    });

    // Lấy company của post mới nhất (nếu có yêu cầu includeCompany)
    const primaryPost = postsWithComputed[0];
    const company = q.includeCompany
      ? (primaryPost?.company ?? null)
      : undefined;

    // (5) Benefits: lấy từ JobBenefit theo jobDescriptionId
    // BENEFITS — KHÔNG dùng jobDescriptionId; dùng tên quan hệ PascalCase
    // Lấy benefit theo cả hai kiểu liên kết: trực tiếp qua Job hoặc qua JobDescription
    const benefits = q.includeBenefits
      ? await this.prisma.jobBenefit.findMany({
          where: {
            OR: [
              { jobId: id }, // benefit gắn trực tiếp vào Job
              { jobDescription: { jobsId: id } }, // benefit gắn vào 1 JD của Job
            ],
          },
          include: {
            benefit: {
              select: {
                id: true,
                createdAt: true,
                updatedAt: true,
                group: {
                  select: {
                    id: true,
                    code: true,
                    titleBenefits: true,
                    icon: true,
                    subtitleBenefit: true,
                  },
                },
              },
            },
            // job: false,   // bật nếu bạn cần
            // JobDescription: false,
          },
        })
      : undefined;

    // COUNTS — đồng bộ điều kiện với trên
    const counts = q.includeCounts
      ? {
          descriptions: jdIds.length,
          posts: jdIds.length
            ? await this.prisma.jobPost.count({
                where: { jobDescriptionId: { in: jdIds } },
              })
            : 0,
          benefits: await this.prisma.jobBenefit.count({
            where: {
              OR: [{ jobId: id }, { jobDescription: { jobsId: id } }],
            },
          }),
        }
      : undefined;

    return {
      job: { ...job, skills }, // giữ nguyên như bạn đang có
      descriptions, // nếu bạn đã truy vấn ở trên; nếu chưa thì [] cũng đúng
      posts: postsWithComputed,
      benefits,
      counts,
    };
  }

  async recordView(jobPostId: number, userId?: number) {
    // đảm bảo post tồn tại
    const post = await this.prisma.jobPost.findUnique({
      where: { id: jobPostId },
      select: { id: true },
    });
    if (!post) throw new NotFoundException('JobPost not found');

    await this.prisma.jobPostView.create({
      data: { jobPostId, userId: userId ?? null },
    });

    return { ok: true };
  }

  async saveJob(jobPostId: number, userId: number) {
    const post = await this.prisma.jobPost.findUnique({
      where: { id: jobPostId },
      select: { id: true },
    });
    if (!post) throw new NotFoundException('JobPost not found');

    // @@unique([jobPostId,userId]) nên dùng upsert để idempotent
    await this.prisma.jobPostSave.upsert({
      where: { jobPostId_userId: { jobPostId, userId } },
      update: {},
      create: { jobPostId, userId },
    });

    return { ok: true, saved: true };
  }

  async isJobSaved(jobPostId: number, userId: number) {
    const existing = await this.prisma.jobPostSave.findUnique({
      where: {
        jobPostId_userId: {
          jobPostId,
          userId,
        },
      },
      select: { jobPostId: true },
    });

    return { saved: !!existing };
  }

  async unsaveJob(jobPostId: number, userId: number) {
    await this.prisma.jobPostSave.deleteMany({
      where: { jobPostId, userId },
    });
    return { ok: true, saved: false };
  }

  async getJobStats(jobPostId: number) {
    const [views, applicants, shortlisted] = await this.prisma.$transaction([
      this.prisma.jobPostView.count({
        where: {
          jobPostId,
          // ❌ model JobPostView không có deletedDate → bỏ đi
        },
      }),
      this.prisma.resumePersonal.count({
        where: {
          jobPostId,
          // Nếu ResumePersonal không có deletedDate thì cũng bỏ dòng này luôn
          // deletedDate: null,
        },
      }),
      this.prisma.candidateStage.count({
        where: {
          jobPostId,
          stage: 'SHORTLIST',
        },
      }),
    ]);

    return {
      views,
      applicants,
      shortlisted,
    };
  }

  // jobs.service.ts

  async listSavedJobs(userId: number) {
    const saves = await this.prisma.jobPostSave.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        createdAt: true, // thời điểm user bấm "Lưu"
        jobPost: {
          select: {
            id: true,
            postedDate: true,
            validUntil: true,
            status: true,
            company: {
              select: {
                id: true,
                name: true,
                logoCompany: true,
                industryCompany: true,
                sizeCompany: true,
                location: true,
              },
            },
            jobDescription: {
              select: {
                id: true,
                createdAt: true,
                job: {
                  select: {
                    id: true,
                    nameJob: true,
                    typeJob: true,
                    salaryFrom: true,
                    salaryTo: true,
                    currency: true,
                    experienceYearsMin: true,
                    experienceYearsMax: true,
                    skills: true,
                    schedule: true,
                    domain: true,
                    major: true,
                    summaryJob: true,
                    shiftHours: true,
                    shiftDates: true,
                    numberOfHires: true,
                    JobBenefit: {
                      select: {
                        benefit: {
                          select: {
                            id: true,
                            group: {
                              select: {
                                code: true,
                                titleBenefits: true,
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const items = saves
      .filter((s) => s.jobPost) // phòng hờ jobPost bị xóa cứng
      .map((s) => ({
        ...s.jobPost,
        savedAt: s.createdAt,
      }));

    return {
      total: items.length,
      items,
    };
  }
}
