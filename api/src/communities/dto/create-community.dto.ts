import { IsArray, IsIn, IsOptional, IsString } from 'class-validator';
import { CommunityVisibility, JoinPolicy } from '@prisma/client';

export class CreateCommunityDto {
  @IsString()
  name!: string;

  @IsArray()
  @IsString({ each: true })
  sports!: string[];

  @IsOptional()
  @IsIn(['public', 'private'])
  visibility?: CommunityVisibility;

  @IsOptional()
  @IsIn(['open', 'request_approval', 'invite_only'])
  joinPolicy?: JoinPolicy;

  @IsOptional()
  @IsString()
  telegramGroupId?: string;

  @IsOptional()
  @IsString()
  telegramGroupLanguage?: string;
}
