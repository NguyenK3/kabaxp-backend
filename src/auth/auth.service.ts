import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { HashService } from '../common/crypto/hash.service.js';
import { TokenService } from './token.service.js';
import * as env from '../config/env.js';
import * as OTPAuth from 'otpauth';
import * as QRCode from 'qrcode';
import { OAuthService } from './oauth.service.js';
import { PrismaService } from '../../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { UpdateMeInput } from './schema/auth.schema';
import { FullUserSchema } from '../shared/zod';

type Nullable<T> = T | null | undefined;

interface LoginInput {
  email: string;
  password: string;
  twoFACode?: string;
  fingerprint: string;
  ip?: string;
  ua?: string;
}
interface RefreshInput {
  refreshToken: string;
  fingerprint: string;
  ip?: string;
  ua?: string;
}

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

interface PublicUser {
  id: number;
  email: string;
  firstName?: Nullable<string>;
  lastName?: Nullable<string>;
  emailVerifiedAt?: Nullable<Date>;
  lastLoginAt?: Nullable<Date>;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hash: HashService,
    private readonly tokens: TokenService,
    private readonly oauth: OAuthService,
    private readonly roles: RolesService,
    @Inject('ENV') private readonly env: env.Env,
  ) {}

  // =========================
  // Helpers
  // =========================

  private projectUser(u: {
    id: number;
    email: string;
    firstName: Nullable<string>;
    lastName: Nullable<string>;
    emailVerifiedAt: Nullable<Date>;
    lastLoginAt: Nullable<Date>;
  }): PublicUser {
    return {
      id: u.id,
      email: u.email,
      firstName: u.firstName ?? undefined,
      lastName: u.lastName ?? undefined,
      emailVerifiedAt: u.emailVerifiedAt ?? undefined,
      lastLoginAt: u.lastLoginAt ?? undefined,
    };
  }

  private async recordAttempt(params: {
    email: Nullable<string>;
    userId: Nullable<number>;
    success: boolean;
    reason?: string;
    ip?: string;
    ua?: string;
  }): Promise<void> {
    const { email, userId, success, reason, ip, ua } = params;
    await this.prisma.loginAttempt.create({
      data: {
        email: email ?? undefined,
        userId: userId ?? undefined,
        success,
        reason,
        ip,
        userAgent: ua,
      },
    });
  }

  private async tooManyFailures(email: string): Promise<boolean> {
    const since = new Date(Date.now() - 15 * 60 * 1000); // 15 phút
    const fails = await this.prisma.loginAttempt.count({
      where: { email, success: false, createdAt: { gte: since } },
    });
    return fails >= 5;
  }

  private parseTTL(ttl: string): number {
    // "15m" / "30d" / "2h" / "45s"
    const m = ttl.match(/^(\d+)([smhd])$/);
    if (!m) return 0;
    const n = Number(m[1]);
    const u = m[2];
    return (
      n *
      (u === 's'
        ? 1_000
        : u === 'm'
          ? 60_000
          : u === 'h'
            ? 3_600_000
            : 86_400_000)
    );
  }

  // =========================
  // Registration + Email verification
  // =========================

  async register(input: {
    email: string;
    password: string;
    firstName?: string;
    lastName?: string;
    displayName: string;
    phoneNumber?: string;
  }): Promise<PublicUser> {
    const exists = await this.prisma.user.findUnique({
      where: { email: input.email },
    });
    if (exists) throw new BadRequestException('Email already in use');

    const passwordHash = await this.hash.hashPassword(input.password);

    // ✅ Transaction để bảo đảm atomic
    const user = await this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email: input.email,
          firstName: input.firstName,
          lastName: input.lastName,
          displayName: input.displayName,
          phoneNumber: input.phoneNumber ?? null,
          credentials: { create: { passwordHash } },
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          displayName: true,
          emailVerifiedAt: true,
          lastLoginAt: true,
        },
      });

      // ✅ Nếu role 'user' chưa có thì tự tạo
      const userRole = await tx.role.upsert({
        where: { name: 'user' },
        update: {}, // đã có thì thôi
        create: { name: 'user' },
      });

      // ✅ Gán role idempotent (tránh lỗi nếu composite unique)
      await tx.userRole
        .create({
          data: { userId: createdUser.id, roleId: userRole.id },
        })
        .catch(() => {
          // ignore nếu đã tồn tại (phòng trường hợp retry)
        });

      return createdUser;
    });

    return this.projectUser(user);
  }

  // Thay chữ ký: cho phép truyền options từ controller
  // auth.service.ts
  async sendVerifyEmail(
    userId: number,
    email: string,
    options?: {
      redirectUrl?: string; // FE gửi: /auth/verify-email?mode=magic&next=...
      mode?: 'verify' | 'magic';
      next?: string;
    },
  ): Promise<{ link: string }> {
    const tokenPlain = this.hash.randomId(24);
    const tokenHash = this.hash.sha256(tokenPlain);
    const ttlMs = 24 * 60 * 60 * 1000;

    await this.prisma.emailVerificationToken.create({
      data: {
        userId,
        token: tokenHash,
        expiresAt: new Date(Date.now() + ttlMs),
      },
    });

    let link: string;

    if (options?.redirectUrl) {
      // ✅ GIỮ nguyên query hiện có (mode, next) rồi thêm token
      const u = new URL(options.redirectUrl);
      u.searchParams.set('token', tokenPlain); // chỉ thêm token, không xoá param khác
      // (tuỳ nhu cầu, có thể set lại mode/next nếu muốn force)
      if (options.mode) u.searchParams.set('mode', options.mode);
      if (options.next) u.searchParams.set('next', options.next);
      link = u.toString();
    } else {
      // Fallback cũ
      link = `${this.env.TOKEN_ISSUER}/auth/verify-email?token=${tokenPlain}`;
    }

    return { link };
  }

  async verifyEmail(token: string): Promise<{ success: true }> {
    const row = await this.prisma.emailVerificationToken.findFirst({
      where: { token: this.hash.sha256(token), usedAt: null },
    });
    if (!row || row.expiresAt < new Date())
      throw new BadRequestException('Token invalid/expired');

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: row.userId },
        data: { emailVerifiedAt: new Date() },
      }),
      this.prisma.emailVerificationToken.update({
        where: { id: row.id },
        data: { usedAt: new Date() },
      }),
    ]);

    return { success: true };
  }

  // =========================
  // Password login + 2FA (TOTP)
  // =========================

  async login(input: LoginInput): Promise<TokenPair> {
    if (await this.tooManyFailures(input.email)) {
      throw new UnauthorizedException('Too many attempts. Try again later.');
    }

    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      include: { credentials: true },
    });

    if (!user || !user.credentials?.passwordHash) {
      await this.recordAttempt({
        email: input.email,
        userId: null,
        success: false,
        reason: 'NO_USER_OR_PASSWORD',
        ip: input.ip,
        ua: input.ua,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    const ok = await this.hash.verifyPassword(
      user.credentials.passwordHash,
      input.password,
    );
    if (!ok) {
      await this.recordAttempt({
        email: input.email,
        userId: user.id,
        success: false,
        reason: 'BAD_PASSWORD',
        ip: input.ip,
        ua: input.ua,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    // Nếu bật 2FA => cần mã TOTP
    if (user.credentials.twoFAEnabled) {
      if (!input.twoFACode) throw new UnauthorizedException('2FA required');

      const secret = user.credentials.twoFASecret;
      if (!secret) throw new UnauthorizedException('2FA secret missing');

      const totp = new OTPAuth.TOTP({
        issuer: 'YourApp',
        label: user.email,
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromBase32(secret),
      });

      const delta = totp.validate({ token: input.twoFACode, window: 1 });
      if (delta === null) {
        await this.recordAttempt({
          email: input.email,
          userId: user.id,
          success: false,
          reason: 'BAD_2FA',
          ip: input.ip,
          ua: input.ua,
        });
        throw new UnauthorizedException('Invalid 2FA code');
      }
    }

    // cập nhật lần đăng nhập
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    // cấp token
    const accessToken = await this.tokens.signAccess({
      sub: String(user.id),
      email: user.email,
    });
    const { token: refreshToken, jti } = await this.tokens.signRefresh(
      String(user.id),
      input.fingerprint,
    );

    // lưu hashed jti cho rotation + reuse detection
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: this.hash.sha256(jti),
        ip: input.ip,
        userAgent: input.ua,
        expiresAt: new Date(
          Date.now() + this.parseTTL(this.env.REFRESH_TOKEN_TTL),
        ),
      },
    });

    await this.recordAttempt({
      email: input.email,
      userId: user.id,
      success: true,
      ip: input.ip,
      ua: input.ua,
    });

    return { accessToken, refreshToken };
  }

  // =========================
  // Refresh rotation + reuse detection
  // =========================

  async refresh(input: RefreshInput): Promise<TokenPair> {
    const payload = await this.tokens.verify(input.refreshToken);
    const typ = (payload as { typ?: string }).typ;
    const fpr = (payload as { fpr?: string }).fpr;
    const jti = String((payload as { jti?: string }).jti ?? '');

    if (typ !== 'refresh' || !jti)
      throw new UnauthorizedException('Bad token type');
    if (fpr !== input.fingerprint)
      throw new UnauthorizedException('Fingerprint mismatch');

    const row = await this.prisma.refreshToken.findFirst({
      where: { token: this.hash.sha256(jti), revokedAt: null },
    });

    if (!row || row.expiresAt < new Date())
      throw new UnauthorizedException('Token revoked or expired');

    // revoke hiện tại
    await this.prisma.refreshToken.update({
      where: { id: row.id },
      data: { revokedAt: new Date() },
    });

    // cấp cặp mới
    const { token: refreshToken, jti: newJti } = await this.tokens.signRefresh(
      String(row.userId),
      input.fingerprint,
    );
    await this.prisma.refreshToken.create({
      data: {
        userId: row.userId,
        token: this.hash.sha256(newJti),
        ip: input.ip,
        userAgent: input.ua,
        expiresAt: new Date(
          Date.now() + this.parseTTL(this.env.REFRESH_TOKEN_TTL),
        ),
      },
    });

    const accessToken = await this.tokens.signAccess({
      sub: String(row.userId),
    });
    return { accessToken, refreshToken };
  }

  // =========================
  // Logout
  // =========================

  async logout(userId: number): Promise<{ success: true }> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { success: true };
  }

  // =========================
  // Password reset
  // =========================

  async requestPasswordReset(email: string): Promise<{ link: string }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      // bảo mật: không tiết lộ user tồn tại hay không
      return {
        link: `${this.env.TOKEN_ISSUER}/auth/reset-password?token=dummy`,
      };
    }
    const tokenPlain = this.hash.randomId(24);
    const tokenHash = this.hash.sha256(tokenPlain);
    const ttlMs = 30 * 60 * 1000;

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        token: tokenHash,
        expiresAt: new Date(Date.now() + ttlMs),
      },
    });

    const link = `${this.env.TOKEN_ISSUER}/auth/reset-password?token=${tokenPlain}`;
    return { link };
  }

  async resetPassword(
    token: string,
    newPassword: string,
  ): Promise<{ success: true }> {
    const row = await this.prisma.passwordResetToken.findFirst({
      where: { token: this.hash.sha256(token), usedAt: null },
    });
    if (!row || row.expiresAt < new Date())
      throw new BadRequestException('Token invalid/expired');

    const passwordHash = await this.hash.hashPassword(newPassword);

    await this.prisma.$transaction([
      this.prisma.userCredential.update({
        where: { userId: row.userId },
        data: { passwordHash, passwordUpdated: new Date() },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: row.id },
        data: { usedAt: new Date() },
      }),
      // revoke toàn bộ refresh tokens đang còn hiệu lực sau khi đổi mật khẩu
      this.prisma.refreshToken.updateMany({
        where: { userId: row.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { success: true };
  }

  // =========================
  // 2FA (TOTP)
  // =========================

  async twoFASetup(
    userId: number,
  ): Promise<{ secret: string; uri: string; qr: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();

    const secret = new OTPAuth.Secret(); // 160-bit random
    const totp = new OTPAuth.TOTP({
      issuer: 'YourApp',
      label: user.email,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret,
    });

    const uri = totp.toString(); // otpauth://
    const qr = await QRCode.toDataURL(uri);

    await this.prisma.userCredential.update({
      where: { userId },
      data: { twoFASecret: secret.base32, twoFAEnabled: false },
    });

    return { secret: secret.base32, uri, qr };
  }

  async twoFAVerify(userId: number, code: string): Promise<{ success: true }> {
    const cred = await this.prisma.userCredential.findUnique({
      where: { userId },
    });
    if (!cred?.twoFASecret) throw new BadRequestException('Setup required');

    const totp = new OTPAuth.TOTP({
      issuer: 'YourApp',
      label: String(userId),
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(cred.twoFASecret),
    });

    const delta = totp.validate({ token: code, window: 1 });
    if (delta === null) throw new UnauthorizedException('Invalid 2FA code');

    await this.prisma.userCredential.update({
      where: { userId },
      data: { twoFAEnabled: true },
    });

    return { success: true };
  }

  // =========================
  // OTP Login (email code)
  // =========================

  /**
   * Tạo OTP 6 chữ số (lưu tạm vào passwordResetToken để tái dụng bảng, TTL 10 phút).
   * Controller sẽ chịu trách nhiệm gửi email OTP tới người dùng.
   */
  async otpRequest(email: string): Promise<{ code: string }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return { code: '000000' }; // tránh lộ thông tin, vẫn giả vờ tạo

    const code = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
    const hash = this.hash.sha256(code);

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        token: hash, // lưu hash của OTP
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    return { code };
  }

  async otpVerify(
    email: string,
    code: string,
    fingerprint: string,
  ): Promise<TokenPair> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new UnauthorizedException('Invalid');

    const hashVal = this.hash.sha256(code);
    const row = await this.prisma.passwordResetToken.findFirst({
      where: { userId: user.id, token: hashVal, usedAt: null },
    });
    if (!row || row.expiresAt < new Date())
      throw new UnauthorizedException('Invalid/expired');

    // mark used
    await this.prisma.passwordResetToken.update({
      where: { id: row.id },
      data: { usedAt: new Date() },
    });

    // cấp token
    const accessToken = await this.tokens.signAccess({
      sub: String(user.id),
      email: user.email,
    });
    const { token: refreshToken, jti } = await this.tokens.signRefresh(
      String(user.id),
      fingerprint,
    );
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: this.hash.sha256(jti),
        expiresAt: new Date(
          Date.now() + this.parseTTL(this.env.REFRESH_TOKEN_TTL),
        ),
      },
    });

    return { accessToken, refreshToken };
  }

  // =========================
  // OAuth (Google / LinkedIn)
  // =========================

  async oauthLogin(
    provider: 'google' | 'linkedin',
    code: string,
    redirectUri: string,
    fingerprint: string,
    ip?: string,
    ua?: string,
  ): Promise<TokenPair> {
    const { providerId, email } = await this.oauth.exchangeCode(
      provider,
      code,
      redirectUri,
    );

    let user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          emailVerifiedAt: new Date(),
          oauthAccounts: {
            create: { provider, providerAccountId: providerId },
          },
          credentials: { create: {} }, // để có slot 2FA/đổi mật khẩu sau này
        },
      });
      const userRole = await this.prisma.role.findUnique({
        where: { name: 'user' },
      });
      if (userRole) {
        await this.prisma.userRole.create({
          data: { userId: user.id, roleId: userRole.id },
        });
      }
    } else {
      // upsert liên kết OAuth
      await this.prisma.oAuthAccount.upsert({
        where: {
          provider_providerAccountId: {
            provider,
            providerAccountId: providerId,
          },
        },
        update: {},
        create: { provider, providerAccountId: providerId, userId: user.id },
      });
    }

    const accessToken = await this.tokens.signAccess({
      sub: String(user.id),
      email: user.email,
    });
    const { token: refreshToken, jti } = await this.tokens.signRefresh(
      String(user.id),
      fingerprint,
    );

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: this.hash.sha256(jti),
        ip,
        userAgent: ua,
        expiresAt: new Date(
          Date.now() + this.parseTTL(this.env.REFRESH_TOKEN_TTL),
        ),
      },
    });

    return { accessToken, refreshToken };
  }

  async updateMe(userId: number, input: UpdateMeInput) {
    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        displayName: true,
        phoneNumber: true,
        imagePersonal: true,
        descriptionPersonal: true,
        summaryPersonal: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
      },
    });

    if (!current) throw new NotFoundException('User not found');

    // merge đảm bảo "đủ field DB"
    const merged = { ...current, ...input };

    // validate full object sau merge
    FullUserSchema.parse(merged);

    const data: Partial<UpdateMeInput> = {
      ...(input.firstName !== undefined && { firstName: input.firstName }),
      ...(input.lastName !== undefined && { lastName: input.lastName }),
      ...(input.displayName !== undefined && {
        displayName: input.displayName,
      }),
      ...(input.phoneNumber !== undefined && {
        phoneNumber: input.phoneNumber,
      }),

      ...(input.imagePersonal !== undefined && {
        imagePersonal: input.imagePersonal,
      }),
      ...(input.descriptionPersonal !== undefined && {
        descriptionPersonal: input.descriptionPersonal,
      }),
      ...(input.summaryPersonal !== undefined && {
        summaryPersonal: input.summaryPersonal,
      }),
    };

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        displayName: true,
        phoneNumber: true,
        imagePersonal: true,
        descriptionPersonal: true,
        summaryPersonal: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
      },
    });

    // optional: check lại lần cuối
    return FullUserSchema.parse(updated);
  }

  // auth.service.ts
  async getMe(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,

        firstName: true,
        lastName: true,
        displayName: true,
        phoneNumber: true,

        imagePersonal: true,
        descriptionPersonal: true,
        summaryPersonal: true,

        emailVerifiedAt: true,
        lastLoginAt: true,
      },
    });

    if (!user) throw new NotFoundException('User not found');

    const { effective } = await this.roles.listUserRoles(userId);
    const roles = effective.map((r) => r.name); // ['user', 'company', 'admin', ...]
    return {
      ...user,
      roles,
    };
  }
}
