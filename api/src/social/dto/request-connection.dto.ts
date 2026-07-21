import { IsString } from 'class-validator';

export class RequestConnectionDto {
  @IsString()
  targetUserId!: string;
}
