import { Module } from '@nestjs/common';
import { CompanyService } from './company.service';
import { CompanyController } from './company.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { TokenService } from '../auth/token.service';
import { OpenRouterClient } from '../common-ai/openrouter.client';
import { HuggingFaceClient } from '../common-ai/huggingface.client';
import { EmbeddingsClient } from '../common-ai/embeddings.client';

@Module({
  controllers: [CompanyController],
  providers: [
    CompanyService,
    PrismaService,
    TokenService,
    OpenRouterClient,
    EmbeddingsClient,
    HuggingFaceClient,
  ],
})
export class CompanyModule {}
