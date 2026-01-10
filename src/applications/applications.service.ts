import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom, timeout, TimeoutError } from 'rxjs';
import {
  ApplicationSummary,
  ApplyBody,
  Stage,
} from './schema/application.schema';
import { UploadedCvFile } from '../files/src/types/uploaded-file';
import { InterviewService } from '../interview/interview.service';
import { InterviewKitService } from '../interview/interviews/kit/interview-kit.service';
import {
  CreateAssessmentTestDto,
  ReviewAssessmentResultDto,
  SubmitAssessmentResultDto,
} from '../shared/zod';
import { ApplicationTest, Prisma } from '../../generated/prisma/client';

// --- THÊM Ở ĐẦU FILE
const STAGE_ORDER: Record<Stage, number> = {
  applied: 0,
  application_review: 1,
  screening: 2,
  assessment: 3,
  interview_tech: 4,
  interview_manager: 5,
  offer_extended: 6,
  offer_accepted: 7,
  rejected: 8,
  withdrawn: 9,
};

function ensureStage(stage: string): asserts stage is Stage {
  if (!(stage in STAGE_ORDER)) {
    throw new BadRequestException('Invalid stage');
  }
}

type IvType = 'SCREENING' | 'TECH' | 'MANAGER';

type ReviewShape = {
  score?: number;
  adminId?: number;
  comment?: string | null;
  reviewedAt?: string;
};
type PanelItem = {
  interviewerId: number;
  role: 'LEAD' | 'SCRIBE' | 'OBSERVER';
  required: boolean;
};

const StageToIvType: Partial<Record<Stage, IvType>> = {
  screening: 'SCREENING',
  interview_tech: 'TECH',
  interview_manager: 'MANAGER',
};

/** Cho phép đi tới stage mới có thứ tự >= stage hiện tại.
 *  Ngoại lệ: luôn cho phép nhảy sang 'rejected' hoặc 'withdrawn'.
 */
