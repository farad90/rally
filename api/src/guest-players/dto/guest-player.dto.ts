import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateGuestPlayerDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  nameEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
}

export class UpdateGuestPlayerDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  // null or '' removes the English name.
  @IsOptional()
  @IsString()
  @MaxLength(80)
  nameEn?: string | null;

  // null or '' removes the number (@IsOptional skips both null and undefined).
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;
}
