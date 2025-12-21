import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Res,
  NotFoundException,
  StreamableFile,
  Req,
  BadRequestException,
  Delete,
} from '@nestjs/common';
import express from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage, memoryStorage } from 'multer';
import { extname, basename, resolve as pathResolve } from 'path';
import { randomBytes } from 'crypto';
import { extension as mimeExtension } from 'mime-types';
import type { Request } from 'express';

import { ApplicationsService } from './applications.service';
import { CurrentUserId } from '../common/current-user.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  ApplyBodySchema,
  MyAppsQuerySchema,
  StatusParamsSchema,
  UpdateStageDto,
  WithdrawParamsSchema,
} from '../shared/zod';
import * as applicationSchema from './schema/application.schema';
import * as uploadedFile from '../files/src/types/uploaded-file';
import { JwtAccessGuard } from '../auth/guards/jwt.guard';
import { UploadedCvFile } from '../files/src/types/uploaded-file';
import * as fs from 'node:fs';
import { FilesService } from '../files/files.service';
import { lookup as mimeLookup } from 'mime-types';
import { Stage } from './schema/application.schema';

const uploadBase =
  process.env.CV_UPLOAD_DIR || pathResolve(process.cwd(), 'uploads', 'cv');
@UseGuards(JwtAccessGuard)
@Controller('applications')
export class ApplicationsController {
  constructor(
    private readonly applicationsService: ApplicationsService,
    private readonly filesService: FilesService,
  ) {}

  @Post('apply')
  async apply(
    @CurrentUserId() userId: number,
    @Body(new ZodValidationPipe(ApplyBodySchema))
    body: applicationSchema.ApplyBody,
  ) {
    return await this.applicationsService.apply(userId, body);
  }

