// import {
//   Controller,
//   Get,
//   Post,
//   Body,
//   Patch,
//   Param,
//   Delete,
//   Query,
//   ParseIntPipe,
//   NotFoundException,
//   UsePipes,
//   ValidationPipe,
// } from '@nestjs/common';
// import { JobsService } from './jobs.service';
// import { CreateJobDto } from './dto/create-job.dto';
// import { UpdateJobDto } from './dto/update-job.dto';
// import { ZodValidationPipe } from '../common/zod-validation.pipe';
// import * as jobSchema from './schema/job.schema';
// import * as searchFilterJobsDto from './dto/search-filter-jobs.dto';
// import { JobDetailParamsSchema, JobDetailQuerySchema } from '../shared/zod';
//
// @Controller('jobs')
// export class JobsController {
//   constructor(private readonly jobsService: JobsService) {}
//
//   @Post()
//   create(@Body() createJobDto: CreateJobDto) {
//     return this.jobsService.create(createJobDto);
//   }
//
//   // @Get()
//   // findAll() {
//   //   return this.jobsService.findAll();
//   // }
//
//   // @Get(':id')
//   // findOne(@Param('id') id: string) {
//   //   return this.jobsService.findOne(+id);
//   // }
//
//   @Patch(':id')
//   update(@Param('id') id: string, @Body() updateJobDto: UpdateJobDto) {
//     return this.jobsService.update(+id, updateJobDto);
//   }
//
//   @Delete(':id')
//   remove(@Param('id') id: string) {
//     return this.jobsService.remove(+id);
//   }
//
//   @Get('search')
//   @UsePipes(new ZodValidationPipe(jobSchema.SearchFilterJobsSchema))
//   async searchAndFilter(
//     @Query() query: searchFilterJobsDto.SearchFilterJobsInput, // đã được validate & parse bởi ZodValidationPipe
//   ) {
//     return this.jobsService.searchAndFilter(query);
//   }
//
//   @Get(':id/detail')
//   async getJobDetail(
//     @Param(new ZodValidationPipe(JobDetailParamsSchema))
//     params: jobSchema.JobDetailParams,
//     @Query(new ZodValidationPipe(JobDetailQuerySchema))
//     query: jobSchema.JobDetailQuery,
//   ) {
//     // ❌ KHÔNG viết kiểu: const { params: { id } } = params;
//     // ✅ Viết rõ ràng:
//     return this.jobsService.getDetail(params.id, query);
//   }
// }

import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  ParseIntPipe,
  NotFoundException,
  UsePipes,
  ValidationPipe,
  UseGuards,
} from '@nestjs/common';
import { JobsService } from './jobs.service';
import { CreateJobDto } from './dto/create-job.dto';
import { UpdateJobDto } from './dto/update-job.dto';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import * as searchFilterJobsDto from './dto/search-filter-jobs.dto';
import * as jobSchema from './schemas/job.schema';
import {
  CreateFullJobSchema,
  JobDetailParamsSchema,
  JobDetailQuerySchema,
  RecommendCandidatesNoAiBodySchema,
  UpdateFullJobSchema,
} from '../shared/zod';
import { JwtAccessGuard } from '../auth/guards/jwt.guard';
import { CurrentUserId } from '../common/current-user.decorator';
import { CurrentUser } from '../common/decorators/current-user';
import { OptionalJwtAccessGuard } from '../auth/guards/optional-jwt.guard';
import { ZodQuery } from '../common/zod-scoped.pipe';
import { RecommendNoAiBody } from './schemas/job.schema';
import { CandidateRecommendationNoAIService } from './candidate-recommendation-noai.service';

@Controller('jobs')
export class JobsController {
  constructor(
    private readonly jobsService: JobsService,
    private readonly candidateRecNoAI: CandidateRecommendationNoAIService,
  ) {}

  @Post()
  async create(
    @Body(new ZodValidationPipe(CreateFullJobSchema))
    body: jobSchema.CreateFullJobInput,
  ) {
    return await this.jobsService.create(body);
  }

  @Patch(':id')
  async update(
    @Param(new ZodValidationPipe(JobDetailParamsSchema))
    params: jobSchema.JobDetailParams,
    @Body(new ZodValidationPipe(UpdateFullJobSchema))
    body: jobSchema.UpdateFullJobInput, // nếu bạn export type này ở job.schema.ts
  ) {
    return this.jobsService.update(params.id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.jobsService.remove(+id);
  }

  @Get('search')
  @UsePipes(ZodQuery(jobSchema.SearchFilterJobsSchema))
  @UseGuards(OptionalJwtAccessGuard)
  async searchAndFilter(
    @Query() query: searchFilterJobsDto.SearchFilterJobsInput, // đã được validate & parse bởi ZodValidationPipe
    @CurrentUser() user: { id: number } | null,
  ) {
    return this.jobsService.searchAndFilter(query, user?.id ?? null);
  }

  @Get('industries')
  async listIndustries() {
    const industries = await this.jobsService.listIndustries();
    return { industries };
  }

  @Get(':id/detail')
  async getJobDetail(
    @Param(new ZodValidationPipe(JobDetailParamsSchema))
    params: jobSchema.JobDetailParams,
    @Query(new ZodValidationPipe(JobDetailQuerySchema))
    query: jobSchema.JobDetailQuery,
  ) {
    // ❌ KHÔNG viết kiểu: const { params: { id } } = params;
    // ✅ Viết rõ ràng:
    return this.jobsService.getDetail(params.id, query);
  }

  // 1) Record view (userId optional => nếu chưa login vẫn track được)
  @Post(':id/view')
  @UseGuards(JwtAccessGuard) // nếu bạn muốn allow guest thì bỏ guard và userId thành optional
  viewJob(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUserId() userId: number,
  ) {
    return this.jobsService.recordView(id, userId);
  }

  // 2) Save job
  @Post(':id/save')
  @UseGuards(JwtAccessGuard)
  saveJob(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUserId() userId: number,
  ) {
    return this.jobsService.saveJob(id, userId);
  }

  // 4) Check save status
  @Get(':id/save-status')
  @UseGuards(JwtAccessGuard)
  getSaveStatus(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUserId() userId: number,
  ) {
    // id ở đây cũng là jobPostId (giống với /:id/save và /:id/save (DELETE))
    return this.jobsService.isJobSaved(id, userId);
  }

  // 3) Unsave job
  @Delete(':id/save')
  @UseGuards(JwtAccessGuard)
  unsaveJob(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUserId() userId: number,
  ) {
    return this.jobsService.unsaveJob(id, userId);
  }

  @Get(':id/stats')
  async getJobStats(@Param('id', ParseIntPipe) id: number) {
    // Ở đây id chính là jobPostId bạn muốn thống kê
    return this.jobsService.getJobStats(id);
  }

  // jobs.controller.ts

  @Get('saved')
  @UseGuards(JwtAccessGuard)
  getSavedJobs(@CurrentUserId() userId: number) {
    return this.jobsService.listSavedJobs(userId);
  }

  @Post(':id/recommend-candidates/no-ai')
  @UseGuards(JwtAccessGuard)
  recommendCandidatesNoAI(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: unknown,
  ) {
    const filters: RecommendNoAiBody =
      RecommendCandidatesNoAiBodySchema.parse(body);
    return this.candidateRecNoAI.recommendCandidatesNoAI(id, filters);
  }
}
