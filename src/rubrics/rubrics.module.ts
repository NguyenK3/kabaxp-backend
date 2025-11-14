import { Module } from '@nestjs/common';
import { RubricsService } from './rubrics.service';
import { RubricsController } from './rubrics.controller';
import { PrismaService } from '../../prisma/prisma.service';

@Module({
  controllers: [RubricsController],
  providers: [RubricsService, PrismaService],
})
export class RubricsModule {}
