import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

type Filters = {
  limit: number;
  includeApplied: boolean;
  stages?: string[];
  minSkillCoverage?: number;
  excludeUserIds: number[];
  requireResumeParsing: boolean;
};

type CandidateResult = {
  userId: number;
  displayName: string | null;
  email: string;
  phoneNumber: string | null;
  score: number; // 0..100
  skillCoverage: number; // 0..1
  matchedSkills: string[];
  jobSkills: string[];
  latestStage: string | null;
};

@Injectable()
export class CandidateRecommendationNoAIService {
  constructor(private readonly prisma: PrismaService) {}

  async recommendCandidatesNoAI(jobPostId: number, filters: Filters) {
    // 1) Load jobPost + JD fields
    const jobPost = await this.prisma.jobPost.findUnique({
      where: { id: jobPostId },
      select: {
        id: true,
        jobDescription: {
          select: {
            primitiveSkills: true, // skill text :contentReference[oaicite:5]{index=5}
            requirementMandatory: true,
            describeJob: true,
          },
        },
      },
    });

    if (!jobPost) throw new NotFoundException('JobPost not found');

    const jobSkills = extractSkillsFromJD(
      jobPost.jobDescription.primitiveSkills ?? '',
      jobPost.jobDescription.requirementMandatory ?? '',
      jobPost.jobDescription.describeJob ?? '',
    );

    // 2) Candidate pool (hard filters)
    const users = await this.prisma.user.findMany({
      where: {
        deletedDate: null, // Users.deletedDate :contentReference[oaicite:6]{index=6}
        ...(filters.excludeUserIds.length
          ? { id: { notIn: filters.excludeUserIds } }
          : {}),
        ...(filters.requireResumeParsing
          ? { ResumeParsing: { some: {} } } // User.ResumeParsing relation :contentReference[oaicite:7]{index=7}
          : {}),
        ...(filters.includeApplied
          ? {}
          : {
              CandidateStage: {
                none: { jobPostId }, // loại user đã có stage trong job này :contentReference[oaicite:8]{index=8}
              },
            }),
      },
      select: {
        id: true,
        displayName: true,
        email: true,
        phoneNumber: true,
        summaryPersonal: true, // :contentReference[oaicite:9]{index=9}
        descriptionPersonal: true, // :contentReference[oaicite:10]{index=10}
        lastLoginAt: true, // :contentReference[oaicite:11]{index=11}
        ResumeParsing: {
          orderBy: { parsedAt: 'desc' }, // ResumeParsing.parsedAt :contentReference[oaicite:12]{index=12}
          take: 1,
          select: { parsedData: true, parsedAt: true },
        },
        CandidateStage: {
          where: { jobPostId },
          orderBy: [{ enteredAt: 'desc' }, { sequence: 'desc' }],
          take: 1,
          select: { stage: true, enteredAt: true },
        },
      },
      take: 800, // chặn cứng để tránh kéo quá nhiều (tune sau)
    });

    // 3) Score & rank
    const results: CandidateResult[] = [];
    for (const u of users) {
      const parsed = u.ResumeParsing[0]?.parsedData ?? null;

      const candidateSkills = extractSkillsFromCandidate(
        parsed,
        u.summaryPersonal ?? '',
        u.descriptionPersonal ?? '',
      );

      const { matchedSkills, coverage } = calcCoverage(
        jobSkills,
        candidateSkills,
      );

      if (
        filters.minSkillCoverage != null &&
        coverage < filters.minSkillCoverage
      ) {
        continue;
      }

      const score = scoreCandidate({
        coverage,
        matchedCount: matchedSkills.length,
        jobSkillCount: jobSkills.length,
        lastLoginAt: u.lastLoginAt ?? null,
      });

      const latestStage = u.CandidateStage[0]?.stage ?? null;
      if (filters.stages?.length) {
        if (!latestStage || !filters.stages.includes(latestStage)) continue;
      }

      results.push({
        userId: u.id,
        displayName: u.displayName,
        email: u.email,
        phoneNumber: u.phoneNumber,
        score,
        skillCoverage: coverage,
        matchedSkills,
        jobSkills,
        latestStage,
      });
    }

    results.sort((a, b) => b.score - a.score);

    return {
      jobPostId,
      jobSkillCount: jobSkills.length,
      count: results.length,
      results: results.slice(0, filters.limit),
    };
  }
}

