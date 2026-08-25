import { IsArray, IsOptional, IsString } from 'class-validator';

// Doubles/Team extension — the extra roster members beyond the caller
// themself. Empty/omitted for every existing (singles-player) join,
// unchanged. RegistrationService.buildEntryInput does the real
// count/identity validation (it depends on the competition's own
// formatType/entryFormat, not something a decorator alone can express).
export class JoinCompetitionDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  partnerUserIds?: string[];
}
