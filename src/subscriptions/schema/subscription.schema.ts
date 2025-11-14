import { z } from 'zod';
import { checkoutBodySchema, renewBodySchema } from '../../shared/zod';

export type TCheckoutBody = z.infer<typeof checkoutBodySchema>;
export type TRenewBody = z.infer<typeof renewBodySchema>;
