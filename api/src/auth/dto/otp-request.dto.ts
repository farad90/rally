import { IsIn, IsString } from 'class-validator';

/**
 * POST /auth/otp/request — not in AUTH-DONE.md's literal table (the mock
 * frontend never "sends" anything, so the mock functions have no
 * corresponding call). Added because the real identifier→otp flow
 * (app/identifier.tsx → app/otp.tsx) needs a real code issued somewhere
 * before signup/login/link/reset-password can verify one. See
 * BACKEND-PROGRESS.md.
 */
export class OtpRequestDto {
  @IsIn(['email', 'mobile'])
  method!: 'email' | 'mobile';

  @IsString()
  identifier!: string;
}