/** ================== Helpers ================== */

function normalize(s: string) {
  return stripDiacritics(s)
    .toLowerCase()
    .replace(/[^a-z0-9+#.\-/ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripDiacritics(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function tokenizeSkillText(text: string): string[] {
  const t = normalize(text);
  if (!t) return [];

  // tách theo xuống dòng / dấu phẩy / bullet / chấm phẩy
  const rough = t
    .split(/[\n,;•-]+/g)
    .map((x) => x.trim())
    .filter(Boolean);

  // bổ sung token kiểu "nodejs", "nestjs", "c#", "c++", "react.js"
  const inline = Array.from(t.matchAll(/[a-z0-9][a-z0-9+#.\-/]{1,30}/g)).map(
    (m) => m[0],
  );

  return Array.from(new Set([...rough, ...inline]))
    .map((x) => x.trim())
    .filter((x) => x.length >= 2 && x.length <= 32);
}

function extractSkillsFromJD(
  primitiveSkills: string,
  requirementMandatory: string,
  describeJob: string,
) {
  // ưu tiên primitiveSkills vì schema mô tả nó là skill text :contentReference[oaicite:13]{index=13}
  const a = tokenizeSkillText(primitiveSkills);

  // requirement/describe thường là câu dài -> vẫn extract token nhưng nhẹ tay
  const b = tokenizeSkillText(requirementMandatory).slice(0, 80);
  const c = tokenizeSkillText(describeJob).slice(0, 80);

  // de-dup, ưu tiên primitiveSkills
  const all = [...a, ...b, ...c];
  return Array.from(new Set(all));
}

function extractSkillsFromCandidate(
  parsedData: unknown,
  summary: string,
  description: string,
) {
  const out: string[] = [];

  // 1) parsedData JSON (không biết shape nên flatten)
  flattenStrings(parsedData, out);

  // 2) profile text
  out.push(summary);
  out.push(description);

  return Array.from(new Set(out.flatMap(tokenizeSkillText)));
}

function flattenStrings(v: unknown, out: string[]) {
  if (v == null) return;

  if (typeof v === 'string') {
    out.push(v);
    return;
  }
  if (typeof v === 'number' || typeof v === 'boolean') return;

  if (Array.isArray(v)) {
    for (const it of v) flattenStrings(it, out);
    return;
  }

  if (typeof v === 'object') {
    for (const [, val] of Object.entries(v as Record<string, unknown>)) {
      flattenStrings(val, out);
    }
  }
}

function calcCoverage(jobSkills: string[], candidateSkills: string[]) {
  const cand = new Set(candidateSkills.map(normalize).filter(Boolean));
  const job = jobSkills.map(normalize).filter(Boolean);

  const matched: string[] = [];
  for (const s of job) {
    if (cand.has(s)) matched.push(s);
  }
  const coverage = job.length ? matched.length / job.length : 0;

  return { matchedSkills: matched, coverage };
}

function scoreCandidate(input: {
  coverage: number;
  matchedCount: number;
  jobSkillCount: number;
  lastLoginAt: Date | null;
}) {
  const { coverage, matchedCount, jobSkillCount, lastLoginAt } = input;

  // Base: coverage (0..1) -> (0..80)
  let score = 80 * coverage;

  // Bonus: số skill match (giảm dần theo jobSkillCount)
  score += Math.min(
    15,
    (matchedCount / Math.max(1, Math.min(10, jobSkillCount))) * 15,
  );

  // Activity bonus (0..5)
  if (lastLoginAt) {
    const days = (Date.now() - lastLoginAt.getTime()) / (1000 * 60 * 60 * 24);
    if (days <= 7) score += 5;
    else if (days <= 30) score += 3;
    else if (days <= 90) score += 1;
  }

  // clamp 0..100
  score = Math.max(0, Math.min(100, score));
  return Math.round(score * 100) / 100;
}
