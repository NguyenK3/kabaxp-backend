import { Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { TokenService } from '../auth/token.service';
import { OpenRouterClient } from '../common-ai/openrouter.client';

@Module({
  controllers: [UsersController],
  providers: [UsersService, PrismaService, TokenService, OpenRouterClient],
})
export class UsersModule {}
