import { Module } from '@nestjs/common';
import { RecommendationAiController } from './recommendation-ai.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { RecommendationAIService } from './recommendation-ai.service';
import { OpenRouterClient } from '../common-ai/openrouter.client';
import { TokenService } from '../auth/token.service';

@Module({
  controllers: [RecommendationAiController],
  providers: [
    RecommendationAIService,
    PrismaService,
    OpenRouterClient,
    TokenService,
  ],
})
export class RecommendationAiModule {}
