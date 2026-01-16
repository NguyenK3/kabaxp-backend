import { Module } from '@nestjs/common';
import { JobsService } from './jobs.service';
import { JobsController } from './jobs.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from '../auth/token.service';
import { JobPostEmbeddingService } from './job-post-embedding.service';
import { EmbeddingsClient } from '../common-ai/embeddings.client';
import { AdminEmbeddingsController } from './admin-embeddings.controller';
import { JobAlertsCronService } from './job-alerts-cron.service';
import { AdminJobAlertsController } from './admin-job-alerts.controller';
import { OpenRouterClient } from '../common-ai/openrouter.client';
import { CandidateRecommendationNoAIService } from './candidate-recommendation-noai.service';

@Module({
  controllers: [
    JobsController,
    AdminEmbeddingsController,
    AdminJobAlertsController,
  ],
  providers: [
    JobsService,
    JobPostEmbeddingService,
    JobAlertsCronService,
    EmbeddingsClient,
    OpenRouterClient,
    PrismaService,
    SubscriptionsService,
    JwtService,
    TokenService,
    CandidateRecommendationNoAIService,
  ],
  exports: [JobsService, PrismaService],
})
export class JobsModule {}
