import { IsString } from 'class-validator';

export class OpenDmDto {
  @IsString()
  targetUserId!: string;
}
