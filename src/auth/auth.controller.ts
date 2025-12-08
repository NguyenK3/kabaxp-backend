import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Ip,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { MailService } from '../mail/mail.service.js';
import type { Request } from 'express';
import { z } from 'zod';
import type { PublicUser, TokenPair } from './auth.types.js';
import { PrismaService } from '../../prisma/prisma.service';
import {
  EmailInput,
  LoginInput,
  MeOutput,
  OAuthCallbackInput,
  OTPRequestInput,
  OTPVerifyInput,
  RefreshInput,
  RegisterInput,
  ResetPasswordInput,
  TokenInput,
  TwoFAVerifyInput,
  UpdateMeInput,
} from './schema/auth.schema';
import {
  EmailDto,
  LoginDto,
  MeSchema,
  OAuthCallbackDto,
  OTPRequestDto,
  OTPVerifyDto,
  RefreshDto,
  RegisterDto,
  ResetPasswordDto,
  TokenDto,
  TwoFAVerifyDto,
  UpdateMeDto,
} from '../shared/zod';
import { JwtAccessGuard } from './guards/jwt.guard';
import * as authUserDecorator from './auth-user.decorator';
import { AuthUser, AuthUserPayload } from './auth-user.decorator';

interface AuthUser {
  id: number;
  email: string;
}

type Provider = 'google' | 'linkedin';

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  params: { provider?: Provider };
  headers: Request['headers'] & {
    'x-device-fingerprint'?: string | string[];
    'user-agent'?: string | string[];
  };
}

/** Header helpers */
function headerToString(
  v: string | string[] | undefined,
  fallback = '',
): string {
  if (Array.isArray(v)) return v[0] ?? fallback;
  return v ?? fallback;
}
function fingerprintFrom(req: AuthenticatedRequest): string {
  const v = req.headers['x-device-fingerprint'];
  const fp = Array.isArray(v) ? v[0] : v;
  return fp && true && fp.length > 0 ? fp : 'web';
}

/** Zod schema để parse dữ liệu trả về từ service (tránh any) */
const PublicUserLike = z.object({
  id: z.number(),
  email: z.string(),
  firstName: z.string().nullable().optional(),
  lastName: z.string().nullable().optional(),
  emailVerifiedAt: z.date().nullable().optional(),
  lastLoginAt: z.date().nullable().optional(),
});
type PublicUserLike = z.infer<typeof PublicUserLike>;

const TokenPairLike = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
});
type TokenPairLike = z.infer<typeof TokenPairLike>;

