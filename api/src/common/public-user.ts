import type { Prisma } from '@prisma/client';

/**
 * The only User fields another person may see on a related row (follower,
 * followee, community member). Never `include: { user: true }` in a response:
 * the User row also holds contact handles, age, settings, account status and
 * the staff flag.
 */
export const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  username: true,
  initials: true,
  tone: true,
  avatarUrl: true,
} satisfies Prisma.UserSelect;
