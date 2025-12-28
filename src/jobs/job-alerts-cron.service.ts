// job-alerts-cron.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import Handlebars from 'handlebars';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { JobPostEmbeddingService } from './job-post-embedding.service';

function toErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

function uniq(arr: string[]): string[] {
  return Array.from(new Set(arr.filter(Boolean)));
}

function jsonSkillsToList(skills: unknown): string[] {
  if (!skills) return [];
  if (Array.isArray(skills)) return skills.map(String);
  if (typeof skills === 'string') return [skills];
  return [];
}

function splitTextSkills(s?: string | null): string[] {
  if (!s) return [];
  return s
    .split(/[,;|\n]/g)
    .map((x) => x.trim())
    .filter(Boolean);
}

function safeLower(x: string): string {
  return x.trim().toLowerCase();
}

function l2Normalize(v: number[]): number[] {
  let sumSq = 0;
  for (const x of v) sumSq += x * x;
  const norm = Math.sqrt(sumSq) || 1;
  return v.map((x) => x / norm);
}

function weightedMean(
  vectors: Array<{ v: number[]; w: number }>,
  dim: number,
): number[] | null {
  if (vectors.length === 0) return null;

  const acc: number[] = Array.from({ length: dim }, () => 0);
  let wsum = 0;

  for (const { v, w } of vectors) {
    if (!v || v.length !== dim) continue;
    for (let i = 0; i < dim; i++) acc[i] += v[i] * w;
    wsum += w;
  }

  if (wsum <= 0) return null;
  for (let i = 0; i < dim; i++) acc[i] /= wsum;

  return acc;
}

type SearchSignals = {
  seniority?: 'intern' | 'junior' | 'mid' | 'senior' | 'lead';
  roles: string[]; // e.g. ['backend', 'data', 'qa']
  keywords: string[]; // top query tokens (no counts)
};

function deriveSearchSignalsFromQueries(queries: string[]): SearchSignals {
  const q = queries.map((x) => x.toLowerCase());
  const joined = q.join(' | ');

  const roles: string[] = [];
  const addRole = (r: string, patterns: RegExp[]) => {
    if (patterns.some((p) => p.test(joined))) roles.push(r);
  };

  addRole('backend', [/backend/, /node\.?js/, /nestjs/, /api/, /microservice/]);
  addRole('data', [
    /data engineer/,
    /spark/,
    /lakehouse/,
    /etl/,
    /airflow/,
    /sql/,
  ]);
  addRole('qa', [
    /\bqa\b/,
    /\bqc\b/,
    /tester/,
    /automation test/,
    /jmeter/,
    /loadrunner/,
  ]);

  let seniority: SearchSignals['seniority'] | undefined;
  if (/\bintern\b|\bthực\s*tập\b/.test(joined)) seniority = 'intern';
  else if (/\bjunior\b|\bfresher\b/.test(joined)) seniority = 'junior';
  else if (/\bmid\b|\bmiddle\b/.test(joined)) seniority = 'mid';
  else if (/\blead\b|\bprincipal\b/.test(joined)) seniority = 'lead';
  else if (/\bsenior\b/.test(joined)) seniority = 'senior';

  const keywords = Array.from(new Set(q))
    .filter((x) => x.length >= 2)
    .slice(0, 8);

  return { seniority, roles: Array.from(new Set(roles)), keywords };
}

function inferJobRoleFromTitleAndSkills(
  title: string,
  skills: string[],
): string | null {
  const t = title.toLowerCase();
  const s = skills.map((x) => x.toLowerCase()).join(' ');

  if (
    /qa|qc|tester|test automation/.test(t) ||
    /jmeter|loadrunner|istqb/.test(s)
  )
    return 'qa';
  if (
    /data engineer|spark|lakehouse|etl/.test(t) ||
    /spark|airflow|delta lake/.test(s)
  )
    return 'data';
  if (
    /backend|node|nestjs|api|microservice/.test(t) ||
    /node\.?js|nestjs|postgres|redis|kafka/.test(s)
  )
    return 'backend';
  return null;
}

function inferJobSeniorityFromTitle(
  title: string,
): SearchSignals['seniority'] | undefined {
  const t = title.toLowerCase();
  if (/\bintern\b/.test(t)) return 'intern';
  if (/\bjunior\b|\bfresher\b/.test(t)) return 'junior';
  if (/\bmid\b|\bmiddle\b/.test(t)) return 'mid';
  if (/\blead\b|\bprincipal\b/.test(t)) return 'lead';
  if (/\bsenior\b/.test(t)) return 'senior';
  return undefined;
}

type Candidate = {
  userId: number;
  lastAt: Date;
  cnt: number;
  displayQueryText: string;
};

type Match = { jobPostId: number; score: number }; // score 0..1

type EmailJob = {
  jobPostId: number;

  title: string;
  companyName: string;
  url: string;
  location?: string | null;
  salaryText?: string | null;
  tags?: string[];
  score?: number | null; // 0..100
  postedAtText?: string | null;

  // content fields for CBF rerank + explain
  companyId?: number | null;
  skills?: string[];
  domain?: string | null;

  reasons?: string[];
};

