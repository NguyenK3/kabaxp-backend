import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

type CreateBankInput = {
  title: string;
  isActive: boolean;
  // createdById: number;
};

@Injectable()
export class QuestionBanksService {
  constructor(private prisma: PrismaService) {}

  /**
   * Tạo QuestionBank — Prisma yêu cầu createdById, nên bắt buộc truyền vào.
   * Controller gọi: svc.create({ title, isActive, createdById })
   */
  create(dto: CreateBankInput, userId: number) {
    const { title, isActive } = dto;
    return this.prisma.questionBank.create({
      data: { title, isActive, createdById: userId },
    });
  }

  searchByTitle(title: string, createdById: number) {
    return this.prisma.questionBank.findFirst({
      where: {
        createdById,
        title: {
          contains: title,
          mode: 'insensitive',
        },
      },
      include: {
        questions: {
          orderBy: { id: 'asc' },
        },
      },
    });
  }

  /**
   * Lấy 1 QuestionBank kèm danh sách Question trực thuộc (one-to-many).
   * Quan hệ này là Question[] nên:
   *  - KHÔNG có orderIndex → sắp theo id cho ổn định.
   *  - KHÔNG include { question: true } (chỉ dùng khi có bảng nối).
   */
  // question-banks.service.ts
  get(id: number, createdById?: number) {
    return this.prisma.questionBank.findFirst({
      where: {
        id,
        ...(createdById ? { createdById } : {}),
      },
      include: {
        questions: {
          orderBy: { id: 'asc' },
        },
      },
    });
  }

  /**
   * Gắn danh sách câu hỏi vào bank:
   * Với quan hệ one-to-many (Question → bankId), ta chỉ cần connect từng Question.
   * orderIndex trong DTO sẽ bị bỏ qua vì model Question không có cột này.
   */
  async attachQuestions(
    bankId: number,
    items: { questionId: number; orderIndex: number }[],
  ) {
    // Kết nối các question được chỉ định về bankId (không "thay thế toàn bộ" để tránh vi phạm NOT NULL nếu có)
    await this.prisma.$transaction(
      items.map((x) =>
        this.prisma.question.update({
          where: { id: x.questionId },
          data: { bank: { connect: { id: bankId } } },
        }),
      ),
    );

    // Trả về bank sau khi gắn, kèm danh sách Question
    return this.prisma.questionBank.findUnique({
      where: { id: bankId },
      include: {
        questions: {
          orderBy: { id: 'asc' },
        },
      },
    });
  }
}
