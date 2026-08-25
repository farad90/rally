import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, RoleType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AccountDeletionService } from '../account-deletion/account-deletion.service';
import { getCalendarForLocale, initialsFor } from '../common/user-derived';
import { toSessionUser, SessionUserDto } from './session-user.mapper';
import { OnboardingDto } from './dto/onboarding.dto';
import { UpdateMeDto } from './dto/update-me.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accountDeletion: AccountDeletionService,
  ) {}

  private async withAuthMethods(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { authMethods: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async getMe(userId: string): Promise<SessionUserDto> {
    return toSessionUser(await this.withAuthMethods(userId));
  }

  async updateMe(userId: string, dto: UpdateMeDto): Promise<SessionUserDto> {
    const current = await this.withAuthMethods(userId);
    const data: Prisma.UserUpdateInput = {};

    if (dto.name !== undefined) {
      data.name = dto.name;
      data.initials = initialsFor(dto.name);
    }
    if (dto.username !== undefined) data.username = dto.username;
    if (dto.avatarUrl !== undefined) data.avatarUrl = dto.avatarUrl;
    if (dto.avatarSource !== undefined) data.avatarSource = dto.avatarSource;
    if (dto.coverPhotoUrl !== undefined) data.coverPhotoUrl = dto.coverPhotoUrl;
    if (dto.instagramHandle !== undefined)
      data.instagramHandle = dto.instagramHandle;
    if (dto.whatsappNumber !== undefined)
      data.whatsappNumber = dto.whatsappNumber;
    if (dto.telegramUsername !== undefined)
      data.telegramUsername = dto.telegramUsername;
    if (dto.profileVisibility !== undefined)
      data.profileVisibility = dto.profileVisibility;
    if (dto.coachVisibility !== undefined)
      data.coachVisibility = dto.coachVisibility;
    if (dto.challengePolicy !== undefined)
      data.challengePolicy = dto.challengePolicy;
    if (dto.locale !== undefined) {
      data.locale = dto.locale;
      // calendarSystem is derived, not user-settable — recompute whenever
      // locale changes (CLAUDE.md Business Rules & Invariants).
      data.calendarSystem = getCalendarForLocale(dto.locale);
    }
    if (dto.notifications !== undefined) {
      data.notifications = {
        ...(current.notifications as Record<string, boolean>),
        ...dto.notifications,
      };
    }
    if (dto.bio !== undefined) data.bio = dto.bio;
    if (dto.city !== undefined) data.city = dto.city;
    if (dto.sports !== undefined)
      data.sports = dto.sports as unknown as Prisma.InputJsonValue;
    if (dto.age !== undefined) data.age = dto.age;

    let updated;
    try {
      updated = await this.prisma.user.update({
        where: { id: userId },
        data,
        include: { authMethods: true },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          `Username '${dto.username}' is already taken`,
        );
      }
      throw err;
    }
    return toSessionUser(updated);
  }

  async completeOnboarding(
    userId: string,
    dto: OnboardingDto,
  ): Promise<SessionUserDto> {
    // Onboarding is optional/skippable — every field is now optional on the
    // DTO, so this only ever writes what was actually provided. Calling
    // this with an empty body (the "skip for now" path) still marks
    // onboarded:true and touches nothing else.
    const data: Prisma.UserUpdateInput = { onboarded: true };
    if (dto.sports !== undefined)
      data.sports = dto.sports as unknown as Prisma.InputJsonValue;
    if (dto.city !== undefined) data.city = dto.city;
    if (dto.bio !== undefined) data.bio = dto.bio;
    if (dto.age !== undefined) data.age = dto.age;
    if (dto.avatarUrl !== undefined) data.avatarUrl = dto.avatarUrl;
    if (dto.avatarSource !== undefined) data.avatarSource = dto.avatarSource;

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data,
      include: { authMethods: true },
    });
    return toSessionUser(updated);
  }

  /**
   * Phase 2 — Settings & Feature Additions: Delete Account Flow. Used to be
   * a hard `prisma.user.delete` — that path had a real, latent bug:
   * `competitions.createdByUserId` is `ON DELETE RESTRICT` (Stage 7 init
   * migration), so this would already 500 with a raw Postgres FK violation
   * for any user who had ever created a competition, and for users without
   * that specific history it would still silently cascade-delete other
   * users' Relationship/Follow/Membership/NotificationEvent/
   * ConversationMember rows. Retired entirely in favor of always routing
   * through the same anonymization the scheduled deletion sweep uses (see
   * AccountDeletionService.anonymizeUser) — this is now an immediate,
   * no-grace-period version of that same path, not a different mechanism.
   * The app's own UI no longer calls this endpoint (superseded by
   * POST /account/request-deletion's graced flow); kept for API
   * completeness.
   */
  async deleteMe(userId: string): Promise<void> {
    await this.accountDeletion.deleteImmediately(userId);
  }

  /**
   * Stage 8 deliverable 1 — a minimal user directory, not a general search
   * feature. Exists so the Mini App can resolve a name to a user id for the
   * pick-opponent/coach-contact/entries pickers (BOT-PROGRESS.md deliverable
   * 6), which have had no real data source since Stage 7.5
   * (APP-BACKEND-WIRED.md finding #2). Name substring match, optional role
   * filter (`coach`, for the coach-contact picker), capped result count —
   * same shape as `CommunitiesService.list()`.
   *
   * B8 (Roadmap V2) additions: `sport`/`city`/`excludeUserId` for Explore's
   * real "Players" search/shelf. `city` is a plain equality filter (the
   * user-confirmed geo strategy — no lat/lng anywhere in this schema,
   * "nearby" means same city string). `sport` filters against `User.sports`
   * (`Array<{sport,level}>`, set at onboarding) — Prisma can't filter by
   * partial-object match inside a JSON array, so it's applied in
   * application code after a wider fetch (same approach
   * `CoachService.search` uses for `sportsCoached`). Level-bucket filtering
   * (beginner/intermediate/advanced) stays client-side in Explore, same as
   * before — it's a UI-defined range over the `level` this endpoint already
   * returns, not a natural query param.
   */
  async search(
    q?: string,
    role?: RoleType,
    sport?: string,
    city?: string,
    excludeUserId?: string,
  ) {
    if (role && !Object.values(RoleType).includes(role)) {
      throw new BadRequestException(`Unknown role: ${role}`);
    }
    const rows = await this.prisma.user.findMany({
      where: {
        ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
        // PRD §10 — mention/opponent search matches by Display Name OR
        // @username, same as the Mention Picker's own requirement.
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' as const } },
                { username: { contains: q, mode: 'insensitive' as const } },
              ],
            }
          : {}),
        ...(role ? { roles: { some: { type: role } } } : {}),
        ...(city ? { city } : {}),
      },
      select: {
        id: true,
        name: true,
        username: true,
        initials: true,
        tone: true,
        avatarUrl: true,
        avatarSource: true,
        city: true,
        sports: true,
      },
      orderBy: { name: 'asc' },
      take: sport ? 100 : 20,
    });
    const filtered = sport
      ? rows.filter((u) =>
          (u.sports as Array<{ sport: string; level: number }>).some(
            (s) => s.sport === sport,
          ),
        )
      : rows;
    return filtered.slice(0, 20);
  }
}
