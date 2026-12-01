import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { SessionService } from '../auth/session.service';
import { initialsFor } from '../common/user-derived';
import { toSessionUser, SessionUserDto } from '../users/session-user.mapper';
import { DeletionFeedbackDto } from './dto/deletion-feedback.dto';
import { RequestDeletionDto } from './dto/request-deletion.dto';

export const ACCOUNT_DELETION_QUEUE = 'account-deletion';
export const ACCOUNT_DELETION_SWEEP_JOB_ID = 'account-deletion-sweep';
export const ACCOUNT_DELETION_GRACE_DAYS = 10;

// Rally has no separate `username` field distinct from `name` (grepped the
// schema/DTOs before adding one — Rule Zero) — `User.name` is what the
// confirmation-text step in the spec calls "username". Documented in
// CLAUDE.md's Phase 2 section since it's a real interpretation choice, not
// just plumbing.
const ANONYMIZED_NAME = 'Deleted User';

/**
 * Phase 2 — Settings & Feature Additions: Delete Account Flow.
 *
 * State machine (also documented in CLAUDE.md's Business Rules & Invariants
 * and Phase 2 section):
 *   active <-> deactivated  (deactivate / login reactivates — AuthService.login)
 *   active -> pending_deletion -> active  (request-deletion / cancel-deletion)
 *   pending_deletion -> deleted  (scheduled anonymization, see anonymizeUser)
 *
 * Anonymize, never hard-delete: `competitions_createdByUserId_fkey` is
 * `ON DELETE RESTRICT` (confirmed in the Stage 7 init migration) — the old
 * `UsersService.deleteMe` hard-delete would already throw a raw Postgres FK
 * violation for any user who ever created a competition, and even where no
 * RESTRICT applies, Cascade deletes on Relationship/Follow/Membership/
 * NotificationEvent/ConversationMember would silently destroy *other*
 * users' data (their side of a connection, their membership history, etc).
 * `anonymizeUser` is therefore the ONLY deletion path in the app now —
 * `UsersService.deleteMe` (`DELETE /me`) calls straight through to it too,
 * immediately instead of after the 10-day grace period. The User row is
 * never removed; it's scrubbed in place.
 */
