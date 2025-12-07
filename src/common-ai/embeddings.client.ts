// src/common-ai/embeddings.client.ts
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import axios from 'axios';

interface EmbeddingServiceRequest {
  texts: string[];
}

interface EmbeddingServiceResponse {
  embeddings: number[][];
}

@Injectable()
export class EmbeddingsClient {
  private readonly baseUrl =
    process.env.EMBEDDING_SERVICE_BASE ?? 'http://localhost:8000';

  async embed(texts: string[]): Promise<number[][]> {
    if (!texts.length) return [];

    try {
      const res = await axios.post<EmbeddingServiceResponse>(
        `${this.baseUrl}/embed`,
        { texts } satisfies EmbeddingServiceRequest,
        {
          headers: { 'Content-Type': 'application/json' },
          timeout: 15000,
        },
      );

      const payload = res.data;
      if (!payload || !Array.isArray(payload.embeddings)) {
        throw new Error('Invalid embedding payload from service');
      }

      // đảm bảo tất cả phần tử đều là number[]
      return payload.embeddings.map((vec) =>
        Array.isArray(vec) ? vec.map((v) => Number(v)) : [],
      );
    } catch (err) {
      throw new InternalServerErrorException(
        'Failed to fetch embeddings from embedding service',
      );
    }
  }
}
