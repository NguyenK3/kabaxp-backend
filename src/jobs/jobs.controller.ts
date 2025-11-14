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
  UpdateFullJobSchema,
} from '../shared/zod';

@Controller('jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Post()
  async create(
    @Body(new ZodValidationPipe(CreateFullJobSchema))
    body: jobSchema.CreateFullJobInput,
  ) {
    return await this.jobsService.create(body);
  }

  // @Get()
  // findAll() {
  //   return this.jobsService.findAll();
  // }

  // @Get(':id')
  // findOne(@Param('id') id: string) {
  //   return this.jobsService.findOne(+id);
  // }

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
  @UsePipes(new ZodValidationPipe(jobSchema.SearchFilterJobsSchema))
  async searchAndFilter(
    @Query() query: searchFilterJobsDto.SearchFilterJobsInput, // đã được validate & parse bởi ZodValidationPipe
  ) {
    return this.jobsService.searchAndFilter(query);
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
}
