import { IsString } from 'class-validator';

export class BotSessionDto {
  @IsString() telegramUserId!: string;
}
