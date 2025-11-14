import { Module } from '@nestjs/common';
import { SuggestService } from './suggest.service';
import { SuggestController } from './suggest.controller';
import { PrismaService } from '../../prisma/prisma.service';

@Module({
  controllers: [SuggestController],
  providers: [SuggestService, PrismaService],
})
export class SuggestModule {}
