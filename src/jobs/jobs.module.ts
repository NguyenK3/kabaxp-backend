import { Module } from '@nestjs/common';
import { JobsService } from './jobs.service';
import { JobsController } from './jobs.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';

@Module({
  controllers: [JobsController],
  providers: [JobsService, PrismaService, SubscriptionsService],
  exports: [JobsService, PrismaService],
})
export class JobsModule {}
