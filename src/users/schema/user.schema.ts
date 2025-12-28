import { z } from 'zod';
import {
  adminDashboardQuerySchema,
  adminDashboardStatsSchema,
  aiAdminDashboardOutputSchema,
  PatchJobAlertsSchema,
} from '../../shared/zod';

export type AiAdminDashboardOutput = z.infer<
  typeof aiAdminDashboardOutputSchema
>;
export type TAdminDashboardQuery = z.infer<typeof adminDashboardQuerySchema>;
export type AdminDashboardStats = z.infer<typeof adminDashboardStatsSchema>;
export type PatchJobAlertsInput = z.infer<typeof PatchJobAlertsSchema>;