@Injectable()
export class AccountDeletionService implements OnModuleInit {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    @InjectQueue(ACCOUNT_DELETION_QUEUE) private readonly queue: Queue,
  ) {}

  // Registers the daily sweep once at boot. Deliberately a single
  // repeatable job (not a per-user delayed job keyed like
  // DeadlinesService/BoxRolloverService) — those mirror a specific
  // future event tied to one entity's id, but here cancel-deletion can
  // happen at any time and there's no per-job handle worth tracking; a
  // sweep that re-checks `accountStatus`/`deletionScheduledAt` on a fixed
  // schedule is simpler and just as correct (a cancelled request simply
  // won't match the query next time the sweep runs).
  async onModuleInit() {
    await this.queue.add(
      'sweep',
      {},
      {
        repeat: { pattern: '0 3 * * *' }, // daily at 03:00 server time
        jobId: ACCOUNT_DELETION_SWEEP_JOB_ID,
      },
    );
  }

  private async withAuthMethods(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { authMethods: true },
    });
  }

  async submitFeedback(userId: string, dto: DeletionFeedbackDto) {
    await this.prisma.accountDeletionFeedback.create({
      data: {
        userId,
        reasonCode: dto.reasonCode,
        reasonText: dto.reasonText,
        action: dto.action,
      },
    });
    return { ok: true };
  }

  /**
   * Deactivate: reversible, no grace period. Sessions are revoked so the
   * account is actually unusable until the owner logs back in — which is
   * also the reactivation trigger (AuthService.login), by design (see
   * CLAUDE.md Phase 2: common product pattern, not spec-mandated).
   */
  async deactivate(userId: string): Promise<SessionUserDto> {
    await this.sessions.revokeAllForUser(userId);
    await this.prisma.user.update({
      where: { id: userId },
      data: { accountStatus: 'deactivated', deactivatedAt: new Date() },
    });
    return toSessionUser(await this.withAuthMethods(userId));
  }

  /**
   * Full delete, grace period. confirmationText must equal the account's
   * `name` (see ANONYMIZED_NAME comment above for why — there's no
   * separate username field). Does NOT revoke sessions or log the user
   * out — the more conservative/reversible default (CLAUDE.md's standing
   * instruction for ambiguous product calls): they can immediately see
   * the "scheduled for deletion, cancel here" state in Settings without
   * having to log back in, and login-time non-cancellation (see
   * AuthService.login) still covers the case where the session did end
   * naturally before the owner returns.
   */
  async requestDeletion(
    userId: string,
    dto: RequestDeletionDto,
  ): Promise<SessionUserDto> {
    const user = await this.withAuthMethods(userId);
    if (user.accountStatus === 'pending_deletion') {
      throw new ConflictException('Account deletion is already pending');
    }
    if (dto.confirmationText !== user.name) {
      throw new BadRequestException(
        'Confirmation text does not match your account name',
      );
    }

    const now = new Date();
    const scheduledAt = new Date(
      now.getTime() + ACCOUNT_DELETION_GRACE_DAYS * 86_400_000,
    );
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        accountStatus: 'pending_deletion',
        deletionRequestedAt: now,
        deletionScheduledAt: scheduledAt,
      },
    });
    return toSessionUser(await this.withAuthMethods(userId));
  }

  /**
   * Only reachable by the account owner's own authenticated request (the
   * controller's JwtAuthGuard + @CurrentUser already scope this to "self" —
   * there is no userId param, by design, matching the spec's "authenticated
   * as that same user" requirement).
   */
  async cancelDeletion(userId: string): Promise<SessionUserDto> {
    const user = await this.withAuthMethods(userId);
    if (user.accountStatus !== 'pending_deletion') {
      throw new BadRequestException('No pending deletion to cancel');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        accountStatus: 'active',
        deletionRequestedAt: null,
        deletionScheduledAt: null,
      },
    });
    return toSessionUser(await this.withAuthMethods(userId));
  }

  /**
   * Immediate full delete — the `DELETE /me` path (UsersService.deleteMe),
   * kept for API completeness though the app's UI no longer calls it
   * directly (superseded by the graced request-deletion flow above).
   * Records the same audit-trail timestamps request-deletion would have,
   * then anonymizes right away instead of waiting for the sweep.
   */
  async deleteImmediately(userId: string): Promise<void> {
    const now = new Date();
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        accountStatus: 'pending_deletion',
        deletionRequestedAt: now,
        deletionScheduledAt: now,
      },
    });
    await this.anonymizeUser(userId);
  }

  /**
   * The one real "deletion" — scrubs PII/identity in place, never removes
   * the User row (see the class-level doc comment for why). Auth methods
   * are hard-deleted (not just tombstoned) so their (type, identifier)
   * slot is immediately free for reuse, matching how
   * AuthService.assertIdentifierFree checks the AuthMethod table, not
   * User. Called by the sweep processor and by deleteImmediately/deactivate's
   * sibling above.
   */
  async anonymizeUser(userId: string): Promise<void> {
    await this.sessions.revokeAllForUser(userId);
    await this.prisma.authMethod.deleteMany({ where: { userId } });
    // Other people's numbers this user had saved. Names stay, so past
    // competition results remain readable.
    await this.prisma.guestPlayer.updateMany({
      where: { ownerUserId: userId },
      data: { phone: null },
    });
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        name: ANONYMIZED_NAME,
        initials: initialsFor(ANONYMIZED_NAME),
        avatarUrl: null,
        avatarSource: 'initials',
        coverPhotoUrl: null,
        instagramHandle: null,
        whatsappNumber: null,
        telegramUsername: null,
        bio: '',
        city: '',
        accountStatus: 'deleted',
      },
    });
    this.logger.log(`Anonymized user ${userId} (account deletion complete)`);
  }

  /** Safety-net catch-all — the primary trigger is this daily sweep itself;
   *  there's no per-user delayed job to race against (see onModuleInit's
   *  comment), so this is simply "find everyone due, anonymize them". */
  async processDueDeletions(): Promise<number> {
    const due = await this.prisma.user.findMany({
      where: {
        accountStatus: 'pending_deletion',
        deletionScheduledAt: { lte: new Date() },
      },
      select: { id: true },
    });
    for (const { id } of due) {
      await this.anonymizeUser(id);
    }
    return due.length;
  }
}
