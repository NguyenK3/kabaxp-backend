import { Module, Global } from '@nestjs/common';
import { z } from 'zod';

import { config } from 'dotenv';
import { existsSync } from 'fs';

if (existsSync('.env.local')) {
  config({ path: '.env.local', override: true });
} else if (existsSync('.env')) {
  config({ path: '.env', override: true });
}

// Helper: chuẩn hóa chuỗi PEM trong env (\\n -> \n)
const normalizePem = (v: unknown) =>
  typeof v === 'string' ? v.replace(/\\n/g, '\n').trim() : v;

// Helper: chuyển empty string -> undefined (tránh NaN cho port)
const emptyToUndef = (v: unknown) => (v === '' || v === null ? undefined : v);

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  // Nếu để PEM trong .env (1 dòng, có \\n), chuyển lại thành newline thật
  JWT_PRIVATE_KEY: z.preprocess(normalizePem, z.string().min(1)),
  JWT_PUBLIC_KEY: z.preprocess(normalizePem, z.string().min(1)),
  ACCESS_TOKEN_TTL: z.string().default('1m'),
  REFRESH_TOKEN_TTL: z.string().default('30d'),
  TOKEN_ISSUER: z.string().url(),

  SMTP_HOST: z.string(),
  SMTP_PORT: z
    .preprocess(emptyToUndef, z.coerce.number().int().positive())
    .default(587),
  SMTP_SECURE: z.coerce.boolean().default(false), // <-- bắt buộc coerce
  SMTP_USER: z.string().optional().nullable(),
  SMTP_PASS: z.string().optional().nullable(),
  MAIL_FROM: z
    .string()
    .email()
    .or(z.string().includes('<'))
    .default('no-reply@local'),

  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().url().optional(),
  LINKEDIN_CLIENT_ID: z.string().optional(),
  LINKEDIN_CLIENT_SECRET: z.string().optional(),
  LINKEDIN_REDIRECT_URI: z.string().url().optional(),
});

export type Env = z.infer<typeof envSchema>;

@Global()
@Module({
  providers: [
    { provide: 'ENV', useFactory: (): any => envSchema.parse(process.env) },
  ],
  exports: ['ENV'],
})
export class ConfigModule {}
