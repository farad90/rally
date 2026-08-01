import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Roadmap V2 C4 — public-facing evaluation. Deliberately separate from
 * api/src/admin/admin-feature-flags.service.ts (the CRUD/management
 * side, staff-only) — this service only ever answers "what should THIS
 * user see," never exposes rollout percentages or lets anything mutate a
 * flag, matching this app's own precedent of splitting a public-read
 * surface from its admin-management counterpart (e.g. CommunitiesService
 * vs AdminCommunitiesService).
 */
@Injectable()
export class FeatureFlagsService {
  constructor(private readonly prisma: PrismaService) {}

  async getResolvedFlagsForUser(
    userId: string,
  ): Promise<Record<string, boolean>> {
    const flags = await this.prisma.featureFlag.findMany();
    const resolved: Record<string, boolean> = {};
    for (const flag of flags) {
      resolved[flag.key] = isEnabledForUser(flag, userId);
    }
    return resolved;
  }
}

/**
 * Exported standalone (not a private method) so it's directly unit-
 * testable without mocking Prisma — pure function of the flag row + a
 * user id. `enabled: false` always wins regardless of rollout. A null
 * `rolloutPercentage` means "no partial rollout" — on for everyone once
 * `enabled`. Otherwise, a stable hash of (userId, key) into a fixed
 * bucket 0-99 — deterministic per user per flag, so a given user's flag
 * state never flickers between requests or as other users are added
 * to/removed from the rollout, and independent draws per flag (hashing
 * the key in, not just the userId) so two different flags at the same
 * rollout percentage don't always select the identical subset of users.
 */
export function isEnabledForUser(
  flag: { enabled: boolean; rolloutPercentage: number | null; key: string },
  userId: string,
): boolean {
  if (!flag.enabled) return false;
  if (flag.rolloutPercentage == null) return true;
  const hash = createHash('sha256').update(`${flag.key}:${userId}`).digest();
  const bucket = hash.readUInt32BE(0) % 100;
  return bucket < flag.rolloutPercentage;
}