/** Chuẩn hóa null -> undefined để khớp PublicUser xuất ra API */
function normalizeUser(u: PublicUserLike): PublicUser {
  return {
    id: u.id,
    email: u.email,
    firstName: u.firstName ?? undefined,
    lastName: u.lastName ?? undefined,
    emailVerifiedAt: u.emailVerifiedAt ?? undefined,
    lastLoginAt: u.lastLoginAt ?? undefined,
  };
}
function toTokenPair(t: TokenPairLike): TokenPair {
  return { accessToken: t.accessToken, refreshToken: t.refreshToken };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly mail: MailService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('register')
  async register(
    @Body() body: unknown,
    @Ip() _ip: string | undefined,
    @Req() _req: AuthenticatedRequest,
  ): Promise<PublicUser> {
    const parsed: RegisterInput = RegisterDto.parse(body);
    const raw = await this.auth.register(parsed);
    const user = PublicUserLike.parse(raw);
    const { id, email } = user;
    const { link } = await this.auth.sendVerifyEmail(id, email);
    await this.mail.send(
      email,
      'Verify your email',
      `<p>Click to verify: <a href="${link}">Verify</a></p>`,
    );
    return normalizeUser(user);
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: unknown,
    @Req() req: AuthenticatedRequest,
    @Ip() ip: string | undefined,
  ): Promise<TokenPair> {
    const parsed: LoginInput = LoginDto.parse(body);
    const fingerprint = fingerprintFrom(req);
    const ua = headerToString(req.headers['user-agent'], '');
    const raw = await this.auth.login({ ...parsed, fingerprint, ip, ua });
    const tokens = TokenPairLike.parse(raw);
    return toTokenPair(tokens);
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Body() body: unknown,
    @Req() req: AuthenticatedRequest,
    @Ip() ip: string | undefined,
  ): Promise<TokenPair> {
    // đọc UA
    const ua = headerToString(req.headers['user-agent'], '');
    // đọc fingerprint từ header
    const fpHeader = fingerprintFrom(req);

    // trích refreshToken từ body một cách an toàn, không dùng any
    const BaseRefresh = z.object({ refreshToken: z.string().min(20) });
    const base = BaseRefresh.parse(body ?? {});

    // Nếu body có fingerprint hợp lệ (>=16) thì lấy, ngược lại fallback về header
    const BodyFp = z.object({ fingerprint: z.string().min(16) });
    let fp: string | undefined;
    const safeBody =
      body && typeof body === 'object'
        ? (body as Record<string, unknown>)
        : undefined;

    if (
      safeBody &&
      Object.prototype.hasOwnProperty.call(safeBody, 'fingerprint')
    ) {
      const val = safeBody['fingerprint'];
      if (typeof val === 'string' && val.length >= 16) {
        fp = val;
      }
    }
    // fallback nếu body không đạt chuẩn
    const fingerprint = fp ?? fpHeader;

    // bây giờ parse bằng DTO chính thức (đã có fingerprint chuẩn)
    const parsed: RefreshInput = RefreshDto.parse({
      refreshToken: base.refreshToken,
      fingerprint,
      ip,
      ua,
    });

    const tokens = await this.auth.refresh(parsed);
    // nếu bạn đang dùng TokenPairLike.parse(...) thì giữ nguyên,
    // còn không thì trả thẳng tokens (đã là TokenPair)
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  @Post('logout')
  @UseGuards(JwtAccessGuard)
  async logout(@Req() req: AuthenticatedRequest): Promise<{ success: true }> {
    const userId: number | undefined = req.user?.id;
    if (!userId) return { success: true as const };
    return this.auth.logout(userId);
  }

  // auth.controller.ts
  // @Post('send-verify-email')
  // async sendVerify(
  //   @Body()
  //   dto: {
  //     email: string;
  //     redirectUrl?: string;
  //     mode?: 'verify' | 'magic';
  //     next?: string;
  //   },
  // ) {
  //   const user = await this.prisma.user.upsert({
  //     where: { email: dto.email },
  //     update: {},
  //     create: { email: dto.email, credentials: { create: {} } },
  //   });
  //
  //   const { link } = await this.auth.sendVerifyEmail(user.id, user.email, {
  //     redirectUrl: dto.redirectUrl,
  //     mode: dto.mode ?? 'magic',
  //     next: dto.next ?? '/',
  //   });
  //
  //   // ✅ Gọi đúng chữ ký: to, subject, html
  //   await this.mail.send(
  //     user.email,
  //     'Đăng nhập bằng email link',
  //     `<p>Nhấn để tiếp tục: <a href="${link}">${link}</a></p>`,
  //   );
  //
  //   return { ok: true, link }; // tạm thời trả về link để bạn check console
  // }

  @Post('send-verify-email')
  async sendVerify(
    @Body()
    dto: {
      email: string;
      redirectUrl?: string;
      mode?: 'verify' | 'magic';
      next?: string;
    },
  ) {
    // 1) Tìm user theo email
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      // nếu muốn đảm bảo phải là tài khoản có credentials thì có thể include credentials
      // include: { credentials: true },
    });

    if (!user) {
      // Không tạo user mới, chỉ cho login link nếu đã đăng ký
      throw new BadRequestException('Email chưa được đăng ký.');
    }

    // 2) Tạo link verify cho user đó
    const { link } = await this.auth.sendVerifyEmail(user.id, user.email, {
      redirectUrl: dto.redirectUrl,
      mode: dto.mode ?? 'magic',
      next: dto.next ?? '/',
    });

    // 3) Gửi mail
    await this.mail.send(
      user.email,
      'Đăng nhập bằng email link',
      `<p>Nhấn để tiếp tục: <a href="${link}">${link}</a></p>`,
    );

    // FE không cần link trả về
    return { ok: true as const };
  }

  @Post('verify-email')
  async verifyEmail(@Body() body: unknown): Promise<{ success: true }> {
    const parsed: TokenInput = TokenDto.parse(body);
    return this.auth.verifyEmail(parsed.token);
  }

  @Post('forgot-password')
  async forgot(@Body() body: unknown): Promise<{ success: true }> {
    const parsed: EmailInput = EmailDto.parse(body);
    const { link } = await this.auth.requestPasswordReset(parsed.email);
    await this.mail.send(
      parsed.email,
      'Reset password',
      `<a href="${link}">Reset password</a>`,
    );
    return { success: true as const };
  }

  @Post('reset-password')
  async reset(@Body() body: unknown): Promise<{ success: true }> {
    const parsed: ResetPasswordInput = ResetPasswordDto.parse(body);
    return this.auth.resetPassword(parsed.token, parsed.newPassword);
  }

  @Post('2fa/setup')
  @UseGuards(JwtAccessGuard)
  async setup2FA(
    @Req() req: AuthenticatedRequest,
  ): Promise<
    | { secret: string; uri: string; qr: string }
    | { success: false; message: 'Unauthorized' }
  > {
    const userId = req.user?.id;
    if (!userId)
      return { success: false as const, message: 'Unauthorized' as const };
    return this.auth.twoFASetup(userId);
  }

  @Post('2fa/verify')
  @UseGuards(JwtAccessGuard)
  async verify2FA(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
  ): Promise<{ success: true } | { success: false; message: 'Unauthorized' }> {
    const userId = req.user?.id;
    if (!userId)
      return { success: false as const, message: 'Unauthorized' as const };
    const parsed: TwoFAVerifyInput = TwoFAVerifyDto.parse(body);
    return this.auth.twoFAVerify(userId, parsed.code);
  }

  @Post('otp/request')
  async otpRequest(@Body() body: unknown): Promise<{ success: true }> {
    const parsed: OTPRequestInput = OTPRequestDto.parse(body);
    const { code } = await this.auth.otpRequest(parsed.email);
    await this.mail.send(
      parsed.email,
      'Your login code',
      `<p>Your code: <b>${code}</b> (valid 10 minutes)</p>`,
    );
    return { success: true as const };
  }

  @Post('otp/verify')
  async otpVerify(
    @Body() body: unknown,
    @Req() req: AuthenticatedRequest,
  ): Promise<TokenPair> {
    const parsed: OTPVerifyInput = OTPVerifyDto.parse(body);
    const fingerprint = fingerprintFrom(req);
    const raw = await this.auth.otpVerify(
      parsed.email,
      parsed.code,
      fingerprint,
    );
    const tokens = TokenPairLike.parse(raw);
    return toTokenPair(tokens);
  }

  @Post('oauth/:provider/callback')
  async oauth(
    @Req() req: AuthenticatedRequest,
    @Ip() ip: string | undefined,
    @Body() body: unknown,
  ): Promise<TokenPair | { success: false; message: 'Unsupported provider' }> {
    const parsed: OAuthCallbackInput = OAuthCallbackDto.parse(body);
    const provider = req.params.provider;
    if (provider !== 'google' && provider !== 'linkedin') {
      return {
        success: false as const,
        message: 'Unsupported provider' as const,
      };
    }
    const fingerprint = fingerprintFrom(req);
    const ua = headerToString(req.headers['user-agent'], '');
    const raw = await this.auth.oauthLogin(
      provider,
      parsed.code,
      parsed.redirectUri,
      fingerprint,
      ip,
      ua,
    );
    const tokens = TokenPairLike.parse(raw);
    return toTokenPair(tokens);
  }

  @Get('me')
  @UseGuards(JwtAccessGuard)
  async me(
    @AuthUser() user: authUserDecorator.AuthUserPayload,
  ): Promise<MeOutput> {
    const raw = await this.auth.getMe(user.id);

    // Parse bằng Zod tránh any, đúng style controller hiện tại
    return MeSchema.parse(raw);
  }

  @Patch('me')
  @UseGuards(JwtAccessGuard)
  async updateMe(
    @AuthUser() user: authUserDecorator.AuthUserPayload,
    @Body() body: unknown,
  ) {
    const parsed = UpdateMeDto.parse(body); // parsed là output type
    return this.auth.updateMe(user.id, parsed);
  }

  @Get('test')
  async testUrl() {
    return 'test thành công';
  }
}
