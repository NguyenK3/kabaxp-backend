import { z } from 'zod';
export const PaginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  sortBy: z.enum(['name', 'createdAt', 'foundedYear']).default('name'),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
});
export type TPaginationQuery = z.infer<typeof PaginationQuery>;
