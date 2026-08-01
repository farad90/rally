import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

// PATCH /admin/feature-flags/:key — every field optional (partial
// update), same @IsOptional()-skips-null-and-undefined convention as
// UpdateCommunityTelegramDto. `key` itself is immutable once created —
// not on this DTO at all, matching this table's own doc comment (looked
// up by business key, never renamed in place).
export class UpdateFeatureFlagDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  rolloutPercentage?: number | null;
}
