import { z } from 'zod';
import {
  ApplicationSummaryExpandedSchema,
  ApplyBodySchema,
  MyAppsQuerySchema,
  StatusParamsSchema,
  UpdateStageDto,
  WithdrawParamsSchema,
} from '../../shared/zod';

export const StageEnum = z.enum([
  'applied', // đã nộp đơn
  'application_review', // lọc hồ sơ
  'screening', // phỏng vấn sơ bộ (HR)
  'assessment', // bài test / take-home
  'interview_tech', // phỏng vấn kỹ thuật
  'interview_manager', // phỏng vấn quản lý
  'offer_extended', // gửi offer
  'offer_accepted', // nhận offer
  'rejected', // loại
  'withdrawn', // ứng viên rút đơn
]);

export type ApplyBody = z.infer<typeof ApplyBodySchema>;
export type WithdrawParams = z.infer<typeof WithdrawParamsSchema>;
export type StatusParams = z.infer<typeof StatusParamsSchema>;
export type MyAppsQuery = z.infer<typeof MyAppsQuerySchema>;
export type ApplicationSummary = z.infer<
  typeof ApplicationSummaryExpandedSchema
>;
export type Stage = z.infer<typeof StageEnum>;
export type UpdateStageDto = z.infer<typeof UpdateStageDto>;
