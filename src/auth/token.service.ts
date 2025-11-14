import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { SignJWT, jwtVerify, importSPKI, importPKCS8, JWTPayload } from 'jose';
import { HashService } from '../common/crypto/hash.service.js';
import { Env } from '../config/env.js';

const TokenPair = z.object({ accessToken: z.string(), refreshToken: z.string(), refreshJti: z.string() });
export type TokenPair = z.infer<typeof TokenPair>;

@Injectable()
export class TokenService {
  private alg = 'EdDSA' as const;
  private publicKey!: CryptoKey;
  private privateKey!: CryptoKey;

  constructor(@Inject('ENV') private env: Env, private hash: HashService) {}

  async onModuleInit() {
    this.publicKey = await importSPKI(this.env.JWT_PUBLIC_KEY, this.alg);
    this.privateKey = await importPKCS8(this.env.JWT_PRIVATE_KEY, this.alg);
  }

  async signAccess(payload: JWTPayload) {
    return new SignJWT(payload)
      .setProtectedHeader({ alg: this.alg })
      .setIssuedAt()
      .setIssuer(this.env.TOKEN_ISSUER)
      .setExpirationTime(this.env.ACCESS_TOKEN_TTL)
      .sign(this.privateKey);
  }

  async signRefresh(sub: string, fingerprint: string) {
    const jti = this.hash.randomId(24);
    const token = await new SignJWT({ sub, typ: 'refresh', fpr: fingerprint })
      .setProtectedHeader({ alg: this.alg })
      .setJti(jti)
      .setIssuedAt()
      .setIssuer(this.env.TOKEN_ISSUER)
      .setExpirationTime(this.env.REFRESH_TOKEN_TTL)
      .sign(this.privateKey);
    return { token, jti } as const;
  }

  async verify(token: string) {
    const { payload } = await jwtVerify(token, this.publicKey, { issuer: this.env.TOKEN_ISSUER });
    return payload;
  }
}