type EmailData = {
  today: string;
  year: number;

  queryText: string; // “topic” hiển thị
  topK: number;
  searchCount: number;

  viewAllUrl: string;
  preferencesUrl: string;
  unsubscribeUrl: string;
  jobs: EmailJob[];
};

type UserCBFProfile = {
  userId: number;
  profileText: string;

  preferredSkills: string[]; // lowercased
  preferredDomains: string[]; // lowercased
  companyAffinity: Array<{
    companyId: number;
    companyName: string;
    count: number;
  }>;

  savedJobPostIds: number[];
  viewedJobPostIds: number[];

  searchSignals: SearchSignals;
};

@Injectable()
export class JobAlertsCronService {
  private readonly logger = new Logger(JobAlertsCronService.name);

  // ===== Candidate trigger =====
  private readonly THRESHOLD = 6; // số search trong WINDOW_HOURS để “bật” gửi
  private readonly WINDOW_HOURS = 24;

  // ===== Email output =====
  private readonly TOP_K = 5;

  // ===== CBF search + rerank =====
  private readonly CANDIDATE_MULTIPLIER = 6; // fetch TOP_K*mult then rerank
  private readonly MIN_SCORE = 0.12;

  private readonly SAVED_TAKE = Number(process.env.JOB_ALERTS_SAVED_TAKE ?? 20);
  private readonly VIEWED_TAKE = Number(
    process.env.JOB_ALERTS_VIEWED_TAKE ?? 30,
  );

  private readonly USE_PROFILE_EMBEDDING =
    (process.env.JOB_ALERTS_USE_PROFILE_EMBEDDING ?? '1') === '1';

  private readonly W_SAVED = Number(process.env.JOB_ALERTS_W_SAVED ?? 1.0);
  private readonly W_VIEWED = Number(process.env.JOB_ALERTS_W_VIEWED ?? 0.5);
  private readonly W_PROFILE = Number(process.env.JOB_ALERTS_W_PROFILE ?? 0.2);

  private readonly W_VEC = Number(process.env.JOB_ALERTS_W_VEC ?? 0.7);
  private readonly W_SKILL = Number(process.env.JOB_ALERTS_W_SKILL ?? 0.2);
  private readonly W_DOMAIN = Number(process.env.JOB_ALERTS_W_DOMAIN ?? 0.07);
  private readonly W_COMPANY = Number(process.env.JOB_ALERTS_W_COMPANY ?? 0.03);

  // ===== Cooldown =====
  private readonly COOLDOWN_MINUTES = Number(
    process.env.JOB_ALERTS_COOLDOWN_MINUTES ?? 2,
  );

  private readonly CBF_KEY = 'cbf:v2';

  // bge-m3 (JobPostEmbeddingService) = 1024
  private readonly EMBED_DIM = 1024;

