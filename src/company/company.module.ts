import { Module } from '@nestjs/common';
import { CompanyService } from './company.service';
import { CompanyController } from './company.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { TokenService } from '../auth/token.service';
import { OpenRouterClient } from '../common-ai/openrouter.client';
import { HuggingFaceClient } from '../common-ai/huggingface.client';

@Module({
  controllers: [CompanyController],
  providers: [
    CompanyService,
    PrismaService,
    TokenService,
    OpenRouterClient,
    HuggingFaceClient,
  ],
})
export class CompanyModule {}
