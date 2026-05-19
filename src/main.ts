import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { NextFunction, Request, Response } from 'express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as express from 'express';
import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

function buildAllowlist(rawEnv?: string) {
  const raw = (rawEnv ?? '').trim();

  // Nếu env rỗng hoặc "*" => allow all
  if (!raw || raw === '*') {
    return { allowAll: true, allowlist: [] as string[] };
  }

  const allowlist = raw
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);

  return { allowAll: false, allowlist };
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });

  // ====== ONLY ONE ENV: FRONTEND_URL ======
  const { allowAll, allowlist } = buildAllowlist(process.env.FRONTEND_URL);

  const corsOptions: CorsOptions = {
    origin: (origin, cb) => {
      // Cho SSR/Postman/cron (không có origin)
      if (!origin) return cb(null, true);

      if (allowAll) return cb(null, true);

      const cleaned = origin.replace(/\/$/, '');
      const allowed = allowlist.includes(cleaned);

      if (!allowed) Logger.warn(`[CORS] blocked origin: ${cleaned}`);
      return cb(null, allowed);
    },

    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Range', 'Origin'],
    exposedHeaders: [
      'Location',
      'Content-Disposition',
      'Content-Range',
      'Set-Cookie',
    ],
    optionsSuccessStatus: 204,
  };

  // Preflight handler (OPTIONS) cũng theo đúng allowlist / allowAll
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'OPTIONS') return next();

    const origin = req.headers.origin;
    if (!origin) return res.sendStatus(204);

    if (allowAll) {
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
      return res.sendStatus(204);
    }

    const cleaned = origin.replace(/\/$/, '');
    const isAllowed = allowlist.includes(cleaned);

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

  app.enableCors(corsOptions);

  // webhook raw body giữ nguyên default cứng (không dùng env nữa)
  app.use(
    '/subscriptions/webhook/stripe',
    express.raw({ type: 'application/json', limit: '2mb' }),
  );

  app.use(
    // helmet({
    //   crossOriginResourcePolicy: { policy: 'cross-origin' },
    // }),
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'https:', 'http:'], // ← cho phép load ảnh từ mọi HTTPS
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
        },
      },
    }),
  );
  app.use(cookieParser());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Swagger giữ default cứng (không dùng env nữa)
  const config = new DocumentBuilder()
    .setTitle('Cats example')
    .setDescription('The cats API description')
    .setVersion('1.0')
    .addTag('cats')
    .build();
  const documentFactory = () =>
    SwaggerModule.createDocument(app, config, {
      deepScanRoutes: true,
    });
  SwaggerModule.setup('api', app, documentFactory, {
    jsonDocumentUrl: 'swagger/json',
  });

  // body limit giữ default cứng
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  await app.listen(process.env.PORT ?? 8080);
  Logger.log(`🚀 Server listening on port ${process.env.PORT ?? 8080}`);
}
void bootstrap();
