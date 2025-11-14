// src/auth/auth-user.decorator.ts
import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';

export interface AuthUserPayload {
  id: number;
  email?: string;
}

export const AuthUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUserPayload => {
    const req = ctx
      .switchToHttp()
      .getRequest<Request & { user?: AuthUserPayload }>();
    const u = req.user;
    if (!u || !Number.isFinite(u.id)) {
      throw new UnauthorizedException('Missing authenticated user');
    }
    return u;
  },
);
