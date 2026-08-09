import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, RoleType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateCoachProfileDto } from './dto/update-coach-profile.dto';

export interface MyCoachProfileDto {
  active: boolean;
  sportsCoached: Array<{ sport: string; level: number }>;
  experienceYears: number;
  languages: string[];
  venues: string[];
  certificationOnFile: boolean;
  // Roadmap V2 C1 (Admin Web Panel v1, Phase C) — read-only for the coach;
  // only the admin queue can change it. Exposed here so a coach can at
  // least see where their own review stands, even with no dedicated UI
  // for it in this task's scope (mobile UI is a separate, future task).
  verificationStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
}

export interface CoachDirectoryEntryDto {
  id: string;
  name: string;
  username: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
  bio: string;
  city: string;
  sportsCoached: Array<{ sport: string; level: number }>;
  experienceYears: number;
  languages: string[];
  venues: string[];
  certificationOnFile: boolean;
  // Phase C — additive field for a future "verified coach" badge; no
  // mobile UI reads this yet, deliberately out of this task's scope.
  verified: boolean;
}

const EMPTY_PROFILE: MyCoachProfileDto = {
  active: false,
  sportsCoached: [],
  experienceYears: 0,
  languages: [],
  venues: [],
  certificationOnFile: false,
  verificationStatus: 'unverified',
};

/**
 * B8 (Roadmap V2) — the `CoachProfile` Prisma model has existed since the
 * schema's own comment says "Coach doc §2 reserved fields... no endpoint
 * surfaces them yet" — confirmed by grep before writing this, zero
 * references anywhere in api/src. There was also no way for a user to ever
 * become a coach (no role-activation endpoint at all) — both gaps closed
 * here together, per the user's explicit choice to build the full flow
 * rather than a read-only wiring shim over seeded test data.
 *
 * Directory eligibility (who shows up in coach search/detail): holding the
 * `coach` Role AND having a `CoachProfile` row. There is no separate
 * "discoverable" opt-out for v1 — `User.coachVisibility` already exists but
 * governs a different, unrelated thing (whether an active coach<->student
 * Relationship is shown on a profile, see app/settings/privacy.tsx's own
 * copy) and reusing it here would silently repurpose a field for something
 * its own UI text doesn't describe. Matches the Coach doc's v1 MVP
 * boundary (no extra settings beyond what's specified) — a real, documented
 * judgment call, not an oversight.
 */
@Injectable()
export class CoachService {
  constructor(private readonly prisma: PrismaService) {}

  async getMyProfile(userId: string): Promise<MyCoachProfileDto> {
    const [role, profile] = await Promise.all([
      this.prisma.role.findUnique({
        where: { userId_type: { userId, type: RoleType.coach } },
      }),
      this.prisma.coachProfile.findUnique({ where: { userId } }),
    ]);
    if (!role || !profile) return EMPTY_PROFILE;
    return this.toMyProfileDto(profile);
  }

