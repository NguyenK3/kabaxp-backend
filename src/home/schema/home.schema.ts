import { z } from 'zod';
import {
  HomeCategoriesSchema,
  HomeStatsSchema,
  HomeTagsSchema,
} from '../../shared/zod';

export type HomeCategoriesRes = z.infer<typeof HomeCategoriesSchema>;
export type HomeStatsRes = z.infer<typeof HomeStatsSchema>;
export type HomeTagsRes = z.infer<typeof HomeTagsSchema>;
