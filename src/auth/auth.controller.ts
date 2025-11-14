import { Body, Controller, Get, HttpCode, Ip, Post, Query, Req, Res } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { EmailDto, LoginDto, OAuthCallbackDto, OTPRequestDto, OTPVerifyDto, RefreshDto, RegisterDto, ResetPasswordDto, TokenDto, TwoFAVerifyDto } from './dto.js';
import { MailService } from '../mail/mail.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Request, Response } from 'express';

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService, private mail: MailService, private prisma: PrismaService) {}

  @Post('register')
  async register(@Body() body: any, @Ip() ip: string, @Req() req: Request) {
    const parsed = RegisterDto.parse(body);
    const user = await this.auth.register(parsed as any);
    const { link } = await this.auth.sendVerifyEmail((user as any).id, (user as any).email);
    await this.mail.send((user as any).email, 'Verify your email', `<p>Click to verify: <a href="${link}">Verify</a></p>`);
    return user;
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body() body: any, @Req() req: Request, @Ip() ip: string) {
    const parsed = LoginDto.parse(body);
    const fingerprint = (req.headers['x-device-fingerprint'] as string) || 'web';
    const { accessToken, refreshToken } = await this.auth.login({ ...(parsed as any), fingerprint, ip, ua: req.headers['user-agent'] as string });
    return { accessToken, refreshToken };
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() body: any, @Req() req: Request, @Ip() ip: string) {
    const parsed = RefreshDto.parse(body);
    return this.auth.refresh({ ...(parsed as any), ip, ua: req.headers['user-agent'] as string });
  }

  @Post('logout')
  async logout(@Req() req: Request) {
    const userId = Number((req as any).user?.id ?? 0);
    if (!userId) return { success: true };
    return this.auth.logout(userId);
  }

  @Post('send-verify-email')
  async sendVerify(@Body() body: any) {
    const parsed = EmailDto.parse(body);
    const user = await this.prisma.user.findUnique({ where: { email: parsed.email } });
    if (!user) return { success: true };
    const { link } = await this.auth.sendVerifyEmail(user.id, user.email);
    await this.mail.send(user.email, 'Verify your email', `<a href="${link}">Verify</a>`);
    return { success: true };
  }

  @Post('verify-email')
  async verifyEmail(@Body() body: any) {
    const parsed = TokenDto.parse(body);
    return this.auth.verifyEmail(parsed.token);
  }

  @Post('forgot-password')
  async forgot(@Body() body: any) {
    const parsed = EmailDto.parse(body);
    const { link } = await this.auth.requestPasswordReset(parsed.email);
    await this.mail.send(parsed.email, 'Reset password', `<a href="${link}">Reset password</a>`);
    return { success: true };
  }

  @Post('reset-password')
  async reset(@Body() body: any) {
    const parsed = ResetPasswordDto.parse(body);
    return this.auth.resetPassword(parsed.token, parsed.newPassword);
  }

  @Post('2fa/setup') async setup2FA(@Req() req: Request) { return this.auth.twoFASetup(Number((req as any).user?.id)); }
  @Post('2fa/verify') async verify2FA(@Req() req: Request, @Body() body: any) { const parsed = TwoFAVerifyDto.parse(body); return this.auth.twoFAVerify(Number((req as any).user?.id), parsed.code); }

  @Post('otp/request') async otpRequest(@Body() body: any) { const parsed = OTPRequestDto.parse(body); const { code } = await this.auth.otpRequest(parsed.email); await this.mail.send(parsed.email, 'Your login code', `<p>Your code: <b>${code}</b> (valid 10 minutes)</p>`); return { success: true }; }
  @Post('otp/verify') async otpVerify(@Body() body: any, @Req() req: Request) { const parsed = OTPVerifyDto.parse(body); const fingerprint = (req.headers['x-device-fingerprint'] as string) || 'web'; return this.auth.otpVerify(parsed.email, parsed.code, fingerprint); }

  @Post('oauth/:provider/callback') async oauth(@Req() req: Request, @Res() res: Response, @Ip() ip: string, @Body() body: any) {
    const parsed = OAuthCallbackDto.parse(body);
    const provider = (req.params as any).provider as 'google' | 'linkedin';
    const fingerprint = (req.headers['x-device-fingerprint'] as string) || 'web';
    const tokens = await this.auth.oauthLogin(provider, parsed.code, parsed.redirectUri, fingerprint, ip, req.headers['user-agent'] as string);
    return tokens;
  }
}
