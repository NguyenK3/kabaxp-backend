import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { z } from 'zod';
import {
  CreateRubricTemplateDto,
  UpdateRubricTemplateDto,
} from '../shared/zod';

@Injectable()
export class RubricsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Tạo RubricTemplate:
   * - Prisma model hiện có: { id, title, scaleMax, language? }
   * - DTO có stageType/isActive nhưng model không có → chỉ dùng stageType để dựng title mặc định.
   */
  async create(dto: z.infer<typeof CreateRubricTemplateDto>) {
    const title = `Rubric - ${dto.stageType ?? 'General'}`;

    return this.prisma.rubricTemplate.create({
      data: {
        title,
        scaleMax: dto.scaleMax ?? 4,
        // language: có thể bổ sung từ DTO nếu bạn muốn, ở đây bỏ trống để theo schema hiện tại
        criteria: {
          create: dto.criteria.map((c) => ({
            key: c.key,
            label: c.label,
            description: c.description ?? null,
            // ⚠️ KHÔNG có orderIndex trong model criteria → không set
          })),
        },
      },
      // ⚠️ KHÔNG orderBy theo orderIndex (model không có) → dùng id cho ổn định
      include: { criteria: { orderBy: { id: 'asc' } } },
    });
  }

  /**
   * Cập nhật RubricTemplate:
   * - Chỉ cập nhật field có thật trong Prisma model (scaleMax / title nếu muốn).
   * - Nếu có gửi criteria → replace-all cho rõ ràng.
   */
  async update(id: number, dto: z.infer<typeof UpdateRubricTemplateDto>) {
    // Chọn field rõ ràng để tránh "unsafe assignment"
    const base = await this.prisma.rubricTemplate.findUnique({
      where: { id },
      select: { id: true, title: true, scaleMax: true, language: true },
    });
    if (!base) {
      // Ném Error chuẩn, không gán error kiểu any
      throw new Error('Rubric not found');
    }

    // Cập nhật scalar an toàn (model KHÔNG có stageType/isActive)
    await this.prisma.rubricTemplate.update({
      where: { id },
      data: {
        scaleMax: dto.scaleMax ?? base.scaleMax,
        // title: bạn có thể mở rộng DTO để cho phép đổi tiêu đề, hiện giữ nguyên
      },
    });

    // Nếu có criteria → thay toàn bộ
    if (dto.criteria && dto.criteria.length > 0) {
      await this.prisma.rubricCriterionTemplate.deleteMany({
        where: { rubricId: id },
      });
      await this.prisma.rubricCriterionTemplate.createMany({
        data: dto.criteria.map((c) => ({
          rubricId: id,
          key: c.key,
          label: c.label,
          description: c.description ?? null,
          // ⚠️ KHÔNG set orderIndex vì model không có
        })),
      });
    }

    return this.prisma.rubricTemplate.findUnique({
      where: { id },
      include: { criteria: { orderBy: { id: 'asc' } } }, // tránh orderIndex
    });
  }

  async get(id: number) {
    return this.prisma.rubricTemplate.findUnique({
      where: { id },
      include: { criteria: { orderBy: { id: 'asc' } } },
    });
  }
}
