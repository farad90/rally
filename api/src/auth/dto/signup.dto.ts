import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateIf,
} from 'class-validator';
import { AuthMethodType } from '@prisma/client';

// Mirrors src/components/ui.tsx's PASSWORD_RULES (frontend) exactly — kept
// as one shared pattern here since ResetPasswordDto needs the identical
// rule (item 8: length>=8, upper, lower, digit, special char).
export const PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
export const PASSWORD_ERROR_MESSAGE =
  'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, a number, and a special character';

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

  // Email-first progressive signup (Rally UX flow redesign): the client's
  // own Step 2 (Username/Password/Name) collects this explicitly instead of
  // the server always auto-generating one. Optional — omitted for
  // mobile/telegram, which still auto-generate via generateUniqueUsername
  // (see auth.service.ts). Same format rule as UpdateMeDto.username.
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  )
  @Matches(/^[a-z0-9_]{3,30}$/)
  username?: string;

  @ValidateIf((o: SignupDto) => o.method !== 'telegram')
  @Matches(PASSWORD_REGEX, { message: PASSWORD_ERROR_MESSAGE })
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
