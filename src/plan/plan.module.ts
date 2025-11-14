import { Module } from '@nestjs/common';
import { PlanService } from './plan.service';
import { PlansController } from './plan.controller';
import { PrismaService } from '../../prisma/prisma.service';

@Module({
  controllers: [PlansController],
  providers: [PlanService, PrismaService],
})
export class PlanModule {}
