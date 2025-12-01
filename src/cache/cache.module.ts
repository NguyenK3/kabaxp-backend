// src/cache/cache.module.ts
import { Module } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';
import KeyvRedis from '@keyv/redis';
import { Keyv } from 'keyv';
import { CacheableMemory } from 'cacheable';

@Module({
  imports: [
    CacheModule.registerAsync({
      isGlobal: true,
      useFactory: () => {
        const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';

        return {
          // ✅ stores phải là Keyv hoặc KeyvStoreAdapter
          stores: [
            // L1 memory cache (wrap bằng Keyv)
            new Keyv({
              store: new CacheableMemory({
                ttl: 60_000, // TTL riêng cho memory (ms)
                lruSize: 5000,
              }),
            }),

            // L2 redis cache
            new KeyvRedis(redisUrl),
          ],

          // default TTL cho cache-manager (ms)
          ttl: 60_000,
          namespace: 'gptpro-cache', // optional, giúp tránh đụng key
        };
      },
    }),
  ],
})
export class AppCacheModule {}
