import { IsIn, IsString, Length, ValidateIf } from 'class-validator';
import { AuthMethodType } from '@prisma/client';

// POST /auth/login — AUTH-DONE.md: { method, identifier, code }. Telegram
// has no OTP code (identity comes from the signed initData itself).
export class LoginDto {
  @IsIn(['email', 'mobile', 'telegram'])
  method!: AuthMethodType;

  @ValidateIf((o: LoginDto) => o.method !== 'telegram')
  @IsString()
  identifier?: string;

  @ValidateIf((o: LoginDto) => o.method !== 'telegram')
  @IsString()
  @Length(6, 6)
  code?: string;

  @ValidateIf((o: LoginDto) => o.method === 'telegram')
  @IsString()
  initData?: string;
}
