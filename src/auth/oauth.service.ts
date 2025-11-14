import { HttpService } from '@nestjs/axios';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import * as env from '../config/env';

@Injectable()
export class OAuthService {
  constructor(
    private http: HttpService,
    @Inject('ENV') private env: env.Env,
  ) {}

  async exchangeCode(
    provider: 'google' | 'linkedin',
    code: string,
    redirectUri: string,
  ) {
    if (provider === 'google') {
      const tokenRes = await firstValueFrom(
        this.http.post('https://oauth2.googleapis.com/token', {
          code,
          client_id: this.env.GOOGLE_CLIENT_ID,
          client_secret: this.env.GOOGLE_CLIENT_SECRET,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      );
      const { id_token, access_token } = tokenRes.data;
      const JWKS = createRemoteJWKSet(
        new URL('https://www.googleapis.com/oauth2/v3/certs'),
      );
      const { payload } = await jwtVerify(id_token, JWKS, {
        issuer: 'https://accounts.google.com',
        audience: this.env.GOOGLE_CLIENT_ID,
      });
      const profile = {
        id: payload.sub as string,
        email: String(payload.email),
        email_verified: Boolean(payload.email_verified),
        name: (payload.name as string) ?? undefined,
        picture: (payload.picture as string) ?? undefined,
      };
      return {
        providerId: profile.id,
        email: profile.email,
        name: profile.name,
        access_token,
      };
    }

    if (provider === 'linkedin') {
      const tokenRes = await firstValueFrom(
        this.http.post(
          'https://www.linkedin.com/oauth/v2/accessToken',
          new URLSearchParams({
            code,
            client_id: this.env.LINKEDIN_CLIENT_ID!,
            client_secret: this.env.LINKEDIN_CLIENT_SECRET!,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
          }).toString(),
          { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
        ),
      );
      const { access_token } = tokenRes.data as { access_token: string };
      const userRes = await firstValueFrom(
        this.http.get('https://api.linkedin.com/v2/userinfo', {
          headers: { Authorization: `Bearer ${access_token}` },
        }),
      );
      const u = userRes.data as { sub: string; email: string; name?: string };
      if (!u?.sub) throw new UnauthorizedException('Invalid LinkedIn profile');
      return { providerId: u.sub, email: u.email, name: u.name, access_token };
    }

    throw new UnauthorizedException('Unsupported provider');
  }
}
