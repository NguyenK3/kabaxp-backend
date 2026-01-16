import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UsePipes,
  UseGuards,
} from '@nestjs/common';
import { CompanyService } from './company.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  addEmployeeSchema,
  aiCompanyDashboardAskInputSchema,
  aiCompanyJobIndexRequestSchema,
  companyIdParamSchema,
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
  updateReviewSchema,
} from '../shared/zod';
import * as companySchema from './schema/company.schema';
import { ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';
import { ZodBody, ZodParam, ZodQuery } from '../common/zod-scoped.pipe';
import { JwtAccessGuard } from '../auth/guards/jwt.guard';
import * as authUserDecorator from '../auth/auth-user.decorator';
import { Prisma } from '../../generated/prisma/client';
import { z } from 'zod';
import {
  AiCompanyDashboardAskOutput,
  AiCompanyJobIndexRequest,
  AiCompanyJobIndexResponse,
} from './schema/company.schema';

@Controller('companies')
export class CompanyController {
  constructor(private readonly companyService: CompanyService) {}

  // // GET /companies
  // @Get()
  // async list(@Query() queryRaw: unknown) {
  //   const query = CompaniesQuerySchema.parse(queryRaw); // Zod thuần
  //   return this.companyService.list(query);
  // }
  //
  // @Get('suggest')
  // async suggest(@Query() queryRaw: Record<string, unknown>) {
  //   const normalized = {
  //     ...queryRaw,
  //     limit:
  //       queryRaw?.limit === '' || queryRaw?.limit == null
  //         ? undefined
  //         : queryRaw.limit,
  //   };
  //   const { q, limit } = CompanySuggestQuerySchema.parse(normalized);
  //   return this.companyService.suggest({ q, limit });
  // }
  //
  // // GET /companies/:id
  // @Get(':id')
  // async getById(@Param('id') idRaw: unknown) {
  //   const id = Id.parse(idRaw);
  //   return this.companyService.getById(id);
  // }
  //
  // // POST /companies
  // @Post()
  // async create(@Body() bodyRaw: unknown) {
  //   const dto = CompanyCreateSchema.parse(bodyRaw);
  //   return this.companyService.create(dto);
  // }
  //
  // // PATCH /companies/:id
  // @Patch(':id')
  // async update(@Param('id') idRaw: unknown, @Body() bodyRaw: unknown) {
  //   const id = Id.parse(idRaw);
  //   const dto = CompanyUpdateSchema.parse(bodyRaw);
  //   return this.companyService.update(id, dto);
  // }
  //
  // // DELETE /companies/:id (soft delete)
  // @Delete(':id')
  // @HttpCode(204)
  // async softDelete(@Param('id') idRaw: unknown) {
  //   const id = Id.parse(idRaw);
  //   await this.companyService.softDelete(id);
  //   return;
  // }
  //
  // // POST /companies/:id/restore
  // @Post(':id/restore')
  // async restore(@Param('id') idRaw: unknown) {
  //   const id = Id.parse(idRaw);
  //   return this.companyService.restore(id);
  // }

  // ---- Company CRUD ----
  @Post()
  @UseGuards(JwtAccessGuard)
  @ApiBody({ type: 'application/json' })
  @ApiQuery({ name: 'include', required: false })
  @UsePipes(
    ZodBody(createCompanySchema), // ✅ chỉ áp vào body
    ZodQuery(includeQuerySchema), // ✅ chỉ áp vào query
  )
  create(
    @Body() body: companySchema.TCompanyCreate,
    @authUserDecorator.AuthUser() user: authUserDecorator.AuthUserPayload,
    @Query(new ZodValidationPipe(includeQuerySchema))
    query: companySchema.TIncludeQuery,
  ) {
    const data: Prisma.CompanyCreateInput = {
      ...body,
      EmployeeCompany: {
        create: [
          {
            // nối người tạo; khi tạo từ phía Company, companyId được Prisma set tự động
            user: { connect: { id: user.id } },
            roleInCompany: 'Manager', // tuỳ policy, có thể 'MANAGER'
          },
        ],
      },
    };
    return this.companyService.create(data, query.include); // <- nếu muốn sạch hơn, export IncludeFlags và cast đúng kiểu
  }

  @Get()
  @UsePipes(new ZodValidationPipe(listCompaniesQuerySchema))
  list(@Query() q: companySchema.TCompaniesQuery) {
    return this.companyService.list(q);
  }

  @Patch(':id')
  @ApiParam({ name: 'id', type: Number })
  @ApiBody({ type: 'application/json' })
  @UsePipes(
    ZodParam(companyIdParamSchema), // validate param
    ZodBody(updateCompanySchema), // validate body
    ZodQuery(includeQuerySchema), // validate query
  )
  update(
    @Param(new ZodValidationPipe(companyIdParamSchema))
    params: companySchema.TCompanyIdParam,
    @Body(new ZodValidationPipe(updateCompanySchema))
    body: companySchema.TCompanyUpdate,
    @Query(new ZodValidationPipe(includeQuerySchema))
    query: companySchema.TIncludeQuery,
  ) {
    return this.companyService.update(params.id, body, query.include);
  }

  @Delete(':id')
  @ApiParam({ name: 'id', type: Number })
  remove(
    @Param(new ZodValidationPipe(companyIdParamSchema))
    params: companySchema.TCompanyIdParam,
  ) {
    return this.companyService.softDelete(params.id);
  }

  @Get(':id')
  @ApiParam({ name: 'id', type: Number })
  getOne(
    @Param(new ZodValidationPipe(companyIdParamSchema))
    params: companySchema.TCompanyIdParam,
    @Query(new ZodValidationPipe(includeQuerySchema))
    query: companySchema.TIncludeQuery,
  ) {
    return this.companyService.getById(params.id, query.include);
  }

  @Patch(':id/restore')
  @ApiParam({ name: 'id', type: Number })
  restore(
    @Param(new ZodValidationPipe(companyIdParamSchema))
    params: companySchema.TCompanyIdParam,
  ) {
    return this.companyService.restore(params.id);
  }

  // ---- Reviews ----
  @Get(':id/reviews')
  @ApiParam({ name: 'id', type: Number })
  getReviews(
    @Param(new ZodValidationPipe(companyIdParamSchema))
    params: companySchema.TCompanyIdParam,
  ) {
    return this.companyService.listReviews(params.id);
  }

  @Post(':id/reviews')
  @UseGuards(JwtAccessGuard)
  @ApiParam({ name: 'id', type: Number })
  @ApiBody({ type: 'application/json' })
  @UsePipes(ZodParam(companyIdParamSchema), ZodBody(createReviewSchema))
  addReview(
    @Param(new ZodValidationPipe(companyIdParamSchema))
    params: companySchema.TCompanyIdParam,
    @Body(new ZodValidationPipe(createReviewSchema))
    body: companySchema.TCreateReview,
    @authUserDecorator.AuthUser() user: authUserDecorator.AuthUserPayload,
  ) {
    // reviewerId luôn lấy từ current user, không trust client
    return this.companyService.createReview(params.id, {
      ...body,
      reviewerId: user.id,
    });
  }

  @Patch(':id/reviews/:reviewId')
  @ApiParam({ name: 'id', type: Number })
  @ApiParam({ name: 'reviewId', type: Number })
  @ApiBody({ type: 'application/json' })
  @UsePipes(
    ZodParam(companyIdParamSchema.merge(reviewIdParamSchema)),
    ZodBody(updateReviewSchema),
  )
  updateReview(
    @Param(
      new ZodValidationPipe(companyIdParamSchema.merge(reviewIdParamSchema)),
    )
    params: companySchema.TCompanyIdParam & companySchema.TReviewIdParam,
    @Body(new ZodValidationPipe(updateReviewSchema))
    body: Partial<companySchema.TCreateReview>,
  ) {
    return this.companyService.updateReview(params.id, params.reviewId, body);
  }

  @Delete(':id/reviews/:reviewId')
  removeReview(
    @Param(
      new ZodValidationPipe(companyIdParamSchema.merge(reviewIdParamSchema)),
    )
    params: companySchema.TCompanyIdParam & companySchema.TReviewIdParam,
  ) {
    return this.companyService.softDeleteReview(params.id, params.reviewId);
  }

  // ---- Employees ----
  @Get(':id/employees')
  getEmployees(
    @Param(new ZodValidationPipe(companyIdParamSchema))
    params: companySchema.TCompanyIdParam,
  ) {
    return this.companyService.listEmployees(params.id);
  }

  @Post(':id/employees')
  @UsePipes(ZodParam(companyIdParamSchema))
  addEmployee(
    @Param(new ZodValidationPipe(companyIdParamSchema))
    params: companySchema.TCompanyIdParam,
    @Body(new ZodValidationPipe(addEmployeeSchema))
    body: companySchema.TAddEmployee,
  ) {
    return this.companyService.addEmployee(params.id, body);
  }

  @Delete(':id/employees/:userId')
  removeEmployee(
    @Param(
      new ZodValidationPipe(companyIdParamSchema.merge(employeeParamSchema)),
    )
    params: companySchema.TCompanyIdParam & companySchema.TEmployeeParam,
  ) {
    return this.companyService.removeEmployee(params.id, params.userId);
  }

  // ---- Partners ----
  @Get(':id/partners')
  @ApiParam({ name: 'id', type: Number })
  getPartners(
    @Param(new ZodValidationPipe(companyIdParamSchema))
    params: companySchema.TCompanyIdParam,
  ) {
    return this.companyService.listPartners(params.id);
  }

  @Post(':id/partners')
  @ApiParam({ name: 'id', type: Number })
  @ApiBody({ type: 'application/json' })
  @UsePipes(ZodParam(companyIdParamSchema))
  upsertPartner(
    @Param(new ZodValidationPipe(companyIdParamSchema))
    params: companySchema.TCompanyIdParam,
    @Body(new ZodValidationPipe(createCompanyPartnerSchema))
    body: companySchema.TCreatePartner,
  ) {
    return this.companyService.upsertPartner(params.id, body);
  }

  @Patch(':id/partners/:partnerId')
  @ApiParam({ name: 'id', type: Number })
  @ApiParam({ name: 'partnerId', type: Number })
  @ApiBody({ type: 'application/json' })
  @UsePipes(ZodParam(companyIdParamSchema.merge(partnerParamSchema)))
  patchPartner(
    @Param(
      new ZodValidationPipe(companyIdParamSchema.merge(partnerParamSchema)),
    )
    params: companySchema.TCompanyIdParam & companySchema.TPartnerParam,
    @Body(new ZodValidationPipe(updateCompanyPartnerSchema))
    body: Partial<companySchema.TUpsertPartner>,
  ) {
    return this.companyService.upsertPartner(params.id, {
      partnerId: params.partnerId,
      ...body,
    });
  }

  @Delete(':id/partners/:partnerId')
  removePartner(
    @Param(
      new ZodValidationPipe(companyIdParamSchema.merge(partnerParamSchema)),
    )
    params: companySchema.TCompanyIdParam & companySchema.TPartnerParam,
  ) {
    return this.companyService.removePartner(params.id, params.partnerId);
  }

  // ---- Job posts ----
  @Get(':id/job-posts')
  getJobPosts(
    @Param(new ZodValidationPipe(companyIdParamSchema))
    params: companySchema.TCompanyIdParam,
  ) {
    return this.companyService.listJobPosts(params.id);
  }

  @Get(':id/ai-dashboard')
  @UseGuards(JwtAccessGuard)
  async getAiDashboard(
    @Param(new ZodValidationPipe(companyIdParamSchema))
    params: companySchema.TCompanyIdParam,
    @authUserDecorator.AuthUser() user: authUserDecorator.AuthUserPayload,
  ): Promise<companySchema.AiCompanyDashboardOutput> {
    // params.id lúc này là number đã được Zod convert & validate
    return this.companyService.getAiDashboardForCompany(params.id);
  }

  /**
   * AI Q&A: trả lời câu hỏi theo ngữ cảnh dashboard.
   * - Nếu câu hỏi mơ hồ, AI trả `status=needs_clarification` + followUpQuestions.
   */
  // ---- AI Dashboard Q&A ----
  @Post(':id/ai-dashboard/ask')
  @UseGuards(JwtAccessGuard)
  @UsePipes(
    ZodParam(companyIdParamSchema),
    ZodBody(aiCompanyDashboardAskInputSchema),
  )
  async askAiDashboard(
    @Param(new ZodValidationPipe(companyIdParamSchema))
    params: companySchema.TCompanyIdParam,
    @Body(new ZodValidationPipe(aiCompanyDashboardAskInputSchema))
    body: companySchema.AiCompanyDashboardAskInput,
  ): Promise<AiCompanyDashboardAskOutput> {
    return this.companyService.askAiDashboardQuestion(params.id, body);
  }

  // ---- AI Job Index (RAG) ----
  @Post(':id/ai-index/jobs')
  @UseGuards(JwtAccessGuard)
  @UsePipes(
    ZodParam(companyIdParamSchema),
    ZodBody(aiCompanyJobIndexRequestSchema),
  )
  async indexCompanyJobs(
    @Param(new ZodValidationPipe(companyIdParamSchema))
    params: companySchema.TCompanyIdParam,
    @Body(new ZodValidationPipe(aiCompanyJobIndexRequestSchema))
    body: companySchema.AiCompanyJobIndexRequest,
  ): Promise<AiCompanyJobIndexResponse> {
    return this.companyService.indexCompanyJobsForAi(params.id, body);
  }
}
