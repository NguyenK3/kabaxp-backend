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
        content: z.string(),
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

  private errToString(e: unknown): string {
    if (e instanceof Error) return e.message;
    if (typeof e === 'string') return e;
    try {
      return JSON.stringify(e);
    } catch {
      return 'Unknown error';
    }
  }

  private getRetryAfterMs(res: Response): number | null {
    const v = res.headers.get('retry-after');
    if (!v) return null;
    const seconds = Number(v);
    if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
    const date = Date.parse(v);
    if (!Number.isNaN(date)) return Math.max(0, date - Date.now());
    return null;
  }

  private backoffMs(attempt: number, base = 700, jitterMax = 250): number {
    return base * Math.pow(2, attempt) + Math.floor(Math.random() * jitterMax);
  }

  private safeJsonParse(text: string): unknown {
    const cleaned = text
      .replace(/^\s*```(?:json)?\s*/i, '')
      .replace(/\s*```\s*$/i, '')
      .trim();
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
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const body = {
            model,
            messages,
            temperature: 0,
            top_p: 0.9,
            max_tokens: 1400,
          };

          const res = await this.fetchWithTimeout(
            url,
            { method: 'POST', headers, body: JSON.stringify(body) },
            30000,
          );

          const rawText = await res.text();

          // 1) body rỗng / quá ngắn -> lỗi transient -> retry
          if (!rawText || rawText.trim().length < 5) {
            lastErr = new ServiceUnavailableException(
              `OpenRouter empty body on model ${model} (status ${res.status})`,
            );
            await this.sleep(this.backoffMs(attempt, 700));
            continue;
          }

          // 2) 429 -> retry theo Retry-After (nếu có) + backoff
          if (res.status === 429) {
            lastErr = new BadRequestException(
              `OpenRouter rate-limited on model ${model}. ${rawText}`,
            );
            const ra = this.getRetryAfterMs(res);
            await this.sleep(ra ?? this.backoffMs(attempt, 900));
            continue;
          }

          // 3) 5xx -> upstream -> retry
          if (res.status >= 500) {
            lastErr = new ServiceUnavailableException(
              `OpenRouter upstream error ${res.status} on model ${model}: ${rawText}`,
            );
            const ra = this.getRetryAfterMs(res);
            await this.sleep(ra ?? this.backoffMs(attempt, 700));
            continue;
          }

          // 4) 4xx khác -> không retry nhiều, chuyển model luôn (hoặc throw)
          if (!res.ok) {
            // thường là input/model invalid => retry ít ý nghĩa
            lastErr = new InternalServerErrorException(
              `OpenRouter error ${res.status} on model ${model}: ${rawText}`,
            );
            break; // sang model fallback
          }

          // 5) parse JSON lỗi (truncate/non-json) -> coi như transient -> retry
          let rawJson: unknown;
          try {
            rawJson = this.safeJsonParse(rawText);
          } catch {
            lastErr = new ServiceUnavailableException(
              `OpenRouter returned non-JSON/truncated JSON on model ${model}. Raw head: ${rawText.slice(0, 300)}`,
            );
            await this.sleep(this.backoffMs(attempt, 700));
            continue;
          }

          // 6) schema validate lỗi -> retry (nhiều khi upstream trả format khác)
          let json: OpenRouterResponse;
          try {
            json = openRouterResponseSchema.parse(rawJson);
          } catch {
            lastErr = new ServiceUnavailableException(
              `OpenRouter response schema mismatch on model ${model}. Raw head: ${rawText.slice(0, 300)}`,
            );
            await this.sleep(this.backoffMs(attempt, 700));
            continue;
          }

          // 7) content rỗng -> retry (đây chính là lỗi bạn đang gặp)
          const content = json.choices[0]?.message.content;
          if (!content || !content.trim()) {
            lastErr = new ServiceUnavailableException(
              `OpenRouter empty message.content on model ${model}`,
            );
            await this.sleep(this.backoffMs(attempt, 700));
            continue;
          }

          return content;
        } catch (e) {
          // timeout/abort/network cũng là transient -> retry
          lastErr = e;
          await this.sleep(this.backoffMs(attempt, 700));
        }
      }
      // model này fail hết attempt -> thử model tiếp theo
    }

    // nếu toàn bộ đều 429 => trả đúng 429
    if (lastErr instanceof BadRequestException) throw lastErr;

    // upstream fail => 503 phù hợp hơn 500
    throw new ServiceUnavailableException(
      `OpenRouter failed after retries & fallbacks: ${this.errToString(lastErr)}`,
    );
  }
}
