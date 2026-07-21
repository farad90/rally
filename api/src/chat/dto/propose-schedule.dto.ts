import { IsInt, IsString, Max, Min } from 'class-validator';

export class ProposeScheduleDto {
  @IsInt() @Min(0) dayOffset!: number;
  @IsInt() @Min(0) @Max(23) hour!: number;
  @IsString() venueId!: string;
  @IsString() court!: string;
}
