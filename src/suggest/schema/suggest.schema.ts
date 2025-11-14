import { z } from 'zod';
import { SuggestQuerySchema } from '../../shared/zod';
export type SuggestQuery = z.infer<typeof SuggestQuerySchema>;