  private compiled: Handlebars.TemplateDelegate<EmailData> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: MailService,
    private readonly jobEmbeddings: JobPostEmbeddingService,
  ) {}

  @Cron('*/1 * * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async handleCron() {
    const summary = await this.run();
    this.logger.log(
      `job alerts cron done: candidates=${summary.candidates} sent=${summary.sent} skippedCooldown=${summary.skippedCooldown} skippedNoJobs=${summary.skippedNoJobs} errors=${summary.errors}`,
    );
  }

  async runOnce() {
    return this.run();
  }

  async run(): Promise<{
    candidates: number;
    sent: number;
    skippedCooldown: number;
    skippedNoJobs: number;
    errors: number;
  }> {
    const cands = await this.findCandidates();

    let sent = 0;
    let skippedCooldown = 0;
    let skippedNoJobs = 0;
    let errors = 0;

    for (const c of cands) {
      try {
        const already = await this.wasSentRecently(c.userId, this.CBF_KEY);
        if (already) {
          skippedCooldown++;
          continue;
        }

        const user = await this.prisma.user.findUnique({
          where: { id: c.userId },
          select: {
            id: true,
            email: true,
            jobAlertsEnabled: true,
            summaryPersonal: true,
            descriptionPersonal: true,
          },
        });

        if (!user?.email) {
          this.logger.warn(`skip userId=${c.userId} (no email)`);
          continue;
        }
        if (user.jobAlertsEnabled === false) {
          this.logger.log(`skip userId=${c.userId} (jobAlertsEnabled=false)`);
          continue;
        }

        const profile = await this.buildCBFProfile({
          userId: c.userId,
          summaryPersonal: user.summaryPersonal ?? null,
          descriptionPersonal: user.descriptionPersonal ?? null,
        });

        const userEmbedding = await this.buildUserEmbedding(profile);
        if (!userEmbedding) {
          skippedNoJobs++;
          continue;
        }

        const matches = await this.vectorSearchByUserEmbedding(userEmbedding);
        if (matches.length === 0) {
          skippedNoJobs++;
          continue;
        }

        const jobsRaw = await this.loadJobsForEmail(matches);
        if (jobsRaw.length === 0) {
          skippedNoJobs++;
          continue;
        }

        const reranked = this.rerankAndExplain(jobsRaw, matches, profile);
        const diversified = this.diversify(reranked, {
          maxPerCompany: 2,
          maxPerRole: 3,
        });
        const jobsRanked = diversified.slice(0, this.TOP_K);

        if (jobsRanked.length === 0) {
          skippedNoJobs++;
          continue;
        }

        const displayTopic =
          this.pickDisplayTopic(profile) ||
          c.displayQueryText ||
          'Việc làm phù hợp';

        const html = this.renderEmailHtml({
          today: new Date().toLocaleDateString('vi-VN'),
          year: new Date().getFullYear(),
          queryText: displayTopic,
          topK: this.TOP_K,
          searchCount: c.cnt,
          viewAllUrl: this.buildViewAllUrl(displayTopic),
          preferencesUrl: this.buildPreferencesUrl(),
          unsubscribeUrl: this.buildUnsubscribeUrl(this.CBF_KEY),
          jobs: jobsRanked,
        });

        const subject = `Gợi ý việc làm phù hợp: ${displayTopic}`;
        await this.sendEmail({ to: user.email, subject, html });

        await this.logSent(c.userId, this.CBF_KEY, {
          cnt: c.cnt,
          topK: this.TOP_K,
          displayTopic,
          signals: {
            seniority: profile.searchSignals.seniority,
            roles: profile.searchSignals.roles,
            keywords: profile.searchSignals.keywords,
          },
          profile: {
            preferredDomains: profile.preferredDomains.slice(0, 8),
            preferredSkills: profile.preferredSkills.slice(0, 30),
            companyAffinity: profile.companyAffinity.slice(0, 6),
            savedCount: profile.savedJobPostIds.length,
            viewedCount: profile.viewedJobPostIds.length,
          },
        } as Prisma.InputJsonValue);

        sent++;
      } catch (err: unknown) {
        errors++;
        this.logger.error(
          `job alert failed userId=${c.userId}: ${toErrorMessage(err)}`,
        );
      }
    }

    return {
      candidates: cands.length,
      sent,
      skippedCooldown,
      skippedNoJobs,
      errors,
    };
  }

  // ============================================================
  // Candidate trigger (activity-based)
  // ============================================================
  private async findCandidates(): Promise<Candidate[]> {
    // Option A: schedule-based
    // - Lấy tất cả user bật job alerts
    // - Email trong schema của bạn là string (không nullable) => không check not null
    // - lastAt dùng updatedDate (theo schema của bạn)

    const rows = (await this.prisma.user.findMany({
      where: {
        jobAlertsEnabled: true,
        // Nếu muốn loại email rỗng thì dùng not: ''
        email: { not: '' },
      },
      select: {
        id: true,
        updatedDate: true,
      },
      orderBy: { updatedDate: 'desc' },
      take: 200,
    })) as Array<{ id: number; updatedDate: Date | null }>;

    const now = new Date();

    return rows.map((u) => ({
      userId: u.id,
      lastAt: u.updatedDate ?? now,
      cnt: 0,
      displayQueryText: 'Việc làm phù hợp',
    }));
  }

  private async getTopSearchQueries(userId: number): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<
      Array<{ queryText: string; cnt: number }>
    >(Prisma.sql`
      SELECT LOWER(TRIM("queryText")) AS "queryText",
             COUNT(*)::int AS "cnt"
      FROM "UserSearchEvents"
      WHERE "userId" = ${userId}
        AND "createdAt" >= (now() - interval '14 days')
        AND "queryText" IS NOT NULL
        AND LENGTH(TRIM("queryText")) >= 2
      GROUP BY LOWER(TRIM("queryText"))
      ORDER BY "cnt" DESC
      LIMIT 25;
    `);

    return rows.map((r) => r.queryText).filter(Boolean);
  }

  // ============================================================
  // Build CBF profile from saved/view + profile text + search signals
  // ============================================================
  private async buildCBFProfile(input: {
    userId: number;
    summaryPersonal: string | null;
    descriptionPersonal: string | null;
  }): Promise<UserCBFProfile> {
    const { userId, summaryPersonal, descriptionPersonal } = input;

    const saves = await this.prisma.jobPostSave.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: this.SAVED_TAKE,
      select: {
        jobPostId: true,
        jobPost: {
          select: {
            company: { select: { id: true, name: true } },
            jobDescription: {
              select: {
                primitiveSkills: true,
                job: {
                  select: {
                    domain: true,
                    skills: true,
                    nameJob: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const views = await this.prisma.jobPostView.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: this.VIEWED_TAKE,
      select: {
        jobPostId: true,
        jobPost: {
          select: {
            company: { select: { id: true, name: true } },
            jobDescription: {
              select: {
                primitiveSkills: true,
                job: {
                  select: {
                    domain: true,
                    skills: true,
                    nameJob: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const savedJobPostIds = saves.map((s) => s.jobPostId);
    const viewedJobPostIds = views.map((v) => v.jobPostId);

    const skills: string[] = [];
    const domains: string[] = [];

    const companyCounts = new Map<
      number,
      { companyId: number; companyName: string; count: number }
    >();

    const consumeJob = (x: {
      company: { id: number; name: string | null } | null;
      jobDescription: {
        primitiveSkills: string | null;
        job: {
          domain: string | null;
          skills: unknown;
          nameJob: string | null;
        } | null;
      } | null;
    }) => {
      const companyId = x.company?.id ?? null;
      const companyName = x.company?.name ?? null;

      if (companyId && companyName) {
        const cur = companyCounts.get(companyId) ?? {
          companyId,
          companyName,
          count: 0,
        };
        cur.count += 1;
        companyCounts.set(companyId, cur);
      }

      const job = x.jobDescription?.job;
      if (job?.domain) domains.push(safeLower(job.domain));

      skills.push(...jsonSkillsToList(job?.skills).map(safeLower));
      skills.push(
        ...splitTextSkills(x.jobDescription?.primitiveSkills).map(safeLower),
      );
    };

    for (const s of saves) consumeJob(s.jobPost);
    for (const v of views) consumeJob(v.jobPost);

    const preferredSkills = uniq(skills).slice(0, 80);
    const preferredDomains = uniq(domains).slice(0, 16);

    const companyAffinity = Array.from(companyCounts.values()).sort(
      (a, b) => b.count - a.count,
    );

    const topQueries = await this.getTopSearchQueries(userId);
    const searchSignals = deriveSearchSignalsFromQueries(topQueries);

    const profileParts: string[] = [];
    if (summaryPersonal) profileParts.push(`Summary: ${summaryPersonal}`);
    if (descriptionPersonal) profileParts.push(`Bio: ${descriptionPersonal}`);

    if (preferredDomains.length) {
      profileParts.push(`Preferred domains: ${preferredDomains.join(', ')}`);
    }
    if (preferredSkills.length) {
      profileParts.push(
        `Preferred skills: ${preferredSkills.slice(0, 30).join(', ')}`,
      );
    }

    // Không dùng count để reason, nhưng dùng query text để enrich profileText (CBF cold-start)
    if (topQueries.length) {
      profileParts.push(
        `Recent search topics: ${topQueries.slice(0, 12).join(', ')}`,
      );
    }

    return {
      userId,
      profileText: profileParts.join('\n'),
      preferredSkills,
      preferredDomains,
      companyAffinity,
      savedJobPostIds,
      viewedJobPostIds,
      searchSignals,
    };
  }

  // ============================================================
  // Build userEmbedding from saved/view embeddings (+ profile + search cold-start)
  // ============================================================
  private async buildUserEmbedding(
    profile: UserCBFProfile,
  ): Promise<number[] | null> {
    const vectors: Array<{ v: number[]; w: number }> = [];

    // 1) saved/view embeddings
    const savedEmbeddings = await this.fetchJobPostEmbeddings(
      profile.savedJobPostIds,
    );
    for (const v of savedEmbeddings.values())
      vectors.push({ v, w: this.W_SAVED });

    const viewedEmbeddings = await this.fetchJobPostEmbeddings(
      profile.viewedJobPostIds,
    );
    for (const v of viewedEmbeddings.values())
      vectors.push({ v, w: this.W_VIEWED });

    // 2) profile embedding
    if (this.USE_PROFILE_EMBEDDING && profile.profileText.trim().length >= 20) {
      const pvec = await this.jobEmbeddings.embedQuery(profile.profileText);
      if (pvec.length === this.EMBED_DIM)
        vectors.push({ v: pvec, w: this.W_PROFILE });
    }

    // 3) COLD-START: search embedding nếu saved/view trống
    if (savedEmbeddings.size === 0 && viewedEmbeddings.size === 0) {
      const topQueries = await this.getTopSearchQueries(profile.userId);

      // yêu cầu tối thiểu để search embedding có ý nghĩa
      if (topQueries.length >= 3) {
        const searchText = `Recent searches: ${topQueries.slice(0, 20).join(', ')}`;
        const svec = await this.jobEmbeddings.embedQuery(searchText);
        if (svec.length === this.EMBED_DIM) vectors.push({ v: svec, w: 1.0 });
      }
    }

    const mean = weightedMean(vectors, this.EMBED_DIM);
    if (!mean) return null;

    return l2Normalize(mean);
  }

  /**
   * Prisma không decode được type vector => dùng raw SQL, ép embedding::text để parse.
   * embedding::text format thường là: '[0.1,0.2,...]'
   */
  private async fetchJobPostEmbeddings(
    jobPostIds: number[],
  ): Promise<Map<number, number[]>> {
    const out = new Map<number, number[]>();
    const ids = uniq(jobPostIds.map(String)).map(Number);
    if (ids.length === 0) return out;

    const rows = await this.prisma.$queryRaw<
      Array<{ jobPostId: number; embeddingText: string }>
    >(Prisma.sql`
      SELECT "jobPostId"::int as "jobPostId",
        "embedding"::text as "embeddingText"
      FROM "JobPostEmbeddings"
      WHERE "jobPostId" = ANY(${ids}::int[]);
    `);

    for (const r of rows) {
      const vec = this.parseVectorText(r.embeddingText);
      if (vec && vec.length === this.EMBED_DIM) out.set(r.jobPostId, vec);
    }

    return out;
  }

  private parseVectorText(embeddingText: string): number[] | null {
    const s = embeddingText.trim();
    if (!s.startsWith('[') || !s.endsWith(']')) return null;

    const body = s.slice(1, -1).trim();
    if (!body) return null;

    const parts = body.split(',').map((x) => x.trim());

    const vec: number[] = Array.from({ length: parts.length }, (_, i) => {
      const n = Number(parts[i]);
      return n;
    });

    if (vec.some((n) => !Number.isFinite(n))) return null;
    return vec;
  }

  // ============================================================
  // Vector search by userEmbedding (CBF)
  // ============================================================
  private async vectorSearchByUserEmbedding(
    userEmbedding: number[],
  ): Promise<Match[]> {
    const limit = this.TOP_K * this.CANDIDATE_MULTIPLIER;

    const rows = await this.jobEmbeddings.vectorSearch({
      embedding: userEmbedding,
      limit,
      onlyActive: true,
      excludeJobPostIds: [],
    });

    return rows
      .filter((m) => m.score >= this.MIN_SCORE)
      .map((m) => ({ jobPostId: m.jobPostId, score: m.score }));
  }

  // ============================================================
  // Load job details for email
  // ============================================================
  private async loadJobsForEmail(matches: Match[]): Promise<EmailJob[]> {
    const ids = matches.map((m) => m.jobPostId);
    if (ids.length === 0) return [];

    const now = new Date();

    const posts = await this.prisma.jobPost.findMany({
      where: {
        id: { in: ids },
        OR: [{ validUntil: null }, { validUntil: { gte: now } }],
        AND: [{ OR: [{ status: 'OPEN' }, { status: null }] }],
      },
      select: {
        id: true,
        postedDate: true,
        status: true,
        validUntil: true,
        company: { select: { id: true, name: true, location: true } },
        jobDescription: {
          select: {
            primitiveSkills: true,
            job: {
              select: {
                nameJob: true,
                skills: true,
                domain: true,
                salaryFrom: true,
                salaryTo: true,
                currency: true,
              },
            },
          },
        },
      },
    });

    const byId = new Map(posts.map((p) => [p.id, p]));
    const out: EmailJob[] = [];

    for (const m of matches) {
      const p = byId.get(m.jobPostId);
      if (!p) continue;

      const job = p.jobDescription?.job;
      const title = job?.nameJob ?? `Job #${p.id}`;
      const companyName = p.company?.name ?? 'Công ty';

      const locationText =
        typeof p.company?.location === 'string' ? p.company.location : null;

      const currency = job?.currency ?? 'VND';
      const salaryFrom = job?.salaryFrom ?? null;
      const salaryTo = job?.salaryTo ?? null;

      let salaryText: string | null = null;
      if (salaryFrom != null && salaryTo != null) {
        salaryText = `${salaryFrom.toLocaleString('vi-VN')} - ${salaryTo.toLocaleString(
          'vi-VN',
        )} ${currency}`;
      } else if (salaryFrom != null) {
        salaryText = `Từ ${salaryFrom.toLocaleString('vi-VN')} ${currency}`;
      } else if (salaryTo != null) {
        salaryText = `Đến ${salaryTo.toLocaleString('vi-VN')} ${currency}`;
      }

      const skills = uniq([
        ...jsonSkillsToList(job?.skills),
        ...splitTextSkills(p.jobDescription?.primitiveSkills),
      ]);

      out.push({
        jobPostId: p.id,
        title,
        companyName,
        url: this.buildJobUrl(p.id),
        location: locationText,
        salaryText,
        tags: skills.slice(0, 10),
        score: Math.round(m.score * 100),
        postedAtText: p.postedDate ? this.relativeDaysText(p.postedDate) : null,
        companyId: p.company?.id ?? null,
        skills,
        domain: job?.domain ?? null,
      });
    }

    return out;
  }

  // ============================================================
  // CBF rerank + explain (content-based reasons with multi-factors)
  // ============================================================
  private rerankAndExplain(
    jobs: EmailJob[],
    matches: Match[],
    profile: UserCBFProfile,
  ): EmailJob[] {
    const baseScoreById = new Map<number, number>(
      matches.map((m) => [m.jobPostId, m.score]),
    );

    const topMatchId = matches[0]?.jobPostId;
    const anchor = jobs.find((j) => j.jobPostId === topMatchId);
    const anchorSkills = new Set((anchor?.skills ?? []).map(safeLower));
    const anchorDomain = anchor?.domain ? safeLower(anchor.domain) : '';

    const preferredSkills = new Set(profile.preferredSkills.map(safeLower));
    const preferredDomains = new Set(profile.preferredDomains.map(safeLower));

    const companyAffinityMap = new Map<number, number>();
    for (const c of profile.companyAffinity)
      companyAffinityMap.set(c.companyId, c.count);
    const maxCompanyCount = profile.companyAffinity[0]?.count ?? 0;

    const scored = jobs.map((j) => {
      const base = baseScoreById.get(j.jobPostId) ?? (j.score ?? 0) / 100;

      const jobSkills = (j.skills ?? []).map(safeLower);
      const overlapSkills = jobSkills.filter((s) => preferredSkills.has(s));
      const overlapCount = overlapSkills.length;

      const skillScore = Math.min(1, overlapCount / 6);

      const domain = j.domain ? safeLower(j.domain) : '';
      const domainScore = domain && preferredDomains.has(domain) ? 1 : 0;

      const ccount = j.companyId
        ? (companyAffinityMap.get(j.companyId) ?? 0)
        : 0;
      const companyScore =
        maxCompanyCount > 0 ? Math.min(1, ccount / maxCompanyCount) : 0;

      let anchorBoost = 0;
      if (anchorDomain && j.domain && safeLower(j.domain) === anchorDomain)
        anchorBoost += 0.05;
      const overlapAnchor = jobSkills.filter((s) => anchorSkills.has(s)).length;
      if (overlapAnchor >= 2) anchorBoost += 0.05;

      const final =
        this.W_VEC * base +
        this.W_SKILL * skillScore +
        this.W_DOMAIN * domainScore +
        this.W_COMPANY * companyScore +
        anchorBoost;

      const reasons = this.buildCBFReasons(
        j,
        {
          overlapSkills: overlapSkills.slice(0, 6),
          overlapCount,
          domainMatched: domainScore === 1,
          companyCount: ccount,
          baseVecScore01: base,
        },
        profile,
      );

      return {
        job: {
          ...j,
          reasons,
          score: Math.round(final * 100),
        },
        final,
      };
    });

    scored.sort((a, b) => b.final - a.final);
    return scored.map((x) => x.job);
  }

  private buildCBFReasons(
    job: EmailJob,
    ctx: {
      overlapSkills: string[];
      overlapCount: number;
      domainMatched: boolean;
      companyCount: number;
      baseVecScore01: number; // 0..1
    },
    profile: UserCBFProfile,
  ): string[] {
    const weighted: Array<{ w: number; text: string }> = [];

    // (A) Skill overlap
    if (ctx.overlapCount >= 2) {
      weighted.push({
        w: 0.95,
        text: `Trùng kỹ năng bạn quan tâm: ${ctx.overlapSkills.slice(0, 6).join(', ')}.`,
      });
    } else if (ctx.overlapCount === 1 && ctx.overlapSkills[0]) {
      weighted.push({
        w: 0.65,
        text: `Có kỹ năng bạn quan tâm: ${ctx.overlapSkills[0]}.`,
      });
    }

    // (B) Domain match
    if (ctx.domainMatched && job.domain) {
      weighted.push({
        w: 0.55,
        text: `Phù hợp lĩnh vực bạn quan tâm: ${job.domain}.`,
      });
    }

    // (C) Company affinity (from save/view)
    if (job.companyId && ctx.companyCount >= 2) {
      weighted.push({
        w: 0.5,
        text: `Bạn thường xem/lưu việc làm từ ${job.companyName}.`,
      });
    }

    // (D) Role & seniority signals (from searches, without counts)
    const s = profile.searchSignals;
    const jobRole = inferJobRoleFromTitleAndSkills(job.title, job.skills ?? []);
    const jobSeniority = inferJobSeniorityFromTitle(job.title);

    if (jobRole && s.roles.includes(jobRole)) {
      const roleLabel =
        jobRole === 'backend' ? 'Backend' : jobRole === 'data' ? 'Data' : 'QA';
      weighted.push({
        w: 0.45,
        text: `Bạn thường quan tâm nhóm vai trò ${roleLabel}.`,
      });
    }

    if (jobSeniority && s.seniority && jobSeniority === s.seniority) {
      const label =
        jobSeniority === 'senior'
          ? 'Senior'
          : jobSeniority === 'lead'
            ? 'Lead'
            : jobSeniority === 'mid'
              ? 'Mid-level'
              : jobSeniority === 'junior'
                ? 'Junior'
                : 'Intern';
      weighted.push({
        w: 0.42,
        text: `Phù hợp cấp bậc bạn thường tìm: ${label}.`,
      });
    }

    // (E) Vector similarity explanation (CBF core)
    if (ctx.baseVecScore01 >= 0.3) {
      weighted.push({
        w: 0.4,
        text: 'Nội dung mô tả tương đồng mạnh với hồ sơ và lịch sử tương tác của bạn.',
      });
    } else if (ctx.baseVecScore01 >= 0.18) {
      weighted.push({
        w: 0.25,
        text: 'Nội dung mô tả tương đồng với các chủ đề bạn quan tâm gần đây.',
      });
    }

    // Pick top 3 unique reasons
    weighted.sort((a, b) => b.w - a.w);
    const picked: string[] = [];
    const used = new Set<string>();

    for (const r of weighted) {
      const key = r.text.toLowerCase();
      if (used.has(key)) continue;
      picked.push(r.text);
      used.add(key);
      if (picked.length >= 3) break;
    }

    if (picked.length === 0) {
      picked.push(
        'Gợi ý này được chọn dựa trên mức độ tương đồng nội dung với hồ sơ của bạn.',
      );
    }

    return picked;
  }

  private pickDisplayTopic(profile: UserCBFProfile): string {
    if (profile.searchSignals.seniority === 'senior') return 'Senior';
    if (profile.preferredDomains[0]) return profile.preferredDomains[0];
    if (profile.preferredSkills[0]) return profile.preferredSkills[0];
    if (profile.companyAffinity[0]?.companyName)
      return profile.companyAffinity[0].companyName;
    return 'Việc làm phù hợp';
  }

  // ============================================================
  // Cooldown + log
  // ============================================================
  private async wasSentRecently(
    userId: number,
    queryHash: string,
  ): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<Array<{ ok: number }>>(Prisma.sql`
      SELECT 1 AS ok
      FROM "EmailNotificationLogs"
      WHERE "userId" = ${userId}
        AND "queryHash" = ${queryHash}
        AND "sentAt" > (now() - interval '${Prisma.raw(
          String(this.COOLDOWN_MINUTES),
        )} minutes')
        LIMIT 1;
    `);
    return rows.length > 0;
  }

  private async logSent(
    userId: number,
    queryHash: string,
    meta?: Prisma.InputJsonValue,
  ): Promise<void> {
    await this.prisma.emailNotificationLog.create({
      data: {
        userId,
        queryHash,
        sentAt: new Date(),
        meta,
      },
    });
  }

  // ============================================================
  // Email rendering
  // ============================================================
  private renderEmailHtml(data: EmailData): string {
    if (!this.compiled) {
      this.compiled = Handlebars.compile<EmailData>(this.getTemplate(), {
        strict: true,
      });
    }
    return this.compiled(data);
  }

  private getTemplate(): string {
    return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>Kaba Job Alerts</title>
</head>
<body style="margin:0; padding:0; background:whitesmoke;">
  <div style="display:none; max-height:0; overflow:hidden; opacity:0; color:transparent;">
    Gợi ý việc làm phù hợp dựa trên hồ sơ và hoạt động của bạn.
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:whitesmoke; padding:26px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="width:640px; max-width:100%; font-family:Open Sans, Roboto, sans-serif;">

          <tr><td style="padding:0 0 12px 0;">
            <div style="height:10px; border-radius:999px; background:linear-gradient(90deg,#22c55e,#06b6d4,#6366f1,#a855f7); opacity:0.9;"></div>
          </td></tr>

          <tr>
            <td style="background:white; border-radius:18px; box-shadow:0 12px 35px rgba(0,0,0,0.08); overflow:hidden;">
              <div style="padding:22px 22px 10px 22px;">
                <div style="display:flex; align-items:center; gap:10px;">
                  <div style="width:38px; height:38px; border-radius:14px; background:rgba(34,197,94,0.12); display:flex; align-items:center; justify-content:center; border:1px solid rgba(34,197,94,0.22);">
                    <span style="font-size:18px;">🔔</span>
                  </div>
                  <div>
                    <div style="font-weight:700; font-size:16px; color:#0f172a;">Kaba Job Alerts</div>
                    <div style="font-size:12px; color:#64748b;">{{today}}</div>
                  </div>
                </div>

                <div style="margin-top:14px; padding:12px 14px; background:linear-gradient(135deg, rgba(99,102,241,0.10), rgba(6,182,212,0.10)); border-radius:14px; border:1px solid rgba(148,163,184,0.25);">
                  <div style="font-size:12px; color:#475569;">Gợi ý theo Content-based Filtering</div>
                  <div style="font-size:15px; font-weight:700; color:#0f172a; margin-top:4px;">
                    {{queryText}}
                  </div>
                  <div style="margin-top:6px; font-size:12px; color:#64748b;">
                    Bạn đã tìm kiếm <b>{{searchCount}}</b> lần gần đây. Dưới đây là <b>{{topK}}</b> gợi ý phù hợp nhất.
                  </div>
                </div>

                <div style="margin-top:14px;">
                  <a href="{{viewAllUrl}}" style="display:inline-block; text-decoration:none; padding:10px 14px; border-radius:12px; background:#0f172a; color:white; font-weight:700; font-size:13px;">
                    Xem danh sách phù hợp
                  </a>
                  <a href="{{preferencesUrl}}" style="display:inline-block; text-decoration:none; padding:10px 14px; border-radius:12px; background:#f1f5f9; color:#0f172a; font-weight:700; font-size:13px; margin-left:8px;">
                    Cài đặt
                  </a>
                </div>

                <div style="margin-top:18px; font-weight:800; color:#0f172a;">Top gợi ý</div>
              </div>

              <div style="padding:0 12px 18px 12px;">
                {{#each jobs}}
                  <div style="background:#ffffff; border:1px solid rgba(148,163,184,0.22); border-radius:16px; padding:14px 14px; margin:10px 10px 0 10px; box-shadow:0 10px 20px rgba(15,23,42,0.04);">
                    <div style="display:flex; justify-content:space-between; gap:12px;">
                      <div>
                        <div style="font-weight:800; font-size:14px; color:#0f172a; line-height:1.35;">
                          <a href="{{url}}" style="color:#0f172a; text-decoration:none;">{{title}}</a>
                        </div>
                        <div style="margin-top:4px; font-size:12px; color:#475569;">
                          <b>{{companyName}}</b>
                          {{#if location}} · {{location}}{{/if}}
                          {{#if postedAtText}} · {{postedAtText}}{{/if}}
                        </div>
                        {{#if salaryText}}
                          <div style="margin-top:6px; font-size:12px; color:#0f172a;">
                            💰 {{salaryText}}
                          </div>
                        {{/if}}

                        {{#if reasons}}
                          <div style="margin-top:10px; font-size:12px; color:#475569; line-height:1.55;">
                            <div style="font-weight:800; color:#0f172a; margin-bottom:4px;">Vì sao gợi ý?</div>
                            <ul style="margin:0; padding-left:18px;">
                              {{#each reasons}}
                                <li style="margin:0 0 4px 0;">{{this}}</li>
                              {{/each}}
                            </ul>
                          </div>
                        {{/if}}

                        {{#if tags}}
                          <div style="margin-top:10px;">
                            {{#each tags}}
                              <span style="display:inline-block; font-size:11px; padding:4px 8px; border-radius:999px; background:#f1f5f9; color:#0f172a; margin:0 6px 6px 0; border:1px solid rgba(148,163,184,0.18);">
                                {{this}}
                              </span>
                            {{/each}}
                          </div>
                        {{/if}}
                      </div>

                      <div style="text-align:right; min-width:64px;">
                        {{#if score}}
                          <div style="display:inline-block; padding:6px 10px; border-radius:999px; background:rgba(34,197,94,0.12); border:1px solid rgba(34,197,94,0.20); font-size:12px; font-weight:800; color:#166534;">
                            {{score}}%
                          </div>
                        {{/if}}
                      </div>
                    </div>
                  </div>
                {{/each}}
              </div>

              <div style="padding:14px 22px 22px 22px; background:#0b1220;">
                <div style="color:#cbd5e1; font-size:12px; line-height:1.6;">
                  Bạn nhận email này vì đã bật Job Alerts hoặc đã tìm kiếm việc làm gần đây.
                  Nếu không muốn nhận nữa, bạn có thể
                  <a href="{{unsubscribeUrl}}" style="color:#93c5fd; text-decoration:underline;">hủy đăng ký</a>.
                </div>
                <div style="color:#64748b; font-size:12px; margin-top:10px;">
                  © {{year}} Kaba. All rights reserved.
                </div>
              </div>
            </td>
          </tr>

          <tr><td style="padding:12px 0 0 0; text-align:center; font-size:12px; color:#94a3b8;">
            Email được tạo tự động. Vui lòng không trả lời email này.
          </td></tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  // ============================================================
  // URLs + email send
  // ============================================================
  private buildJobUrl(jobPostId: number): string {
    const base = process.env.FRONTEND_URL ?? '';
    return `${base}/jobs/${jobPostId}`;
  }

  private buildViewAllUrl(topic: string): string {
    const base = process.env.FRONTEND_URL ?? '';
    const q = encodeURIComponent(topic);
    return `${base}/jobs?q=${q}`;
  }

  private buildPreferencesUrl(): string {
    const base = process.env.FRONTEND_URL ?? '';
    return `${base}/me/job-alerts`;
  }

  private buildUnsubscribeUrl(queryHash: string): string {
    const base = process.env.FRONTEND_URL ?? '';
    return `${base}/me/job-alerts?unsubscribe=1&hash=${encodeURIComponent(queryHash)}`;
  }

  private relativeDaysText(d: Date): string {
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (days <= 0) return 'Hôm nay';
    if (days === 1) return 'Hôm qua';
    return `${days} ngày trước`;
  }

  private diversify(
    jobs: EmailJob[],
    opts: { maxPerCompany: number; maxPerRole: number },
  ): EmailJob[] {
    const companyCnt = new Map<number, number>();
    const roleCnt = new Map<string, number>();

    const pick: EmailJob[] = [];

    for (const j of jobs) {
      const companyId = j.companyId ?? 0;
      const role =
        inferJobRoleFromTitleAndSkills(j.title, j.skills ?? []) ?? 'other';

      const c = companyCnt.get(companyId) ?? 0;
      const r = roleCnt.get(role) ?? 0;

      if (companyId && c >= opts.maxPerCompany) continue;
      if (r >= opts.maxPerRole) continue;

      pick.push(j);

      companyCnt.set(companyId, c + 1);
      roleCnt.set(role, r + 1);
    }

    return pick;
  }

  // ============================================================
  // Mail send (robust: supports send() or sendMail())
  // ============================================================
  private async sendEmail(params: {
    to: string;
    subject: string;
    html: string;
  }): Promise<void> {
    const { to, subject, html } = params;

    this.logger.log(
      `JobAlerts: sending email to=${to} subject="${subject}" htmlBytes=${Buffer.byteLength(
        html,
        'utf8',
      )}`,
    );

    const mailer = this.mailer as unknown as {
      send?: (to: string, subject: string, html: string) => unknown;
      sendMail?: (opts: {
        to: string;
        subject: string;
        html: string;
      }) => unknown;
    };

    try {
      if (typeof mailer.sendMail === 'function') {
        await Promise.resolve(mailer.sendMail({ to, subject, html }));
        this.logger.log(`JobAlerts: sendMail() OK to=${to}`);
        return;
      }

      if (typeof mailer.send === 'function') {
        await Promise.resolve(mailer.send(to, subject, html));
        this.logger.log(`JobAlerts: send() OK to=${to}`);
        return;
      }

      throw new Error('MailService does not implement send() or sendMail().');
    } catch (err: unknown) {
      this.logger.error(
        `JobAlerts: email send failed to=${to} subject="${subject}": ${toErrorMessage(
          err,
        )}`,
      );
      throw err;
    }
  }
}
