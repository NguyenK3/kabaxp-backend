import { z } from 'zod';
import { createPlanSchema, updatePlanSchema } from '../../shared/zod';

export type TCreatePlan = z.infer<typeof createPlanSchema>;
export type TUpdatePlan = z.infer<typeof updatePlanSchema>;
