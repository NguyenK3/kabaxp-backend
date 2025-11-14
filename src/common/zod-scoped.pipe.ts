// common/zod-scoped.pipe.ts
import {
  ArgumentMetadata,
  BadRequestException,
  PipeTransform,
} from '@nestjs/common';
import { z, ZodType } from 'zod/v4';

class ZodScopedPipe implements PipeTransform {
  constructor(
    private schema: ZodType,
    private only: ArgumentMetadata['type'],
  ) {}

  transform(value: unknown, { type }: ArgumentMetadata) {
    if (type !== this.only) return value; // chỉ xử lý đúng loại
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.format());
    }
    return parsed.data;
  }
}

// Factory helpers giữ nguyên API cũ
export const ZodBody = (schema: ZodType) => new ZodScopedPipe(schema, 'body');
export const ZodParam = (schema: ZodType) => new ZodScopedPipe(schema, 'param');
export const ZodQuery = (schema: ZodType) => new ZodScopedPipe(schema, 'query');
