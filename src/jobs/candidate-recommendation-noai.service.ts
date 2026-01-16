import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { z } from 'zod';

import { PrismaService } from '../../prisma/prisma.service';
import { EmbeddingsClient } from '../common-ai/embeddings.client';
import { ChatMessage, OpenRouterClient } from '../common-ai/openrouter.client';
import { Prisma } from '../../generated/prisma/client';

type Filters = {
  limit: number;
  includeApplied: boolean;
  stages?: string[];
  minSkillCoverage?: number;
  excludeUserIds: number[];
  requireResumeParsing: boolean;
};

type RecommendedCandidate = {
  userId: number;
  displayName: string | null;
  email: string;
  phoneNumber: string | null;
  score: number; // 0..1
  contentScore: number; // 0..1
  embeddingScore?: number; // 0..1
  reasons?: string[];
  matchedSkills?: string[];
};

const LlmItemSchema = z.object({
  userId: z.number().int(),
  score: z.number().min(0).max(1).optional(),
  reasons: z.array(z.string()).optional(),
  matchedSkills: z.array(z.string()).optional(),
});
const LlmOutputSchema = z.array(LlmItemSchema);
type LlmItem = z.infer<typeof LlmItemSchema>;

@Injectable()
export class CandidateRecommendationNoAIService {
  private readonly logger = new Logger(CandidateRecommendationNoAIService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly embeddings: EmbeddingsClient,
    private readonly openrouter: OpenRouterClient,
  ) {}

