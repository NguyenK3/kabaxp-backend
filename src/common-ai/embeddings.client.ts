import {
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import axios, { AxiosError } from 'axios';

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

  private async sleep(ms: number) {
    return new Promise((r) => setTimeout(r, ms));
  }

  private isTransientError(err: unknown) {
    if (!axios.isAxiosError(err)) return false;

    const status = err.response?.status;
    const code = err.code;

    // Lỗi network / timeout / 5xx → retry
    if (
      code === 'ECONNRESET' ||
      code === 'ECONNREFUSED' ||
      code === 'ETIMEDOUT'
    )
      return true;

    if (status && status >= 500) return true;

    return false;
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (!texts.length) return [];

    const url = `${this.baseUrl}/embed`;
    let lastErr: unknown;

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await axios.post<EmbeddingServiceResponse>(
          url,
          { texts },
          {
            headers: { 'Content-Type': 'application/json' },
            timeout: 15000,
          },
        );

        const payload = res.data;
        if (!payload || !Array.isArray(payload.embeddings)) {
          throw new Error('Invalid embedding payload from service');
        }

        return payload.embeddings.map((vec) =>
          Array.isArray(vec) ? vec.map((v) => Number(v)) : [],
        );
      } catch (err) {
        lastErr = err;
        this.logger.warn(
          `Embed attempt failed (${attempt + 1}/3): ${(err as Error).message}`,
        );

        // Lỗi 4xx thì không retry thêm, trả thẳng cho FE
        if (axios.isAxiosError(err) && err.response?.status) {
          const status = err.response.status;
          if (status >= 400 && status < 500 && status !== 429) {
            throw new BadRequestException(
              `Embedding service returned ${status}`,
            );
          }
        }

        if (!this.isTransientError(err) || attempt === 2) break;

        const backoff = 500 * Math.pow(2, attempt); // 0.5s, 1s, 2s
        await this.sleep(backoff);
      }
    }

    this.logger.error(
      `Embedding service failed after retries`,
      lastErr instanceof Error ? lastErr.stack : String(lastErr),
    );

    throw new ServiceUnavailableException(
      'Embedding service is temporarily unavailable. Please try again later.',
    );
  }
}
