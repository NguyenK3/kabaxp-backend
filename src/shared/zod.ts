import { z } from 'zod';
import {
  PartnershipType,
  Prisma,
  ReviewStatus,
} from '../../generated/prisma/client';
import { StageEnum } from '../applications/schema/application.schema';

// JSON không có null
type JsonNoNull =
  | string
  | number
  | boolean
  | { [k: string]: JsonNoNull }
  | JsonNoNull[];

// Schema cho JsonNoNull (Zod v4: z.record cần 2 tham số)
const JsonNoNullSchema: z.ZodType<JsonNoNull> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.array(JsonNoNullSchema),
    z.record(z.string(), JsonNoNullSchema),
  ]),
);
export const JsonInputNullable = z
  .union([JsonNoNullSchema, z.null()])
  .transform<
    Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined
  >((v) => (v === null ? Prisma.JsonNull : v));

// context: cho phép null từ client, nhưng map -> undefined
// để khớp kiểu Prisma.InputJsonValue | undefined
export const ContextJson = z
  .union([JsonNoNullSchema, z.null()])
  .transform<
    Prisma.InputJsonValue | undefined
  >((v) => (v === null ? undefined : v));

export const SuggestQuerySchema = z.object({
  q: z.string().trim().min(1).max(64),
  limit: z.coerce.number().int().min(1).max(20).default(5),
  loc: z.string().trim().max(64).optional(), // location hint (raw from FE)
});
export type SuggestResponse = {
  jobs: { id: number; title: string }[];
  companies: { id: number; name: string }[];
};

/** ========= Common ========= */
export const IdSchema = z.coerce.number().int().positive();

// JSON (để map các cột @db.JsonB như schedule/skills/shiftDates)
export type Json =
  | null
  | boolean
  | number
  | string
  | Json[]
  | { [key: string]: Json };
export const JsonSchema: z.ZodType<Json> = z.lazy(() =>
  z.union([
    z.null(),
    z.boolean(),
    z.number(),
    z.string(),
    z.array(JsonSchema),
    // object có key string và value là Json
    z.object({}).catchall(JsonSchema),
  ]),
);

/** ========= Jobs (bảng "Jobs" → model Job) =========
 * Các cột trong DB đều là optional (?), trừ id tự sinh. Dùng .strict() để chặn field lạ.
 */
export const CreateJobSchema = z
  .object({
    nameJob: z.string().optional(),
    typeJob: z.string().optional(),
    schedule: JsonInputNullable.optional(),
    skills: JsonInputNullable.optional(),

    domain: z.string().optional(),
    major: z.string().optional(),
    experienceYearsMin: z.number().int().optional(),
    experienceYearsMax: z.number().int().optional(),
    salaryFrom: z.number().int().optional(),
    salaryTo: z.number().int().optional(),
    currency: z.string().optional(),
    summaryJob: z.string().optional(), // @db.VarChar(50) → để service cắt nếu cần
    shiftHours: z.string().optional(),
    shiftDates: JsonInputNullable.optional(),
    numberOfHires: z.number().int().optional(),
    startedDate: z.coerce.date().optional(),
    expiredDate: z.coerce.date().optional(),
    addedDate: z.coerce.date().optional(), // DB default now() – thường không gửi
    deletedDate: z.coerce.date().optional(),
  })
  .strict()
  // Nếu khai báo cả min/max hoặc from/to thì kiểm tra tính hợp lệ cơ bản:
  .refine(
    (d) =>
      d.experienceYearsMin == null ||
      d.experienceYearsMax == null ||
      d.experienceYearsMin <= d.experienceYearsMax,
    {
      message: 'experienceYearsMax must be >= experienceYearsMin',
      path: ['experienceYearsMax'],
    },
  )
  .refine(
    (d) =>
      d.salaryFrom == null || d.salaryTo == null || d.salaryFrom <= d.salaryTo,
    {
      message: 'salaryTo must be >= salaryFrom',
      path: ['salaryTo'],
    },
  );

/** ========= JobDescriptions (bảng "JobDescriptions" → model JobDescription) =========
 * jobsId sẽ được link bằng id Job vừa tạo (KHÔNG nhận từ payload).
 * createdBy theo DB là bắt buộc (Int).
 */
export const CreateJobDescriptionSchema = z
  .object({
    createdBy: IdSchema, // REQUIRED theo DB
    describeJob: z.string().optional(), // @db.Text
    requirementMandatory: z.string().optional(), // @db.Text
    primitiveSkills: z.string().optional(), // @db.Text
  })
  .strict();

/** ========= JobBenefits (bảng "JobBenefit") =========
 * Tại thời điểm tạo mới, ta gắn Benefit vào Job bằng (jobId, benefitId).
 * Payload nhận danh sách benefitId (distinct). Nếu cần gắn vào JD, xử lý ở service.
 */

// 1) Item upsert cho benefit
export const BenefitUpsertItemSchema = z.union([
  z
    .object({
      benefitId: IdSchema, // gắn benefit có sẵn
    })
    .strict(),
  z
    .object({
      create: z
        .object({
          // ✅ tạo mới theo đúng DB BenefitGroup
          code: z.string().min(1), // BenefitGroup.code (unique)
          titleBenefits: z.string().min(1).optional(), // BenefitGroup.titleBenefits
          icon: z.string().min(1).optional(), // BenefitGroup.icon?
          // JSON bắt buộc khi CREATE group → nếu FE không gửi, service sẽ mặc định = {}
          subtitleBenefit: z.union([JsonInputNullable, z.string()]).optional(),
        })
        .strict(),
    })
    .strict(),
]);

export const JobBenefitItemSchema = z
  .object({
    benefitId: IdSchema,
  })
  .strict();

