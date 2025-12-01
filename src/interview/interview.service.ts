import { Injectable, NotFoundException } from '@nestjs/common';
import {
  FeedbackDecision as PFeedbackDecision,
  InterviewStageType as PStageType,
  InterviewStatus as PInterviewStatus,
  MeetingProvider as PMeetingProvider,
  NoteVisibility as PNoteVisibility,
  PanelRole as PPanelRole,
  InterviewLocationType,
  Prisma,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CalendarService } from './integrations/calendar/calendar.service';
import { InterviewQueue } from './interviews/queue/interview.queue';
import { InterviewKitService } from './interviews/kit/interview-kit.service';
import {
  TCreateInterview,
  TListQuery,
  TNote,
  TProposeSlots,
  TScheduleInterview,
  TSubmitFeedback,
} from './schema/interview.schema';
type InterviewFull = Prisma.InterviewGetPayload<{
  include: { assignments: true; questions: true; feedbacks: true };
}>;

@Injectable()
export class InterviewService {
  constructor(
    private prisma: PrismaService,
    private calendar: CalendarService,
    private queue: InterviewQueue,
    private kit: InterviewKitService,
  ) {}

  private currentUserId(): number {
    return 1;
  } // TODO: lấy từ auth

  // async create(dto: TCreateInterview) {
  //   return this.prisma.interview.create({
  //     data: {
  //       applicationId: dto.applicationId,
  //       jobPostId: dto.jobPostId ?? null,
  //       stageType: dto.stageType as PStageType,
  //       roundIndex: dto.roundIndex ?? 1,
  //       status: PInterviewStatus.PLANNING,
  //       timezone: dto.timezone,
  //       locationType: dto.locationType as InterviewLocationType, // dummy to keep ts satisfied? --> better approach below
  //       locationAddress: dto.locationAddress ?? null,
  //       consentRecording: false,
  //       createdById: this.currentUserId(),
  //       assignments: {
  //         create: dto.panel.map((p) => ({
  //           interviewerId: p.interviewerId,
  //           role: p.role as PPanelRole,
  //           required: p.required,
  //         })),
  //       },
  //     },
  //     include: { assignments: true },
  //   });
  // }

  async create(dto: TCreateInterview) {
    const created = await this.prisma.interview.create({
      data: {
        applicationId: dto.applicationId,
        jobPostId: dto.jobPostId ?? null,
        stageType: dto.stageType as PStageType,
        roundIndex: dto.roundIndex ?? 1,
        status: PInterviewStatus.PLANNING,
        timezone: dto.timezone,
        locationType: dto.locationType as InterviewLocationType,
        locationAddress: dto.locationAddress ?? null,
        consentRecording: false,
        createdById: this.currentUserId(),
        assignments: {
          create: dto.panel.map((p) => ({
            interviewerId: p.interviewerId,
            role: p.role as PPanelRole,
            required: p.required,
          })),
        },
      },
      include: { assignments: true },
    });

    // 1) Nếu có bank → seed usages từ bank
    if (dto.questionBankId) {
      await this.seedFromQuestionBank(created.id, Number(dto.questionBankId));
    } else {
      // fallback: chưa có bank → seed tự động vài câu hỏi đang active
      // fallback: chưa có bank → seed tự động vài câu hỏi mới nhất
      const used = await this.prisma.interviewQuestionUsage.count({
        where: { interviewId: created.id },
      });
      if (used === 0) {
        const qs = await this.prisma.question.findMany({
          select: { id: true },
          orderBy: { id: 'desc' },
          take: 8,
        });
        if (qs.length) {
          await this.prisma.interviewQuestionUsage.createMany({
            data: qs.map((q, i) => ({
              interviewId: created.id,
              questionId: q.id,
              orderIndex: i + 1,
            })),
          });
        }
      }
    }

    // 2) Sinh Kit cơ bản
    await this.kit.generateSnapshot(created.id);

    // 3) Nếu có rubricTemplateId → ghi đè phần rubric trong snapshot bằng template thật
    if (dto.rubricTemplateId) {
      await this.injectRubricSnapshot(created.id, Number(dto.rubricTemplateId));
    }

    return this.prisma.interview.findUniqueOrThrow({
      where: { id: created.id },
      include: { assignments: true, questions: true, feedbacks: true },
    });

    // // 4) Trả về đầy đủ cho FE
    // return this.prisma.interview.findUnique({
    //   where: { id: created.id },
    //   include: { assignments: true, questions: true, feedbacks: true },
    // });
  }

  async schedule(id: number, body: TScheduleInterview) {
    const iv = await this.prisma.interview.findUnique({ where: { id } });
    if (!iv) throw new NotFoundException('Interview not found');

    let meetingLink: string | null = null;
    let calendarEventId: string | null = null;

    if (body.createCalendarEvent) {
      const event = await this.calendar.createEventForInterview({
        interview: iv,
        provider: body.provider as PMeetingProvider,
        start: new Date(body.scheduledStart),
        end: new Date(body.scheduledEnd),
      });
      meetingLink = event.meetingLink ?? null;
      calendarEventId = event.eventId ?? null;
    }

    const updated = await this.prisma.interview.update({
      where: { id },
      data: {
        scheduledStart: new Date(body.scheduledStart),
        scheduledEnd: new Date(body.scheduledEnd),
        meetingProvider: body.provider as PMeetingProvider,
        meetingLink,
        calendarEventId,
        status: PInterviewStatus.SCHEDULED,
        updatedById: this.currentUserId(),
      },
    });

    await this.kit.generateSnapshot(updated.id);
    await this.queue.enqueueBeforeStartReminder(updated);
    await this.queue.enqueueFeedbackDueReminder(updated);

    return updated;
  }

