import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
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
import {
  InterviewLocationType,
  Prisma,
  InterviewStageType,
} from '@prisma/client';
import { InterviewService } from '../interview/interview.service';
import { InterviewKitService } from '../interview/interviews/kit/interview-kit.service';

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

    // Đã nộp trước đó? -> Idempotent: trả summary
    const alreadyApplied = await this.prisma.candidateStage.findFirst({
      where: { userId, jobPostId: input.jobPostId, stage: 'applied' },
      select: { userId: true },
    });
    if (alreadyApplied) {
      return this.buildSummary(userId, input.jobPostId);
    }

    // Tạo mới
    const countSameStage = await this.prisma.candidateStage.count({
      where: { userId, jobPostId: input.jobPostId, stage: 'applied' },
    });
    const nextSequence = countSameStage + 1;

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      // Upsert ResumePersonal
      const existingResume = await tx.resumePersonal.findFirst({
        where: { userId, jobPostId: input.jobPostId, deletedDate: null },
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

      // Stage 'applied'
      await tx.candidateStage.create({
        data: {
          userId,
          jobPostId: input.jobPostId,
          stage: 'applied',
          enteredAt: now,
          sequence: nextSequence,
        },
      });
    });

    return this.buildSummary(userId, input.jobPostId);
  }

  async applyWithFile(
    userId: number,
    jobPostId: number,
    file: UploadedCvFile,
  ): Promise<ApplicationSummary> {
    if (!file) throw new BadRequestException('Missing file');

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

    const alreadyApplied = await this.prisma.candidateStage.findFirst({
      where: { userId, jobPostId, stage: 'applied' },
      select: { userId: true },
    });
    if (alreadyApplied) return this.buildSummary(userId, jobPostId);

    const now = new Date();
    const storagePath = `uploads/cv/${file.filename}`;

    await this.prisma.$transaction(async (tx) => {
      const existingResume = await tx.resumePersonal.findFirst({
        where: { userId, jobPostId, deletedDate: null },
        select: { id: true },
      });
      if (existingResume) {
        await tx.resumePersonal.update({
          where: { id: existingResume.id },
          data: { linkCV: storagePath, addedDate: now },
        });
      } else {
        await tx.resumePersonal.create({
          data: { userId, jobPostId, linkCV: storagePath, addedDate: now },
        });
      }
      // THAY thế chỗ sequence: 1 bằng:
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
    });

    return this.buildSummary(userId, jobPostId);
  }

  // --- THÊM MỚI TRONG CLASS ApplicationsService
  // applications.service.ts

  // async setStageForCandidate(
  //   userId: number,
  //   jobPostId: number,
  //   next: Stage,
  //   note?: string,
  // ) {
  //   ensureStage(next);
  //
  //   const latest = await this.prisma.candidateStage.findFirst({
  //     where: { userId, jobPostId },
  //     orderBy: [{ enteredAt: 'desc' }, { sequence: 'desc' }],
  //     select: { stage: true },
  //   });
  //
  //   const from = (latest?.stage as Stage) ?? null;
  //   if (!canTransition(from, next)) {
  //     throw new ConflictException(
  //       `Cannot move from ${from ?? 'N/A'} → ${next}`,
  //     );
  //   }
  //
  //   // ⬇️ GHI NOTE VỀ RESUME PERSONAL (nếu có)
  //   if (note && note.trim()) {
  //     await this.prisma.resumePersonal.updateMany({
  //       where: { userId, jobPostId, deletedDate: null },
  //       data: { note },
  //     });
  //   }
  //
  //   const seq = await this.prisma.candidateStage.count({
  //     where: { userId, jobPostId, stage: next },
  //   });
  //
  //   // ⬇️ KHÔNG ghi note vào CandidateStage
  //   await this.prisma.candidateStage.create({
  //     data: {
  //       userId,
  //       jobPostId,
  //       stage: next,
  //       enteredAt: new Date(),
  //       sequence: seq + 1,
  //     },
  //   });
  //
  //   // ⬇️ KHÔNG truyền note vào buildSummary
  //   return this.buildSummary(userId, jobPostId);
  // }

  private async getApplicationId(
    userId: number,
    jobPostId: number,
  ): Promise<number> {
    const rp = await this.prisma.resumePersonal.findFirst({
      where: { userId, jobPostId, deletedDate: null },
      select: { id: true },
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
}
