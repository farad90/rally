import { IsString, Length, Matches } from 'class-validator';
import { PASSWORD_ERROR_MESSAGE, PASSWORD_REGEX } from './signup.dto';

// POST /auth/reset-password — AUTH-DONE.md: { identifier, code, newPassword }.
export class ResetPasswordDto {
  @IsString()
  identifier!: string;

  @IsString()
  @Length(6, 6)
  code!: string;

  @Matches(PASSWORD_REGEX, { message: PASSWORD_ERROR_MESSAGE })
  newPassword!: string;
}