  async activate(userId: string): Promise<MyCoachProfileDto> {
    await this.prisma.role.upsert({
      where: { userId_type: { userId, type: RoleType.coach } },
      update: {},
      create: { userId, type: RoleType.coach },
    });
    const profile = await this.prisma.coachProfile.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });
    return this.toMyProfileDto(profile);
  }

  async updateMyProfile(
    userId: string,
    dto: UpdateCoachProfileDto,
  ): Promise<MyCoachProfileDto> {
    const role = await this.prisma.role.findUnique({
      where: { userId_type: { userId, type: RoleType.coach } },
    });
    if (!role) {
      throw new ForbiddenException(
        'Coach role must be activated before editing a coach profile',
      );
    }
    const data: Prisma.CoachProfileUncheckedUpdateInput = {};
    if (dto.sportsCoached !== undefined)
      data.sportsCoached =
        dto.sportsCoached as unknown as Prisma.InputJsonValue;
    if (dto.experienceYears !== undefined)
      data.experienceYears = dto.experienceYears;
    if (dto.languages !== undefined) data.languages = dto.languages;
    if (dto.venues !== undefined) data.venues = dto.venues;
    if (dto.certificationOnFile !== undefined)
      data.certificationOnFile = dto.certificationOnFile;

    // Roadmap V2 C1 (Admin Web Panel v1, Phase C) — setting
    // certificationOnFile: true is the coach's own claim that they've
    // uploaded real docs; if nothing has ever been reviewed yet
    // (unverified), that claim moves them into the admin queue (pending).
    // A profile already verified/rejected keeps that status on further
    // edits in v1 — an edit doesn't silently invalidate an existing
    // decision; re-review on edit is a deliberately deferred follow-up,
    // not an oversight.
    if (dto.certificationOnFile === true) {
      const existing = await this.prisma.coachProfile.findUnique({
        where: { userId },
        select: { verificationStatus: true },
      });
      if (!existing || existing.verificationStatus === 'unverified') {
        data.verificationStatus = 'pending';
      }
    }

    const profile = await this.prisma.coachProfile.upsert({
      where: { userId },
      update: data,
      create: { ...data, userId } as Prisma.CoachProfileUncheckedCreateInput,
    });
    return this.toMyProfileDto(profile);
  }

  async search(params: {
    q?: string;
    sport?: string;
    city?: string;
  }): Promise<CoachDirectoryEntryDto[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        roles: { some: { type: RoleType.coach } },
        coachProfile: { isNot: null },
        ...(params.q
          ? { name: { contains: params.q, mode: 'insensitive' as const } }
          : {}),
        ...(params.city ? { city: params.city } : {}),
      },
      include: { coachProfile: true },
      orderBy: { name: 'asc' },
      take: 50,
    });
    return rows
      .filter((u) => u.coachProfile)
      .map((u) => this.toDirectoryEntry(u, u.coachProfile!))
      .filter((entry) =>
        params.sport
          ? entry.sportsCoached.some((s) => s.sport === params.sport)
          : true,
      );
  }

  async getDetail(targetUserId: string): Promise<CoachDirectoryEntryDto> {
    const [user, profile] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: targetUserId } }),
      this.prisma.coachProfile.findUnique({ where: { userId: targetUserId } }),
    ]);
    if (!user || !profile) {
      throw new NotFoundException('Coach not found');
    }
    const role = await this.prisma.role.findUnique({
      where: { userId_type: { userId: targetUserId, type: RoleType.coach } },
    });
    if (!role) throw new NotFoundException('Coach not found');
    return this.toDirectoryEntry(user, profile);
  }

  private toMyProfileDto(profile: {
    sportsCoached: Prisma.JsonValue;
    experienceYears: number;
    languages: Prisma.JsonValue;
    venues: Prisma.JsonValue;
    certificationOnFile: boolean;
    verificationStatus: MyCoachProfileDto['verificationStatus'];
  }): MyCoachProfileDto {
    return {
      active: true,
      sportsCoached:
        profile.sportsCoached as MyCoachProfileDto['sportsCoached'],
      experienceYears: profile.experienceYears,
      languages: profile.languages as string[],
      venues: profile.venues as string[],
      certificationOnFile: profile.certificationOnFile,
      verificationStatus: profile.verificationStatus,
    };
  }

  private toDirectoryEntry(
    user: {
      id: string;
      name: string;
      username: string;
      initials: string;
      tone: string;
      avatarUrl: string | null;
      bio: string;
      city: string;
    },
    profile: {
      sportsCoached: Prisma.JsonValue;
      experienceYears: number;
      languages: Prisma.JsonValue;
      venues: Prisma.JsonValue;
      certificationOnFile: boolean;
      verificationStatus: string;
    },
  ): CoachDirectoryEntryDto {
    return {
      id: user.id,
      name: user.name,
      username: user.username,
      initials: user.initials,
      tone: user.tone,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      city: user.city,
      sportsCoached:
        profile.sportsCoached as CoachDirectoryEntryDto['sportsCoached'],
      experienceYears: profile.experienceYears,
      languages: profile.languages as string[],
      venues: profile.venues as string[],
      certificationOnFile: profile.certificationOnFile,
      verified: profile.verificationStatus === 'verified',
    };
  }
}
