import { z } from 'zod';
import { SearchFilterJobsSchema } from '../schemas/job.schema';

// Kiểu TypeScript dùng cho service/controller
export type SearchFilterJobsInput = z.infer<typeof SearchFilterJobsSchema>;