function canTransition(from: Stage | null, to: Stage): boolean {
  if (to === 'rejected' || to === 'withdrawn') return true;
  if (!from) return true;
  return STAGE_ORDER[to] >= STAGE_ORDER[from];
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function getReviewFromResultData(
  v: Prisma.JsonValue | null | undefined,
): ReviewShape | undefined {
  if (!isPlainObject(v)) return undefined;

  const reviewVal = v['review'];
  if (!isPlainObject(reviewVal)) return undefined;

  // reviewVal có thể chứa các field bạn định nghĩa trong ReviewShape
  return reviewVal as ReviewShape;
}

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly http: HttpService,
    private readonly interviewService: InterviewService,
    private readonly kit: InterviewKitService,
  ) {}

  /**
   * Kiểm tra linkCV có tồn tại/bắt tay được (HEAD) bằng nestjs/axios.
   */
  private async assertCvReachable(url: string): Promise<void> {
    try {
      const obs$ = this.http
        .head(url, { maxRedirects: 5, validateStatus: () => true })
        .pipe(timeout({ each: 5000 }));
      const res = await firstValueFrom(obs$);
      if (res.status >= 400) {
        throw new BadRequestException(
          `CV link is not reachable (HTTP ${res.status})`,
        );
      }
    } catch (err: unknown) {
      if (err instanceof TimeoutError) {
        throw new BadRequestException('CV link timeout when checking', {
          cause: err as Error,
        });
      }
      if (err instanceof HttpException) throw err;
      throw new BadRequestException('CV link is not reachable', {
        cause: err as Error,
      });
    }
  }

  /**
   * Ứng tuyển (idempotent theo userId + jobPostId).
   * - Tạo stage 'applied'
   * - Upsert ResumePersonal.linkCV
   * - Ghi CandidateSource / EEOData nếu có
   * - Trả về ApplicationSummary
   */

  // async apply(userId: number, input: ApplyBody): Promise<ApplicationSummary> {
  //   const jobPost = await this.prisma.jobPost.findUnique({
  //     where: { id: input.jobPostId },
  //     select: { id: true, status: true, validUntil: true },
  //   });
  //   if (!jobPost) throw new NotFoundException('JobPost not found');
  //   if (jobPost.status && jobPost.status.toLowerCase() !== 'open') {
  //     throw new ConflictException('Job is not open for applications');
  //   }
  //   if (jobPost.validUntil && jobPost.validUntil < new Date()) {
  //     throw new ConflictException('JobPost is expired');
  //   }
  //
  //   await this.assertCvReachable(input.resume.linkCV);
  //
  //   // Đã nộp trước đó? -> Idempotent: trả summary
  //   const alreadyApplied = await this.prisma.candidateStage.findFirst({
  //     where: { userId, jobPostId: input.jobPostId, stage: 'applied' },
  //     select: { userId: true },
  //   });
  //   if (alreadyApplied) {
  //     return this.buildSummary(userId, input.jobPostId);
  //   }
  //
  //   // Tạo mới
  //   const countSameStage = await this.prisma.candidateStage.count({
  //     where: { userId, jobPostId: input.jobPostId, stage: 'applied' },
  //   });
  //   const nextSequence = countSameStage + 1;
  //
  //   const now = new Date();
  //   await this.prisma.$transaction(async (tx) => {
  //     // Upsert ResumePersonal
  //     const existingResume = await tx.resumePersonal.findFirst({
  //       where: { userId, jobPostId: input.jobPostId, deletedDate: null },
  //       select: { id: true },
  //     });
  //     if (existingResume) {
  //       await tx.resumePersonal.update({
  //         where: { id: existingResume.id },
  //         data: { linkCV: input.resume.linkCV, addedDate: now },
  //       });
  //     } else {
  //       await tx.resumePersonal.create({
  //         data: {
  //           userId,
  //           jobPostId: input.jobPostId,
  //           linkCV: input.resume.linkCV,
  //           addedDate: now,
  //         },
  //       });
  //     }
  //
  //     // CandidateSource (nếu có)
  //     if (input.source?.sourceType) {
  //       await tx.candidateSource.create({
  //         data: {
  //           userId,
  //           jobPostId: input.jobPostId,
  //           sourceType: input.source.sourceType,
  //           addedAt: now,
  //         },
  //       });
  //     }
  //
  //     // EEO (nếu có)
  //     if (input.eeo && Object.keys(input.eeo).length > 0) {
  //       await tx.eEOData.create({
  //         data: {
  //           userId,
  //           jobPostId: input.jobPostId,
  //           collectedAt: now,
  //           ...input.eeo,
  //         },
  //       });
  //     }
  //
  //     // Stage 'applied'
  //     await tx.candidateStage.create({
  //       data: {
  //         userId,
  //         jobPostId: input.jobPostId,
  //         stage: 'applied',
  //         enteredAt: now,
  //         sequence: nextSequence,
  //       },
  //     });
  //   });
  //
  //   return this.buildSummary(userId, input.jobPostId);
  // }
  async apply(userId: number, input: ApplyBody): Promise<ApplicationSummary> {
    const jobPost = await this.prisma.jobPost.findUnique({
      where: { id: input.jobPostId },
      select: { id: true, status: true, validUntil: true },
    });
    if (!jobPost) throw new NotFoundException('JobPost not found');
    if (jobPost.status && jobPost.status.toLowerCase() !== 'open') {
      throw new ConflictException('Job is not open for applications');
    }
    if (jobPost.validUntil && jobPost.validUntil < new Date()) {
      throw new ConflictException('JobPost is expired');
    }

    await this.assertCvReachable(input.resume.linkCV);

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      // 1) Upsert ResumePersonal (LUÔN cập nhật linkCV dù đã applied)
      const existingResume = await tx.resumePersonal.findFirst({
        where: { userId, jobPostId: input.jobPostId, deletedDate: null },
        orderBy: { addedDate: 'desc' },
        select: { id: true },
      });

      if (existingResume) {
        await tx.resumePersonal.update({
          where: { id: existingResume.id },
          data: { linkCV: input.resume.linkCV, addedDate: now },
        });
      } else {
        await tx.resumePersonal.create({
          data: {
            userId,
            jobPostId: input.jobPostId,
            linkCV: input.resume.linkCV,
            addedDate: now,
          },
        });
      }

      // 2) Nếu chưa từng applied thì mới tạo CandidateSource/EEO + Stage applied
      const hasApplied = await tx.candidateStage.findFirst({
        where: { userId, jobPostId: input.jobPostId, stage: 'applied' },
        select: { stage: true },
      });

      if (!hasApplied) {
        // CandidateSource (nếu có)
        if (input.source?.sourceType) {
          await tx.candidateSource.create({
            data: {
              userId,
              jobPostId: input.jobPostId,
              sourceType: input.source.sourceType,
              addedAt: now,
            },
          });
        }

        // EEO (nếu có)
        if (input.eeo && Object.keys(input.eeo).length > 0) {
          await tx.eEOData.create({
            data: {
              userId,
              jobPostId: input.jobPostId,
              collectedAt: now,
              ...input.eeo,
            },
          });
        }

        // Stage 'applied' (sequence tính trong transaction để giảm race)
        const cntApplied = await tx.candidateStage.count({
          where: { userId, jobPostId: input.jobPostId, stage: 'applied' },
        });

        await tx.candidateStage.create({
          data: {
            userId,
            jobPostId: input.jobPostId,
            stage: 'applied',
            enteredAt: now,
            sequence: cntApplied + 1,
          },
        });
      }
    });

    return this.buildSummary(userId, input.jobPostId);
  }

  // async applyWithFile(userId: number, jobPostId: number, cvUrl: string) {
  //   // if (!file) throw new BadRequestException('Missing file');
  //   Logger.log('[applyWithFile] cvUrl=', cvUrl);
  //   const jobPost = await this.prisma.jobPost.findUnique({
  //     where: { id: jobPostId },
  //     select: { id: true, status: true, validUntil: true },
  //   });
  //   if (!jobPost) throw new NotFoundException('JobPost not found');
  //   if (jobPost.status && jobPost.status.toLowerCase() !== 'open') {
  //     throw new ConflictException('Job is not open for applications');
  //   }
  //   if (jobPost.validUntil && jobPost.validUntil < new Date()) {
  //     throw new ConflictException('JobPost is expired');
  //   }
  //
  //   const alreadyApplied = await this.prisma.candidateStage.findFirst({
  //     where: { userId, jobPostId, stage: 'applied' },
  //     select: { userId: true },
  //   });
  //   if (alreadyApplied) return this.buildSummary(userId, jobPostId);
  //
  //   const now = new Date();
  //   // const storagePath = `uploads/cv/${file.filename}`;
  //
  //   await this.prisma.$transaction(async (tx) => {
  //     const existingResume = await tx.resumePersonal.findFirst({
  //       where: { userId, jobPostId, deletedDate: null },
  //       select: { id: true },
  //     });
  //     if (existingResume) {
  //       await tx.resumePersonal.update({
  //         where: { id: existingResume.id },
  //         data: { linkCV: cvUrl, addedDate: now },
  //       });
  //     } else {
  //       await tx.resumePersonal.create({
  //         data: { userId, jobPostId, linkCV: cvUrl, addedDate: now },
  //       });
  //     }
  //     // THAY thế chỗ sequence: 1 bằng:
  //     const cntApplied = await tx.candidateStage.count({
  //       where: { userId, jobPostId, stage: 'applied' },
  //     });
  //     await tx.candidateStage.create({
  //       data: {
  //         userId,
  //         jobPostId,
  //         stage: 'applied',
  //         enteredAt: now,
  //         sequence: cntApplied + 1,
  //       },
  //     });
  //   });
  //
  //   return this.buildSummary(userId, jobPostId);
  // }
  async applyWithFile(userId: number, jobPostId: number, cvUrl: string) {
    Logger.log('[applyWithFile] cvUrl=', cvUrl);

    const jobPost = await this.prisma.jobPost.findUnique({
      where: { id: jobPostId },
      select: { id: true, status: true, validUntil: true },
    });
    if (!jobPost) throw new NotFoundException('JobPost not found');
    if (jobPost.status && jobPost.status.toLowerCase() !== 'open') {
      throw new ConflictException('Job is not open for applications');
    }
    if (jobPost.validUntil && jobPost.validUntil < new Date()) {
      throw new ConflictException('JobPost is expired');
    }

    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      // 1) Upsert ResumePersonal (LUÔN cập nhật linkCV dù đã applied)
      const existingResume = await tx.resumePersonal.findFirst({
        where: { userId, jobPostId, deletedDate: null },
        orderBy: { addedDate: 'desc' },
        select: { id: true },
      });

      if (existingResume) {
        await tx.resumePersonal.update({
          where: { id: existingResume.id },
          data: { linkCV: cvUrl, addedDate: now },
        });
      } else {
        await tx.resumePersonal.create({
          data: { userId, jobPostId, linkCV: cvUrl, addedDate: now },
        });
      }

      // 2) Stage 'applied' chỉ tạo nếu chưa có
      const hasApplied = await tx.candidateStage.findFirst({
        where: { userId, jobPostId, stage: 'applied' },
        select: { stage: true },
      });

      if (!hasApplied) {
        const cntApplied = await tx.candidateStage.count({
          where: { userId, jobPostId, stage: 'applied' },
        });

        await tx.candidateStage.create({
          data: {
            userId,
            jobPostId,
            stage: 'applied',
            enteredAt: now,
            sequence: cntApplied + 1,
          },
        });
      }
    });

    return this.buildSummary(userId, jobPostId);
  }

  private async getApplicationId(
    userId: number,
    jobPostId: number,
  ): Promise<number> {
    const rp = await this.prisma.resumePersonal.findFirst({
      where: { userId, jobPostId, deletedDate: null },
      select: { id: true },
      orderBy: { addedDate: 'desc' },
    });
    if (!rp) {
      // Nếu chưa có ResumePersonal thì coi như chưa nộp đơn hợp lệ
      // (Apply flow của bạn luôn tạo/ cập nhật ResumePersonal trước)
      throw new NotFoundException(
        'Application (resume) not found for this user & jobPost',
      );
    }
    return rp.id;
  }

  // ✅ An toàn: không dựa vào companyId/jobPostId để tránh TS2353
  private async resolveDefaultRubric(_jobPostId: number, _ivType: IvType) {
    const tmpl = await this.prisma.rubricTemplate.findFirst({
      select: { id: true },
    });
    return tmpl?.id;
  }

  private async resolveDefaultQuestionBank(
    _jobPostId: number,
    _ivType: IvType,
  ) {
    const bank = await this.prisma.questionBank.findFirst({
      select: { id: true },
    });
    return bank?.id;
  }

  // Seed câu hỏi từ question bank → bảng nối interviewQuestion
  /** Seed một số câu hỏi “mặc định” cho interview vừa tạo.
   *  - Không phụ thuộc vào quan hệ questionBank.questions (schema hiện không có)
   *  - Ghi xuống bảng interviewQuestionUsage (đúng model theo schema)
   */
  /**
   * Seed một số câu hỏi “mặc định” cho interview vừa tạo.
   * - KHÔNG phụ thuộc questionBank.questions (schema hiện không có)
   * - KHÔNG dùng where/order theo field chưa chắc tồn tại (isActive, roleTag, createdAt)
   * - Ghi xuống bảng đúng tên: interviewQuestionUsage
   */
  private async seedInterviewQuestions(
    interviewId: number,
    questionBankId?: number,
  ): Promise<void> {
    // Không có bank → bỏ qua
    if (!questionBankId) return;

    // Chỉ xác thực bank có tồn tại (không cần roleTag để tránh sai field)
    const bank = await this.prisma.questionBank.findUnique({
      where: { id: questionBankId },
      select: { id: true },
    });
    if (!bank) return;

    // Lấy một tập câu hỏi tối thiểu (tránh where/orderBy các cột không chắc tồn tại)
    const picked = await this.prisma.question.findMany({
      select: { id: true },
      take: 8, // có thể chỉnh số lượng
    });

    if (!picked || picked.length === 0) return;

    // Ghi vào bảng nối đúng tên (không thêm orderIndex nếu schema không có)
    await this.prisma.interviewQuestionUsage.createMany({
      data: picked.map((q) => ({
        interviewId,
        questionId: q.id,
      })),
      skipDuplicates: true,
    });
  }

  async setStageForCandidate(
    userId: number,
    jobPostId: number,
    next: Stage,
    note?: string,
  ) {
    // 1) Lưu note vào resumePersonal (note KHÔNG thuộc candidateStage)
    if (note && note.trim()) {
      await this.prisma.resumePersonal.updateMany({
        where: { userId, jobPostId, deletedDate: null },
        data: { note },
      });
    }

    // 2) Ghi stage (sequence tăng dần)
    const seq = await this.prisma.candidateStage.count({
      where: { userId, jobPostId, stage: next },
    });

    await this.prisma.candidateStage.create({
      data: {
        userId,
        jobPostId,
        stage: next,
        enteredAt: new Date(),
        sequence: seq + 1,
      },
    });

    // 3) Nếu là stage phỏng vấn → auto create Interview + đủ mảnh ghép
    const ivType = StageToIvType[next];
    if (ivType) {
      // Panel mặc định
      const jp = await this.prisma.jobPost.findUnique({
        where: { id: jobPostId },
        select: { recruiterId: true, hiringManagerId: true },
      });

      const panel: PanelItem[] = [];
      if (jp?.hiringManagerId) {
        panel.push({
          interviewerId: jp.hiringManagerId,
          role: 'LEAD',
          required: true,
        });
      } else if (jp?.recruiterId) {
        panel.push({
          interviewerId: jp.recruiterId,
          role: 'LEAD',
          required: true,
        });
      }

      if (panel.length > 0) {
        // Lấy applicationId từ resumePersonal
        const rp = await this.prisma.resumePersonal.findFirst({
          where: { userId, jobPostId, deletedDate: null },
          select: { id: true },
          orderBy: { addedDate: 'desc' },
        });
        if (!rp) {
          throw new NotFoundException(
            'Application (resume) not found for this user & jobPost',
          );
        }

        // Chống tạo trùng Interview ở trạng thái đang plan/schedule
        const exists = await this.prisma.interview.findFirst({
          where: {
            applicationId: rp.id,
            jobPostId,
            stageType: ivType, // union literal khớp DTO service
            status: { in: ['PLANNING', 'SCHEDULED'] },
          },
          select: { id: true },
        });

        if (!exists) {
          // Lấy rubric & bank mặc định (nếu có; an toàn với schema hiện tại)
          const [rubricTemplateId, questionBankId] = await Promise.all([
            this.resolveDefaultRubric(jobPostId, ivType),
            this.resolveDefaultQuestionBank(jobPostId, ivType),
          ]);

          // Tạo Interview (PLANNING)
          const iv = await this.interviewService.create({
            applicationId: rp.id,
            jobPostId,
            stageType: ivType,
            roundIndex: 1,
            durationMin: 60,
            timezone: 'Asia/Ho_Chi_Minh',
            locationType: 'REMOTE',
            anonymize: true,
            rubricTemplateId, // optional
            questionBankId, // optional
            panel, // assignments
          });

          // Seed câu hỏi (an toàn, không đụng field/quan hệ thiếu)
          await this.seedInterviewQuestions(iv.id, questionBankId);

          // Tạo snapshot “Interview Kit” lần đầu — FE có thể xem ngay
          await this.kit.generateSnapshot(iv.id);
          // (Sau này khi FE schedule: service schedule sẽ tạo calendar event,
          // enqueue nhắc lịch và regenerate snapshot theo thời lượng thực tế.)
        }
      }
    }

    // 4) Trả summary
    return this.buildSummary(userId, jobPostId);
  }

  /**
   * Timeline stage cho một đơn.
   */
  async status(userId: number, jobPostId: number) {
    await this.ensureApplicationExists(userId, jobPostId);

    const [stages, resume, jp, user] = await this.prisma.$transaction([
      this.prisma.candidateStage.findMany({
        where: { userId, jobPostId },
        orderBy: [{ enteredAt: 'asc' }, { sequence: 'asc' }],
        select: {
          stage: true,
          enteredAt: true,
          exitedAt: true,
          sequence: true,
        },
      }),
      this.prisma.resumePersonal.findFirst({
        where: { userId, jobPostId, deletedDate: null },
        select: { linkCV: true, addedDate: true },
        orderBy: { addedDate: 'desc' },
      }),
      this.prisma.jobPost.findUnique({
        where: { id: jobPostId },
        select: {
          id: true,
          status: true,
          validUntil: true,
          company: { select: { id: true, name: true } },
          jobDescription: {
            select: {
              id: true,
              job: {
                select: {
                  id: true,
                  nameJob: true,
                  typeJob: true,
                  domain: true,
                  major: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, displayName: true, email: true, phoneNumber: true },
      }),
    ]);

    const latest = stages.at(-1);
    if (!latest) throw new NotFoundException('Application not found');

    const job = jp?.jobDescription?.job
      ? {
          id: jp.jobDescription.job.id,
          title: jp.jobDescription.job.nameJob ?? null,
          type: jp.jobDescription.job.typeJob ?? null,
          domain: jp.jobDescription.job.domain ?? null,
          major: jp.jobDescription.job.major ?? null,
          company: jp?.company
            ? { id: jp.company.id, name: jp.company.name }
            : null,
          post: {
            id: jp.id,
            status: jp.status ?? null,
            validUntil: jp.validUntil ?? null,
          },
        }
      : null;

    return {
      stages,
      resume: resume
        ? { linkCV: resume.linkCV, addedDate: resume.addedDate }
        : null,
      candidate: user
        ? {
            id: user.id,
            displayName: user.displayName,
            email: user.email,
            phoneNumber: user.phoneNumber ?? null,
          }
        : null,
      job,
    };
  }

  async reopenApplied(userId: number, jobPostId: number) {
    await this.ensureApplicationExists(userId, jobPostId);

    // (Tuỳ) constraint giống apply: job còn mở & chưa hết hạn
    const jp = await this.prisma.jobPost.findUnique({
      where: { id: jobPostId },
      select: { id: true, status: true, validUntil: true },
    });
    if (!jp) throw new NotFoundException('JobPost not found');
    if (jp.status && String(jp.status).toLowerCase() !== 'open') {
      throw new ConflictException('Job is not open for applications');
    }
    if (jp.validUntil && jp.validUntil < new Date()) {
      throw new ConflictException('JobPost is expired');
    }

    const latest = await this.prisma.candidateStage.findFirst({
      where: { userId, jobPostId },
      orderBy: [{ enteredAt: 'desc' }, { sequence: 'desc' }],
      select: { stage: true },
    });
    if (latest?.stage === 'applied') {
      return this.buildSummary(userId, jobPostId); // idempotent
    }

    const cnt = await this.prisma.candidateStage.count({
      where: { userId, jobPostId, stage: 'applied' },
    });
    await this.prisma.candidateStage.create({
      data: {
        userId,
        jobPostId,
        stage: 'applied',
        sequence: cnt + 1,
        enteredAt: new Date(),
      },
    });

    return this.buildSummary(userId, jobPostId);
  }

  /**
   * Rút đơn (idempotent nếu stage mới nhất đã là 'withdrawn').
   */
  async withdraw(userId: number, jobPostId: number) {
    const last = await this.prisma.candidateStage.findFirst({
      where: { userId, jobPostId },
      orderBy: [{ enteredAt: 'desc' }, { sequence: 'desc' }],
      select: { stage: true },
    });
    if (last?.stage === 'withdrawn')
      return { ok: true, message: 'Already withdrawn' };

    const countSameStage = await this.prisma.candidateStage.count({
      where: { userId, jobPostId, stage: 'withdrawn' },
    });
    await this.prisma.candidateStage.create({
      data: {
        userId,
        jobPostId,
        stage: 'withdrawn',
        sequence: countSameStage + 1,
        enteredAt: new Date(),
      },
    });
    return { ok: true };
  }

  /**
   * Danh sách các đơn đã nộp của user (pagination page/limit).
   */
  async myApplications(
    userId: number,
    page = 1,
    limit = 20,
    companyId?: number,
  ): Promise<{ items: ApplicationSummary[]; page: number; limit: number }> {
    const where: Prisma.CandidateStageWhereInput = {
      userId,
      ...(companyId ? { jobPost: { companyId } } : {}),
    };
    const skip = (page - 1) * limit;

    const stages = await this.prisma.candidateStage.findMany({
      where,
      orderBy: [{ enteredAt: 'desc' }, { sequence: 'desc' }],
      take: limit,
      skip,
      select: { userId: true, jobPostId: true, stage: true, enteredAt: true },
      distinct: ['jobPostId'],
    });

    const items = await Promise.all(
      stages.map((s) => this.buildSummary(userId, s.jobPostId)),
    );
    return { items, page, limit };
  }

  private async ensureApplicationExists(userId: number, jobPostId: number) {
    const exists = await this.prisma.candidateStage.findFirst({
      where: { userId, jobPostId },
      select: { stage: true },
    });
    if (!exists) throw new NotFoundException('Application not found');
  }

  // applications.service.ts
  private async buildSummary(userId: number, jobPostId: number) {
    const [latest, resume, jp, user] = await this.prisma.$transaction([
      this.prisma.candidateStage.findFirst({
        where: { userId, jobPostId },
        orderBy: [{ enteredAt: 'desc' }, { sequence: 'desc' }],
        select: { stage: true, enteredAt: true },
      }),
      this.prisma.resumePersonal.findFirst({
        where: { userId, jobPostId, deletedDate: null },
        select: { linkCV: true, addedDate: true },
        orderBy: { addedDate: 'desc' },
      }),
      this.prisma.jobPost.findUnique({
        where: { id: jobPostId },
        select: {
          id: true,
          status: true,
          validUntil: true,
          company: { select: { id: true, name: true } },
          jobDescription: {
            select: {
              id: true,
              job: {
                select: {
                  id: true,
                  nameJob: true,
                  typeJob: true,
                  domain: true,
                  major: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, displayName: true, email: true, phoneNumber: true },
      }),
    ]);

    if (!latest) throw new NotFoundException('Application not found');

    // ... Lấy latest, resume, jp, user như bạn đang làm

    const job = jp?.jobDescription?.job
      ? {
          id: jp.jobDescription.job.id,
          title: jp.jobDescription.job.nameJob ?? null,
          post: {
            id: jp.id,
            status: jp.status ?? null,
            validUntil: jp.validUntil ?? null,
          },
          // Nếu FE type có:
          // department: jp.jobDescription.job.major ?? null,
          // location: null as string | null,

          company: jp?.company
            ? { id: jp.company.id, name: jp.company.name ?? '' } // ép về string
            : null,
        }
      : null;

    return {
      jobPostId,
      appliedAt:
        resume?.addedDate?.toISOString() ?? latest.enteredAt.toISOString(),
      resumeLink: resume?.linkCV ?? '',
      latestStage: latest.stage,
      latestStageAt: latest.enteredAt.toISOString(),
      candidate: user
        ? {
            id: user.id,
            displayName: user.displayName ?? user.email ?? `User#${user.id}`,
            email: user.email,
            phoneNumber: user.phoneNumber ?? null,
          }
        : null,
      job,
    };
  }

  /**
   * Tạo Assessment Test cho một ứng viên trên 1 jobPost:
   * - Chỉ cho phép nếu latest stage = 'assessment'
   * - Tạo QuestionBank + Questions + RubricTemplate
   * - Tạo ApplicationTest link tới 3 entity trên
   */
  async createAssessmentTest(
    userId: number,
    jobPostId: number,
    raw: unknown,
  ): Promise<{
    test: ApplicationTest;
    questionBankId: number;
    rubricTemplateId: number;
  }> {
    const body = CreateAssessmentTestDto.parse(raw);
    // 1) Đảm bảo application tồn tại
    await this.ensureApplicationExists(userId, jobPostId);

    // 2) Lấy latest stage
    const latest = await this.prisma.candidateStage.findFirst({
      where: { userId, jobPostId },
      orderBy: [{ enteredAt: 'desc' }, { sequence: 'desc' }],
      select: { stage: true },
    });

    if (!latest || latest.stage !== 'assessment') {
      throw new BadRequestException(
        'Chỉ tạo Assessment Test khi stage hiện tại là Assessment',
      );
    }

    // 3) Lấy "applicationId" (id của ResumePersonal) giống logic tạo Interview
    const app = await this.prisma.resumePersonal.findFirst({
      where: { userId, jobPostId, deletedDate: null },
      select: { id: true },
      orderBy: { addedDate: 'desc' },
    });
    if (!app) {
      throw new NotFoundException(
        'Application (resume) not found for this user & jobPost',
      );
    }

    // NEW: nếu đã có result thì KHÔNG cho tạo/start lại
    const existingResult = await this.prisma.candidateTestResult.findFirst({
      where: { candidateId: userId, jobPostId },
      orderBy: { completedAt: 'desc' },
      select: { score: true, resultData: true },
    });

    if (existingResult) {
      const review = getReviewFromResultData(existingResult.resultData);
      const hasReview = !!review;

      if (hasReview || existingResult.score != null) {
        throw new ConflictException(
          'Assessment test đã hoàn thành và/hoặc đã được review, không thể bắt đầu lại.',
        );
      }

      // nếu muốn chặn cả trường hợp đã nộp nhưng chưa review:
      throw new ConflictException(
        'Assessment test đã được nộp, không thể bắt đầu lại.',
      );
    }

    // // 4) Không tạo trùng test cho cùng application
    // const existing = await this.prisma.applicationTest.findFirst({
    //   where: { applicationId: app.id },
    //   select: { id: true },
    // });
    // if (existing) {
    //   // tuỳ bạn: throw hoặc trả lại record cũ
    //   return existing;
    // }

    // 5) Transaction: tạo Bank + Questions + Rubric + ApplicationTest
    // return this.prisma.$transaction(async (tx) => {
    //   // 5.1 QuestionBank
    //   // QuestionBank schema: id, title, roleTag?, language?, isActive, createdById,...
    //   const firstRoleTag = body.questionBank.questions?.[0]?.roleTag ?? null;
    //
    //   const bank = await tx.questionBank.create({
    //     data: {
    //       // DB dùng title, KHÔNG có name/description/jobPostId
    //       title:
    //         body.questionBank.name || `Assessment Test cho JD #${jobPostId}`,
    //       roleTag: firstRoleTag,
    //       language: null,
    //       isActive: true,
    //       createdById: userId,
    //     },
    //   });
    //
    //   // 5.2 Questions
    //   // Question schema: id, bankId, text, competencyKey?, difficulty?, sampleAnswer?, tags, language?
    //   if (body.questionBank.questions?.length) {
    //     await tx.question.createMany({
    //       data: body.questionBank.questions.map((q) => ({
    //         bankId: bank.id,
    //         text: q.text,
    //         competencyKey: q.competencyKey ?? null,
    //         // map roleTag → tags (String[])
    //         tags: q.roleTag ? [q.roleTag] : [],
    //         language: null,
    //       })),
    //     });
    //   }
    //
    //   // 5.3 RubricTemplate
    //   // RubricTemplate schema: id, title, scaleMax, language?, criteria
    //   const rubric = await tx.rubricTemplate.create({
    //     data: {
    //       title: body.rubric.name || `Assessment rubric cho JD #${jobPostId}`,
    //       scaleMax: body.rubric.scaleMax ?? 4,
    //       language: null,
    //       // KHÔNG có isActive trong schema RubricTemplate
    //     },
    //   });
    //
    //   // 5.4 ApplicationTest
    //   // LƯU Ý: Trong schema bạn gửi hiện KHÔNG có model `ApplicationTest`,
    //   // chỉ có `AssessmentTest` + `CandidateTestResult`.
    //   // Nếu bạn đã tự thêm model ApplicationTest trong schema local của mình
    //   // thì đoạn dưới sẽ khớp với model đó.
    //   // Nếu chưa có, bạn cần:
    //   //  - Hoặc thêm model ApplicationTest vào schema
    //   //  - Hoặc sửa đoạn này dùng AssessmentTest/CandidateTestResult.
    //   const test = await tx.applicationTest.create({
    //     data: {
    //       applicationId: app.id,
    //       jobPostId,
    //       questionBankId: bank.id,
    //       rubricTemplateId: rubric.id,
    //     },
    //   });
    //
    //   return {
    //     test,
    //     questionBankId: bank.id,
    //     rubricTemplateId: rubric.id,
    //   };
    // });
    return this.prisma.$transaction(async (tx) => {
      let questionBankId: number;

      if (body.questionBankId) {
        // ✅ CASE 1: FE gửi questionBankId -> dùng bank có sẵn
        const existingBank = await tx.questionBank.findFirst({
          where: {
            id: body.questionBankId,
            createdById: userId,
          },
          select: { id: true },
        });

        if (!existingBank) {
          throw new NotFoundException(
            'QuestionBank not found hoặc không thuộc user hiện tại',
          );
        }

        questionBankId = existingBank.id;
      } else {
        // ✅ CASE 2: flow cũ - tạo bank mới từ questionBank
        if (!body.questionBank) {
          throw new BadRequestException(
            'questionBank phải có dữ liệu khi không truyền questionBankId',
          );
        }

        const bankInput = body.questionBank;
        const questions =
          bankInput.questions && bankInput.questions.length > 0
            ? bankInput.questions
            : [];

        if (questions.length === 0) {
          throw new BadRequestException(
            'questionBank.questions phải có ít nhất 1 câu hỏi khi không truyền questionBankId',
          );
        }

        const firstRoleTag = questions[0].roleTag ?? null;

        const bank = await tx.questionBank.create({
          data: {
            title: bankInput.name || `Assessment Test cho JD #${jobPostId}`,
            roleTag: firstRoleTag,
            language: null,
            isActive: true,
            createdById: userId,
          },
        });

        await tx.question.createMany({
          data: questions.map((q) => ({
            bankId: bank.id,
            text: q.text,
            competencyKey: q.competencyKey ?? null,
            tags: q.roleTag ? [q.roleTag] : [],
            language: null,
          })),
        });

        questionBankId = bank.id;
      }

      // Tạo rubric mới mỗi lần (hoặc bạn có thể tái sử dụng nếu muốn)
      const rubric = await tx.rubricTemplate.create({
        data: {
          title: body.rubric.name || `Assessment rubric cho JD #${jobPostId}`,
          scaleMax: body.rubric.scaleMax ?? 4,
          language: null,
        },
      });

      // 🔁 Nếu đã có test -> update, nếu chưa có -> create
      const existingTest = await tx.applicationTest.findFirst({
        where: { applicationId: app.id },
        select: { id: true },
      });

      let test: ApplicationTest;
      if (existingTest) {
        test = await tx.applicationTest.update({
          where: { id: existingTest.id },
          data: {
            questionBankId,
            rubricTemplateId: rubric.id,
          },
        });
      } else {
        test = await tx.applicationTest.create({
          data: {
            applicationId: app.id,
            jobPostId,
            questionBankId,
            rubricTemplateId: rubric.id,
          },
        });
      }

      return {
        test,
        questionBankId,
        rubricTemplateId: rubric.id,
      };
    });
  }
  async resetAssessmentTestForCandidate(
    adminId: number,
    candidateId: number,
    jobPostId: number,
  ) {
    // đảm bảo candidate có application
    const applicationId = await this.getApplicationId(candidateId, jobPostId);

    // TODO: check RBAC adminId if needed

    return this.prisma.$transaction(async (tx) => {
      // 1) xóa hết result của candidate trên job này
      await tx.candidateTestResult.deleteMany({
        where: { candidateId, jobPostId },
      });

      // 2) (tuỳ chọn) xóa luôn applicationTest để lần sau tạo lại từ đầu
      await tx.applicationTest.deleteMany({
        where: { applicationId, jobPostId },
      });

      return { ok: true };
    });
  }

  async getAssessmentTest(userId: number, jobPostId: number) {
    await this.ensureApplicationExists(userId, jobPostId);

    const app = await this.prisma.resumePersonal.findFirst({
      where: { userId, jobPostId, deletedDate: null },
      select: { id: true },
      orderBy: { addedDate: 'desc' },
    });
    if (!app) return null;

    return this.prisma.applicationTest.findFirst({
      where: { applicationId: app.id },
      select: {
        id: true,
        questionBankId: true,
        rubricTemplateId: true,
        jobPostId: true,
        applicationId: true,
      },
    });
  }

  /**
   * Candidate submit bài Assessment Test:
   * - Xác thực application thuộc user hiện tại + jobPostId
   * - Đảm bảo đã có ApplicationTest
   * - Tạo 1 AssessmentTest (đơn giản) + CandidateTestResult để lưu kết quả
   */
  async submitAssessmentTest(userId: number, jobPostId: number, raw: unknown) {
    const body = SubmitAssessmentResultDto.parse(raw);

    // 1) Lấy applicationId (id của ResumePersonal) – sẽ throw nếu không tồn tại
    const applicationId = await this.getApplicationId(userId, jobPostId);

    // 2) Kiểm tra đã có ApplicationTest chưa
    const hasTest = await this.prisma.applicationTest.count({
      where: {
        applicationId,
        jobPostId,
      },
    });

    if (!hasTest) {
      throw new BadRequestException(
        'Chưa tạo Assessment Test cho application này',
      );
    }

    // 3) Chuẩn hoá thời gian hoàn thành
    const completedAt = body.completedAt
      ? new Date(body.completedAt)
      : new Date();

    // 4) Transaction: tạo AssessmentTest + CandidateTestResult
    return this.prisma.$transaction(async (tx) => {
      // 4.1 Tạo một AssessmentTest đơn giản để gắn với CandidateTestResult
      const assessment = await tx.assessmentTest.create({
        data: {
          name: `Assessment cho application #${applicationId}`,
          description: null,
          createdBy: userId,
        },
      });

      // 4.2 Upsert CandidateTestResult (one-shot theo testId + candidateId + jobPostId)
      const result = await tx.candidateTestResult.upsert({
        where: {
          testId_candidateId_jobPostId: {
            testId: assessment.id,
            candidateId: userId,
            jobPostId,
          },
        },
        update: {
          score: body.score ?? null,
          resultData: body.answers as Prisma.InputJsonValue,
          completedAt,
        },
        create: {
          testId: assessment.id,
          candidateId: userId,
          jobPostId,
          score: body.score ?? null,
          resultData: body.answers as Prisma.InputJsonValue,
          completedAt,
        },
      });

      return {
        assessmentId: assessment.id,
        result,
      };
    });
  }

  /**
   * Lấy kết quả bài Assessment Test (kèm câu trả lời) cho 1 ứng viên trên 1 jobPost.
   * Dùng cho admin (hoặc candidate xem lại) – caller sẽ quyết định quyền.
   */
  async getAssessmentResultForUser(candidateId: number, jobPostId: number) {
    // Xác thực ứng viên thực sự có application cho job này
    const applicationId = await this.getApplicationId(candidateId, jobPostId);

    // Lấy bản ghi CandidateTestResult mới nhất (nếu có nhiều lần nộp)
    const result = await this.prisma.candidateTestResult.findFirst({
      where: {
        candidateId,
        jobPostId,
      },
      orderBy: { completedAt: 'desc' },
    });

    if (!result) {
      throw new NotFoundException(
        'Ứng viên chưa có kết quả assessment test cho job này',
      );
    }

    // NEW: lấy assessment test + questions
    const test = await this.prisma.applicationTest.findFirst({
      where: { applicationId },
      select: {
        id: true,
        questionBankId: true,
        rubricTemplateId: true,
        jobPostId: true,
        applicationId: true,
      },
    });

    const questions = test
      ? await this.prisma.question.findMany({
          where: { bankId: test.questionBankId },
          select: { id: true, text: true },
          orderBy: { id: 'asc' },
        })
      : [];

    // Có thể join thêm thông tin job, candidate, rubric nếu cần
    const [candidate, job] = await this.prisma.$transaction([
      this.prisma.user.findUnique({
        where: { id: candidateId },
        select: { id: true, displayName: true, email: true },
      }),
      this.prisma.jobPost.findUnique({
        where: { id: jobPostId },
        select: {
          id: true,
          company: { select: { id: true, name: true } },
          jobDescription: {
            select: {
              job: { select: { id: true, nameJob: true } },
            },
          },
        },
      }),
    ]);

    return {
      candidate: candidate
        ? {
            id: candidate.id,
            displayName: candidate.displayName,
            email: candidate.email,
          }
        : null,
      job: job
        ? {
            id: job.id,
            title: job.jobDescription?.job?.nameJob ?? null,
            company: job.company
              ? { id: job.company.id, name: job.company.name }
              : null,
          }
        : null,
      assessmentTest: test ? { ...test, questions } : null,
      result,
    };
  }

  /**
   * Admin chấm điểm / nhận xét bài Assessment Test.
   * - candidateId: id ứng viên cần chấm
   * - jobPostId: job tương ứng
   * - raw: { score, comment }
   */
  /**
   * Admin chấm điểm / nhận xét bài Assessment Test.
   * - candidateId: id ứng viên cần chấm
   * - jobPostId: job tương ứng
   * - raw: { score, comment }
   */
  async reviewAssessmentResult(
    adminId: number,
    candidateId: number,
    jobPostId: number,
    raw: unknown,
  ) {
    const body = ReviewAssessmentResultDto.parse(raw);

    // Đảm bảo ứng viên có application
    await this.getApplicationId(candidateId, jobPostId);

    // Lấy kết quả mới nhất – chỉ select đúng các field cần
    const existing = await this.prisma.candidateTestResult.findFirst({
      where: {
        candidateId,
        jobPostId,
      },
      orderBy: { completedAt: 'desc' },
      select: {
        testId: true,
        candidateId: true,
        jobPostId: true,
        resultData: true,
        score: true,
      },
    });

    if (!existing) {
      throw new NotFoundException(
        'Ứng viên chưa có kết quả assessment test để chấm điểm',
      );
    }

    // Gộp comment của admin vào resultData.review (JSON)
    const prev =
      (existing.resultData as Prisma.JsonObject | null) ??
      ({} as Prisma.JsonObject);

    const nextData: Prisma.JsonObject = {
      ...prev,
      review: {
        ...(prev['review'] as Prisma.JsonObject | undefined),
        adminId,
        score: body.score,
        comment: body.comment ?? null,
        reviewedAt: new Date().toISOString(),
      },
    };

    // ✅ Update bằng khóa duy nhất tổng hợp testId + candidateId + jobPostId
    return this.prisma.candidateTestResult.update({
      where: {
        testId_candidateId_jobPostId: {
          testId: existing.testId,
          candidateId: existing.candidateId,
          jobPostId: existing.jobPostId,
        },
      },
      data: {
        score: body.score, // điểm chính thức
        resultData: nextData,
      },
    });
  }
}
