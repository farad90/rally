import { IsString } from 'class-validator';

export class VerifyTelegramMemberDto {
  @IsString()
  telegramUserId!: string;
}
