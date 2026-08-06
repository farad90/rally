import { IsBoolean, IsIn, IsInt, IsString, Max, Min } from 'class-validator';

// v1 §11 categories — Sportsmanship, Communication, Punctuality, Overall
// experience, each 1-5 (implementation-time default — see the Review
// model's own schema comment for why 1-5 rather than this app's other
// 1-7 NTRP-adjacent scale).
export class CreateReviewDto {
  @IsString()
  reviewedUserId!: string;

  // Fixture id (a real, confirmed result) or Activity id (a confirmed
  // Friendly Match matchResult) — see matchRefType.
  @IsString()
  matchRef!: string;

  @IsIn(['fixture', 'activity'])
  matchRefType!: 'fixture' | 'activity';

  @IsInt()
  @Min(1)
  @Max(5)
  sportsmanship!: number;

  @IsInt()
  @Min(1)
  @Max(5)
  communication!: number;

  @IsInt()
  @Min(1)
  @Max(5)
  punctuality!: number;

  @IsInt()
  @Min(1)
  @Max(5)
  overall!: number;

  @IsBoolean()
  wouldPlayAgain!: boolean;
}
