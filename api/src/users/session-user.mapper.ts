import { AuthMethod, User } from '@prisma/client';

/**
 * Maps a Prisma User (+ its AuthMethods) to the exact SessionUser JSON
 * shape from src/store/auth.ts — the field-for-field contract AUTH-DONE.md
 * points to. Note `verifiedAt` is a `number` (epoch ms) on the frontend,
 * not an ISO string, so it needs explicit conversion here.
 */
export function toSessionUser(user: User & { authMethods: AuthMethod[] }) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    initials: user.initials,
    tone: user.tone,
    locale: user.locale,
    calendarSystem: user.calendarSystem,
    avatarUrl: user.avatarUrl,
    avatarSource: user.avatarSource,
    coverPhotoUrl: user.coverPhotoUrl,
    instagramHandle: user.instagramHandle,
    whatsappNumber: user.whatsappNumber,
    telegramUsername: user.telegramUsername,
    // Phase 2 — Delete Account Flow. Dates cross the wire as ISO strings
    // (Nest just JSON.stringifies a Date), unlike verifiedAt below which
    // the frontend contract fixes as epoch-ms.
    accountStatus: user.accountStatus,
    deactivatedAt: user.deactivatedAt,
    deletionRequestedAt: user.deletionRequestedAt,
    deletionScheduledAt: user.deletionScheduledAt,
    authMethods: user.authMethods.map((m) => ({
      type: m.type,
      identifier: m.identifier,
      verifiedAt: (m.verifiedAt ?? m.createdAt).getTime(),
    })),
    onboarded: user.onboarded,
    profileVisibility: user.profileVisibility,
    coachVisibility: user.coachVisibility,
    challengePolicy: user.challengePolicy,
    notifications: user.notifications,
    sports: user.sports,
    city: user.city,
    bio: user.bio,
    age: user.age,
  };
}

export type SessionUserDto = ReturnType<typeof toSessionUser>;
