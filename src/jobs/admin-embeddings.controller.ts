import { Body, Controller, Param, Post } from '@nestjs/common';
import { JobPostEmbeddingService } from './job-post-embedding.service';
import { VectorSearchBodySchema } from '../shared/zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import * as jobSchema from './schemas/job.schema';
import { PrismaService } from '../../prisma/prisma.service';
import { JobAlertsCronService } from './job-alerts-cron.service';

@Controller('admin/embeddings')
export class AdminEmbeddingsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobPostEmbeddingService: JobPostEmbeddingService,
    private readonly jobAlerts: JobAlertsCronService,
  ) {}

  /**
   * DEV ONLY
   * POST /admin/embeddings/job-post/:id
   */
  @Post('job-post/:id')
  async upsertJobPostEmbedding(@Param('id') id: string) {
    const jobPostId = Number(id);
    await this.jobPostEmbeddingService.upsertJobEmbedding(jobPostId);
    return {
      ok: true,
      jobPostId,
    };
  }

  /**
   * DEV ONLY
   * POST /admin/embeddings/vector-search
   */
  @Post('vector-search')
  async vectorSearch(
    @Body(new ZodValidationPipe(VectorSearchBodySchema))
    body: jobSchema.VectorSearchBody,
  ) {
    const embedding = await this.jobPostEmbeddingService.embedQuery(body.query);

    const matches = await this.jobPostEmbeddingService.vectorSearch({
      embedding,
      limit: body.limit,
      excludeJobPostIds: body.excludeJobPostIds ?? [],
      onlyActive: body.onlyActive,
    });

    const ids = matches.map((m) => m.jobPostId);
    if (ids.length === 0) {
      return { query: body.query, limit: body.limit, results: [] as unknown[] };
    }

    // Load job details để nhìn “recommendation” có đúng không
    const jobs = await this.prisma.jobPost.findMany({
      where: { id: { in: ids } },
      include: {
        company: true,
        jobDescription: { include: { job: true } },
      },
    });

    const byId = new Map(jobs.map((j) => [j.id, j]));

    return {
      query: body.query,
      limit: body.limit,
      results: matches.map((m) => {
        const j = byId.get(m.jobPostId);
        return {
          jobPostId: m.jobPostId,
          score: m.score,
          title: j?.jobDescription?.job?.nameJob ?? null,
          companyName: j?.company?.name ?? null,
          status: j?.status ?? null,
        };
      }),
    };
  }
}
