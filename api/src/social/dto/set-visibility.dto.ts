import { IsIn } from 'class-validator';
import { Visibility } from '@prisma/client';

export class SetVisibilityDto {
  @IsIn(['public', 'private'])
  visibility!: Visibility;
}
