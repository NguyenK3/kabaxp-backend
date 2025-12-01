import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { z } from 'zod';
import { Prisma } from '../../generated/prisma/client';
import { CreateQuestionDto, UpdateQuestionDto } from '../shared/zod';

@Injectable()
export class QuestionsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Chọn QuestionBank mặc định để gắn vào Question khi tạo mới.
   * Ưu tiên:
   * 1) env DEFAULT_QUESTION_BANK_ID (nếu tồn tại trong DB)
   * 2) QuestionBank đầu tiên trong DB
   * 3) Nếu không có → throw (không tự tạo vì schema yêu cầu createdById).
   */
  private async resolveDefaultBankId(): Promise<number> {
    const envVal = Number(process.env.DEFAULT_QUESTION_BANK_ID);
    if (Number.isFinite(envVal) && envVal > 0) {
      const ok = await this.prisma.questionBank.findUnique({
        where: { id: envVal },
        select: { id: true },
      });
      if (ok) return ok.id;
    }

    const first = await this.prisma.questionBank.findFirst({
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    if (first) return first.id;

    throw new Error(
      'No QuestionBank found. Please create one first or set DEFAULT_QUESTION_BANK_ID.',
    );
  }

  /**
   * CREATE Question
   * - KHÔNG set isActive/roleTag vì model không có.
   * - Luôn connect tới một QuestionBank hợp lệ.
   */
  async create(dto: z.infer<typeof CreateQuestionDto>) {
    const bankId = await this.resolveDefaultBankId();

    return this.prisma.question.create({
      data: {
        text: dto.text,
        competencyKey: dto.competencyKey ?? null,
        bank: { connect: { id: bankId } },
      },
    });
  }

  /**
   * LIST Questions (search không phân biệt hoa thường)
   */
  list(opts: { q?: string }) {
    const where: Prisma.QuestionWhereInput | undefined = opts.q
      ? {
          text: {
            contains: opts.q,
            mode: Prisma.QueryMode.insensitive,
          },
        }
      : undefined;

    return this.prisma.question.findMany({
      where,
      orderBy: [{ id: 'desc' }],
      take: 100,
    });
  }

  /**
   * UPDATE Question
   * - Chỉ map field có thực trong model (bỏ roleTag/isActive).
   */
  update(id: number, dto: z.infer<typeof UpdateQuestionDto>) {
    return this.prisma.question.update({
      where: { id },
      data: {
        ...(dto.text !== undefined ? { text: dto.text } : {}),
        ...(dto.competencyKey !== undefined
          ? { competencyKey: dto.competencyKey }
          : {}),
      },
    });
  }
}
