import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { NextFunction, Request, Response } from 'express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as express from 'express';
import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  // 1) CORS trước helmet để tránh xung đột header
  const raw = process.env.FRONTEND_URL ?? 'http://localhost:3000';
  const allowlist = raw.split(',').map((s) => s.trim().replace(/\/$/, '')); // bỏ dấu / cuối
  Logger.log('raw', raw);
  // const allowlist = ['http://localhost:3000']; // thêm các FE origins khác nếu có
  // app.use((req: Request, res: Response, next: NextFunction) => {
  //   const origin = req.headers.origin;
  //   console.log('origin', origin);
  //   if (origin === raw) {
  //     // các cách HỢP LỆ:
  //     res.header('Access-Control-Allow-Origin', origin); // alias của res.set
  //     // res.set('Access-Control-Allow-Origin', origin);
  //     // res.setHeader('Access-Control-Allow-Origin', origin); // Node core
  //     // res.append('Access-Control-Allow-Origin', origin);    // thêm (không thay)
  //     res.header('Vary', 'Origin');
  //     res.header('Access-Control-Allow-Credentials', 'true');
  //   }
  //   res.header(
  //     'Access-Control-Allow-Methods',
  //     'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  //   );
  //   res.header(
  //     'Access-Control-Allow-Headers',
  //     'Authorization, Content-Type, Range',
  //   );
  //
  //   if (req.method === 'OPTIONS') return res.sendStatus(204);
  //   next();
  // });
  const corsOptions: CorsOptions = {
    origin: (
      origin: string | undefined,
      cb: (err: Error | null, allow?: boolean) => void,
    ): void => {
      Logger.log('[CORS] origin raw:', origin);
      Logger.log('[CORS] origin type:', typeof origin);
      Logger.log('[CORS] origin length:', origin?.length ?? 0);
      Logger.log(
        '[CORS] origin endsWithSlash:',
        origin?.endsWith('/') ?? false,
      );
      Logger.log('[CORS] allowlist:', JSON.stringify(allowlist));
      // ✅ cho phép request không có Origin (SSR, Postman, cron…)
      if (!origin) {
        cb(null, true);
        return;
      }

      Logger.log(`[CORS] origin = ${origin ?? 'undefined'}`);

      // guard để ESLint biết origin là string
      const cleaned = origin.replace(/\/$/, '');
      if (allowlist.includes(cleaned)) {
        cb(null, true);
        return;
      }

      cb(new Error(`CORS blocked for origin: ${origin}`), false);
    },

    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Range', 'Origin'],
    optionsSuccessStatus: 204,
  };

  Logger.log('cors', corsOptions);

  app.enableCors(corsOptions);
  app.use(
    '/subscriptions/webhook/stripe',
    express.raw({ type: 'application/json', limit: '2mb' }),
  );

  // 2) Helmet: nới CORP nếu cần tải tài nguyên chéo origin
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(cookieParser());

  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (req.method === 'OPTIONS') {
      console.log(
        '[PREFLIGHT]',
        req.url,
        req.headers['access-control-request-method'],
        req.headers['access-control-request-headers'],
      );
    }
    next();
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('Cats example')
    .setDescription('The cats API description')
    .setVersion('1.0')
    .addTag('cats')
    .build();
  const documentFactory = () =>
    SwaggerModule.createDocument(app, config, {
      deepScanRoutes: true, // hữu ích khi module lồng nhau
    });
  SwaggerModule.setup('api', app, documentFactory, {
    jsonDocumentUrl: 'swagger/json',
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  await app.listen(process.env.PORT ?? 8080);
}
void bootstrap();
