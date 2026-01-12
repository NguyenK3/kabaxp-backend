import { z } from 'zod/v4';

const openRouterConfigSchema = z.object({
  OPENROUTER_API_KEY: z.string().min(20),
  OPENROUTER_MODEL: z.string().default('openai/gpt-oss-120b:free'),
  OPENROUTER_FALLBACK_MODELS: z
    .string()
    .optional()
    .transform((v) =>
      v
        ? v
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
        : [],
    ),
  OPENROUTER_BASE_URL: z.string().default('https://openrouter.ai/api/v1'),

  // ✅ Zod v4: dùng z.url() thay vì z.string().url()
  APP_HTTP_REFERER: z.url().optional(),

  APP_TITLE: z.string().max(100).optional(),
});

export const openRouterConfig = openRouterConfigSchema.parse(process.env);
