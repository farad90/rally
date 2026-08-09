import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  content!: string;

  // Player Connection & Game Discovery v1 §14.6 — one level of threaded
  // replies. The id of the comment being replied to; CommentsService
  // redirects a reply-to-a-reply to that reply's own top-level parent
  // (depth is enforced there, not by validation here).
  @IsOptional()
  @IsString()
  parentCommentId?: string;

  // Instagram-style comments rebuild — @mentions, picked by real display
  // name (Rally has no username field) but stored as real userIds, never
  // names — CommentsService re-validates each id against real User rows
  // before persisting/notifying, this is never trusted as-is.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  mentionedUserIds?: string[];
}
