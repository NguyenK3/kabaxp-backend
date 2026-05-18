// api/index.ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { ExpressAdapter } from '@nestjs/platform-express';
import express, { Express } from 'express';
import { INestApplication } from '@nestjs/common';

const server: Express = express();
let app: INestApplication | null = null;

async function bootstrap(): Promise<INestApplication> {
  if (app) return app;

  app = await NestFactory.create(
    AppModule,
    new ExpressAdapter(server),
    { logger: ['error', 'warn'] },
  );

  app.enableCors({
    origin: process.env.FRONTEND_URL ?? 'https://kabaxp.vercel.app',
    methods: 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    allowedHeaders: 'Content-Type, Authorization, Range, Origin, Accept',
    credentials: true,
  });

  await app.init();
  return app;
}

export default async function handler(req: any, res: any) {
  await bootstrap();
  server(req, res);
}