import {
  aiJobRecommendationOutputSchema,
  aiMarketDailyOutputSchema,
  aiTopCompaniesOutputSchema,
  bestJobsQuerySchema,
  marketDailySnapshotSchema,
} from '../../shared/zod';
import { z } from 'zod';

export type AiJobRecommendationOutput = z.infer<
  typeof aiJobRecommendationOutputSchema
>;

export type BestJobsQuery = z.infer<typeof bestJobsQuerySchema>;
type AiTopCompaniesOutput = z.infer<typeof aiTopCompaniesOutputSchema>;
export type MarketDailySnapshot = z.infer<typeof marketDailySnapshotSchema>;
export type AiMarketDailyOutput = z.infer<typeof aiMarketDailyOutputSchema>;
