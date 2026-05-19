// api/index.ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { ExpressAdapter } from '@nestjs/platform-express';
import { Logger, ValidationPipe } from '@nestjs/common';
import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { NextFunction, Request, Response } from 'express';
import express, { Express } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';

const server: Express = express();
let app: INestApplication | null = null;

function buildAllowlist(rawEnv?: string) {
  const raw = (rawEnv ?? '').trim();
  if (!raw || raw === '*') {
    return { allowAll: true, allowlist: [] as string[] };
  }
  const allowlist = raw
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
  return { allowAll: false, allowlist };
}

async function bootstrap(): Promise<INestApplication> {
  if (app) return app;

  app = await NestFactory.create(AppModule, new ExpressAdapter(server), {
    rawBody: true,
    logger: ['error', 'warn'],
  });

  const { allowAll, allowlist } = buildAllowlist(process.env.FRONTEND_URL);

  const corsOptions: CorsOptions = {
    origin: (origin, cb) => {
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
    exposedHeaders: ['Location', 'Content-Disposition', 'Content-Range', 'Set-Cookie'],
    optionsSuccessStatus: 204,
  };

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'OPTIONS') return next();
    const origin = req.headers.origin;
    if (!origin) return res.sendStatus(204);
    if (allowAll || allowlist.includes(origin.replace(/\/$/, ''))) {
      res.header('Access-Control-Allow-Origin', origin);
      res.header('Vary', 'Origin');
      res.header('Access-Control-Allow-Credentials', 'true');
      res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.header(
        'Access-Control-Allow-Headers',
        (req.headers['access-control-request-headers'] as string) ??
        'Content-Type,Authorization,Range,Origin',
      );
    }
    return res.sendStatus(204);
  });

  app.enableCors(corsOptions);

  app.use(
    '/subscriptions/webhook/stripe',
    express.raw({ type: 'application/json', limit: '2mb' }),
  );

  // app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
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
    app.use(cookieParser());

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
  SwaggerModule.setup('api', app, () =>
    SwaggerModule.createDocument(app!, config, { deepScanRoutes: true }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  await app.init(); // ← dùng init() thay vì listen() trên Vercel
  return app;
}

export default async function handler(req: any, res: any) {
  await bootstrap();
  server(req, res);
}