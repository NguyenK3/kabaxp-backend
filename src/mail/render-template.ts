import fs from 'node:fs/promises';
import path from 'node:path';
import Handlebars from 'handlebars';

export type JobAlertEmailJob = {
  title: string;
  companyName: string;
  url: string;
  location?: string | null;
  salaryText?: string | null;
  tags?: string[]; // ['Node.js', 'NestJS']
  score?: number | null; // 0..100
  postedAtText?: string | null;
};

export type JobAlertEmailData = {
  today: string; // '25/12/2025'
  year: number; // 2025
  queryText: string; // 'Senior'
  topK: number; // 3
  searchCount: number; // 6
  viewAllUrl: string;
  preferencesUrl: string;
  unsubscribeUrl: string;
  jobs: JobAlertEmailJob[];
};

let cached: Handlebars.TemplateDelegate<JobAlertEmailData> | null = null;

export async function renderJobAlertsEmailHtml(
  data: JobAlertEmailData,
): Promise<string> {
  if (!cached) {
    const filePath = path.join(
      process.cwd(),
      'src',
      'mail',
      'templates',
      'job-alerts.hbs',
    );
    const templateStr = await fs.readFile(filePath, 'utf8');

    // (Optional) helper để cắt chữ, format...
    Handlebars.registerHelper('clamp', (s: unknown, n: unknown) => {
      const str = typeof s === 'string' ? s : '';
      const len = typeof n === 'number' ? n : Number(n);
      if (!Number.isFinite(len) || len <= 0) return str;
      return str.length > len ? `${str.slice(0, len)}…` : str;
    });

    cached = Handlebars.compile<JobAlertEmailData>(templateStr, {
      strict: true,
    });
  }

  return cached(data);
}
