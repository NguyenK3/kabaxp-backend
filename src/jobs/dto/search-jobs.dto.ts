import { z } from 'zod';
import { SearchJobsSchema } from '../../shared/zod';

export type SearchJobsDto = z.infer<typeof SearchJobsSchema>;
