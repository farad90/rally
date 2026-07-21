import { IsString, Length, MinLength } from 'class-validator';

// POST /auth/reset-password — AUTH-DONE.md: { identifier, code, newPassword }.
export class ResetPasswordDto {
  @IsString()
  identifier!: string;

  @IsString()
  @Length(6, 6)
  code!: string;

  @MinLength(6)
  newPassword!: string;
}
