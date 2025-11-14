import { z } from 'zod/index';
import { SearchJobsSchema } from '../schemas/job.schema';

export type SearchJobsDto = z.infer<typeof SearchJobsSchema>;
