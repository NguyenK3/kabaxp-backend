import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { MailerService } from '@nestjs-modules/mailer';
import { ConfigService } from '@nestjs/config';
import { RegisterDto } from './schema/auth.schema';
import { RegisterDtoSchema } from '../shared/zod';

@Injectable()
export class AuthService {
  private rateLimitMap = new Map<
    string,
    { count: number; lastAttempt: Date }
  >(); // Simple in-memory rate limiter for demo; use Redis in prod for distributed

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private mailer: MailerService,
    private config: ConfigService,
  ) {}

  // Helper: Generate secure random token (crypto is built-in, very popular)
  private generateToken(length = 64): string {
    return crypto.randomBytes(length).toString('hex');
  }

  // Helper: Send email (with added security: no-reply sender, etc.)
  private async sendEmail(to: string, subject: string, html: string) {
    try {
      await this.mailer.sendMail({
        from: this.config.get('NO_REPLY_EMAIL'), // Use no-reply for security
        to,
        subject,
        html,
      });
    } catch (error) {
      throw new InternalServerErrorException('Failed to send email');
    }
  }

  // Enhanced: Rate limit check (global per IP, 10 req/min)
  private checkRateLimit(ip: string) {
    const now = new Date();
    const record = this.rateLimitMap.get(ip) || { count: 0, lastAttempt: now };
    if (now.getTime() - record.lastAttempt.getTime() > 60 * 1000) {
      record.count = 0;
      record.lastAttempt = now;
    }
    if (record.count >= 10) {
      throw new ForbiddenException('Rate limit exceeded. Try again later.');
    }
    record.count++;
    this.rateLimitMap.set(ip, record);
  }

  // Helper: Track login attempt (enhanced with IP ban logic if too many)
  private async trackLoginAttempt(
    email: string,
    success: boolean,
    ip: string,
    userAgent: string,
    reason?: string,
  ) {
    await this.prisma.loginAttempt.create({
      data: { email, success, ip, userAgent, reason },
    });

    // Check for brute force: Lockout after 5 failed attempts in 15 mins per email
    const attempts = await this.prisma.loginAttempt.count({
      where: {
        email,
        success: false,
        createdAt: { gte: new Date(Date.now() - 15 * 60 * 1000) },
      },
    });
    if (attempts >= 5) {
      // Log audit
      await this.prisma.auditLog.create({
        data: {
          userId:
            (await this.prisma.user.findUnique({ where: { email } }))?.id || 0,
          action: 'lockout',
          timestamp: new Date(),
          details: { ip, reason: 'brute force' },
        },
      });
      throw new ForbiddenException(
        'Too many failed attempts. Account locked for 15 minutes.',
      );
    }

    // Global IP ban if 50 fails in 1 hour (anti-DDoS)
    const ipAttempts = await this.prisma.loginAttempt.count({
      where: {
        ip,
        success: false,
        createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) },
      },
    });
    if (ipAttempts >= 50) {
      throw new ForbiddenException('IP blocked due to suspicious activity.');
    }
  }

  // Register (added rate limit)
  async register(
    dto: RegisterDto,
    ip: string,
    userAgent: string,
  ): Promise<{ message: string }> {
    this.checkRateLimit(ip);

    const parsed = RegisterDtoSchema.safeParse(dto);
    if (!parsed.success) throw new BadRequestException(parsed.error.format());

    const { email, password, firstName, lastName, phoneNumber } = parsed.data;

    // Check existing user
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new BadRequestException('Email already in use');

    const salt = await bcrypt.genSalt(12); // Higher salt rounds for security (12 is balanced)
    const hash = await bcrypt.hash(password, salt);

    const user = await this.prisma.user.create({
      data: {
        email,
        firstName,
        lastName,
        phoneNumber,
        addedDate: new Date(),
        updatedDate: new Date(),
      },
    });

    await this.prisma.userCredential.create({
      data: {
        userId: user.id,
        passwordHash: hash,
        passwordUpdated: new Date(),
      },
    });

    // Send verification email
    const token = this.generateToken();
    await this.prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        token,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      }, // 24h expiry
    });

    const verifyUrl = `${this.config.get('APP_URL')}/auth/verify-email?token=${token}`;
    await this.sendEmail(
      email,
      'Verify Your Email',
      `Click <a href="${verifyUrl}">here</a> to verify. This link expires in 24 hours.`,
    );

    await this.trackLoginAttempt(email, true, ip, userAgent, 'Registration');

    // Audit log
    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'register',
        timestamp: new Date(),
        details: { ip, userAgent },
      },
    });

    return { message: 'Registration successful. Verify your email.' };
  }

  // Login (added rate limit)
  async login(
    dto: LoginDto,
    ip: string,
    userAgent: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    this.checkRateLimit(ip);

    const parsed = LoginDtoSchema.safeParse(dto);
    if (!parsed.success) throw new BadRequestException(parsed.error.format());

    const { email, password, twoFACode } = parsed.data;

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { credentials: true },
    });
    if (!user) {
      await this.trackLoginAttempt(
        email,
        false,
        ip,
        userAgent,
        'Invalid email',
      );
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await bcrypt.compare(password, user.credentials.passwordHash);
    if (!valid) {
      await this.trackLoginAttempt(
        email,
        false,
        ip,
        userAgent,
        'Invalid password',
      );
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.credentials.twoFAEnabled) {
      if (!twoFACode) throw new BadRequestException('2FA code required');
      const verified = speakeasy.totp.verify({
        secret: user.credentials.twoFASecret,
        encoding: 'base32',
        token: twoFACode,
        window: 1, // Allow 30s window
      });
      if (!verified) {
        await this.trackLoginAttempt(
          email,
          false,
          ip,
          userAgent,
          'Invalid 2FA',
        );
        throw new UnauthorizedException('Invalid 2FA code');
      }
    }

    if (!user.emailVerifiedAt)
      throw new ForbiddenException('Email not verified');

    // Issue tokens (HS256 by default, secure)
    const accessToken = this.jwtService.sign(
      { sub: user.id, email: user.email },
      { algorithm: 'HS256' },
    ); // Explicit algo for security
    const refreshToken = this.generateToken();

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: refreshToken,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        ip,
        userAgent,
      }, // 30 days
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await this.trackLoginAttempt(email, true, ip, userAgent);

    // Audit log
    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'login',
        timestamp: new Date(),
        details: { ip, userAgent },
      },
    });

    return { accessToken, refreshToken };
  }

  // Refresh Token (added rate limit, enhanced rotation)
  async refresh(
    dto: RefreshDtoSchema,
    ip: string,
    userAgent: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    this.checkRateLimit(ip);

    const parsed = RefreshDtoSchema.safeParse(dto);
    if (!parsed.success) throw new BadRequestException(parsed.error.format());

    const { refreshToken } = parsed.data;

    const token = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: true },
    });
    if (!token || token.revokedAt || token.expiresAt < new Date()) {
      // If invalid, log suspicious
      await this.prisma.auditLog.create({
        data: {
          userId: token?.userId || 0,
          action: 'invalid_refresh',
          timestamp: new Date(),
          details: { ip, refreshToken },
        },
      });
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Rotate refresh token for security
    const newRefresh = this.generateToken();
    await this.prisma.refreshToken.update({
      where: { id: token.id },
      data: { revokedAt: new Date() },
    });
    await this.prisma.refreshToken.create({
      data: {
        userId: token.userId,
        token: newRefresh,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        ip,
        userAgent,
      },
    });

    const accessToken = this.jwtService.sign({
      sub: token.user.id,
      email: token.user.email,
    });

    // Audit
    await this.prisma.auditLog.create({
      data: {
        userId: token.userId,
        action: 'refresh',
        timestamp: new Date(),
        details: { ip, userAgent },
      },
    });

    return { accessToken, refreshToken: newRefresh };
  }

  // OAuth Login (unchanged, Passport is popular)
  async oauthLogin(
    provider: string,
    profile: any,
    accessToken: string,
    refreshToken: string,
  ): Promise<User> {
    let user = await this.prisma.user.findUnique({
      where: { email: profile.emails[0].value },
    });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email: profile.emails[0].value,
          firstName: profile.name.givenName,
          lastName: profile.name.familyName,
          emailVerifiedAt: new Date(), // Auto-verify via OAuth
        },
      });
    }

    await this.prisma.oAuthAccount.upsert({
      where: {
        provider_providerAccountId: { provider, providerAccountId: profile.id },
      },
      update: {
        accessToken,
        refreshToken,
        expiresAt: new Date(Date.now() + 3600 * 1000),
      }, // Assume 1h
      create: {
        userId: user.id,
        provider,
        providerAccountId: profile.id,
        accessToken,
        refreshToken,
        expiresAt: new Date(Date.now() + 3600 * 1000),
        profile: profile,
      },
    });

    // Audit
    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'oauth_login',
        timestamp: new Date(),
        details: { provider },
      },
    });

    return user;
  }

  // Logout (revoke all sessions option if needed, but single revoke here)
  async logout(
    refreshToken: string,
    userId: number,
  ): Promise<{ message: string }> {
    // Added userId from guard
    const token = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
    });
    if (token && !token.revokedAt && token.userId === userId) {
      await this.prisma.refreshToken.update({
        where: { id: token.id },
        data: { revokedAt: new Date() },
      });
      // Optional: Revoke all for this user on logout? But for now, single.
    }

    await this.prisma.auditLog.create({
      data: { userId, action: 'logout', timestamp: new Date() },
    });

    return { message: 'Logged out' };
  }

  // Verify Email
  async verifyEmail(dto: VerifyEmailDtoSchema): Promise<{ message: string }> {
    const parsed = VerifyEmailDtoSchema.safeParse(dto);
    if (!parsed.success) throw new BadRequestException(parsed.error.format());

    const { token } = parsed.data;

    const verifyToken = await this.prisma.emailVerificationToken.findUnique({
      where: { token },
      include: { user: true },
    });
    if (
      !verifyToken ||
      verifyToken.usedAt ||
      verifyToken.expiresAt < new Date()
    )
      throw new BadRequestException('Invalid or expired token');

    await this.prisma.emailVerificationToken.update({
      where: { id: verifyToken.id },
      data: { usedAt: new Date() },
    });
    await this.prisma.user.update({
      where: { id: verifyToken.userId },
      data: { emailVerifiedAt: new Date() },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: verifyToken.userId,
        action: 'email_verify',
        timestamp: new Date(),
      },
    });

    return { message: 'Email verified' };
  }

  // Request Password Reset (added rate limit)
  async requestReset(
    dto: RequestResetDtoSchema,
    ip: string,
  ): Promise<{ message: string }> {
    this.checkRateLimit(ip);

    const parsed = RequestResetDtoSchema.safeParse(dto);
    if (!parsed.success) throw new BadRequestException(parsed.error.format());

    const { email } = parsed.data;

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return { message: 'If email exists, reset link sent' }; // Anti-enumeration

    const token = this.generateToken();
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        token,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      }, // 1h
    });

    const resetUrl = `${this.config.get('APP_URL')}/auth/reset-password?token=${token}`;
    await this.sendEmail(
      email,
      'Reset Password',
      `Click <a href="${resetUrl}">here</a> to reset. Expires in 1 hour.`,
    );

    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'reset_request',
        timestamp: new Date(),
        details: { ip },
      },
    });

    return { message: 'If email exists, reset link sent' };
  }

  // Reset Password
  async resetPassword(
    dto: ResetPasswordDtoSchema,
  ): Promise<{ message: string }> {
    const parsed = ResetPasswordDtoSchema.safeParse(dto);
    if (!parsed.success) throw new BadRequestException(parsed.error.format());

    const { token, newPassword } = parsed.data;

    const resetToken = await this.prisma.passwordResetToken.findUnique({
      where: { token },
      include: { user: true },
    });
    if (!resetToken || resetToken.usedAt || resetToken.expiresAt < new Date())
      throw new BadRequestException('Invalid or expired token');

    const salt = await bcrypt.genSalt(12);
    const hash = await bcrypt.hash(newPassword, salt);

    await this.prisma.userCredential.update({
      where: { userId: resetToken.userId },
      data: { passwordHash: hash, passwordUpdated: new Date() },
    });

    await this.prisma.passwordResetToken.update({
      where: { id: resetToken.id },
      data: { usedAt: new Date() },
    });

    // Revoke all refresh tokens for security on password change
    await this.prisma.refreshToken.updateMany({
      where: { userId: resetToken.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: resetToken.userId,
        action: 'password_reset',
        timestamp: new Date(),
      },
    });

    return { message: 'Password reset successful' };
  }

  // Enable 2FA
  async enable2FA(userId: number): Promise<{ secret: string; qrCode: string }> {
    const secret = speakeasy.generateSecret({
      name:
        this.config.get('APP_NAME') +
        ':' +
        (await this.prisma.user.findUnique({ where: { id: userId } })).email,
    });

    await this.prisma.userCredential.update({
      where: { userId },
      data: { twoFAEnabled: false, twoFASecret: secret.base32 }, // Enable after verify
    });

    await this.prisma.auditLog.create({
      data: { userId, action: '2fa_init', timestamp: new Date() },
    });

    return { secret: secret.base32, qrCode: secret.otpauth_url }; // Client generates QR
  }

  // Verify 2FA (for enabling)
  async verify2FA(
    userId: number,
    dto: Verify2FADtoSchema,
  ): Promise<{ message: string }> {
    const parsed = Verify2FADtoSchema.safeParse(dto);
    if (!parsed.success) throw new BadRequestException(parsed.error.format());

    const { code } = parsed.data;

    const cred = await this.prisma.userCredential.findUnique({
      where: { userId },
    });
    if (!cred.twoFASecret) throw new BadRequestException('2FA not initiated');

    const verified = speakeasy.totp.verify({
      secret: cred.twoFASecret,
      encoding: 'base32',
      token: code,
      window: 1,
    });
    if (!verified) throw new UnauthorizedException('Invalid code');

    await this.prisma.userCredential.update({
      where: { userId },
      data: { twoFAEnabled: true },
    });

    await this.prisma.auditLog.create({
      data: { userId, action: '2fa_enable', timestamp: new Date() },
    });

    return { message: '2FA enabled' };
  }

  // OTP (enhanced with audit)
  async sendOtp(dto: OtpDtoSchema, ip: string): Promise<{ message: string }> {
    this.checkRateLimit(ip);

    const parsed = OtpDtoSchema.safeParse(dto);
    if (!parsed.success) throw new BadRequestException(parsed.error.format());

    const { email, type } = parsed.data;

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return { message: 'OTP sent if email exists' };

    const otp = speakeasy.totp({
      secret: this.config.get('OTP_SECRET') + email,
      encoding: 'base32',
    }); // Time-based OTP

    await this.sendEmail(
      email,
      `${type.toUpperCase()} OTP`,
      `Your OTP is ${otp}. Expires in 5 mins.`,
    );

    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'otp_sent',
        timestamp: new Date(),
        details: { type, ip },
      },
    });

    return { message: 'OTP sent' };
  }
}
