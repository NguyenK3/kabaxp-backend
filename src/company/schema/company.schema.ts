// import {
//   CompaniesQuerySchema,
//   CompanyCreateSchema,
//   CompanySuggestQuerySchema,
//   CompanyUpdateSchema,
// } from '../../shared/zod';
import { z } from 'zod';
//
// export type TCompanyCreate = z.infer<typeof CompanyCreateSchema>;
// export type TCompanyUpdate = z.infer<typeof CompanyUpdateSchema>;
// export type TCompaniesQuery = z.infer<typeof CompaniesQuerySchema>;
// export const SuggestQuerySchema = CompanySuggestQuerySchema;

import {
  addEmployeeSchema,
  aiCompanyDashboardOutputSchema,
  createCompanyPartnerSchema,
  createCompanySchema,
  createReviewSchema,
  employeeParamSchema,
  includeQuerySchema,
  listCompaniesQuerySchema,
  partnerParamSchema,
  reviewIdParamSchema,
  updateCompanyPartnerSchema,
  updateCompanySchema,
} from '../../shared/zod';

export type TCompanyCreate = z.infer<typeof createCompanySchema>;
export type TCompanyUpdate = z.infer<typeof updateCompanySchema>;
export type TCompaniesQuery = z.infer<typeof listCompaniesQuerySchema>;
export type TIncludeQuery = z.infer<typeof includeQuerySchema>;

export type TCreateReview = z.infer<typeof createReviewSchema>;
export type TReviewIdParam = z.infer<typeof reviewIdParamSchema>;

export type TAddEmployee = z.infer<typeof addEmployeeSchema>;
export type TEmployeeParam = z.infer<typeof employeeParamSchema>;

export type TPartnerParam = z.infer<typeof partnerParamSchema>;
export type TCreatePartner = z.infer<typeof createCompanyPartnerSchema>;
export type TUpsertPartner = z.infer<typeof updateCompanyPartnerSchema>;

export type TCompanyIdParam = { id: number }; // từ companyIdParamSchema
export type AiCompanyDashboardOutput = z.infer<
  typeof aiCompanyDashboardOutputSchema
>;
