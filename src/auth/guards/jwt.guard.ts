import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, Inject } from '@nestjs/common';
import { jwtVerify, importSPKI } from 'jose';
import { Env } from '../../config/env.js';

@Injectable()
export class JwtGuard implements CanActivate {
  private key!: CryptoKey;
  constructor(@Inject('ENV') private env: Env) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const auth = String(req.headers['authorization'] || '');
    if (!auth.startsWith('Bearer ')) throw new UnauthorizedException('Missing token');
    this.key ??= await importSPKI(this.env.JWT_PUBLIC_KEY, 'EdDSA');
    try {
      const token = auth.slice(7);
      const { payload } = await jwtVerify(token, this.key, { issuer: this.env.TOKEN_ISSUER });
      req.user = { id: payload.sub, email: payload.email };
      return true;
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }
}
