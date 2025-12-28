// job-embedding.util.ts
function normalizeSkills(input: unknown): string[] {
  if (!input) return [];

  // case: string (vd: "NodeJS, React, PostgreSQL")
  if (typeof input === 'string') {
    return input
      .split(/[,;\n]/g)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  // case: string[]
  if (Array.isArray(input)) {
    return input.map((v) => String(v).trim()).filter(Boolean);
  }

  return [];
}

export function buildJobEmbeddingText(job: {
  title: string;
  companyName?: string | null;
  location?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  level?: string | null;
  skills?: unknown; // IMPORTANT: không ép string[]
  summary?: string | null;
  requirements?: string | null;
  describeJob?: string | null;
}) {
  const parts: string[] = [];

  parts.push(`Title: ${job.title}`);

  if (job.companyName) parts.push(`Company: ${job.companyName}`);
  if (job.location) parts.push(`Location: ${job.location}`);
  if (job.level) parts.push(`Level: ${job.level}`);

  if (job.salaryMin || job.salaryMax) {
    parts.push(`Salary: ${job.salaryMin ?? ''}-${job.salaryMax ?? ''}`);
  }

  const skills = normalizeSkills(job.skills);
  if (skills.length) parts.push(`Skills: ${skills.join(', ')}`);

  if (job.summary) parts.push(`Summary: ${job.summary}`);
  if (job.describeJob) parts.push(`Describe: ${job.describeJob}`);
  if (job.requirements) parts.push(`Requirements: ${job.requirements}`);

  return parts.join('\n');
}
