import { IsIn, IsString, Length, ValidateIf } from 'class-validator';
import { AuthMethodType } from '@prisma/client';

// POST /auth/link — AUTH-DONE.md: { type, identifier, code }. Requires an
// authenticated session (links to req.user, not an arbitrary account).
export class LinkDto {
  @IsIn(['email', 'mobile', 'telegram'])
  type!: AuthMethodType;

  @ValidateIf((o: LinkDto) => o.type !== 'telegram')
  @IsString()
  identifier?: string;

  @ValidateIf((o: LinkDto) => o.type !== 'telegram')
  @IsString()
  @Length(6, 6)
  code?: string;

  @ValidateIf((o: LinkDto) => o.type === 'telegram')
  @IsString()
  initData?: string;
}
