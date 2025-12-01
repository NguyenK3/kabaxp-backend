import { z } from 'zod';
import {
  EmailDto,
  FullUserSchema,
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
} from '../../shared/zod';

export type RegisterInput = z.infer<typeof RegisterDto>;
export type LoginInput = z.infer<typeof LoginDto>;
export type RefreshInput = z.infer<typeof RefreshDto>;
export type EmailInput = z.infer<typeof EmailDto>;
export type TokenInput = z.infer<typeof TokenDto>;
export type ResetPasswordInput = z.infer<typeof ResetPasswordDto>;
export type TwoFAVerifyInput = z.infer<typeof TwoFAVerifyDto>;
export type OTPRequestInput = z.infer<typeof OTPRequestDto>;
export type OTPVerifyInput = z.infer<typeof OTPVerifyDto>;
export type OAuthCallbackInput = z.infer<typeof OAuthCallbackDto>;
export type UpdateMeInput = z.infer<typeof UpdateMeDto>;
export type FullUser = z.infer<typeof FullUserSchema>;
export type MeOutput = z.infer<typeof MeSchema>;
