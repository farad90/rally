import { IsBoolean, IsIn, IsOptional, IsString } from 'class-validator';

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

  // Item 13 — forgot-password sets this so an unregistered identifier
  // gets a real, immediate 404 (with a "sign up instead" CTA) rather than
  // silently sending an OTP for an account that doesn't exist. Signup and
  // Settings -> Account -> Link both omit it — those identifiers are
  // expected to be new (assertIdentifierFree already guards signup/link
  // at their own consuming step).
  @IsOptional()
  @IsBoolean()
  requireExistingAccount?: boolean;
}
