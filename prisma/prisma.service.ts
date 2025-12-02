// // prisma.service.ts
// import {
//   INestApplication,
//   Injectable,
//   OnModuleDestroy,
//   OnModuleInit,
// } from '@nestjs/common';
// import { PrismaClient } from '@prisma/client';
//
// @Injectable()
// export class PrismaService
//   extends PrismaClient
//   implements OnModuleInit, OnModuleDestroy
// {
//   async onModuleInit(): Promise<void> {
//     await this.$connect();
//   }
//
//   async onModuleDestroy(): Promise<void> {
//     await this.$disconnect();
//   }
//
//   // ⬇️ Không còn async, không trả Promise
//   enableShutdownHooks(app: INestApplication): void {
//     // ⬇️ Listener trả void; dùng void để không "return Promise"
//     process.on('beforeExit', () => {
//       void app.close();
//       // hoặc:
//       // app.close().catch(err => /* log err */);
//     });
//   }
// }

// src/prisma/prisma.service.ts
import {
  INestApplication,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';

import { PrismaClient, Prisma } from '../generated/prisma/client';
import { withAccelerate } from '@prisma/extension-accelerate';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    // ✅ cast đúng kiểu options của Prisma
    super({} as Prisma.PrismaClientOptions);

    // ✅ $extends trả về client mới -> phải gán lại
    const accelerated = this.$extends(withAccelerate());
    Object.assign(this, accelerated);
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  enableShutdownHooks(app: INestApplication): void {
    process.on('beforeExit', () => {
      void app.close();
    });
  }
}
