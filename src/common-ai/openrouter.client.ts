// src/recommendation-common-ai/openrouter.client.ts
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { openRouterConfig } from './openrouter.config';
import { z } from 'zod/v4';

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

const openRouterResponseSchema = z.object({
  choices: z.array(
    z.object({
      message: z.object({
        content: z.string().min(1),
      }),
    }),
  ),
});
type OpenRouterResponse = z.infer<typeof openRouterResponseSchema>;

@Injectable()
export class OpenRouterClient {
  private async fetchWithTimeout(url: string, init: RequestInit, ms = 30000) {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), ms);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(id);
    }
  }

  private safeJsonParse(text: string): unknown {
    const cleaned = text.replace(/```json|```/g, '').trim();
    return JSON.parse(cleaned);
  }

  private async sleep(ms: number) {
    await new Promise((r) => setTimeout(r, ms));
  }

  async chat(messages: ChatMessage[]) {
    const url = `${openRouterConfig.OPENROUTER_BASE_URL}/chat/completions`;

    const headers: Record<string, string> = {
      Authorization: `Bearer ${openRouterConfig.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
    };
    if (openRouterConfig.APP_HTTP_REFERER)
      headers['HTTP-Referer'] = openRouterConfig.APP_HTTP_REFERER;
    if (openRouterConfig.APP_TITLE)
      headers['X-Title'] = openRouterConfig.APP_TITLE;

    const models = [
      openRouterConfig.OPENROUTER_MODEL,
      ...openRouterConfig.OPENROUTER_FALLBACK_MODELS,
    ];

    let lastErr: unknown;

    for (const model of models) {
      // retry cho từng model (nhưng có backoff + fail-fast)
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const body = {
            model,
            messages,
            temperature: 0, // was 0.2
            top_p: 0.9,
            max_tokens: 1400, // was 700
            response_format: { type: 'json_object' },
            stop: ['```'], // optional, helps avoid codefence tail
          };

          const res = await this.fetchWithTimeout(
            url,
            { method: 'POST', headers, body: JSON.stringify(body) },
            30000,
          );

          const rawText = await res.text();

          // ===== handle 429 riêng =====
          if (res.status === 429) {
            lastErr = new BadRequestException(
              `OpenRouter rate-limited on model ${model}. ${rawText}`,
            );

            // exponential backoff: 0.8s, 1.6s, 3.2s
            const backoff = 800 * Math.pow(2, attempt);
            await this.sleep(backoff);
            continue; // retry same model
          }

          // ===== handle 5xx (provider/gateway) =====
          if (res.status >= 500) {
            lastErr = new ServiceUnavailableException(
              `OpenRouter upstream error ${res.status} on model ${model}: ${rawText}`,
            );
            const backoff = 500 * Math.pow(2, attempt);
            await this.sleep(backoff);
            continue;
          }

          if (!res.ok) {
            throw new InternalServerErrorException(
              `OpenRouter error ${res.status} on model ${model}: ${rawText}`,
            );
          }

          let rawJson: unknown;
          try {
            rawJson = this.safeJsonParse(rawText);
          } catch {
            // JSON không chuẩn -> fail fast, đổi model luôn (không retry thêm)
            lastErr = new InternalServerErrorException(
              `OpenRouter returned non-JSON/truncated JSON on model ${model}. Raw head: ${rawText.slice(0, 300)}`,
            );
            break;
          }

          const json: OpenRouterResponse =
            openRouterResponseSchema.parse(rawJson);

          const content = json.choices[0]?.message.content;
          if (!content) {
            lastErr = new InternalServerErrorException(
              `OpenRouter empty response on model ${model}`,
            );
            break;
          }

          return content;
        } catch (e) {
          lastErr = e;
        }
      }
      // nếu model này fail -> thử model fallback tiếp theo
    }

    // nếu toàn bộ model đều 429 => trả đúng 429 ra ngoài
    if (lastErr instanceof BadRequestException) throw lastErr;

    throw new InternalServerErrorException(
      `OpenRouter failed after retries & fallbacks: ${
        lastErr instanceof Error ? lastErr.message : String(lastErr)
      }`,
    );
  }
}
