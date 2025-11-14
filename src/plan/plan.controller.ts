import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { createPlanSchema, updatePlanSchema } from '../shared/zod';
import * as planSchema from './schema/plan.schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
@Controller('plans')
export class PlansController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.plan.findMany({ orderBy: { updatedAt: 'desc' } });
  }

  @Post()
  create(
    @Body(new ZodValidationPipe(createPlanSchema))
    body: planSchema.TCreatePlan,
  ) {
    return this.prisma.plan.create({ data: body });
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updatePlanSchema))
    body: planSchema.TUpdatePlan,
  ) {
    return this.prisma.plan.update({ where: { id: Number(id) }, data: body });
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.prisma.plan.delete({ where: { id: Number(id) } });
  }
}