  async submitFeedback(id: number, dto: TSubmitFeedback) {
    const interviewerId = this.currentUserId();

    const exists = await this.prisma.interviewFeedback.findFirst({
      where: { interviewId: id, interviewerId },
    });

    const payload: Prisma.InterviewFeedbackUncheckedCreateInput = {
      interviewId: id,
      interviewerId,
      overall: dto.overall,
      ratingsJson: (dto.ratings ?? undefined) as Prisma.InputJsonValue,
      reasons: dto.reasons ?? undefined,
      recommendation: dto.recommendation as PFeedbackDecision,
      ...(dto.submit ? { submittedAt: new Date(), lockVisible: true } : {}),
    };

    const saved = exists
      ? await this.prisma.interviewFeedback.update({
          where: { id: exists.id },
          data: payload,
        })
      : await this.prisma.interviewFeedback.create({ data: payload });

    return saved;
  }

  async listFeedback(interviewId: number) {
    const me = this.currentUserId();
    const my = await this.prisma.interviewFeedback.findFirst({
      where: { interviewId, interviewerId: me },
    });
    const canViewOthers = Boolean(my?.submittedAt);

    return this.prisma.interviewFeedback.findMany({
      where: canViewOthers
        ? { interviewId }
        : { interviewId, interviewerId: me },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addNote(interviewId: number, dto: TNote) {
    return this.prisma.interviewNote.create({
      data: {
        interviewId,
        authorId: this.currentUserId(),
        content: dto.content,
        atSecond: dto.atSecond ?? null,
        visibility: dto.visibility as PNoteVisibility,
      },
    });
  }

  async updateConsent(id: number, recording: boolean) {
    return this.prisma.interview.update({
      where: { id },
      data: { consentRecording: recording, updatedById: this.currentUserId() },
    });
  }

  async list(q: TListQuery) {
    const where: Prisma.InterviewWhereInput = {
      ...(q.applicationId && { applicationId: q.applicationId }),
      ...(q.jobPostId && { jobPostId: q.jobPostId }),
      ...(q.stage && { stageType: q.stage as PStageType }),
      ...(q.status && { status: { in: [...q.status] as PInterviewStatus[] } }),
    };

    return this.prisma.interview.findMany({
      where,
      orderBy: [{ scheduledStart: 'desc' }],
      take: q.pageSize,
      skip: (q.page - 1) * q.pageSize,
      include: { assignments: true, feedbacks: true },
    });
  }

  async proposeSlots(id: number, body: TProposeSlots) {
    const createMany = body.slots.map((s) => ({
      interviewId: id,
      authorId: this.currentUserId(),
      content: `Candidate proposes: ${s.start} → ${s.end}`,
      visibility: PNoteVisibility.TEAM,
    }));
    await this.prisma.interviewNote.createMany({ data: createMany });
    return { ok: true, proposed: body.slots.length };
  }

  // ==== (A) Helpers trong InterviewService ====

  // Seed từ QuestionBankQuestion
  // Seed từ QuestionBank (one-to-many: Question.bankId)
  private async seedFromQuestionBank(ivId: number, bankId: number) {
    // Lấy trực tiếp các câu hỏi thuộc bankId, không dùng bảng nối/orderIndex
    const qs = await this.prisma.question.findMany({
      where: { bankId },
      select: { id: true },
      orderBy: { id: 'asc' }, // ổn định, schema nào cũng có
    });
    if (!qs.length) return;

    await this.prisma.interviewQuestionUsage.deleteMany({
      where: { interviewId: ivId },
    });

    await this.prisma.interviewQuestionUsage.createMany({
      data: qs.map((q, idx) => ({
        interviewId: ivId,
        questionId: q.id,
        orderIndex: idx + 1, // tự đánh thứ tự
      })),
    });
  }

  // Nhúng rubric từ RubricTemplate vào kitSnapshotJson (snapshot 1 nguồn)
  // Chỉ chèn scaleMax từ RubricTemplate (schema không có 'criteria')
  private async injectRubricSnapshot(ivId: number, rubricTemplateId: number) {
    const rt = await this.prisma.rubricTemplate.findUnique({
      where: { id: rubricTemplateId },
      select: { scaleMax: true }, // chỉ lấy field tồn tại
    });
    if (!rt) return;

    const iv = await this.prisma.interview.findUnique({
      where: { id: ivId },
      select: { kitSnapshotJson: true },
    });

    const prev = (iv?.kitSnapshotJson ?? {}) as Record<string, unknown>;
    const next = {
      ...prev,
      rubric: {
        scaleMax: rt.scaleMax ?? 4,
        // criteria: [] // nếu sau này thêm model criteria, map tại đây
      },
    };

    await this.prisma.interview.update({
      where: { id: ivId },
      data: { kitSnapshotJson: next as Prisma.InputJsonValue },
    });
  }
}
