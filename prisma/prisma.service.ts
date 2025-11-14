// prisma.service.ts
import {
  INestApplication,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  // ⬇️ Không còn async, không trả Promise
  enableShutdownHooks(app: INestApplication): void {
    // ⬇️ Listener trả void; dùng void để không "return Promise"
    process.on('beforeExit', () => {
      void app.close();
      // hoặc:
      // app.close().catch(err => /* log err */);
    });
  }
}
