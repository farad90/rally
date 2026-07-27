import { IsIn, IsString, ValidateIf } from 'class-validator';
import { AuthMethodType } from '@prisma/client';

// POST /auth/login — password is the everyday credential for email/mobile
// (superseding the earlier OTP-code login path — OTP is reserved for signup
// verification and password recovery, see reset-password.dto.ts). Telegram
// has no password (identity comes from the signed initData itself).
export class LoginDto {
  @IsIn(['email', 'mobile', 'telegram'])
  method!: AuthMethodType;

  @ValidateIf((o: LoginDto) => o.method !== 'telegram')
  @IsString()
  identifier?: string;

  @ValidateIf((o: LoginDto) => o.method !== 'telegram')
  @IsString()
  password?: string;

  @ValidateIf((o: LoginDto) => o.method === 'telegram')
  @IsString()
  initData?: string;
}
