import { IsISO8601, IsOptional, IsString } from 'class-validator';

// Organizer-scheduled fixtures only (v2.4 §1 — every format except
// Ladder/Challenge Series, which agree a time via chat instead, see
// MessagesService.proposeSchedule). Sets the trigger point
// `resultReportingWindowHours` counts from.
export class ScheduleFixtureDto {
  @IsISO8601()
  scheduledAt!: string;

  @IsOptional()
  @IsString()
  venueId?: string;

  @IsOptional()
  @IsString()
  court?: string;
}
