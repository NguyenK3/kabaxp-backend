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

@Injectable()
export class OptionalJwtAccessGuard implements CanActivate {
  constructor(private readonly tokens: TokenService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx
      .switchToHttp()
      .getRequest<Request & { user?: { id: number; email?: string } }>();

    const h = req.headers?.authorization;
    if (!h) {
      // Guest: cho qua, không set req.user
      return true;
    }

    const [scheme, token] = h.split(' ');
    if (scheme !== 'Bearer' || !token) {
      // Có header nhưng format sai -> trả 401 (để client biết đang gửi sai)
      throw new UnauthorizedException('Invalid Authorization header format');
    }

    const payload = (await this.tokens.verify(
      token.trim(),
    )) as JwtAccessPayload;

    if (payload.typ !== 'access') {
      throw new UnauthorizedException('Bad token type');
    }

    const id = Number(payload.sub);
    if (!Number.isFinite(id)) {
      throw new UnauthorizedException('Malformed token subject');
    }

    req.user = { id, email: payload.email };
    return true;
  }
}
