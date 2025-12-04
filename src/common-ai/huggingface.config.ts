// src/recommendation-common-ai/huggingface.config.ts
import { z } from 'zod/v4';

const huggingFaceConfigSchema = z.object({
  HUGGINGFACE_API_KEY: z.string().min(20),

  // model text-generation/chat mặc định
  HUGGINGFACE_MODEL: z.string().default('google/gemma-2-2b-it'),

  HUGGINGFACE_FALLBACK_MODELS: z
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

  // Serverless Inference API
  HUGGINGFACE_BASE_URL: z.string().default('https://router.huggingface.co/v1'),
});

export const huggingFaceConfig = huggingFaceConfigSchema.parse(process.env);
