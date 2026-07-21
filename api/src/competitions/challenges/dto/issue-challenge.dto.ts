import { IsString } from 'class-validator';

export class IssueChallengeDto {
  @IsString()
  challengerEntryId!: string;

  @IsString()
  challengedEntryId!: string;
}
