import { IsDateString, IsString } from 'class-validator';

export class DeclareLeaveDto {
  @IsString()
  entryId!: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;
}
