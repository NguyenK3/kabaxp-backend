import { Injectable } from '@nestjs/common';
import { anonymizeCandidate, CandidateCV } from '../utils/anonymize-cv';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';

type InterviewWithRelations = Prisma.InterviewGetPayload<{
  include: {
    assignments: true;
    questions: { include: { question: true } };
  };
}>;

@Injectable()
export class InterviewKitService {
  constructor(private prisma: PrismaService) {}

  async generateSnapshot(interviewId: number): Promise<void> {
    const iv = await this.prisma.interview.findUnique({
      where: { id: interviewId },
      include: {
        assignments: true,
        questions: { include: { question: true } },
      },
    });

    if (!iv) return;

    // TODO: lấy JD/CV thực tế từ hệ thống
    const jd = { title: 'JD Placeholder', responsibilities: [] as string[] };
    const cvRaw: CandidateCV = {
      name: 'Candidate',
      email: 'hidden@example.com',
      phone: '***',
      skills: ['NestJS', 'SQL'],
    };

    const cv = anonymizeCandidate(cvRaw, /* anonymize= */ true);

    const rubric = this.loadRubricForInterview(iv);
    const questions = iv.questions
      .slice()
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((q) => ({
        id: q.questionId,
        text: q.question.text,
        competencyKey: q.question.competencyKey ?? undefined,
      }));

    const kit = {
      header: {
        stage: iv.stageType,
        timezone: iv.timezone,
        durationMin: this.estimateDuration(iv),
      },
      jd,
      cv,
      rubric,
      questions,
      fairnessChecklist: [
        'Tránh câu hỏi liên quan tuổi/tôn giáo/hôn nhân',
        'Đánh giá theo rubric, ghi lý do cho điểm thấp/cao',
      ],
    };

    await this.prisma.interview.update({
      where: { id: interviewId },
      data: { kitSnapshotJson: kit as unknown as Prisma.InputJsonValue },
    });
  }

  private loadRubricForInterview(_iv: InterviewWithRelations) {
    return {
      scaleMax: 4,
      criteria: [
        { key: 'problem_solving', label: 'Problem solving', description: '' },
        { key: 'system_design', label: 'System design', description: '' },
        { key: 'culture_add', label: 'Culture add', description: '' },
      ],
    };
  }

  private estimateDuration(iv: InterviewWithRelations): number {
    const start = iv.scheduledStart ? new Date(iv.scheduledStart) : null;
    const end = iv.scheduledEnd ? new Date(iv.scheduledEnd) : null;
    return start && end
      ? Math.max(15, Math.round((+end - +start) / 60000))
      : 60;
  }
}
