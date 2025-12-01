import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId } from '../common/current-user.decorator';
import { ZodQuery } from '../common/zod-scoped.pipe';
import { RecommendationAIService } from './recommendation-ai.service';
import {
  aiRecommendQuerySchema,
  bestJobsQuerySchema,
  topCompaniesQuerySchema,
} from '../shared/zod';
import { z } from 'zod';
import { JwtAccessGuard } from '../auth/guards/jwt.guard';

@Controller('recommendation-ai')
export class RecommendationAiController {
  constructor(
    private readonly recommendationAiService: RecommendationAIService,
  ) {}

  @Get()
  @UseGuards(JwtAccessGuard)
  async aiRecommend(
    @CurrentUserId() userId: number,
    @Query(ZodQuery(aiRecommendQuerySchema))
    q: z.infer<typeof aiRecommendQuerySchema>,
  ) {
    return this.recommendationAiService.recommendJobsForUser(userId, q.limit);
  }

  @Get('best')
  async bestJobs(
    @Query(ZodQuery(bestJobsQuerySchema))
    q: z.infer<typeof bestJobsQuerySchema>,
  ) {
    return this.recommendationAiService.bestJobsGlobal(
      q.limit,
      q.candidateLimit,
    );
  }

  @Get('companies/featured')
  topFeatured(
    @Query(ZodQuery(topCompaniesQuerySchema))
    q: z.infer<typeof topCompaniesQuerySchema>,
  ) {
    return this.recommendationAiService.topCompaniesFeatured(
      q.limit,
      q.candidateLimit,
    );
  }

  @Get('companies/reputable')
  topReputable(
    @Query(ZodQuery(topCompaniesQuerySchema))
    q: z.infer<typeof topCompaniesQuerySchema>,
  ) {
    return this.recommendationAiService.topCompaniesReputable(
      q.limit,
      q.candidateLimit,
    );
  }

  @Get('market/daily')
  async marketDaily(
    @Query(ZodQuery(bestJobsQuerySchema)) // hoặc schema riêng { candidateLimit?... }
    q: z.infer<typeof bestJobsQuerySchema>,
  ) {
    return this.recommendationAiService.marketDaily(q.candidateLimit);
  }
}
