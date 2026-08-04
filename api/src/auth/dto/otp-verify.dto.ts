import { IsIn, IsString, Length } from 'class-validator';

/**
 * POST /auth/otp/verify — item 11. A real, non-consuming correctness+
 * expiry check callable from the OTP-entry screen itself, distinct from
 * the consuming OtpService.verify() the real signup/link/reset-password
 * calls still use. See OtpService.verifyAndExtend's own doc comment.
 */
export class OtpVerifyDto {
  @IsIn(['email', 'mobile'])
  method!: 'email' | 'mobile';

  @IsString()
  identifier!: string;

  @IsString()
  @Length(6, 6)
  code!: string;
}
