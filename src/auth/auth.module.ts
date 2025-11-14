import { Module } from '@nestjs/common';
import { HashService } from '../common/crypto/hash.service.js';
import { TokenService } from './token.service.js';
import { OAuthService } from './oauth.service.js';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';

@Module({ providers: [HashService, TokenService, OAuthService, AuthService], controllers: [AuthController] })
export class AuthModule {}
