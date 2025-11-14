// import { z } from 'zod';
// import {
//   JobDetailParamsSchema,
//   JobDetailQuerySchema,
//   JobFilterSchema,
//   SearchJobsSchema,
// } from '../../shared/zod';
//
// export type SearchJobsSchemaType = z.infer<typeof SearchJobsSchema>;
// export type JobFilterInput = z.infer<typeof JobFilterSchema>;
//
// // 1) Chuẩn hoá pageSize -> limit và thêm page/limit
// const SearchBase = SearchJobsSchema.omit({
//   pageSize: true,
//   sortBy: true,
//   sortOrder: true,
// }).safeExtend({
//   page: z.coerce.number().int().min(1).default(1),
//   limit: z.coerce.number().int().min(1).default(20),
// });
//
// // 2) Mở rộng sort: bỏ sort cũ rồi thêm lại với union các lựa chọn mới
// const JobFilterWithNewSort = JobFilterSchema.omit({ sort: true }).safeExtend({
//   sort: z
//     .union([
//       JobFilterSchema.shape.sort, // enum cũ: 'newest' | 'salary_desc' | 'salary_asc' (giả định)
//       z.enum([
//         'postedDate_asc',
//         'postedDate_desc',
//         'validUntil_asc',
//         'validUntil_desc',
//       ]),
//     ])
//     .default('newest'),
// });
//
// // 3) Kết hợp hai phần có refine bằng .and() (tránh .merge())
// export const SearchFilterJobsSchema = SearchBase.and(JobFilterWithNewSort);
//
// // Kiểu TypeScript dùng cho service/controller
// export type SearchFilterJobsInput = z.infer<typeof SearchFilterJobsSchema>;
//
// export type JobDetailParams = z.infer<typeof JobDetailParamsSchema>;
// export type JobDetailQuery = z.infer<typeof JobDetailQuerySchema>;

import { z } from 'zod';
import {
  CreateFullJobSchema,
  CreateJobSchema,
  JobDetailParamsSchema,
  JobDetailQuerySchema,
  JobFilterSchema,
  SearchJobsSchema,
  UpdateFullJobSchema,
} from '../../shared/zod';

export type SearchJobsSchemaType = z.infer<typeof SearchJobsSchema>;
export type JobFilterInput = z.infer<typeof JobFilterSchema>;

// 1) Chuẩn hoá pageSize -> limit và thêm page/limit
const SearchBase = SearchJobsSchema.omit({
  pageSize: true,
  sortBy: true,
  sortOrder: true,
}).safeExtend({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).default(20),
});

// 2) Mở rộng sort: bỏ sort cũ rồi thêm lại với union các lựa chọn mới
const JobFilterWithNewSort = JobFilterSchema.omit({ sort: true }).safeExtend({
  sort: z
    .union([
      JobFilterSchema.shape.sort, // enum cũ: 'newest' | 'salary_desc' | 'salary_asc' (giả định)
      z.enum([
        'postedDate_asc',
        'postedDate_desc',
        'validUntil_asc',
        'validUntil_desc',
      ]),
    ])
    .default('newest'),
});

// 3) Kết hợp hai phần có refine bằng .and() (tránh .merge())
export const SearchFilterJobsSchema = SearchBase.and(JobFilterWithNewSort);

// Kiểu TypeScript dùng cho service/controller
export type SearchFilterJobsInput = z.infer<typeof SearchFilterJobsSchema>;

export type JobDetailParams = z.infer<typeof JobDetailParamsSchema>;
export type JobDetailQuery = z.infer<typeof JobDetailQuerySchema>;
export type CreateFullJobInput = z.infer<typeof CreateFullJobSchema>;
export type UpdateFullJobInput = z.infer<typeof UpdateFullJobSchema>;
