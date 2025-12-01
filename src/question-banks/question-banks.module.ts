import { Module } from '@nestjs/common';
import { QuestionBanksService } from './question-banks.service';
import { QuestionBanksController } from './question-banks.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { TokenService } from '../auth/token.service';

@Module({
  controllers: [QuestionBanksController],
  providers: [QuestionBanksService, PrismaService, TokenService],
})
export class QuestionBanksModule {}