export const JobBenefitsArraySchema = z
  .array(JobBenefitItemSchema)
  .default([])
  .superRefine((arr, ctx) => {
    const seen = new Set<number>();
    for (const it of arr) {
      if (seen.has(it.benefitId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate benefitId: ${it.benefitId}`,
        });
      }
      seen.add(it.benefitId);
    }
  });

/** ========= JobPosts (bảng "JobPosts" → model JobPost) =========
 * Sẽ được tạo TỰ ĐỘNG sau khi có JobDescription.
 * Theo DB: companyId, recruiterId, hiringManagerId là REQUIRED.
 * Các cột còn lại là optional.
 */
export const AutoJobPostSchema = z
  .object({
    companyId: IdSchema,
    recruiterId: IdSchema,
    hiringManagerId: IdSchema,
    status: z.string().optional(),
    postedDate: z.coerce.date().optional(),
    validUntil: z.coerce.date().optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (!d.validUntil) return;

    const now = new Date();

    if (d.validUntil.getTime() < now.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['validUntil'],
        message: 'validUntil must be in the future',
      });
    }

    if (d.postedDate && d.validUntil.getTime() < d.postedDate.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['validUntil'],
        message: 'validUntil must be >= postedDate',
      });
    }
  });

/** ========= Payload tổng cho flow Admin =========
 * Admin tạo: Job → JobDescription → (JobBenefits) + thông tin để AUTO tạo JobPost
 */
export const CreateFullJobSchema = z
  .object({
    job: CreateJobSchema, // map bảng Jobs
    description: CreateJobDescriptionSchema, // map bảng JobDescriptions (không nhận jobsId)
    benefits: z.array(BenefitUpsertItemSchema).default([]), // map bảng JobBenefit (sẽ dùng jobId sau khi tạo)
    post: AutoJobPostSchema, // map bảng JobPosts (để auto create)
  })
  .strict();

// --- UPDATE (Jobs) ---

// 1) Update từng khối con: tất cả field bên trong đều optional
export const UpdateJobSchema = CreateJobSchema.partial()
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: 'No job changes provided',
  });

// zod.ts
export const UpdateJobDescriptionSchema = z
  .object({
    createdBy: IdSchema, // ✅ BẮT BUỘC
    describeJob: z.string().optional(),
    requirementMandatory: z.string().optional(),
    primitiveSkills: z.string().optional(),
  })
  .strict();

export const UpdateJobPostSchema = AutoJobPostSchema.partial()
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: 'No post changes provided',
  });

// 2) Update benefits:
// - Nếu KHÔNG gửi `benefits`: giữ nguyên lợi ích hiện tại.
// - Nếu gửi `benefits: []`: xoá hết liên kết JobBenefit của Job.
// - Nếu gửi `benefits: [...]`: thay thế toàn bộ theo danh sách,
//   mỗi phần tử có thể là { benefitId } hoặc { create: { code, titleBenefits?, icon?, subtitleBenefit? } }.
export const UpdateBenefitsSchema = z.array(BenefitUpsertItemSchema);

// 3) Payload PATCH tổng
export const UpdateFullJobSchema = z
  .object({
    job: UpdateJobSchema.optional(),
    description: UpdateJobDescriptionSchema.optional(),
    benefits: UpdateBenefitsSchema.optional(),
    post: UpdateJobPostSchema.optional(),
  })
  // Bắt buộc phải có ít nhất một phần được gửi lên
  .refine(
    (d) =>
      d.job !== undefined ||
      d.description !== undefined ||
      d.benefits !== undefined ||
      d.post !== undefined,
    { message: 'No changes provided' },
  )
  .strict();

export const SearchJobsSchema = z.object({
  q: z.string().trim().max(200).optional(),
  type: z.string().trim().max(100).optional(),
  domain: z.string().trim().max(100).optional(),
  major: z.string().trim().max(100).optional(),
  companyId: z.coerce.number().int().positive().optional(),
  statuses: z.preprocess(
    (v) =>
      Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : undefined,
    z.array(z.string().trim().min(1)).optional(),
  ),
  postedFrom: z.coerce.date().optional(),
  postedTo: z.coerce.date().optional(),
  onlyOpen: z.coerce.boolean().optional().default(true),

  // Location raw from FE (we'll normalize to keys on the fly)
  location: z.string().trim().max(120).optional(),

  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(['postedDate', 'validUntil']).optional().default('postedDate'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
});

const toStringArray = z.preprocess((v) => {
  if (Array.isArray(v)) {
    return v
      .map((x) => (x == null ? '' : String(x)))
      .map((s) => decodeURIComponent(s).trim())
      .filter(Boolean);
  }
  if (typeof v === 'string') {
    return v
      .split(',')
      .map((s) => decodeURIComponent(s).trim())
      .filter(Boolean);
  }
  return [];
}, z.array(z.string()).default([]));

export const JobFilterSchema = z
  .object({
    industries: toStringArray, // Company.industryCompany
    workTypes: toStringArray, // Job.typeJob

    experienceMinYears: z.coerce.number().int().min(0).optional(),
    experienceMaxYears: z.coerce.number().int().min(0).optional(),

    salaryMin: z.coerce.number().int().min(0).optional(),
    salaryMax: z.coerce.number().int().min(0).optional(),

    benefits: toStringArray, // Benefit.code

    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).default(20),
    sort: z.enum(['newest', 'salary_desc', 'salary_asc']).default('newest'),
  })
  .refine(
    (d) => (d.experienceMinYears ?? 0) <= (d.experienceMaxYears ?? Infinity),
    {
      path: ['experienceMinYears'],
      message: 'experienceMinYears phải ≤ experienceMaxYears',
    },
  )
  .refine((d) => (d.salaryMin ?? 0) <= (d.salaryMax ?? Infinity), {
    path: ['salaryMin'],
    message: 'salaryMin phải ≤ salaryMax',
  });

export const RegisterDto = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(128),
  firstName: z.string().trim().min(1).max(64),
  lastName: z.string().trim().min(1).max(64),
  displayName: z.string().trim().min(1).max(64),
  phoneNumber: z.string().trim().min(6).max(32).optional(),
});

export const LoginDto = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  twoFACode: z.string().optional(),
});

// shared/zod.ts
export const UpdateMeDto = z
  .object({
    firstName: z.string().trim().max(64).optional().nullable(),
    lastName: z.string().trim().max(64).optional().nullable(),
    displayName: z.string().trim().max(64).optional().nullable(),
    phoneNumber: z.string().trim().min(6).max(32).optional().nullable(),

    imagePersonal: JsonInputNullable.optional(),
    descriptionPersonal: z.string().trim().max(10_000).optional().nullable(),
    summaryPersonal: z.string().trim().max(1_000).optional().nullable(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: 'No changes provided',
  });
// src/users/schema/user.schema.ts (tiếp)
export const FullUserSchema = z
  .object({
    id: z.number().int().positive(),
    email: z.string().email(),

    // các field profile / register
    firstName: z.string().max(64).nullable().optional(),
    lastName: z.string().max(64).nullable().optional(),
    displayName: z.string().max(64).nullable().optional(),
    phoneNumber: z.string().max(32).nullable().optional(),

    imagePersonal: z.any().nullable().optional(),
    descriptionPersonal: z.string().max(10_000).nullable().optional(),
    summaryPersonal: z.string().max(1_000).nullable().optional(),

    emailVerifiedAt: z.date().nullable().optional(),
    lastLoginAt: z.date().nullable().optional(),
  })
  .strict();

// shared/zod.ts (thêm cuối file)
export const MeSchema = z
  .object({
    id: z.number().int().positive(),
    email: z.string().email(),

    firstName: z.string().nullable().optional(),
    lastName: z.string().nullable().optional(),
    displayName: z.string().nullable().optional(),
    phoneNumber: z.string().nullable().optional(),

    imagePersonal: z.any().nullable().optional(),
    descriptionPersonal: z.string().nullable().optional(),
    summaryPersonal: z.string().nullable().optional(),

    emailVerifiedAt: z.date().nullable().optional(),
    lastLoginAt: z.date().nullable().optional(),
    roles: z.array(z.string()).default([]),
  })
  .strict();

export const RefreshDto = z.object({
  refreshToken: z.string().min(20),
  fingerprint: z.string().min(16),
});

export const EmailDto = z.object({ email: z.string().email() });

export const TokenDto = z.object({ token: z.string().min(16) });

export const ResetPasswordDto = z.object({
  token: z.string().min(16),
  newPassword: z.string().min(12),
});

export const TwoFASetupDto = z.object({});
export const TwoFAVerifyDto = z.object({ code: z.string().min(6).max(8) });

export const OAuthCallbackDto = z.object({
  code: z.string().min(10),
  redirectUri: z.string().url(),
});

export const OTPRequestDto = z.object({ email: z.string().email() });
export const OTPVerifyDto = z.object({
  email: z.string().email(),
  code: z.string().length(6),
});

// ===== Home categories =====
export const HomeCategoriesSchema = z
  .object({
    categories: z.array(z.string()).default([]),
  })
  .strict();

// ===== Home stats =====
export const HomeStatsSchema = z
  .object({
    jobsTotal: z.number().int().nonnegative(),
    jobsToday: z.number().int().nonnegative(),
  })
  .strict();

// ... các schema hiện có

export const HomeTagsSchema = z
  .object({
    tags: z.array(z.string()).default([]),
  })
  .strict();

// Helpers
const csvToSet = z
  .string()
  .trim()
  .transform(
    (v) =>
      new Set(
        v
          .split(',')
          .map((s) => decodeURIComponent(s.trim()))
          .filter(Boolean),
      ),
  );
// Params: /jobs/:id  → ép kiểu số nguyên dương
export const JobDetailParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});
export const JobDetailQuerySchema = z
  .object({
    // bổ sung token 'benefits' (không bật default để không tốn query khi không cần)
    // job.schema.ts
    expand: csvToSet.default(
      new Set(['descriptions', 'posts', 'benefits', 'counts']),
    ),
  })
  .transform((q) => {
    const has = (k: string) => q.expand.has(k);
    return {
      includeDescriptions: has('descriptions'),
      includePosts: has('posts'),
      // includeCompany: has('posts.company'),
      includeCompany: has('posts.company') || has('posts'),
      includeRecruiter: has('posts.recruiter'),
      includeHiringManager: has('posts.hiringManager'),
      includeBenefits: has('benefits'), // <-- thêm cờ
      includeCounts: has('counts'),
    };
  });

// --- Common primitive schema
export const OptionalNonEmptyString = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .optional();
export const ISODateString = z.string().datetime({ offset: true }).optional();

// EEO fields (all optional, stored per model EEOData)
export const EeoSchema = z
  .object({
    gender: z.string().trim().max(50).optional(),
    raceEthnicity: z.string().trim().max(100).optional(),
    veteranStatus: z.string().trim().max(100).optional(),
    disabilityStatus: z.string().trim().max(100).optional(),
  })
  .strict();

// Candidate source (CandidateSource model)
export const CandidateSourceSchema = z
  .object({
    sourceType: z
      .enum(['referral', 'jobBoard', 'agency', 'careerSite', 'other'])
      .optional(),
  })
  .strict();

// ResumePersonal (per schema: linkCV + (jobPostId,userId) composite)
export const ResumeSchema = z
  .object({
    linkCV: z.string().url('linkCV must be a valid URL').max(2000),
  })
  .strict();

// Payload for applying to a job
export const ApplyBodySchema = z
  .object({
    jobPostId: IdSchema,
    resume: ResumeSchema,
    eeo: EeoSchema.optional(),
    source: CandidateSourceSchema.optional(),
  })
  .strict();

export const WithdrawParamsSchema = z
  .object({
    jobPostId: IdSchema,
  })
  .strict();

export const StatusParamsSchema = z
  .object({
    jobPostId: IdSchema,
  })
  .strict();

// Query for /applications/my
export const MyAppsQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    userId: z.coerce.number().int().positive().optional(),
    companyId: z.coerce.number().int().positive().optional(),
  })
  .strict();

// Response models
// ./applications/schema/application.schema.ts
// --- THÊM MỚI: stage enum chuẩn enterprise

// Dùng khi cập nhật stage
export const UpdateStageDto = z.object({
  stage: StageEnum,
  note: OptionalNonEmptyString.optional(),
});

export type ApplicationCandidate = {
  id: number;
  displayName: string;
  email: string;
  phoneNumber?: string | null;
};

export type ApplicationJob = {
  id: number;
  title: string | null;
  department?: string | null;
  location?: string | null;
  company?: { id: number; name: string } | null;
  post: {
    id: number;
    status?: string | null;
    validUntil?: Date | string | null;
  };
};

export type ApplicationSummary = {
  jobPostId: number;
  appliedAt: string;
  resumeLink: string;
  latestStage: string;
  latestStageAt: string;
  // NEW:
  candidate: ApplicationCandidate | null;
  job: ApplicationJob | null;
};

// zod.ts (thêm mới, không thay thế schema cũ để tránh ảnh hưởng)
export const ApplicationCandidateSchema = z.object({
  id: z.number().int().positive(),
  displayName: z.string(),
  email: z.string().email(),
  phoneNumber: z.string().optional().nullable(),
});

export const ApplicationJobSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().nullable(),
  department: z.string().optional().nullable(),
  location: z.string().optional().nullable(),
  company: z
    .object({ id: z.number().int().positive(), name: z.string() })
    .nullable()
    .optional(),
  post: z.object({
    id: z.number().int().positive(),
    status: z.string().optional().nullable(),
    validUntil: z
      .union([z.string().datetime().nullable(), z.date().nullable()])
      .optional(),
  }),
});

// Giữ ApplicationSummarySchema cũ và tạo bản mở rộng:
export const ApplicationSummaryExpandedSchema = z.object({
  jobPostId: IdSchema,
  appliedAt: z.string(),
  resumeLink: z.string().min(1),
  latestStage: z.string(),
  latestStageAt: z.string(),
  candidate: ApplicationCandidateSchema.nullable(),
  job: ApplicationJobSchema.nullable(),
});

//roles
export const RoleSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(2).max(50),
});
export const CreateRoleDto = z.object({
  name: z.string().trim().min(2).max(50),
});

export const UpdateRoleDto = z
  .object({ name: z.string().trim().min(2).max(50).optional() })
  .refine((d) => Object.keys(d).length > 0, { message: 'No changes provided' });

export const RoleIdParams = z.object({
  id: z.coerce.number().int().positive(),
});

export const ConnectEdgeDto = z
  .object({
    parentRoleId: z.coerce.number().int().positive(),
    childRoleId: z.coerce.number().int().positive(),
  })
  .refine((d) => d.parentRoleId !== d.childRoleId, {
    message: 'parentRoleId and childRoleId must differ',
  });

export const AssignRoleDto = z.object({
  userId: z.coerce.number().int().positive(),
  roleId: z.coerce.number().int().positive(),
  context: ContextJson.optional(),
});

export const RevokeRoleParams = z.object({
  userId: z.coerce.number().int().positive(),
  roleId: z.coerce.number().int().positive(),
});

export const ListUserRolesParams = z.object({
  userId: z.coerce.number().int().positive(),
});

export const GrantPermissionDto = z.object({
  roleId: z.coerce.number().int().positive(),
  permissionId: z.coerce.number().int().positive(),
  objectType: z.string().trim().min(1).max(100),
  objectId: z.coerce.number().int().nonnegative(),
  accessLevel: z.enum(['READ', 'WRITE', 'DELETE']).optional(),
});

export const EvaluateDto = z.object({
  userId: z.coerce.number().int().positive(),
  objectType: z.string().trim().min(1).max(100),
  objectId: z.coerce.number().int().nonnegative(),
});

// export const Id = z.coerce.number().int().positive();
//
// const Url = z.string().url().max(2000);
//
// // ⬇️ Cho phép cả bucket string hoặc số, rồi transform về number
// const SizeBucket = z.enum([
//   '1-10',
//   '11-50',
//   '51-200',
//   '201-500',
//   '501-1000',
//   '1001+',
// ]);
// const sizeCompanySchema = z
//   .union([SizeBucket, z.coerce.number()])
//   .transform((v) => {
//     const map: Record<z.infer<typeof SizeBucket>, number> = {
//       '1-10': 10,
//       '11-50': 50,
//       '51-200': 200,
//       '201-500': 500,
//       '501-1000': 1000,
//       '1001+': 1001,
//     };
//     return typeof v === 'string' ? map[v] : v;
//   })
//   .pipe(z.number().int().min(1).max(1_000_000)) // đảm bảo là số hợp lệ
//   .optional()
//   .nullable();
// const CURRENT_YEAR = new Date().getFullYear();
// export const CompanyCreateSchema = z
//   .object({
//     name: z.string().trim().min(2).max(160),
//     logoCompany: Url.optional(),
//     emailCompany: z.string().email().max(320).optional(),
//     typeCompany: z.string().trim().max(120).optional(),
//     industryCompany: z.string().trim().max(120).optional(),
//     sizeCompany: sizeCompanySchema, // ⬅️ dùng schema trên
//     foundedYear: z.coerce
//       .number()
//       .int()
//       .min(1800)
//       .max(CURRENT_YEAR)
//       .optional()
//       .nullable(),
//     overviewCompany: z.string().trim().max(5000).optional(),
//     imageCompany: Url.optional(),
//     descriptionCompany: z.string().trim().max(10000).optional(),
//     summaryCompany: z.string().trim().max(1000).optional(),
//     link: Url.optional(),
//
//     addedDate: z.coerce.date().optional(),
//     updatedDate: z.coerce.date().optional(),
//     deletedDate: z.coerce.date().nullable().optional(),
//   })
//   .strict();
//
// export const CompanyUpdateSchema = CompanyCreateSchema.partial().refine(
//   (d) => Object.keys(d).length > 0,
//   { message: 'Không có thay đổi nào' },
// );
//
// export const CompaniesQuerySchema = z
//   .object({
//     page: z.coerce.number().int().min(1).default(1),
//     pageSize: z.coerce.number().int().min(1).max(100).default(20),
//     q: z.string().trim().max(100).optional(),
//     sortBy: z.enum(['name', 'createdAt', 'foundedYear']).default('name'), // service sẽ map 'createdAt' -> addedDate
//     sortOrder: z.enum(['asc', 'desc']).default('asc'),
//     includeDeleted: z.coerce.boolean().optional(),
//   })
//   .strict();
//
// // Nhận '', string, number, null, undefined, NaN → normalize về number | undefined
// const OptionalIntFromQuery = z
//   .union([z.string(), z.number(), z.null(), z.undefined()])
//   .transform((v) => {
//     if (v === '' || v == null) return undefined; // rỗng → undefined (cho default hoạt động)
//     const n = typeof v === 'string' ? Number(v) : v;
//     return Number.isFinite(n) ? n : undefined; // NaN/Infinity → undefined
//   });
//
// export const CompanySuggestQuerySchema = z
//   .object({
//     q: z.string().trim().min(1).max(64),
//     limit: OptionalIntFromQuery.pipe(z.number().int().min(1).max(20))
//       .optional()
//       .default(5),
//   })
//   .strict();
export const jsonAny = z.any(); // cho các cột JsonB

export const createCompanySchema = z.object({
  name: z.string().min(1, 'name không được rỗng').optional(),
  logoCompany: jsonAny.optional(),
  bannerCompany: jsonAny.optional(),
  emailCompany: z.string().email().optional(),
  typeCompany: z.string().optional(),
  industryCompany: z.string().optional(),
  sizeCompany: z.number().int().positive().optional(),
  location: jsonAny.optional(),
  foundedYear: z.number().int().min(0).max(9999).optional(),
  overviewCompany: z.string().optional(),
  imageCompany: jsonAny.optional(),
  descriptionCompany: z.string().optional(),
  summaryCompany: z.string().optional(),
  link: z.string().url().max(200).optional(),
});

export const updateCompanySchema = createCompanySchema
  .partial()
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: 'Không có thay đổi nào',
  });

export const companyIdParamSchema = z.object({
  id: z.coerce.number().int().positive().finite(), // tránh NaN, 0, số thập phân
});

export const listCompaniesQuerySchema = z.object({
  q: z.string().trim().optional(),
  industry: z.string().optional(),
  sizeMin: z.coerce.number().int().min(0).optional(),
  sizeMax: z.coerce.number().int().min(0).optional(),
  foundedFrom: z.coerce.number().int().min(0).optional(),
  foundedTo: z.coerce.number().int().min(0).optional(),
  includeDeleted: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z
    .enum(['name:asc', 'name:desc', 'addedDate:desc', 'addedDate:asc'])
    .default('addedDate:desc'),
});

// export const includeQuerySchema = z.object({
//   include: z
//     .array(z.enum(['reviews', 'employees', 'partners', 'jobPosts']))
//     .optional()
//     .or(
//       z
//         .enum(['reviews', 'employees', 'partners', 'jobPosts'])
//         .transform((v) => [v]),
//     ),
// });

const Include = z.enum(['reviews', 'employees', 'partners', 'jobPosts']);

export const includeQuerySchema = z.object({
  include: z.preprocess((v) => {
    if (Array.isArray(v)) return v; // ?include=a&include=b
    if (typeof v === 'string') return v.split(','); // ?include=a,b
    return undefined;
  }, z.array(Include).optional()),
});

// src/subscriptions/subscription.schema.ts

// export const checkoutBodySchema = z.object({
//   planCode: z.string().min(1),
//   userId: z.number().int().positive(), // 👈 NEW: bắt buộc vì CompanySubscription.userId là REQUIRED
//   companyId: z.number().int().positive().optional(), // (mua trước, gắn công ty sau nếu muốn)
//   successUrl: z.string().url(),
//   cancelUrl: z.string().url(),
// });
//
// export const renewBodySchema = z.object({
//   companyId: z.number().int().positive(),
//   userId: z.number().int().positive(), // 👈 NEW: tạo bản ghi gia hạn cần userId
//   planCode: z.string().min(1).optional(), // không gửi → dùng lại plan hiện tại
// });

export const BillingMode = z
  .enum(['payment', 'subscription'])
  .default('payment');

export const checkoutBodySchema = z.object({
  planCode: z.string().min(1),
  userId: z.number().int().positive(),
  companyId: z.number().int().positive(),
  successUrl: z.string().url(),
  cancelUrl: z.string().url(),
  billing: BillingMode.optional(), // ⬅️ NEW
});

export const renewCheckoutBodySchema = z.object({
  planCode: z.string().min(1),
  userId: z.number().int().positive(),
  companyId: z.number().int().positive(),
  successUrl: z.string().url(),
  cancelUrl: z.string().url(),
  billing: BillingMode.optional(), // ⬅️ NEW
});

export const renewBodySchema = z.object({
  companyId: z.number().int().positive(),
  userId: z.number().int().positive(),
  planCode: z.string().min(1).optional(),
});

export const createPlanSchema = z.object({
  code: z.string().min(2),
  name: z.string().min(2),
  planType: z.string().min(2),
  priceCents: z.number().int().nonnegative(),
  currency: z.string().default('VND'),
  durationDays: z.number().int().positive(),
  jobPostQuota: z.number().int().nonnegative(), // 0 = không cấp lượt? (không khuyến nghị)
  stripePriceId: z.string().optional(),
  features: JsonInputNullable.optional(), // { maxActiveJobPosts?: number, ... }
});

export const updatePlanSchema = createPlanSchema.partial();

export const createReviewSchema = z.object({
  // reviewerId: z.number().int().positive(),
  rating: z.number().int().min(1).max(5).optional(),
  title: z.string().optional(),
  content: z.string().optional(),
  status: z.nativeEnum(ReviewStatus).optional(), // đồng bộ enum Prisma
});
export const updateReviewSchema = createReviewSchema.partial();

export const reviewIdParamSchema = z.object({
  reviewId: z.coerce.number().int().positive().finite(),
});
export const addEmployeeSchema = z.object({
  userId: z.number().int().positive(),
  roleInCompany: z.string().optional(),
});

export const employeeParamSchema = z.object({
  userId: z.coerce.number().int().positive(),
});

// Thông tin để TẠO Partner mới (đi đúng model Partner của bạn)
export const partnerCreateSchema = z
  .object({
    name: z.string().min(1, 'Tên partner bắt buộc'),
    logoUrl: z.string().url().max(500).nullable().optional(),
    website: z.string().url().max(500).nullable().optional(),
    description: z.string().nullable().optional(),
  })
  .strict();

// Các field của bảng nối CompanyPartner
const companyPartnerBase = z.object({
  partnership: z.nativeEnum(PartnershipType).optional(),
  startedOn: z.coerce.date().optional(),
  endedOn: z.coerce.date().optional(),
  isActive: z.coerce.boolean().optional(),
  isFeatured: z.coerce.boolean().optional(),
  sortOrder: z.coerce.number().int().nullable().optional(),
  notes: z.string().nullable().optional(),
});

// POST: tạo Partner mới + liên kết (KHÔNG có partnerId trong body)
export const createCompanyPartnerSchema = companyPartnerBase
  .extend({
    partner: partnerCreateSchema, // bắt buộc
  })
  .strict();

// PATCH: cập nhật liên kết (partnerId lấy ở PATH; body KHÔNG chứa partner/partnerId)
export const updateCompanyPartnerSchema = companyPartnerBase.strict();

// Param cho :partnerId ở PATCH
export const partnerParamSchema = z.object({
  partnerId: z.coerce.number().int().positive(),
});

//Interview

export const Id = z
  .union([
    z.number().int().positive(),
    z
      .string()
      .regex(/^\d+$/)
      .transform((v) => Number(v)),
  ])
  .transform((v) => Number(v)); // luôn number

export const IANATz = z.string().min(2);

export const StageType = z.enum([
  'SCREENING',
  'TECH',
  'HR',
  'MANAGER',
  'LOOP',
  'BAR_RAISING',
]);
export const InterviewStatus = z.enum([
  'PLANNING',
  'SCHEDULED',
  'COMPLETED',
  'NO_SHOW',
  'CANCELLED',
  'RESCHEDULED',
]);
export const LocationType = z.enum(['ONSITE', 'REMOTE']);
export const MeetingProvider = z.enum([
  'GOOGLE_MEET',
  'TEAMS',
  'ZOOM',
  'OTHER',
]);
export const PanelRole = z.enum(['LEAD', 'SCRIBE', 'OBSERVER']);
export const NoteVisibility = z.enum(['INTERNAL', 'TEAM']);
export const Decision = z.enum([
  'STRONG_YES',
  'YES',
  'LEANING_NO',
  'NO',
  'STRONG_NO',
]);

export const CreateInterviewDto = z
  .object({
    applicationId: Id,
    jobPostId: Id.optional(),
    stageType: StageType,
    roundIndex: z.number().int().min(1).default(1),
    durationMin: z.number().int().min(15).max(240).default(60),
    timezone: IANATz,
    locationType: LocationType.default('REMOTE'),
    locationAddress: z.string().max(500).optional(),
    anonymize: z.boolean().default(true),
    rubricTemplateId: Id.optional(),
    questionBankId: Id.optional(),
    desiredStart: z.string().datetime({ offset: true }).optional(),
    panel: z
      .array(
        z.object({
          interviewerId: Id,
          role: PanelRole.default('LEAD'),
          required: z.boolean().default(true),
        }),
      )
      .min(1),
  })
  .strict()
  .refine((d) => d.applicationId != null || d.jobPostId != null, {
    message: 'applicationId or jobPostId is required',
    path: ['jobPostId'],
  });

export const ScheduleInterviewDto = z
  .object({
    scheduledStart: z.string().datetime({ offset: true }),
    scheduledEnd: z.string().datetime({ offset: true }),
    provider: MeetingProvider.default('GOOGLE_MEET'),
    createCalendarEvent: z.boolean().default(true),
  })
  .strict();

export const ProposeSlotsDto = z
  .object({
    slots: z
      .array(
        z.object({
          start: z.string().datetime({ offset: true }),
          end: z.string().datetime({ offset: true }),
        }),
      )
      .min(1),
  })
  .strict();

export const SubmitFeedbackDto = z
  .object({
    overall: z.number().int().min(1).max(5),
    ratings: z.record(z.string(), z.number().int().min(1).max(5)).optional(),
    reasons: z.string().max(8000).optional(),
    recommendation: Decision,
    submit: z.boolean().default(true),
  })
  .strict();

export const NoteDto = z
  .object({
    content: z.string().min(1).max(8000),
    atSecond: z.number().int().min(0).optional(),
    visibility: NoteVisibility.default('INTERNAL'),
  })
  .strict();

export const ConsentDto = z
  .object({ recording: z.boolean().default(false) })
  .strict();

export const ListQuery = z
  .object({
    applicationId: Id.optional(),
    jobPostId: Id.optional(),
    stage: StageType.optional(),
    status: z.array(InterviewStatus).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

//Question
// ===== Question / Bank / Rubric DTO =====
export const CreateQuestionDto = z
  .object({
    text: z.string().min(4).max(4000),
    competencyKey: z.string().max(120).optional(),
    roleTag: z.string().max(120).optional(),
    isActive: z.boolean().default(true),
  })
  .strict();

export const UpdateQuestionDto = CreateQuestionDto.partial().refine(
  (d) => Object.keys(d).length > 0,
  { message: 'No changes' },
);

export const CreateQuestionBankDto = z
  .object({
    title: z.string().min(2).max(200),
    isActive: z.boolean().default(true),
    // createdById: z.coerce.number().int().positive(),
  })
  .strict();

export const BankAttachQuestionsDto = z
  .object({
    items: z
      .array(
        z
          .object({
            questionId: Id,
            orderIndex: z.number().int().min(1).default(1),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();

export const CreateRubricTemplateDto = z
  .object({
    stageType: StageType, // 'SCREENING' | 'TECH' | ...
    scaleMax: z.number().int().min(2).max(10).default(4),
    isActive: z.boolean().default(true),
    criteria: z
      .array(
        z
          .object({
            key: z.string().min(2).max(64),
            label: z.string().min(2).max(120),
            description: z.string().max(2000).optional(),
            orderIndex: z.number().int().min(1).default(1),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();

export const UpdateRubricTemplateDto = CreateRubricTemplateDto.partial().refine(
  (d) => Object.keys(d).length > 0,
  { message: 'No changes' },
);

// ===== Assessment Test DTO =====
//
// export const CreateAssessmentTestDto = z
//   .object({
//     questionBankId: z.number().int().positive().optional(),
//     questionBank: z
//       .object({
//         name: z.string().min(1).max(255),
//         description: z.string().max(2000).optional(),
//         questions: z
//           .array(
//             CreateQuestionDto, // đã định nghĩa ở dưới rồi
//           )
//           .min(1),
//       })
//       .strict(),
//     rubric: z
//       .object({
//         name: z.string().min(1).max(255).optional(),
//         scaleMax: z.number().int().min(3).max(10).default(5),
//       })
//       .strict(),
//   })
//   .strict();

export const CreateAssessmentTestDto = z
  .object({
    // ✅ FE gửi bank có sẵn
    questionBankId: z.number().int().positive().optional(),

    // ✅ Flow cũ: FE gửi full questionBank để backend tự tạo bank mới
    questionBank: z
      .object({
        name: z.string().min(1).optional(),
        questions: z
          .array(
            z.object({
              text: z.string().min(1),
              competencyKey: z.string().nullable().optional(),
              roleTag: z.string().nullable().optional(),
            }),
          )
          .optional(),
      })
      .optional(),

    // Rubric vẫn giữ như cũ
    rubric: z.object({
      name: z.string().min(1),
      scaleMax: z.number().int().min(1).max(10).optional(),
    }),
  })
  .refine((val) => !!val.questionBankId || !!val.questionBank, {
    // Nếu cả 2 đều không có → báo lỗi dễ hiểu
    message:
      'Bạn phải truyền questionBankId (bank có sẵn) hoặc questionBank (tạo bank mới).',
    path: ['questionBank'],
  });

// ===== Assessment Test DTO ===== (đã có CreateAssessmentTestDto phía trên)

// Body khi candidate submit bài test
export const SubmitAssessmentResultDto = z
  .object({
    // Toàn bộ câu trả lời, tuỳ FE cấu trúc: { answers: [...], meta: {...} }...
    // Miễn là hợp JsonSchema là được
    answers: JsonSchema, // đã định nghĩa ở trên

    // Nếu bạn muốn gửi điểm tạm tính từ FE (tuỳ chọn)
    score: z.number().min(0).max(100).optional(),

    // Thời điểm hoàn thành test (ISO string). Nếu không gửi, backend dùng now()
    completedAt: z.string().datetime({ offset: true }).optional(),
  })
  .strict();

// Sau SubmitAssessmentResultDto

// Admin review / chấm điểm bài test
export const ReviewAssessmentResultDto = z
  .object({
    // Điểm cuối cùng admin chấm (0–100, bạn có thể đổi range nếu muốn)
    score: z.number().int().min(0).max(100),

    // Nhận xét chi tiết
    comment: z.string().max(8000).optional(),
  })
  .strict();

export const aiJobRecommendationOutputSchema = z.object({
  recommendations: z
    .array(
      z.object({
        jobPostId: z.number().int().positive(),
        score: z.number().min(0).max(1),
        reasons: z.array(z.string().min(1)).default([]),
        matchedSignals: z.array(z.string().min(1)).default([]),
      }),
    )
    .min(1),
});

export const aiRecommendQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(10),
});

// ===== Best Jobs (global) =====
export const bestJobsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(10),
  candidateLimit: z.coerce.number().int().min(20).max(400).default(200),
});

// ===== AI Top Companies Output =====
export const aiTopCompaniesOutputSchema = z.object({
  recommendations: z
    .array(
      z.object({
        companyId: z.number().int().positive(),
        score: z.number().min(0).max(1),
        reasons: z.array(z.string().min(1)).min(1),
        matchedSignals: z.array(z.string().min(1)).min(1),
      }),
    )
    .min(1),
});

export const topCompaniesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(10),
  candidateLimit: z.coerce.number().int().min(20).max(500).default(200),
});

// shared/zod.ts (thêm mới)

// Snapshot FE / AI đọc
// shared/zod.ts

export const marketDailySnapshotSchema = z
  .object({
    date: z.string().datetime(),

    /** ========= SUPPLY: cung việc ========= */
    supply: z.object({
      jobsOpen: z.number().int().nonnegative(),
      jobsNewToday: z.number().int().nonnegative(),
      jobsNew7d: z.number().int().nonnegative(),
      jobsNew30d: z.number().int().nonnegative(),

      jobsExpiringSoon3d: z.number().int().nonnegative(),
      jobsExpiredToday: z.number().int().nonnegative(),

      // phân khúc
      byIndustry: z
        .array(
          z.object({
            industry: z.string(),
            jobsOpen: z.number().int().nonnegative(),
            growth7d: z.number(), // %
            growth30d: z.number(),
          }),
        )
        .default([]),

      byDomain: z
        .array(
          z.object({
            domain: z.string(),
            jobsOpen: z.number().int().nonnegative(),
            growth7d: z.number(),
            growth30d: z.number(),
          }),
        )
        .default([]),

      byMajor: z
        .array(
          z.object({
            major: z.string(),
            jobsOpen: z.number().int().nonnegative(),
            growth7d: z.number(),
            growth30d: z.number(),
          }),
        )
        .default([]),

      byTypeJob: z
        .array(
          z.object({
            typeJob: z.string(),
            jobsOpen: z.number().int().nonnegative(),
            growth7d: z.number(),
            growth30d: z.number(),
          }),
        )
        .default([]),

      byLocation: z
        .array(
          z.object({
            locationKey: z.string(), // normalize từ Company.location
            jobsOpen: z.number().int().nonnegative(),
            growth7d: z.number(),
          }),
        )
        .default([]),
    }),

    /** ========= DEMAND: cầu ứng viên ========= */
    demand: z.object({
      activeCandidates: z.number().int().nonnegative(),
      newCandidatesToday: z.number().int().nonnegative(),
      newCandidates7d: z.number().int().nonnegative(),

      appliesToday: z.number().int().nonnegative(),
      applies7d: z.number().int().nonnegative(),
      applies30d: z.number().int().nonnegative(),

      appliesPerJob: z.number().nonnegative(), // cạnh tranh
      candidatesPerJob: z.number().nonnegative(),

      // funnel ứng tuyển
      funnel: z.object({
        viewed: z.number().int().nonnegative(),
        saved: z.number().int().nonnegative(),
        applied: z.number().int().nonnegative(),
        viewToApplyRate: z.number().min(0).max(1),
        saveToApplyRate: z.number().min(0).max(1),
      }),
    }),

    /** ========= ENGAGEMENT/HEAT ========= */
    // heat: z.object({
    //   hotJobs24h: z
    //     .array(
    //       z.object({
    //         jobPostId: z.number().int().positive(),
    //         hotness24h: z.number().nonnegative(), // views+saves+applies(24h)
    //         deltaVsYesterday: z.number(),
    //       }),
    //     )
    //     .default([]),
    //
    //   hotCompanies24h: z
    //     .array(
    //       z.object({
    //         companyId: z.number().int().positive(),
    //         hotness24h: z.number().nonnegative(),
    //         deltaVsYesterday: z.number(),
    //       }),
    //     )
    //     .default([]),
    //
    //   engagementTotals24h: z.object({
    //     views: z.number().int().nonnegative(),
    //     saves: z.number().int().nonnegative(),
    //     applies: z.number().int().nonnegative(),
    //   }),
    // }),

    heat: z.object({
      hotJobs24h: z.array(
        z.object({
          jobPostId: z.number(),
          hotness24h: z.number(),
          deltaVsYesterday: z.number(),
          job: z
            .object({
              id: z.number(),
              title: z.string(),
              domain: z.string().nullable(),
              major: z.string().nullable(),
              typeJob: z.string().nullable(),
              salaryFrom: z.number().nullable(),
              salaryTo: z.number().nullable(),
              currency: z.string().nullable(),
              skills: z.array(z.string()),
              postedDate: z.date().nullable(),
              validUntil: z.date().nullable(),
              company: z.object({
                id: z.number(),
                name: z.string(),
                logo: z.string().nullable(),
                industry: z.string().nullable(),
                locationKey: z.string().nullable(),
                featured: z.boolean(),
              }),
            })
            .nullable(),
        }),
      ),
      hotCompanies24h: z.array(
        z.object({
          companyId: z.number(),
          hotness24h: z.number(),
          deltaVsYesterday: z.number(),
          company: z
            .object({
              id: z.number(),
              name: z.string(),
              logo: z.string().nullable(),
              industry: z.string().nullable(),
              locationKey: z.string().nullable(),
              featured: z.boolean(),
            })
            .nullable(),
        }),
      ),
      engagementTotals24h: z.object({
        views: z.number(),
        saves: z.number(),
        applies: z.number(),
      }),
    }),

    /** ========= SKILLS & SALARY ========= */
    skillsAndSalary: z.object({
      topSkills: z
        .array(
          z.object({
            skill: z.string(),
            jobsMentioned: z.number().int().nonnegative(),
            growth7d: z.number(),
          }),
        )
        .default([]),

      salaryBands: z
        .array(
          z.object({
            band: z.string(), // e.g. "<10m", "10-20m", ...
            jobsCount: z.number().int().nonnegative(),
          }),
        )
        .default([]),

      salaryMediansByIndustry: z
        .array(
          z.object({
            industry: z.string(),
            medianSalary: z.number().nonnegative(),
            currency: z.string().default('VND'),
          }),
        )
        .default([]),

      salaryMediansByDomain: z
        .array(
          z.object({
            domain: z.string(),
            medianSalary: z.number().nonnegative(),
            currency: z.string().default('VND'),
          }),
        )
        .default([]),
    }),

    /** ========= QUALITY & TRUST ========= */
    quality: z.object({
      // chất lượng dữ liệu job
      pctJobsWithSalary: z.number().min(0).max(1),
      pctJobsWithSkills: z.number().min(0).max(1),
      pctJobsWithSummary: z.number().min(0).max(1),

      // chất lượng công ty
      pctCompaniesCompleteHigh: z.number().min(0).max(1), // completenessScore>=0.7
      avgCompanyRating: z.number().min(0).max(5).nullable(),
      reputableCompaniesCount: z.number().int().nonnegative(),
      featuredCompaniesCount: z.number().int().nonnegative(),
    }),

    /** ========= ANOMALIES RAW (để AI bắt ngữ cảnh) ========= */
    anomalies: z
      .object({
        spikeIndustries7d: z.array(z.string()).default([]),
        dropIndustries7d: z.array(z.string()).default([]),
        skillsSpike7d: z.array(z.string()).default([]),
      })
      .default(() => ({
        spikeIndustries7d: [],
        dropIndustries7d: [],
        skillsSpike7d: [],
      })),
  })
  .strict();

// AI output cuối cùng
export const aiMarketDailyOutputSchema = z
  .object({
    marketScore: z.number().min(0).max(1),
    marketSummary: z.array(z.string().min(1)).min(3),
    alerts: z
      .array(
        z.object({
          type: z.enum([
            'spike',
            'drop',
            'imbalance',
            'quality_issue',
            'fraud_risk',
          ]),
          message: z.string().min(1),
          severity: z.enum(['low', 'medium', 'high']),
          relatedIds: z.array(z.number().int().positive()).default([]),
        }),
      )
      .default([]),

    recommendations: z
      .array(
        z.object({
          audience: z.enum(['admin', 'recruiter', 'candidate']),
          action: z.string().min(1),
          reason: z.string().min(1),
        }),
      )
      .default([]),
  })
  .strict();

// ===================== AI: COMPANY DASHBOARD =====================

// export const aiCompanyDashboardOutputSchema = z
//   .object({
//     companyId: z.number().int().positive(),
//     snapshotDate: z.string(), // ISO
//
//     overview: z
//       .object({
//         name: z.string().optional(),
//         industry: z.string().nullable().optional(),
//         typeCompany: z.string().nullable().optional(),
//         sizeCompany: z.number().int().nullable().optional(),
//         locations: z.array(z.string()).optional(),
//         summaryCompany: z.string().nullable().optional(),
//         descriptionCompany: z.string().nullable().optional(),
//         foundedYear: z.number().int().nullable().optional(),
//       })
//       .default({}),
//
//     metrics: z
//       .object({
//         totalJobPosts: z.number().int().optional(),
//         openJobPosts: z.number().int().optional(),
//         closedJobPosts: z.number().int().optional(),
//
//         avgSalaryFrom: z.number().nullable().optional(),
//         avgSalaryTo: z.number().nullable().optional(),
//         currencyHint: z.string().nullable().optional(),
//
//         totalViews: z.number().int().nullable().optional(),
//         totalSaves: z.number().int().nullable().optional(),
//         totalApplies: z.number().int().nullable().optional(),
//         totalApplicants: z.number().int().nullable().optional(),
//
//         avgRating: z.number().nullable().optional(),
//         reviewCount: z.number().int().nullable().optional(),
//
//         hiringHealthScore: z.number().min(0).max(100).nullable().optional(),
//         employerBrandScore: z.number().min(0).max(100).nullable().optional(),
//       })
//       .default({}),
//
//     jobInsights: z
//       .object({
//         topJobsByEngagement: z
//           .array(
//             z.object({
//               jobPostId: z.number().int(),
//               title: z.string().optional(),
//               views: z.number().int().nullable().optional(),
//               saves: z.number().int().nullable().optional(),
//               applies: z.number().int().nullable().optional(),
//               notes: z.array(z.string()).optional(),
//             }),
//           )
//           .optional(),
//         jobsNeedingAttention: z
//           .array(
//             z.object({
//               jobPostId: z.number().int(),
//               title: z.string().optional(),
//               reasons: z.array(z.string()),
//             }),
//           )
//           .optional(),
//       })
//       .default({}),
//
//     candidateInsights: z
//       .object({
//         typicalProfiles: z.array(z.string()).optional(),
//         skillsTrends: z.array(z.string()).optional(),
//         pipelineNotes: z.array(z.string()).optional(),
//       })
//       .optional(),
//
//     recommendations: z
//       .object({
//         quickWins: z.array(z.string()).optional().default([]),
//         strategicMoves: z.array(z.string()).optional().default([]),
//         risksToWatch: z.array(z.string()).optional().default([]),
//       })
//       .default({ quickWins: [], strategicMoves: [], risksToWatch: [] }),
//
//     // ✅ THÊM PHẦN NÀY
//     metadata: z
//       .object({
//         companyId: z.number().int().positive().optional(),
//         snapshotDate: z.string().optional(),
//         companyName: z.string().optional(),
//         logo: z.string().nullable().optional(),
//         banner: z.string().nullable().optional(),
//         email: z.string().nullable().optional(), // không cần .email() để đỡ kén output AI
//       })
//       .default({}),
//   })
//   .passthrough();
// ===================== AI: COMPANY DASHBOARD =====================

export const aiCompanyDashboardOutputSchema = z
  .object({
    companyId: z.number().int().positive(),
    snapshotDate: z.string(), // ISO

    overview: z
      .object({
        name: z.string().optional(),
        industry: z.string().nullable().optional(),
        typeCompany: z.string().nullable().optional(),
        sizeCompany: z.number().int().nullable().optional(),
        locations: z.array(z.string()).optional(),
        summaryCompany: z.string().nullable().optional(),
        descriptionCompany: z.string().nullable().optional(),
        foundedYear: z.number().int().nullable().optional(),
      })
      .default({}),

    metrics: z
      .object({
        totalJobPosts: z.number().int().optional(),
        openJobPosts: z.number().int().optional(),
        closedJobPosts: z.number().int().optional(),

        avgSalaryFrom: z.number().nullable().optional(),
        avgSalaryTo: z.number().nullable().optional(),
        currencyHint: z.string().nullable().optional(),

        totalViews: z.number().int().nullable().optional(),
        totalSaves: z.number().int().nullable().optional(),
        totalApplies: z.number().int().nullable().optional(),
        totalApplicants: z.number().int().nullable().optional(),

        avgRating: z.number().nullable().optional(),
        reviewCount: z.number().int().nullable().optional(),

        hiringHealthScore: z.number().min(0).max(100).nullable().optional(),
        employerBrandScore: z.number().min(0).max(100).nullable().optional(),
      })
      .default({}),

    // 🔧 FIX: làm mềm jobInsights – nếu AI trả string/null thì convert thành {}
    jobInsights: z.preprocess(
      (val) => {
        if (val == null) return {}; // undefined / null -> {}
        if (typeof val === 'string') {
          // nếu lỡ AI trả chuỗi mô tả, mình bỏ qua và dùng {}
          // (nếu sau này bạn muốn parse JSON từ string thì có thể thêm JSON.parse ở đây)
          return {};
        }
        return val; // object thì giữ nguyên
      },
      z
        .object({
          topJobsByEngagement: z
            .array(
              z.object({
                jobPostId: z.number().int(),
                title: z.string().optional(),
                views: z.number().int().nullable().optional(),
                saves: z.number().int().nullable().optional(),
                applies: z.number().int().nullable().optional(),
                notes: z.array(z.string()).optional(),
              }),
            )
            .optional(),
          jobsNeedingAttention: z
            .array(
              z.object({
                jobPostId: z.number().int(),
                title: z.string().optional(),
                reasons: z.array(z.string()),
              }),
            )
            .optional(),
        })
        .default({}),
    ),

    candidateInsights: z
      .object({
        typicalProfiles: z.array(z.string()).optional(),
        skillsTrends: z.array(z.string()).optional(),
        pipelineNotes: z.array(z.string()).optional(),
      })
      .optional(),

    recommendations: z
      .object({
        quickWins: z.array(z.string()).optional().default([]),
        strategicMoves: z.array(z.string()).optional().default([]),
        risksToWatch: z.array(z.string()).optional().default([]),
      })
      .default({ quickWins: [], strategicMoves: [], risksToWatch: [] }),

    metadata: z
      .object({
        companyId: z.number().int().positive().optional(),
        snapshotDate: z.string().optional(),
        companyName: z.string().optional(),
        logo: z.string().nullable().optional(),
        banner: z.string().nullable().optional(),
        email: z.string().nullable().optional(),
      })
      .default({}),
  })
  .passthrough();

// Các key section đang dùng trong TemplateStandard.tsx
const LeftSectionKey = z.enum([
  'contact',
  'education',
  'skills',
  'interests',
  'reference',
]);
const RightSectionKey = z.enum([
  'objective',
  'experiences',
  'awards',
  'projects',
  'certs',
  'activities',
]);

// Body FE gửi lên khi nhờ AI design
export const aiCvDesignBriefSchema = z
  .object({
    description: z
      .string()
      .min(20, 'Vui lòng mô tả rõ phong cách bạn muốn (tối thiểu 20 ký tự)'),
    styleHint: z
      .enum(['minimal', 'creative', 'corporate', 'developer'])
      .optional(), // gợi ý style
    language: z.enum(['vi', 'en']).default('vi').optional(),
  })
  .strict();

// Output AI trả về: toàn bộ token điều khiển TemplateStandard
export const aiCvDesignOutputSchema = z.object({
  themeColor: z
    .string()
    .regex(/^#?[0-9a-fA-F]{6}$/, 'themeColor phải là mã hex 6 ký tự'),
  fontFamily: z.enum([
    'Be Vietnam Pro',
    'Inter',
    'Roboto',
    'Open Sans',
    'Merriweather',
  ]),
  fontSizePx: z.number().int().min(12).max(20),
  lineHeight: z.number().min(1.2).max(1.9),
  bgId: z.union([z.literal(0), z.literal(1), z.literal(2)]),

  leftOrder: z.array(LeftSectionKey).min(1),
  rightOrder: z.array(RightSectionKey).min(1),

  // optional: label / mô tả template
  displayName: z.string().optional(),
  description: z.string().optional(),
});

const CvLevelSchema = z.enum(['Cơ bản', 'Trung bình', 'Tốt', 'Thành thạo']);

export const aiCvContentOutputSchema = z.object({
  fullName: z.string().optional(),
  title: z.string().optional(),
  objective: z.string().optional(),

  contact: z
    .object({
      phone: z.string().optional(),
      birthday: z.string().optional(),
      email: z.string().optional(),
      facebook: z.string().optional(),
      address: z.string().optional(),
      extra: z
        .array(
          z.object({
            label: z.string(),
            value: z.string(),
          }),
        )
        .optional(),
    })
    .optional(),

  educations: z
    .array(
      z.object({
        major: z.string(),
        start: z.string(),
        end: z.string(),
        school: z.string(),
        desc: z.string(),
      }),
    )
    .optional(),

  skills: z
    .array(
      z.object({
        name: z.string(),
        level: CvLevelSchema,
      }),
    )
    .optional(),

  interests: z.array(z.string()).optional(),
  references: z.array(z.object({ text: z.string() })).optional(),

  experiences: z
    .array(
      z.object({
        role: z.string(),
        start: z.string(),
        end: z.string(),
        company: z.string(),
        desc: z.string(),
      }),
    )
    .optional(),

  projects: z
    .array(
      z.object({
        role: z.string(),
        name: z.string(),
        start: z.string(),
        end: z.string(),
        desc: z.string(),
      }),
    )
    .optional(),

  awards: z.array(z.object({ time: z.string(), title: z.string() })).optional(),

  certs: z.array(z.object({ time: z.string(), name: z.string() })).optional(),

  activities: z
    .array(
      z.object({
        role: z.string(),
        org: z.string(),
        start: z.string(),
        end: z.string(),
        desc: z.string(),
      }),
    )
    .optional(),
});

// src/admin-dashboard/admin-dashboard.schema.ts
// Query cho endpoint GET /admin/dashboard
export const adminDashboardQuerySchema = z
  .object({
    year: z.coerce.number().int().min(2000).max(9999).optional(),
    withAi: z.coerce.boolean().optional().default(true),
  })
  .strict();

// Kiểu nhỏ để tiện tái dùng
const YearCountSchema = z.object({
  year: z.number().int(),
  count: z.number().int().nonnegative(),
});

const YearAmountSchema = z.object({
  year: z.number().int(),
  amount: z.number().nonnegative(),
});

const PlanDistributionSchema = z.object({
  planCode: z.string(),
  activeCount: z.number().int().nonnegative(),
  totalCount: z.number().int().nonnegative(),
});

// Toàn bộ thống kê thô cho FE
export const adminDashboardStatsSchema = z
  .object({
    range: z.object({
      year: z.number().int(),
      from: z.string().datetime(),
      to: z.string().datetime(),
    }),

    companies: z.object({
      total: z.number().int().nonnegative(),
      thisYear: z.number().int().nonnegative(),
      byYear: z.array(YearCountSchema),
      everSubscribed: z.number().int().nonnegative(),
      withActiveSubscription: z.number().int().nonnegative(),
    }),

    users: z.object({
      total: z.number().int().nonnegative(),
      thisYear: z.number().int().nonnegative(),
      byYear: z.array(YearCountSchema),
      activeLast30d: z.number().int().nonnegative().optional(),
    }),

    subscriptions: z.object({
      active: z.number().int().nonnegative(),
      expired: z.number().int().nonnegative(),
      byYear: z.array(YearCountSchema),
      byPlan: z.array(PlanDistributionSchema),
    }),

    revenue: z.object({
      currency: z.string().default('VND'),
      thisYear: z.number().nonnegative(),
      byYear: z.array(YearAmountSchema),
      arpuThisYear: z.number().nonnegative().optional(), // average revenue per company this year
    }),
  })
  .strict();

// Output AI cho admin dashboard (qua OpenRouter)
export const aiAdminDashboardOutputSchema = z
  .object({
    // 3–6 bullet tóm tắt chính
    highlights: z.array(z.string().min(1)).min(3),

    // tăng trưởng, so sánh qua các năm
    growthInsights: z.array(z.string().min(1)).optional().default([]),

    // cảnh báo / rủi ro
    risks: z.array(z.string().min(1)).optional().default([]),

    // gợi ý hành động (actionable)
    recommendations: z.array(z.string().min(1)).optional().default([]),

    // vài tag để FE hiển thị badge
    tags: z
      .array(
        z.enum([
          'growth',
          'churn_risk',
          'high_churn',
          'stable',
          'early_stage',
          'mature',
          'revenue_up',
          'revenue_down',
        ]),
      )
      .optional()
      .default([]),
  })
  .strict();

//Vector-Search
export const VectorSearchBodySchema = z.object({
  query: z.string().min(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  excludeJobPostIds: z.array(z.coerce.number().int()).optional(),
  onlyActive: z.coerce.boolean().default(true),
});

// Alert
export const PatchJobAlertsSchema = z
  .object({
    enabled: z.boolean(),
  })
  .strict();

/** =========================
 * AI Q&A for Company Dashboard
 * ========================= */

export const aiCompanyDashboardAskInputSchema = z
  .object({
    question: z.string().trim().min(1).max(2000),
    context: z
      .object({
        metricKey: z.string().trim().min(1).max(128).optional(),
        jobPostId: z.number().int().positive().optional(),
      })
      .optional(),
  })
  .strict();

const aiCompanyDashboardEvidenceSchema = z
  .object({
    metricKey: z.string().trim().min(1).max(128).optional(),
    value: z.union([z.string(), z.number(), z.null()]).optional(),
    source: z.string().trim().min(1).max(128).optional(),
    relatedJobPostIds: z.array(z.number().int().positive()).optional(),
  })
  .passthrough();

export const aiCompanyDashboardAskOutputSchema = z.discriminatedUnion(
  'status',
  [
    z
      .object({
        status: z.literal('needs_clarification'),
        followUpQuestions: z.array(z.string().trim().min(1)).min(1).max(5),

        answer: z.string().nullable().optional(),
        evidence: z
          .array(aiCompanyDashboardEvidenceSchema)
          .nullable()
          .optional(),
        assumptions: z.array(z.string()).optional(),
        nextActions: z.array(z.string()).optional(),
      })
      .passthrough(),

    z
      .object({
        status: z.literal('answered'),
        answer: z.string().trim().min(1),
        evidence: z.array(aiCompanyDashboardEvidenceSchema).default([]),
        assumptions: z.array(z.string()).optional(),
        nextActions: z.array(z.string()).optional(),
        followUpQuestions: z.array(z.string()).optional(),
      })
      .passthrough(),
  ],
);

// ===================== AI: COMPANY JOB INDEX =====================

export const aiCompanyJobIndexRequestSchema = z
  .object({
    rebuild: z.boolean().optional(),
    limit: z.number().int().positive().max(5000).optional(),
  })
  .strict();

export const aiCompanyJobIndexResponseSchema = z
  .object({
    companyId: z.number().int().positive(),
    totalJobPosts: z.number().int().nonnegative(),
    indexed: z.number().int().nonnegative(),
    skipped: z.number().int().nonnegative(),
    updatedAt: z.string(),
  })
  .passthrough();

export const RecommendCandidatesNoAiBodySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),

    // nếu false: exclude user đã có stage trong jobPost (đang/đã apply)
    includeApplied: z.coerce.boolean().optional().default(false),

    // filter theo latest stage (nếu muốn)
    stages: z.array(StageEnum).optional(),

    // ngưỡng tối thiểu skill coverage (0..1)
    minSkillCoverage: z.coerce.number().min(0).max(1).optional(),

    // loại trừ thủ công
    excludeUserIds: z
      .array(z.coerce.number().int().positive())
      .optional()
      .default([]),

    // bắt buộc có ResumeParsing
    requireResumeParsing: z.coerce.boolean().optional().default(true),
  })
  .strict();
