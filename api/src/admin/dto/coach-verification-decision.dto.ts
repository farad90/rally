import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

// POST /admin/coach-verifications/:userId/verify — a note is optional,
// same "everyone can leave one but it's not mandatory" convention as most
// of this app's other free-text fields.
export class VerifyCoachDto {
  @IsOptional()
  @IsString()
  notes?: string;
}

// POST /admin/coach-verifications/:userId/reject — a reason is required:
// unlike verify, an unexplained rejection leaves the coach with nothing
// actionable to fix before re-submitting.
export class RejectCoachDto {
  @IsNotEmpty()
  @IsString()
  notes!: string;
}
