import { IsIn, IsString } from 'class-validator';
import { FolloweeType } from '@prisma/client';

export class CreateFollowDto {
  @IsIn(['user', 'community'])
  followeeType!: FolloweeType;

  @IsString()
  followeeId!: string;
}
