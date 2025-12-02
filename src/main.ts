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
  const allowlist = raw.split(',').map((s) => s.trim().replace(/\/$/, ''));

  // const corsOptions: CorsOptions = {
  //   origin: (origin, cb) => {
  //     Logger.log(`[CORS] raw env = ${raw}`);
  //     Logger.log(`[CORS] allowlist = ${allowlist.join(' | ')}`);
  //     Logger.log(`[CORS] request origin = ${origin ?? 'undefined'}`);
  //
  //     // cho SSR/Postman/cron...
  //     if (!origin) return cb(null, true);
  //
  //     const cleaned = origin.replace(/\/$/, '');
  //     const allowed = allowlist.includes(cleaned);
  //
  //     Logger.log(`[CORS] cleaned = ${cleaned} | allowed = ${allowed}`);
  //
  //     // ✅ không ném Error nữa
  //     return cb(null, allowed);
  //   },
  //
  //   credentials: true,
  //   methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  //   allowedHeaders: ['Content-Type', 'Authorization', 'Range', 'Origin'],
  //   optionsSuccessStatus: 204,
  // };

  // const corsOptions: CorsOptions = {
  //   origin: (origin, cb) => {
  //     if (!origin) return cb(null, true);
  //
  //     const cleaned = origin.replace(/\/$/, '');
  //
  //     // ✅ match allowlist tĩnh
  //     if (allowlist.includes(cleaned)) return cb(null, true);
  //
  //     // ✅ cho phép mọi preview Vercel của project kabaxp
  //     const isKabaxpPreview =
  //       /^https:\/\/kabaxp(-git-[a-z0-9-]+)?\.vercel\.app$/.test(cleaned);
  //
  //     // ✅ cho phép localhost dev
  //     const isLocalhost = /^http:\/\/localhost:\d+$/.test(cleaned);
  //
  //     if (isKabaxpPreview || isLocalhost) return cb(null, true);
  //
  //     Logger.warn(`[CORS] blocked origin: ${cleaned}`);
  //     return cb(null, false);
  //   },
  //
  //   credentials: true,
  //   methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  //   allowedHeaders: ['Content-Type', 'Authorization', 'Range', 'Origin'],
  //   optionsSuccessStatus: 204,
  // };

  // sau khi có allowlist & corsOptions
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'OPTIONS') return next();

    const origin = req.headers.origin;
    if (!origin) return res.sendStatus(204);

    const cleaned = origin.replace(/\/$/, '');

    const isAllowed =
      allowlist.includes(cleaned) ||
      /^https:\/\/kabaxp(-git-[a-z0-9-]+)?\.vercel\.app$/.test(cleaned) ||
      /^http:\/\/localhost:\d+$/.test(cleaned);

    if (isAllowed) {
      res.header('Access-Control-Allow-Origin', origin);
      res.header('Vary', 'Origin');
      res.header('Access-Control-Allow-Credentials', 'true');
      res.header(
        'Access-Control-Allow-Methods',
        'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      );
      res.header(
        'Access-Control-Allow-Headers',
        (req.headers['access-control-request-headers'] as string) ??
          'Content-Type,Authorization,Range,Origin',
      );
    }

    return res.sendStatus(204);
  });

  // app.enableCors(corsOptions);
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
