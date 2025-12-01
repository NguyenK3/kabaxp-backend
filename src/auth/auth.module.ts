import { Module } from '@nestjs/common';
import { HashService } from '../common/crypto/hash.service.js';
import { AuthController } from './auth.controller.js';
import { TokenService } from './token.service';
import { OAuthService } from './oauth.service';
import { AuthService } from './auth.service';
import { ConfigModule } from '../config/env';
import { HttpModule } from '@nestjs/axios';
import { PrismaService } from '../../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';

@Module({
  imports: [ConfigModule, HttpModule],
  providers: [
    HashService,
    TokenService,
    OAuthService,
    AuthService,
    PrismaService,
    RolesService,
  ],
  controllers: [AuthController],
})
export class AuthModule {}
