import { IsString } from 'class-validator';

// Coach doc §5: either side can send the request (coaches recruit too) —
// the caller must be one of the two userIds given here.
export class RequestCoachingDto {
  @IsString()
  coachUserId!: string;

  @IsString()
  studentUserId!: string;
}
