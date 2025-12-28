// job-post-embedding.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EmbeddingsClient } from '../common-ai/embeddings.client';
import { buildJobEmbeddingText } from './job-embedding.util';

function toSafeText(value: unknown): string | null {
  if (value === null || value === undefined) return null;

  if (typeof value === 'string') return value;
  if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    return value.toString();
  }

  // Nếu là Error thì ưu tiên message (không dùng String(err))
  if (value instanceof Error) {
    return value.message || 'Error';
  }

  // object/array
  try {
    const json = JSON.stringify(value);
    // JSON.stringify có thể trả undefined cho một số trường hợp (vd: function)
    return json;
  } catch {
    // Tránh String(object) để không ra "[object Object]"
    return null;
  }
}

function toErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

@Injectable()
export class JobPostEmbeddingService {
  private readonly logger = new Logger(JobPostEmbeddingService.name);

  // bge-m3 = 1024. Nếu bạn dùng model khác thì sửa.
  private readonly DIM = 1024;

  constructor(
    private readonly prisma: PrismaService,
    private readonly embeddings: EmbeddingsClient,
  ) {}

  /**
   * Build text -> embed -> upsert vào bảng "JobPostEmbeddings"
   */
  async upsertJobEmbedding(jobPostId: number): Promise<void> {
    // Lấy dữ liệu theo schema hiện tại của bạn
    const jobPost = await this.prisma.jobPost.findUnique({
      where: { id: jobPostId },
      include: {
        company: true,
        jobDescription: {
          include: {
            job: true, // model Job (map "Jobs")
          },
        },
      },
    });

    if (!jobPost) {
      throw new Error(`JobPost not found: ${jobPostId}`);
    }

    const job = jobPost.jobDescription?.job;
    if (!job) {
      throw new Error(`Job not found for JobPost: ${jobPostId}`);
    }

    // Title nằm ở Job.nameJob theo schema của bạn
    const title = job.nameJob ?? `JobPost#${jobPostId}`;

    // Skills: ưu tiên Job.skills (Json array) + fallback primitiveSkills (string)
    const skillsFromJobJson = job.skills ?? null;
    const skillsFromPrimitive = jobPost.jobDescription?.primitiveSkills ?? null;

    // Summary: ưu tiên Job.summaryJob, kết hợp JD describeJob/requirements
    const summary = job.summaryJob ?? null;
    const locText = toSafeText(jobPost.company?.location);
    const text = buildJobEmbeddingText({
      title,
      companyName: jobPost.company?.name ?? null,
      location: locText,
      salaryMin: job.salaryFrom ?? null,
      salaryMax: job.salaryTo ?? null,
      level:
        job.experienceYearsMin || job.experienceYearsMax
          ? `Experience: ${job.experienceYearsMin ?? ''}-${job.experienceYearsMax ?? ''} years`
          : null,
      // build util nhận unknown => OK
      skills: skillsFromJobJson ?? skillsFromPrimitive,
      summary,
      describeJob: jobPost.jobDescription?.describeJob ?? null,
      requirements: jobPost.jobDescription?.requirementMandatory ?? null,
    });

    const vectors = await this.embeddings.embed([text]); // IMPORTANT: string[]
    const embedding = vectors[0];

    if (!embedding || embedding.length !== this.DIM) {
      throw new Error(
        `Invalid embedding dim: got ${embedding?.length ?? 0}, expected ${this.DIM}`,
      );
    }

    // Upsert bằng SQL để tránh lỗi typings "upsert"
    const vectorLiteral = `[${embedding.join(',')}]`;

    await this.prisma.$executeRaw`
      INSERT INTO "JobPostEmbeddings" ("jobPostId", "embedding")
      VALUES (${jobPostId}, ${vectorLiteral}::vector)
      ON CONFLICT ("jobPostId")
      DO UPDATE SET
        "embedding" = EXCLUDED."embedding",
        "updatedAt" = NOW();
    `;
  }

  async embedQuery(text: string): Promise<number[]> {
    const vectors = await this.embeddings.embed([text]);
    const embedding = vectors[0];

    if (!embedding || embedding.length !== this.DIM) {
      throw new Error(
        `Invalid query embedding dim: got ${embedding?.length ?? 0}, expected ${this.DIM}`,
      );
    }
    return embedding;
  }

  /**
   * Vector search trả về jobPostId + score (0..1)
   */
  async vectorSearch(params: {
    embedding: number[];
    limit: number;
    excludeJobPostIds?: number[];
    onlyActive?: boolean;
  }): Promise<Array<{ jobPostId: number; score: number }>> {
    const {
      embedding,
      limit,
      excludeJobPostIds = [],
      onlyActive = true,
    } = params;

    const vectorLiteral = `[${embedding.join(',')}]`;

    try {
      const rows = await this.prisma.$queryRaw<
        Array<{ jobPostId: number; score: number }>
      >`
        SELECT e."jobPostId" as "jobPostId",
               1 - (e."embedding" <=> ${vectorLiteral}::vector) as score
        FROM "JobPostEmbeddings" e
        JOIN "JobPosts" p ON p."id" = e."jobPostId"
        WHERE (${onlyActive} = false OR p."status" = 'OPEN')
          AND (
            array_length(${excludeJobPostIds}::int[], 1) IS NULL
            OR e."jobPostId" <> ALL(${excludeJobPostIds}::int[])
          )
        ORDER BY e."embedding" <=> ${vectorLiteral}::vector
        LIMIT ${limit};
      `;

      return rows;
    } catch (err: unknown) {
      this.logger.error(`vectorSearch failed: ${toErrorMessage(err)}`);
      throw err;
    }
  }

  /**
   * tiện ích: dùng khi create/update jobPost, gọi fire-and-forget
   */
  upsertJobEmbeddingAsync(jobPostId: number) {
    this.upsertJobEmbedding(jobPostId).catch((err: unknown) => {
      this.logger.error(
        `upsertJobEmbeddingAsync failed for jobPostId=${jobPostId}: ${toErrorMessage(err)}`,
      );
    });
  }

  async embedQueryText(queryText: string): Promise<number[]> {
    const text = queryText.trim();
    const vectors = await this.embeddings.embed([text]); // embeddings.embed nhận string[]
    return vectors[0];
  }
}
