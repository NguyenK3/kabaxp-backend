import 'dotenv/config';
import { EmbeddingsClient } from '../../common-ai/embeddings.client';
import { buildJobEmbeddingText } from '../job-embedding.util';
import { PrismaClient } from '../../../generated/prisma/client';
import 'dotenv/config'
import { PrismaPg } from '@prisma/adapter-pg';

function sleep(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

function toErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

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
  if (value instanceof Error) return value.message || 'Error';

  try {
    const json = JSON.stringify(value);
    return json;
  } catch {
    return null;
  }
}

async function upsertEmbeddingForJobPost(params: {
  prisma: PrismaClient;
  embeddings: EmbeddingsClient;
  jobPostId: number;
  dim: number;
}) {
  const { prisma, embeddings, jobPostId, dim } = params;

  const jobPost = await prisma.jobPost.findUnique({
    where: { id: jobPostId },
    include: {
      company: true,
      jobDescription: { include: { job: true } },
    },
  });

  if (!jobPost) throw new Error(`JobPost not found: ${jobPostId}`);

  const job = jobPost.jobDescription?.job;
  if (!job) throw new Error(`Job not found for JobPost: ${jobPostId}`);

  const title = job.nameJob ?? `JobPost#${jobPostId}`;

  const text = buildJobEmbeddingText({
    title,
    companyName: jobPost.company?.name ?? null,
    location: toSafeText(jobPost.company?.location),
    salaryMin: job.salaryFrom ?? null,
    salaryMax: job.salaryTo ?? null,
    level:
      job.experienceYearsMin || job.experienceYearsMax
        ? `Experience: ${job.experienceYearsMin ?? ''}-${job.experienceYearsMax ?? ''} years`
        : null,
    skills: (job.skills ?? jobPost.jobDescription?.primitiveSkills) as unknown,
    summary: job.summaryJob ?? null,
    describeJob: jobPost.jobDescription?.describeJob ?? null,
    requirements: jobPost.jobDescription?.requirementMandatory ?? null,
  });

  const vecs = await embeddings.embed([text]);
  const embedding = vecs[0];

  if (!embedding || embedding.length !== dim) {
    throw new Error(
      `Invalid embedding dim: got ${embedding?.length ?? 0}, expected ${dim}`,
    );
  }

  // Upsert bằng SQL (pgvector)
  const vectorLiteral = `[${embedding.join(',')}]`;

  await prisma.$executeRaw`
    INSERT INTO "JobPostEmbeddings" ("jobPostId", "embedding", "updatedAt")
    VALUES (${jobPostId}, ${vectorLiteral}::vector, NOW())
      ON CONFLICT ("jobPostId")
  DO UPDATE SET
      "embedding" = EXCLUDED."embedding",
             "updatedAt" = NOW();
  `;
}

async function main() {
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });
  const embeddings = new EmbeddingsClient();

  // bge-m3 = 1024; nếu bạn dùng model khác thì đổi cho khớp vector(N)
  const DIM = 1024;

  const BATCH_SIZE = Number(process.env.BACKFILL_BATCH_SIZE ?? 50);
  const SLEEP_MS = Number(process.env.BACKFILL_SLEEP_MS ?? 150);
  const MAX = Number(process.env.BACKFILL_MAX ?? 0); // 0 = chạy đến hết

  let processed = 0;

  try {
    while (true) {
      const rows = await prisma.$queryRaw<Array<{ id: number }>>`
        SELECT p."id"
        FROM "JobPosts" p
        LEFT JOIN "JobPostEmbeddings" e ON e."jobPostId" = p."id"
        WHERE e."jobPostId" IS NULL
        ORDER BY p."id" ASC
        LIMIT ${BATCH_SIZE};
      `;

      if (rows.length === 0) {
        console.log('Done. No more JobPosts without embeddings.');
        break;
      }

      for (const r of rows) {
        try {
          await upsertEmbeddingForJobPost({
            prisma,
            embeddings,
            jobPostId: r.id,
            dim: DIM,
          });
          processed += 1;
          console.log(`OK jobPostId=${r.id} processed=${processed}`);
        } catch (err: unknown) {
          console.error(`FAIL jobPostId=${r.id}: ${toErrorMessage(err)}`);
        }

        if (SLEEP_MS > 0) await sleep(SLEEP_MS);
        if (MAX > 0 && processed >= MAX) {
          console.log(`Reached BACKFILL_MAX=${MAX}. Stop.`);
          return;
        }
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(toErrorMessage(e));
  process.exit(1);
});