  @Get('my')
  @HttpCode(200)
  async myApplications(
    @CurrentUserId() userId: number,
    @Query(new ZodValidationPipe(MyAppsQuerySchema))
    query: applicationSchema.MyAppsQuery,
  ) {
    // Cho phép filter theo userId nếu được truyền (vd: màn admin)
    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 20);
    return await this.applicationsService.myApplications(
      userId,
      page,
      limit,
      query.companyId,
    );
  }

  @Get(':jobPostId/status')
  async status(
    @CurrentUserId() userId: number,
    @Param(new ZodValidationPipe(StatusParamsSchema))
    params: applicationSchema.StatusParams,
  ) {
    return await this.applicationsService.status(userId, params.jobPostId);
  }

  // applications.controller.ts
  @Patch(':jobPostId/reset-applied')
  async resetApplied(
    @CurrentUserId() userId: number,
    @Param(new ZodValidationPipe(StatusParamsSchema))
    params: applicationSchema.StatusParams,
  ) {
    return await this.applicationsService.reopenApplied(
      userId,
      params.jobPostId,
    );
  }

  @Patch(':jobPostId/withdraw')
  async withdraw(
    @CurrentUserId() userId: number,
    @Param(new ZodValidationPipe(WithdrawParamsSchema))
    params: applicationSchema.WithdrawParams,
  ) {
    return await this.applicationsService.withdraw(userId, params.jobPostId);
  }

  /** Upload file CV (disk storage) + nộp đơn */
  @Post('apply-file')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const ok = [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ];
        cb(null, ok.includes(file.mimetype));
      },
    }),
  )
  async applyWithFile(
    @CurrentUserId() userId: number,
    @UploadedFile() file: Express.Multer.File,
    @Query(new ZodValidationPipe(StatusParamsSchema)) q: { jobPostId: number },
  ) {
    if (!file) throw new BadRequestException('Missing file');

    const blob = await this.filesService.uploadCvToBlob(file);
    return this.applicationsService.applyWithFile(
      userId,
      q.jobPostId,
      blob.url,
    );
  }

  @Patch(':jobPostId/stage')
  // TODO: thay JwtAccessGuard bằng guard RBAC (recruiter/admin) khi có
  async updateStage(
    @CurrentUserId() userId: number, // tạm dùng userId hiện tại; khi có RBAC hãy truyền targetUserId
    @Param(new ZodValidationPipe(StatusParamsSchema))
    params: applicationSchema.StatusParams,
    @Body(new ZodValidationPipe(UpdateStageDto))
    body: { stage: Stage; note?: string },
  ) {
    return this.applicationsService.setStageForCandidate(
      userId,
      params.jobPostId,
      body.stage,
      body.note,
    );
  }

  @Get(':jobPostId/cv')
  async viewMyCv(
    @CurrentUserId() userId: number,
    @Param(new ZodValidationPipe(StatusParamsSchema))
    params: applicationSchema.StatusParams,
    @Res({ passthrough: true }) res: express.Response,
  ) {
    const data = await this.applicationsService.status(
      userId,
      params.jobPostId,
    ); // có resume.linkCV
    const link = data?.resume?.linkCV;
    if (!link) throw new NotFoundException('No CV on file');

    // Nếu là URL ngoài -> redirect 302
    // Nếu là URL blob/public -> trả JSON cho frontend tự mở
    if (/^https?:\/\//i.test(link)) {
      return { url: link };
    }

    // Nếu là file local -> stream inline
    const filename = basename(link); // từ "uploads/cv/<filename>"
    const { stream } = await this.filesService.streamCvFromBlob(filename);
    const type = mimeLookup(filename) || 'application/octet-stream';
    res.setHeader('Content-Type', type);
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    console.log('linkCV=', link);
    return new StreamableFile(stream);
  }

  @Post(':jobPostId/assessment-test')
  createAssessmentTest(
    @CurrentUserId() userId: number,
    @Param(new ZodValidationPipe(StatusParamsSchema))
    params: applicationSchema.StatusParams,
    @Body() raw: unknown,
  ) {
    return this.applicationsService.createAssessmentTest(
      userId,
      params.jobPostId,
      raw,
    );
  }

  // DELETE /applications/:jobPostId/assessment-test/reset?userId=123
  @Delete(':jobPostId/assessment-test/reset')
  resetAssessmentTest(
    @CurrentUserId() adminId: number,
    @Param(new ZodValidationPipe(StatusParamsSchema))
    params: applicationSchema.StatusParams,
    @Query('userId') userIdRaw: string,
  ) {
    const candidateId = Number(userIdRaw);
    if (!candidateId || Number.isNaN(candidateId)) {
      throw new BadRequestException('Invalid userId');
    }

    // TODO: check RBAC admin/recruiter here

    return this.applicationsService.resetAssessmentTestForCandidate(
      adminId,
      candidateId,
      params.jobPostId,
    );
  }

  @Get(':jobPostId/assessment-test')
  async getAssessmentTest(
    @CurrentUserId() userId: number,
    @Param(new ZodValidationPipe(StatusParamsSchema))
    params: applicationSchema.StatusParams,
  ) {
    return this.applicationsService.getAssessmentTest(userId, params.jobPostId);
  }

  @Post(':jobPostId/assessment-test/submit')
  submitAssessmentTest(
    @CurrentUserId() userId: number,
    @Param(new ZodValidationPipe(StatusParamsSchema))
    params: applicationSchema.StatusParams,
    @Body() raw: unknown,
  ) {
    return this.applicationsService.submitAssessmentTest(
      userId,
      params.jobPostId,
      raw,
    );
  }

  // ví dụ: /applications/:jobPostId/assessment-test/result
  @Get(':jobPostId/assessment-test/result')
  getAssessmentResult(
    @CurrentUserId() currentUserId: number,
    @Param(new ZodValidationPipe(StatusParamsSchema))
    params: applicationSchema.StatusParams,
    @Query('userId') userIdRaw?: string,
  ) {
    // Nếu admin truyền ?userId=... thì xem bài của ứng viên đó,
    // nếu không thì xem bài của chính mình (candidate).
    const targetUserId = userIdRaw ? Number(userIdRaw) : currentUserId;
    if (!targetUserId || Number.isNaN(targetUserId)) {
      throw new BadRequestException('Invalid userId');
    }

    return this.applicationsService.getAssessmentResultForUser(
      targetUserId,
      params.jobPostId,
    );
  }

  // ví dụ: /applications/:jobPostId/assessment-test/review?userId=123
  @Post(':jobPostId/assessment-test/review')
  reviewAssessmentResult(
    @CurrentUserId() adminId: number,
    @Param(new ZodValidationPipe(StatusParamsSchema))
    params: applicationSchema.StatusParams,
    @Query('userId') userIdRaw: string,
    @Body() raw: unknown,
  ) {
    const candidateId = Number(userIdRaw);
    if (!candidateId || Number.isNaN(candidateId)) {
      throw new BadRequestException('Invalid userId');
    }

    // TODO: kiểm tra role admin/recruiter nếu cần

    return this.applicationsService.reviewAssessmentResult(
      adminId,
      candidateId,
      params.jobPostId,
      raw,
    );
  }
}
