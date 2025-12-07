import { Module } from '@nestjs/common';
import { RecommendationAiController } from './recommendation-ai.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { RecommendationAIService } from './recommendation-ai.service';
import { OpenRouterClient } from '../common-ai/openrouter.client';
import { TokenService } from '../auth/token.service';
import { HuggingFaceClient } from '../common-ai/huggingface.client';
import { EmbeddingsClient } from '../common-ai/embeddings.client';

@Module({
  controllers: [RecommendationAiController],
  providers: [
    RecommendationAIService,
    PrismaService,
    OpenRouterClient,
    EmbeddingsClient,
    HuggingFaceClient,
    TokenService,
  ],
})
export class RecommendationAiModule {}
