import { z } from 'zod';
import { PartnershipType, Prisma, ReviewStatus } from '@prisma/client';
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
    companyId: IdSchema, // REQUIRED
    recruiterId: IdSchema, // REQUIRED
    hiringManagerId: IdSchema, // REQUIRED
    status: z.string().optional(), // String? (không enum trong DB)
    postedDate: z.coerce.date().optional(),
    validUntil: z.coerce.date().optional(),
  })
  .strict();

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
  companyId: z.number().int().positive().optional(),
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
  reviewerId: z.number().int().positive(),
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
    createdById: z.coerce.number().int().positive(),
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
