import { z } from 'zod';
import {
  adminDashboardQuerySchema,
  adminDashboardStatsSchema,
  aiAdminDashboardOutputSchema,
} from '../../shared/zod';

export type AiAdminDashboardOutput = z.infer<
  typeof aiAdminDashboardOutputSchema
>;
export type TAdminDashboardQuery = z.infer<typeof adminDashboardQuerySchema>;
export type AdminDashboardStats = z.infer<typeof adminDashboardStatsSchema>;
