import { IsArray, IsEnum } from 'class-validator';
import { CommunityPermission } from '@prisma/client';

// Founder-only — see CommunitiesService.setAdminPermissions. An empty
// array is valid (an Admin with zero specific grants yet).
export class SetAdminPermissionsDto {
  @IsArray()
  @IsEnum(CommunityPermission, { each: true })
  permissions!: CommunityPermission[];
}