  /**
   * Content-based filtering (Job description vs User.summaryPersonal/descriptionPersonal).
   * - Primary: TF-IDF cosine similarity.
   * - Optional: embeddings score (if embeddings service is available).
   * - Optional: LLM rerank (best-effort; strict JSON).
   *
   * Robust fallbacks:
   * - includeApplied=false but empty pool => relax CandidateStage filter.
   * - requireResumeParsing=true but empty pool => relax ResumeParsing filter.
   */
  async recommendCandidatesNoAI(
    jobPostId: number,
    filters: Filters,
  ): Promise<RecommendedCandidate[]> {
    const jobPost = await this.prisma.jobPost.findUnique({
      where: { id: jobPostId },
      select: {
        id: true,
        jobDescription: {
          select: {
            primitiveSkills: true,
            requirementMandatory: true,
            describeJob: true,
          },
        },
      },
    });

    if (!jobPost) throw new NotFoundException('JobPost not found');

    const jobText = [
      jobPost.jobDescription?.primitiveSkills,
      jobPost.jobDescription?.requirementMandatory,
      jobPost.jobDescription?.describeJob,
    ]
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .join('\n');

    if (!jobText.trim()) return [];

    // -----------------------------
    // 1) Candidate pool (Prisma where)
    // -----------------------------
    const baseWhere: Prisma.UserWhereInput = {
      deletedDate: null,
      ...(filters.excludeUserIds?.length
        ? { id: { notIn: filters.excludeUserIds } }
        : {}),
      ...(filters.includeApplied
        ? {}
        : { CandidateStage: { none: { jobPostId } } }),
    };

    // stages chỉ có ý nghĩa khi includeApplied=true
    const whereWithStage: Prisma.UserWhereInput =
      filters.includeApplied && filters.stages?.length
        ? {
            ...baseWhere,
            CandidateStage: {
              some: { jobPostId, stage: { in: filters.stages } },
            },
          }
        : baseWhere;

    const whereWithResume: Prisma.UserWhereInput = filters.requireResumeParsing
      ? { ...whereWithStage, ResumeParsing: { some: {} } }
      : whereWithStage;

    const selectUser = {
      id: true,
      displayName: true,
      email: true,
      phoneNumber: true,
      summaryPersonal: true,
      descriptionPersonal: true,
      ResumeParsing: {
        orderBy: { parsedAt: 'desc' as const },
        take: 1,
        select: { parsedData: true },
      },
    } satisfies Prisma.UserSelect;

    let users = await this.prisma.user.findMany({
      where: whereWithResume,
      select: selectUser,
      take: 800,
    });

    // Fallback A: includeApplied=false có thể làm pool rỗng
    if (!users.length && !filters.includeApplied) {
      this.logger.warn(
        `No users with includeApplied=false for jobPostId=${jobPostId}. Relax CandidateStage filter.`,
      );

      const { CandidateStage: _omit, ...relaxedWhere } = whereWithStage;

      const relaxedWhereWithResume: Prisma.UserWhereInput =
        filters.requireResumeParsing
          ? { ...relaxedWhere, ResumeParsing: { some: {} } }
          : relaxedWhere;

      users = await this.prisma.user.findMany({
        where: relaxedWhereWithResume,
        select: selectUser,
        take: 800,
      });
    }

    // Fallback B: requireResumeParsing=true có thể làm pool rỗng
    if (!users.length && filters.requireResumeParsing) {
      this.logger.warn(
        `No users with requireResumeParsing=true for jobPostId=${jobPostId}. Relax ResumeParsing filter.`,
      );
      users = await this.prisma.user.findMany({
        where: whereWithStage,
        select: selectUser,
        take: 800,
      });
    }

    if (!users.length) return [];

    // -----------------------------
    // 2) Build texts from User table (summary/description primary)
    // -----------------------------
    const candTexts = users.map((u) => {
      const parsed = u.ResumeParsing?.[0]?.parsedData;
      const parsedText = parsed ? JSON.stringify(parsed) : '';
      return [u.summaryPersonal ?? '', u.descriptionPersonal ?? '', parsedText]
        .filter((s) => typeof s === 'string' && s.trim().length > 0)
        .join('\n')
        .trim();
    });

    // -----------------------------
    // 3) Content-based scoring (TF-IDF cosine)
    // -----------------------------
    const contentScores = contentBasedScores(jobText, candTexts);

    // -----------------------------
    // 4) Optional embeddings score (best-effort)
    // -----------------------------
    let embeddingScores: number[] | null = null;
    try {
      const [jobVec] = await this.embeddings.embed([jobText]);
      const candVecs = await this.embeddings.embed(
        candTexts.map((t) => (t.length ? t.slice(0, 5000) : '')),
      );
      embeddingScores = candVecs.map((v) => cosineDense(jobVec, v));
    } catch (e: unknown) {
      this.logger.warn(`Embeddings failed: ${getErrorMessage(e)}`);
    }

    const combined = users.map((u, idx) => {
      const contentScore = contentScores[idx] ?? 0;
      const emb = embeddingScores ? (embeddingScores[idx] ?? 0) : undefined;
      const score = clamp01(
        embeddingScores
          ? 0.75 * contentScore + 0.25 * (emb ?? 0)
          : contentScore,
      );
      return { user: u, idx, score, contentScore, embeddingScore: emb };
    });

    // -----------------------------
    // 5) Optional minSkillCoverage (token overlap heuristic)
    // -----------------------------
    const minSkillCoverage =
      typeof filters.minSkillCoverage === 'number'
        ? filters.minSkillCoverage
        : null;

    const jobTokenSet = new Set(tokenize(jobText));

    const filtered = combined.filter(({ idx }) => {
      if (!minSkillCoverage) return true;
      if (!jobTokenSet.size) return true;

      const candTokens = tokenize(candTexts[idx] ?? '');
      if (!candTokens.length) return false;

      let hit = 0;
      for (const t of candTokens) if (jobTokenSet.has(t)) hit++;
      const coverage = hit / Math.max(1, jobTokenSet.size);
      return coverage >= minSkillCoverage;
    });

    filtered.sort((a, b) => b.score - a.score);

    const preTop = filtered.slice(0, Math.max(60, filters.limit * 3));
    const baseTop: RecommendedCandidate[] = preTop
      .slice(0, filters.limit)
      .map((x) => ({
        userId: x.user.id,
        displayName: x.user.displayName,
        email: x.user.email,
        phoneNumber: x.user.phoneNumber,
        score: x.score,
        contentScore: x.contentScore,
        ...(typeof x.embeddingScore === 'number'
          ? { embeddingScore: x.embeddingScore }
          : {}),
      }));

    // -----------------------------
    // 6) Optional LLM rerank (best-effort). Never return [] if baseTop has items.
    // -----------------------------
    try {
      const topForLlm = preTop.slice(0, 30);
      if (topForLlm.length >= 5) {
        const system: ChatMessage = {
          role: 'system',
          content:
            'You are an ATS assistant. Return STRICT JSON only. Do not wrap in markdown. Output MUST be an array.',
        };

        const userMsg: ChatMessage = {
          role: 'user',
          content: JSON.stringify({
            job: jobText,
            candidates: topForLlm.map((t) => ({
              userId: t.user.id,
              displayName: t.user.displayName,
              email: t.user.email,
              summary: t.user.summaryPersonal ?? '',
              description: t.user.descriptionPersonal ?? '',
              contentScore: t.contentScore,
              embeddingScore:
                typeof t.embeddingScore === 'number' ? t.embeddingScore : null,
            })),
            instruction:
              'Rank and score candidates for this job. Return array: {userId, score(0..1), reasons(string[]), matchedSkills(string[])}.',
          }),
        };

        const raw = await this.openrouter.chat([system, userMsg]);
        const unknownParsed = safeJsonParse(raw);
        const parsed = LlmOutputSchema.safeParse(unknownParsed);

        if (parsed.success && parsed.data.length) {
          const llmMap = new Map<number, LlmItem>();
          for (const it of parsed.data) llmMap.set(it.userId, it);

          const merged: RecommendedCandidate[] = [];
          for (const base of baseTop) {
            const llm = llmMap.get(base.userId);
            if (!llm) continue;
            merged.push({
              ...base,
              score: clamp01(
                typeof llm.score === 'number' ? llm.score : base.score,
              ),
              reasons: llm.reasons?.slice(0, 6),
              matchedSkills: llm.matchedSkills?.slice(0, 15),
            });
          }

          if (merged.length) {
            merged.sort((a, b) => b.score - a.score);
            return merged.slice(0, filters.limit);
          }
        }
      }
    } catch (e: unknown) {
      this.logger.warn(
        `LLM rerank failed (fallback baseTop): ${getErrorMessage(e)}`,
      );
    }

    return baseTop;
  }
}

function getErrorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}

function clamp01(x: number): number {
  if (Number.isNaN(x)) return 0;
  return Math.max(0, Math.min(1, x));
}

function safeJsonParse(text: string): unknown {
  const cleaned = String(text)
    .replace(/^\s*```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned) as unknown;
}

function tokenize(text: string): string[] {
  const m = text.toLowerCase().match(/[\p{L}\p{N}]+/gu);
  if (!m) return [];
  return m.filter((t) => t.length >= 2);
}

function contentBasedScores(jobText: string, docs: string[]): number[] {
  const jobTokens = tokenize(jobText);
  const docTokens = docs.map((d) => tokenize(d));

  const df = new Map<string, number>();
  const allDocs = [jobTokens, ...docTokens];

  for (const tokens of allDocs) {
    const seen = new Set(tokens);
    for (const t of seen) df.set(t, (df.get(t) ?? 0) + 1);
  }

  const N = allDocs.length;
  const idf = (t: string) => Math.log((N + 1) / ((df.get(t) ?? 0) + 1)) + 1;

  const jobVec = tfidfVector(jobTokens, idf);
  return docTokens.map((tokens) => {
    if (!tokens.length) return 0;
    const vec = tfidfVector(tokens, idf);
    return clamp01(cosineSparse(jobVec, vec));
  });
}

function tfidfVector(
  tokens: string[],
  idf: (t: string) => number,
): Map<string, number> {
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);

  const len = tokens.length || 1;
  const vec = new Map<string, number>();

  for (const [t, c] of tf.entries()) vec.set(t, (c / len) * idf(t));
  return vec;
}

function cosineSparse(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;

  for (const v of a.values()) na += v * v;
  for (const v of b.values()) nb += v * v;

  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  for (const [k, v] of small.entries()) {
    const w = big.get(k);
    if (typeof w === 'number') dot += v * w;
  }

  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function cosineDense(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;

  const L = Math.min(a.length, b.length);
  for (let i = 0; i < L; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }

  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}
