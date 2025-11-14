// src/auth/token.service.ts
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import {
  SignJWT,
  jwtVerify,
  importSPKI,
  importPKCS8,
  type JWTPayload,
} from 'jose';
import { randomUUID } from 'node:crypto';
import type { Env } from '../config/env.js';

@Injectable()
export class TokenService {
  // jose không export JWSSignatureAlgorithm; dùng literal type ổn định:
  private readonly alg = 'EdDSA' as const;

  // key đã nạp/parse sẵn (readonly để ESLint không cảnh báo)
  private readonly publicKeyPromise: Promise<CryptoKey>;
  private readonly privateKeyPromise: Promise<CryptoKey>;

  constructor(@Inject('ENV') private readonly env: Env) {
    // YÊU CẦU: PUBLIC là SPKI; PRIVATE là PKCS#8
    this.publicKeyPromise = importSPKI(this.env.JWT_PUBLIC_KEY, this.alg);
    this.privateKeyPromise = importPKCS8(this.env.JWT_PRIVATE_KEY, this.alg);
  }

  private accessTtl(): string {
    // jose cho phép chuỗi '15m' | '2h' | '30d' ...
    return this.env.ACCESS_TOKEN_TTL || '15m';
  }

  private refreshTtl(): string {
    return this.env.REFRESH_TOKEN_TTL || '30d';
    // nếu muốn buộc số giây: có thể đổi sang '2592000s' v.v.
  }

  /** Ký access token: luôn có typ="access" */
  async signAccess(claims: { sub: string; email?: string }): Promise<string> {
    const priv = await this.privateKeyPromise;

    return await new SignJWT({
      ...claims,
      typ: 'access', // QUAN TRỌNG: guard sẽ kiểm tra field này
    })
      .setProtectedHeader({ alg: this.alg })
      .setIssuer(this.env.TOKEN_ISSUER)
      .setAudience('user')
      .setIssuedAt()
      .setExpirationTime(this.accessTtl())
      .sign(priv);
  }

  /** Ký refresh token: có typ="refresh", fingerprint (fpr), jti để rotation */
  async signRefresh(
    sub: string,
    fingerprint: string,
  ): Promise<{ token: string; jti: string }> {
    const priv = await this.privateKeyPromise;
    const jti = randomUUID();

    const token = await new SignJWT({
      sub,
      typ: 'refresh',
      fpr: fingerprint,
      jti,
    })
      .setProtectedHeader({ alg: this.alg })
      .setIssuer(this.env.TOKEN_ISSUER)
      .setAudience('user')
      .setIssuedAt()
      .setExpirationTime(this.refreshTtl())
      .sign(priv);

    return { token, jti };
  }

  /** Verify token (access hoặc refresh). Trả payload đã parse. */
  async verify(token: string): Promise<JWTPayload> {
    const pub = await this.publicKeyPromise;
    try {
      const { payload } = await jwtVerify(token, pub, {
        issuer: this.env.TOKEN_ISSUER,
        audience: 'user',
      });
      return payload;
    } catch {
      // Không gán error kiểu unknown vào biến (tránh ESLint no-unsafe-*)
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
