// import {
//   Injectable,
//   InternalServerErrorException,
//   ServiceUnavailableException,
//   BadRequestException,
//   Logger,
// } from '@nestjs/common';
// import axios, { AxiosError } from 'axios';
//
// interface EmbeddingServiceRequest {
//   texts: string[];
// }
//
// interface EmbeddingServiceResponse {
//   embeddings: number[][];
// }
//
// @Injectable()
// export class EmbeddingsClient {
//   private readonly baseUrl =
//     process.env.EMBEDDING_SERVICE_BASE ??
//     (() => {
//       throw new Error('EMBEDDING_SERVICE_BASE is not configured');
//     })();
//
//   private readonly logger = new Logger(EmbeddingsClient.name);
//
//   private async sleep(ms: number) {
//     return new Promise((r) => setTimeout(r, ms));
//   }
//
//   private isTransientError(err: unknown) {
//     if (!axios.isAxiosError(err)) return false;
//
//     const status = err.response?.status;
//     const code = err.code;
//
//     // Lỗi network / timeout / 5xx → retry
//     if (
//       code === 'ECONNRESET' ||
//       code === 'ECONNREFUSED' ||
//       code === 'ETIMEDOUT'
//     )
//       return true;
//
//     if (status && status >= 500) return true;
//
//     return false;
//   }
//
//   async embed(texts: string[]): Promise<number[][]> {
//     if (!texts.length) return [];
//
//     const url = `${this.baseUrl}/embed`;
//     let lastErr: unknown;
//
//     for (let attempt = 0; attempt < 3; attempt++) {
//       try {
//         const res = await axios.post<EmbeddingServiceResponse>(
//           url,
//           { texts },
//           {
//             headers: { 'Content-Type': 'application/json' },
//             timeout: 15000,
//           },
//         );
//
//         const payload = res.data;
//         if (!payload || !Array.isArray(payload.embeddings)) {
//           throw new Error('Invalid embedding payload from service');
//         }
//
//         return payload.embeddings.map((vec) =>
//           Array.isArray(vec) ? vec.map((v) => Number(v)) : [],
//         );
//       } catch (err) {
//         lastErr = err;
//         this.logger.warn(
//           `Embed attempt failed (${attempt + 1}/3): ${(err as Error).message}`,
//         );
//
//         // Lỗi 4xx thì không retry thêm, trả thẳng cho FE
//         if (axios.isAxiosError(err) && err.response?.status) {
//           const status = err.response.status;
//           if (status >= 400 && status < 500 && status !== 429) {
//             throw new BadRequestException(
//               `Embedding service returned ${status}`,
//             );
//           }
//         }
//
//         if (!this.isTransientError(err) || attempt === 2) break;
//
//         const backoff = 500 * Math.pow(2, attempt); // 0.5s, 1s, 2s
//         await this.sleep(backoff);
//       }
//     }
//
//     this.logger.error(
//       `Embedding service failed after retries`,
//       lastErr instanceof Error ? lastErr.stack : String(lastErr),
//     );
//
//     throw new ServiceUnavailableException(
//       'Embedding service is temporarily unavailable. Please try again later.',
//     );
//   }
// }
import {
  Injectable,
  ServiceUnavailableException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import axios, { AxiosError } from 'axios';
import http from 'http';
import https from 'https';

interface EmbeddingServiceRequest {
  texts: string[];
}

interface EmbeddingServiceResponse {
  embeddings: number[][];
}

@Injectable()
export class EmbeddingsClient {
  private readonly baseUrl =
    process.env.EMBEDDING_SERVICE_BASE ??
    (() => {
      throw new Error('EMBEDDING_SERVICE_BASE is not configured');
    })();

  private readonly logger = new Logger(EmbeddingsClient.name);

  // ---- Config (override bằng env) ----
  private readonly maxRetries = Number(process.env.EMBEDDING_MAX_RETRIES ?? 3);
  private readonly timeoutMs = Number(
    process.env.EMBEDDING_TIMEOUT_MS ?? 15000,
  );

  // Batch/chunk texts
  private readonly batchSize = Math.max(
    1,
    Number(process.env.EMBEDDING_BATCH_SIZE ?? 32),
  );

  // Backoff + jitter (+ tôn trọng Retry-After nếu có)
  private readonly backoffBaseMs = Number(
    process.env.EMBEDDING_BACKOFF_BASE_MS ?? 500,
  );

  // Tránh trường hợp Retry-After quá lớn làm request “treo” lâu
  private readonly maxRetryAfterMs = Number(
    process.env.EMBEDDING_MAX_RETRY_AFTER_MS ?? 30000,
  );

  // ---- Keep-alive Agents (giảm handshake/DNS/TLS lặp lại) ----
  private readonly httpAgent = new http.Agent({
    keepAlive: true,
    maxSockets: 50,
    timeout: Math.max(60_000, this.timeoutMs + 10_000),
  });

  private readonly httpsAgent = new https.Agent({
    keepAlive: true,
    maxSockets: 50,
    timeout: Math.max(60_000, this.timeoutMs + 10_000),
  });

  // Axios instance dùng chung (tái sử dụng connection)
  private readonly client = axios.create({
    headers: { 'Content-Type': 'application/json' },
    timeout: this.timeoutMs,
    httpAgent: this.httpAgent,
    httpsAgent: this.httpsAgent,
    maxBodyLength: 5 * 1024 * 1024,
    maxContentLength: 5 * 1024 * 1024,
  });

  private async sleep(ms: number) {
    return new Promise<void>((resolve) => setTimeout(resolve, ms));
  }

  private chunk<T>(arr: T[], size: number): T[][] {
    const out: T[][] = [];
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
    return out;
  }

  private isUnknownArray(v: unknown): v is unknown[] {
    return Array.isArray(v);
  }

  private parseRetryAfterMs(err: AxiosError<unknown>): number | null {
    const headersUnknown = (err.response?.headers as unknown) ?? null;
    if (!headersUnknown || typeof headersUnknown !== 'object') return null;

    const headers = headersUnknown as Record<string, unknown>;
    const raw = headers['retry-after'] ?? headers['Retry-After'];
    if (raw == null) return null;

    let v: unknown = raw;
    if (this.isUnknownArray(raw)) v = raw[0];

    // retry-after dạng seconds (number)
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      return Math.min(this.maxRetryAfterMs, Math.floor(v * 1000));
    }

    if (typeof v !== 'string') return null;

    // retry-after dạng seconds (string)
    const asNum = Number(v);
    if (Number.isFinite(asNum) && asNum > 0) {
      return Math.min(this.maxRetryAfterMs, Math.floor(asNum * 1000));
    }

    // retry-after dạng HTTP-date
    const asDate = Date.parse(v);
    if (Number.isNaN(asDate)) return null;

    const delta = Math.max(0, asDate - Date.now());
    return Math.min(this.maxRetryAfterMs, delta);
  }

  private isTransientError(err: unknown): boolean {
    if (!axios.isAxiosError(err)) return false;

    const status = err.response?.status;
    const code = err.code;

    // network / timeout
    if (
      code === 'ECONNRESET' ||
      code === 'ECONNREFUSED' ||
      code === 'ETIMEDOUT' ||
      code === 'ECONNABORTED' || // axios timeout thường là ECONNABORTED
      code === 'ENOTFOUND' ||
      code === 'EAI_AGAIN'
    ) {
      return true;
    }

    // 429/408/5xx => transient
    if (status === 429) return true;
    if (status === 408) return true;
    return typeof status === 'number' && status >= 500;
  }

  private async embedOneBatch(
    url: string,
    texts: string[],
    ctx: string,
  ): Promise<number[][]> {
    let lastErr: unknown;

    for (let attempt = 0; attempt < this.maxRetries; attempt++) {
      try {
        const res = await this.client.post<EmbeddingServiceResponse>(url, {
          texts,
        } satisfies EmbeddingServiceRequest);

        const payload = res.data;
        if (!payload || !Array.isArray(payload.embeddings)) {
          throw new Error('Invalid embedding payload from service');
        }

        return payload.embeddings.map((vec) =>
          Array.isArray(vec) ? vec.map((v) => Number(v)) : [],
        );
      } catch (err: unknown) {
        lastErr = err;

        const axErr: AxiosError<unknown> | null = axios.isAxiosError(err)
          ? (err as AxiosError<unknown>)
          : null;

        const status: number | undefined = axErr?.response?.status;
        const msg = err instanceof Error ? err.message : String(err);

        this.logger.warn(
          `Embed batch failed ${ctx} (attempt ${attempt + 1}/${this.maxRetries})` +
            (typeof status === 'number' ? ` status=${status}` : '') +
            `: ${msg}`,
        );

        // 4xx (trừ 408/429) => fail-fast
        if (
          typeof status === 'number' &&
          status >= 400 &&
          status < 500 &&
          status !== 429 &&
          status !== 408
        ) {
          throw new BadRequestException(`Embedding service returned ${status}`);
        }

        const shouldRetry =
          this.isTransientError(err) && attempt < this.maxRetries - 1;
        if (!shouldRetry) break;

        const retryAfterMs = axErr ? this.parseRetryAfterMs(axErr) : null;
        const exp = this.backoffBaseMs * Math.pow(2, attempt); // 0.5s, 1s, 2s...
        const jitter = Math.floor(Math.random() * 200);
        const waitMs = Math.min(
          this.maxRetryAfterMs,
          (retryAfterMs ?? exp) + jitter,
        );

        await this.sleep(waitMs);
      }
    }

    this.logger.error(
      `Embedding service failed after retries ${ctx}`,
      lastErr instanceof Error ? lastErr.stack : String(lastErr),
    );

    throw new ServiceUnavailableException(
      'Embedding service is temporarily unavailable. Please try again later.',
    );
  }

  // ===== PUBLIC API =====
  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];

    const url = `${this.baseUrl}/embed`;
    const batches = this.chunk(texts, this.batchSize);

    const out: number[][] = [];
    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];
      if (!batch) continue;

      const ctx = `(batch ${i + 1}/${batches.length}, size=${batch.length})`;
      const vecs = await this.embedOneBatch(url, batch, ctx);
      out.push(...vecs);
    }

    return out;
  }
}
