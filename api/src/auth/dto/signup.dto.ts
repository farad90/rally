import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { AuthMethodType } from '@prisma/client';

/**
 * POST /auth/signup — one DTO for all three symmetric methods (Telegram
 * doc §4). AUTH-DONE.md's contract table shows `{ method, email, name,
 * password }` / `{ method, mobile, name }` without a `code` field, but its
 * own prose directly below the table says code validation happens "in the
 * /auth/login and /auth/signup calls" — the frontend's identifier→otp step
 * always precedes signup, so `code` is required here for email/mobile
 * (documented in BACKEND-PROGRESS.md as a clarifying interpretation, not a
 * contradiction, of the binding contract).
 *
 * `password` is required for both email and mobile (never telegram) —
 * every identity-verified account gets a password at signup, which becomes
 * the everyday login credential; OTP is reserved for signup verification
 * and password recovery.
 */
export class SignupDto {
  @IsIn(['email', 'mobile', 'telegram'])
  method!: AuthMethodType;

  @ValidateIf((o: SignupDto) => o.method === 'email')
  @IsEmail()
  email?: string;

  @ValidateIf((o: SignupDto) => o.method === 'mobile')
  @IsString()
  @Length(7, 20)
  mobile?: string;

  @ValidateIf((o: SignupDto) => o.method !== 'telegram')
  @IsString()
  name?: string;

  @ValidateIf((o: SignupDto) => o.method !== 'telegram')
  @MinLength(6)
  password?: string;

  @ValidateIf((o: SignupDto) => o.method !== 'telegram')
  @IsString()
  @Length(6, 6)
  code?: string;

  @ValidateIf((o: SignupDto) => o.method === 'telegram')
  @IsString()
  initData?: string;

  @IsOptional()
  @IsString()
  locale?: string;
}
