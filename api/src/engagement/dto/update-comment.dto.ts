import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  content!: string;

  // Same re-validated-server-side convention as CreateCommentDto. Omitted
  // (undefined) leaves the comment's existing mentions untouched; an
  // explicit [] clears them — same "omit vs explicit" convention
  // UpdateCommunityTelegramDto already established elsewhere in this app.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  mentionedUserIds?: string[];
}
