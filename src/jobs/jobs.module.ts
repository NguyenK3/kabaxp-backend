import { Module } from '@nestjs/common';
import { JobsService } from './jobs.service';
import { JobsController } from './jobs.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from '../auth/token.service';

@Module({
  controllers: [JobsController],
  providers: [
    JobsService,
    PrismaService,
    SubscriptionsService,
    JwtService,
    TokenService,
  ],
  exports: [JobsService, PrismaService],
})
export class JobsModule {}
