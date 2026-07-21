import { IsBoolean } from 'class-validator';

export class RespondChallengeDto {
  @IsBoolean()
  accept!: boolean;
}
