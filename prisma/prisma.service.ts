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

// prisma.service.ts

// Nếu bạn đã đổi sang generator mới:
//
//  generator client {
//    provider = "prisma-client"
//    output   = "../src/generated/prisma"
//  }
//
// thì đổi import thành (ví dụ):
// import { PrismaClient } from '../generated/prisma/client';

// src/prisma/prisma.service.ts
import 'dotenv/config';
import {
  INestApplication,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';

// ⚠️ Quan trọng: import từ đường dẫn được cấu hình trong schema.prisma
// generator client {
//   provider = "prisma-client"
//   output   = "../generated/prisma"
// }
// => client nằm ở: ../generated/prisma/client (tính từ thư mục prisma/)

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    // Prisma 7: phải truyền adapter hoặc accelerateUrl vào PrismaClient
    const adapter = new PrismaPg({
      connectionString: process.env.DATABASE_URL!,
    });

    super({ adapter });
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
