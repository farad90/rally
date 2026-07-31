import { IsIn } from 'class-validator';

export class RsvpEventDto {
  @IsIn(['going', 'notGoing'])
  status!: 'going' | 'notGoing';
}
