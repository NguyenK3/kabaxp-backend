import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { TokenService } from '../token.service';

interface JwtAccessPayload {
  sub: string;
  email?: string;
  typ?: 'access' | 'refresh';
}

function extractBearer(req: Request): string {
  const h = req.headers?.authorization;
  if (!h) throw new UnauthorizedException('Missing Authorization header');
  const [scheme, token] = h.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new UnauthorizedException('Invalid Authorization header format');
  }
  return token.trim();
}

@Injectable()
export class JwtAccessGuard implements CanActivate {
  constructor(private readonly tokens: TokenService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request & { user?: any }>();
    const jwt = extractBearer(req);
    const payload = (await this.tokens.verify(jwt)) as JwtAccessPayload;

    if (payload.typ !== 'access') {
      throw new UnauthorizedException('Bad token type');
    }

    const id = Number(payload.sub);
    if (!Number.isFinite(id))
      throw new UnauthorizedException('Malformed token subject');

    req.user = { id, email: payload.email };
    return true;
  }
}
