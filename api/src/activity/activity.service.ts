import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActivityType, Prisma, Visibility } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateActivityInput {
  type: ActivityType;
  payload: Record<string, unknown>;
  competitionId?: string;
  communityId?: string;
  visibility?: Visibility;
}

export interface ActivityCardParticipant {
  name: string; // UGC — never localized
  // Only set when this participant resolves to a single real User — mirrors
  // `userId?` below (undefined for a pair/team Entry, no one username).
  username?: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
  rank?: number;
  // Roadmap V2 follow-up — lets the frontend link a participant to their
  // real profile (/profile/[userId]). Undefined for a pair/team Entry
  // (no single real User to link to), always set for resolveUserParticipant.
  userId?: string;
}

/**
 * Stage 8 Phase B deliverable 1 — resolved, render-ready data for
 * `app/card-render/[activityId].tsx`'s headless screenshot. Deliberately a
 * flat DTO of already-resolved names/initials/tones/ranks, not raw entry
 * ids — the render route just feeds this into the real card component
 * (src/components/feed.tsx), it doesn't re-join anything. Only the
 * activity types with a real create() call site AND a clean existing card
 * component to reuse are supported (matchResult/challengeIssued/
 * challengeAccepted) — see getCardData()'s doc comment for the scope call
 * on rankingChanged/membershipJoined.
 */
export interface ActivityCardData {
  id: string;
  type: ActivityType;
  createdAt: string;
  competitionName: string | null;
  communityName: string | null;
  sportId: string | null;
  winner?: ActivityCardParticipant;
  loser?: ActivityCardParticipant;
  // Doubles Friendly Match extension — set only for a friendly (User-id-
  // backed) matchResult whose proposal named a partner on each side (see
  // MessagesService.emitFriendlyMatchResultActivity). Absent for singles
  // and for every Fixture-backed matchResult (a pair/team Entry there
  // already carries both members — see `winner`/`loser` themselves).
  winnerPartner?: ActivityCardParticipant;
  loserPartner?: ActivityCardParticipant;
  sets?: Array<{ a: number; b: number }>;
  // Player Connection & Game Discovery v1 §11 — lets the frontend submit a
  // POST /reviews without having to re-derive which polymorphic id/type
  // this specific matchResult card actually needs (a real Fixture id for a
  // Fixture-backed result, or this Activity's own id for a confirmed
  // Friendly Match) — computed once here, the same place that already
  // distinguishes the two shapes for `winner`/`loser` resolution below.
  matchRefType?: 'fixture' | 'activity';
  matchRef?: string;
  challenger?: ActivityCardParticipant;
  challenged?: ActivityCardParticipant;
  respondBy?: string;
  joined?: ActivityCardParticipant;
  // B9 (Roadmap V2) — fixtureScheduled
  entryA?: ActivityCardParticipant;
  entryB?: ActivityCardParticipant;
  scheduledAt?: string;
  venueId?: string | null;
  court?: string | null;
  // B9 — announcement
  announcementTitle?: string | null;
  announcementBody?: string;
  announcementAuthor?: ActivityCardParticipant;
  // B9 — eventPosted
  eventId?: string;
  eventTitle?: string;
  eventStartAt?: string;
  eventVenueId?: string | null;
  eventCourt?: string | null;
  eventCapacity?: number | null;
  eventGoingCount?: number;
  eventMyRsvp?: 'going' | 'notGoing' | null;
  // B9 — poll
  pollId?: string;
  pollQuestion?: string;
  pollOptions?: string[];
  pollCounts?: number[];
  pollTotalVotes?: number;
  pollMyVote?: number | null;
  pollEndsAt?: string | null;
  // B9 — worldNews
  newsHeadline?: string;
  newsBody?: string | null;
  newsUrl?: string | null;
  newsImageUrl?: string | null;
  newsAuthor?: ActivityCardParticipant;
  // Phase 4 (Comment/Like rules) — public engagement counts, populated on
  // every card in both listMyFeed (authenticated) and getCardData
  // (unauthenticated, headless card-render). `likedByMe` is only ever
  // true from listMyFeed, which alone has a viewer to check against — the
  // headless render route has no session, so it's always false there
  // (same "some fields don't apply to every caller" convention already
  // used for winner/loser/challenger/etc above).
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
}

export interface FeedPage {
  items: ActivityCardData[];
  nextBefore: string | null;
}

type ActivityWithRelations = Prisma.ActivityGetPayload<{
  include: { competition: true; community: true };
}>;

// The only Activity types with both a real create() call site and a card
// component to render them (see buildCardData's doc comment) — the Home
// feed and this list share the exact same set for the same reason.
// `tournamentRegistration` (stage 8.9) was declared in the enum since
// Stage 7 but had zero call sites until registration join/leave shipped.
const SUPPORTED_FEED_TYPES: ActivityType[] = [
  'matchResult',
  'challengeIssued',
  'challengeAccepted',
  'tournamentRegistration',
  // B9 (Roadmap V2) — the 5 originally-mock card types, now real.
  'fixtureScheduled',
  'announcement',
  'eventPosted',
  'poll',
  'worldNews',
];

// Every payload key across the supported types above that points at an
// Entry — checked against the caller's own Entry ids to decide whether a
// communityId-less (personal/friendly) Activity belongs on their feed.
// Also reused by getParticipantUserIds (Phase 4 — Comment/Like "card
// owner" resolution) — same definition of "whose card is this", not a
// second one.
export const ENTRY_PAYLOAD_KEYS = [
  'winnerEntryId',
  'loserEntryId',
  'challengerEntryId',
  'challengedEntryId',
  'entryId',
  // B9 (Roadmap V2) — fixtureScheduled's two participants.
  'entryAId',
  'entryBId',
] as const;

// Player Connection & Game Discovery v1 §8.2 — a Friendly Match matchResult
// has no Fixture/Entry at all (it's deliberately never wired into the
// Competition Engine), so its two participants are plain User ids stored
// directly on the payload instead of Entry ids. Same "whose card is this"
// role as ENTRY_PAYLOAD_KEYS above, just resolved without an Entry lookup —
// kept as a separate list rather than merged into it since these values
// are already User ids, not Entry ids that need `.memberUserIds` resolved.
// winnerPartnerUserId/loserPartnerUserId (doubles extension) are plain
// optional entries in the same flat list — a doubles partner is just as
// much a "participant" of this card (comment/like ownership, feed
// visibility) as the reporter/opponent themselves; both keys simply
// resolve to nothing on a singles payload.
export const USER_ID_PAYLOAD_KEYS = [
  'winnerUserId',
  'loserUserId',
  'winnerPartnerUserId',
  'loserPartnerUserId',
] as const;

function randomEventCode(): string {
  return Array.from({ length: 4 }, () => Math.random().toString(36)[2] ?? '0')
    .join('')
    .toUpperCase();
}

/**
 * Telegram doc §1/§6: ONE canonical Activity record is the source of truth
 * for the mobile feed, the notification pipeline, and Telegram fan-out —
 * never implement posting logic three times. This service only creates
 * the record; the mobile feed already reads Activities directly (no
 * separate renderer needed here), NotificationsService fans out from it,
 * and Stage 8 adds the Telegram renderer on top of the same record.
 */
@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateActivityInput) {
    // communityRef is set directly, or inherited from competitionRef's
    // parent community (Telegram doc §1) — drives ALL group routing.
    let communityId = input.communityId;
    if (!communityId && input.competitionId) {
      const competition = await this.prisma.competition.findUnique({
        where: { id: input.competitionId },
        select: { communityId: true },
      });
      communityId = competition?.communityId ?? undefined;
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        return await this.prisma.activity.create({
          data: {
            id: `EVT-${randomEventCode()}`,
            type: input.type,
            payload: input.payload as unknown as Prisma.InputJsonValue,
            competitionId: input.competitionId,
            communityId,
            visibility: input.visibility ?? 'public',
          },
        });
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002' &&
          attempt < 4
        )
          continue;
        throw err;
      }
    }
    throw new Error('Failed to generate a unique Activity id after 5 attempts');
  }

  /**
   * Telegram doc §7: an Activity with a communityRef (direct or inherited)
   * is eligible for group fan-out IF that community has Telegram enabled;
   * one with no communityRef never is. Enforced as a real, callable filter
   * now even though nothing consumes it yet — Stage 8's card/caption
   * renderer calls this before posting anything.
   */
  async isEligibleForTelegramFanout(activityId: string): Promise<boolean> {
    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
      include: { community: true },
    });
    if (!activity?.communityId || !activity.community) return false;
    // Roadmap V2 C1 (Admin Web Panel v1, Phase B) — telegramEnabled lets an
    // admin pause fan-out for a community without unlinking its group.
    return (
      Boolean(activity.community.telegramGroupId) &&
      activity.community.telegramEnabled
    );
  }

  private async resolveParticipant(
    entryId: string,
  ): Promise<ActivityCardParticipant> {
    // findUnique, not findUniqueOrThrow: a Competition's cascade-delete
    // removes its Stages/Entries but Activity.competitionId is only
    // SetNull, so an old Activity can genuinely outlive the Entry it
    // references — that's a 404 on this one card, not a 500.
    const entry = await this.prisma.entry.findUnique({
      where: { id: entryId },
      include: { standingEntry: true },
    });
    if (!entry) {
      throw new NotFoundException(
        `Entry ${entryId} no longer exists — its competition was likely deleted`,
      );
    }
    const memberUserIds = entry.memberUserIds as string[];
    // Singles player entries (the only kind matchResult/Challenge cards
    // exist for today) resolve name/initials/tone from the one real User —
    // Entry.name (UGC, set for pair/team entries — v2.4) wins if present.
    // An entry that also holds a guest is not one person: no profile link.
    const guestIds = (entry.guestPlayerIds ?? []) as string[];
    const isSoloUser = memberUserIds.length === 1 && guestIds.length === 0;
    const user = isSoloUser
      ? await this.prisma.user.findUnique({
          where: { id: memberUserIds[0] },
          select: {
            name: true,
            username: true,
            initials: true,
            tone: true,
            avatarUrl: true,
          },
        })
      : null;
    const name = entry.name ?? user?.name ?? 'Unknown';
    return {
      name,
      username: user?.username,
      initials: user?.initials ?? name.slice(0, 2).toUpperCase(),
      tone: user?.tone ?? 'a1',
      avatarUrl: user?.avatarUrl ?? null,
      rank: entry.standingEntry?.rank,
      userId: isSoloUser ? memberUserIds[0] : undefined,
    };
  }

  /**
   * B9 (Roadmap V2) — resolves a plain User row (not an Entry) into the
   * same `ActivityCardParticipant` shape, for the community-authored types
   * (announcement/eventPosted/poll/worldNews) that have a real author
   * rather than a competition Entry. `User.initials`/`.tone` are already
   * stored columns (set at write time, mirroring the frontend's own
   * initialsFor/toneFor) — no re-derivation needed, unlike
   * `resolveParticipant`'s Entry-name fallback above.
   */
  private async resolveUserParticipant(
    userId: string,
  ): Promise<ActivityCardParticipant> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        username: true,
        initials: true,
        tone: true,
        avatarUrl: true,
      },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} no longer exists`);
    }
    return {
      name: user.name,
      username: user.username,
      initials: user.initials,
      tone: user.tone,
      avatarUrl: user.avatarUrl,
      userId,
    };
  }

  /**
   * `matchResult`/`challengeIssued`/`challengeAccepted`/
   * `tournamentRegistration` are supported here — activity types with both
   * a real `create()` call site (results.service.ts, challenges.service.ts,
   * registration.service.ts) AND a clean 1:1 existing card component
   * (MatchResultCard/ChallengeCard/AcceptedCard/TournamentRegistrationCard
   * in src/components/feed.tsx) to reuse. Deliberately NOT `rankingChanged`
   * (its payload is a near-duplicate of the matchResult created alongside
   * it for the same fixture — posting both would double-post the same
   * match) or `membershipJoined` (no existing card visual, and a
   * per-member-join group post is more noise than signal) — a scope call,
   * not an oversight; revisit if a future stage wants either.
   */
  async getCardData(activityId: string): Promise<ActivityCardData> {
    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
      include: { competition: true, community: true },
    });
    // Roadmap V2 C1 — a moderation-deleted Activity is treated as not-found
    // here, same as a never-existed one: this route is what feeds the
    // Telegram card-render pipeline (see this method's own doc comment
    // above), so a deleted card must never render into a group post.
    if (!activity || activity.deletedAt) {
      throw new NotFoundException('Activity not found');
    }
    // Unauthenticated route (see this method's own doc comment below) — no
    // viewer, so likedByMe is always false here.
    return this.buildCardData(activity);
  }

  /**
   * Phase 3 (dedicated Match page) — the authenticated counterpart to
   * `getCardData` above: same render-ready shape, but with a real
   * `likedByMe` for the calling viewer (`getCardData` is deliberately
   * unauthenticated for the headless card-render pipeline and always
   * reports `likedByMe: false`). Callers needing privacy enforcement on
   * top of this (e.g. `CompetitionsService.getMatchDetail`) do that
   * separately — this method only resolves the card data itself.
   */
  async getCardDataForViewer(
    activityId: string,
    viewerUserId: string | null,
  ): Promise<ActivityCardData> {
    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
      include: { competition: true, community: true },
    });
    if (!activity || activity.deletedAt) {
      throw new NotFoundException('Activity not found');
    }
    return this.buildCardData(activity, viewerUserId ?? undefined);
  }

  /**
   * Phase 4 (Comment/Like rules) — public engagement counts for one
   * Activity, plus whether `viewerUserId` (when given) has liked it.
   * Deleted comments are excluded from the count (they render as a
   * "[deleted]" placeholder in the thread, not as an absence, but they
   * shouldn't inflate the card's headline number).
   */
  private async engagementCounts(activityId: string, viewerUserId?: string) {
    const [likesCount, commentsCount, likedByMe] = await Promise.all([
      this.prisma.like.count({ where: { activityId } }),
      this.prisma.comment.count({ where: { activityId, deletedAt: null } }),
      viewerUserId
        ? this.prisma.like
            .findUnique({
              where: {
                userId_activityId: { userId: viewerUserId, activityId },
              },
            })
            .then((r) => r != null)
        : Promise.resolve(false),
    ]);
    return { likesCount, commentsCount, likedByMe };
  }

  private async buildCardData(
    activity: ActivityWithRelations,
    viewerUserId?: string,
  ): Promise<ActivityCardData> {
    const base = {
      id: activity.id,
      type: activity.type,
      createdAt: activity.createdAt.toISOString(),
      competitionName: activity.competition?.name ?? null,
      communityName: activity.community?.name ?? null,
      sportId: activity.competition?.sportId ?? null,
      ...(await this.engagementCounts(activity.id, viewerUserId)),
    };
    const payload = activity.payload as Record<string, unknown>;

    if (activity.type === 'matchResult') {
      // v1 §8.2 — a Friendly Match's ad-hoc matchResult carries
      // winnerUserId/loserUserId (no Fixture/Entry at all) instead of the
      // real Fixture-backed winnerEntryId/loserEntryId shape.
      const isFriendly = typeof payload.winnerUserId === 'string';
      let winner: ActivityCardParticipant;
      let loser: ActivityCardParticipant;
      let winnerPartner: ActivityCardParticipant | undefined;
      let loserPartner: ActivityCardParticipant | undefined;
      if (isFriendly) {
        [winner, loser, winnerPartner, loserPartner] = await Promise.all([
          this.resolveUserParticipant(payload.winnerUserId as string),
          this.resolveUserParticipant(payload.loserUserId as string),
          payload.winnerPartnerUserId
            ? this.resolveUserParticipant(payload.winnerPartnerUserId as string)
            : Promise.resolve(undefined),
          payload.loserPartnerUserId
            ? this.resolveUserParticipant(payload.loserPartnerUserId as string)
            : Promise.resolve(undefined),
        ]);
      } else {
        [winner, loser] = await Promise.all([
          this.resolveParticipant(payload.winnerEntryId as string),
          this.resolveParticipant(payload.loserEntryId as string),
        ]);
      }
      const sets =
        (payload.scoreJson as { sets?: Array<{ a: number; b: number }> })
          ?.sets ?? [];
      const matchRefType: 'fixture' | 'activity' = isFriendly
        ? 'activity'
        : 'fixture';
      const matchRef = isFriendly ? activity.id : (payload.fixtureId as string);
      return {
        ...base,
        winner,
        loser,
        winnerPartner,
        loserPartner,
        sets,
        matchRefType,
        matchRef,
      };
    }

    if (activity.type === 'tournamentRegistration') {
      const joined = await this.resolveParticipant(payload.entryId as string);
      return { ...base, joined };
    }

    if (
      activity.type === 'challengeIssued' ||
      activity.type === 'challengeAccepted'
    ) {
      const [challenger, challenged, challenge] = await Promise.all([
        this.resolveParticipant(payload.challengerEntryId as string),
        this.resolveParticipant(payload.challengedEntryId as string),
        this.prisma.challenge.findUnique({
          where: { id: payload.challengeId as string },
          select: { respondBy: true },
        }),
      ]);
      return {
        ...base,
        challenger,
        challenged,
        respondBy: challenge?.respondBy.toISOString(),
      };
    }

    // B9 (Roadmap V2) — the 5 originally-mock card types, now real.
    if (activity.type === 'fixtureScheduled') {
      const [entryA, entryB] = await Promise.all([
        this.resolveParticipant(payload.entryAId as string),
        this.resolveParticipant(payload.entryBId as string),
      ]);
      return {
        ...base,
        entryA,
        entryB,
        scheduledAt: payload.scheduledAt as string,
        venueId: (payload.venueId as string | undefined) ?? null,
        court: (payload.court as string | undefined) ?? null,
      };
    }

    if (activity.type === 'announcement') {
      const announcementAuthor = await this.resolveUserParticipant(
        payload.authorUserId as string,
      );
      return {
        ...base,
        announcementTitle: (payload.title as string | undefined) ?? null,
        announcementBody: payload.body as string,
        announcementAuthor,
      };
    }

    if (activity.type === 'worldNews') {
      const newsAuthor = await this.resolveUserParticipant(
        payload.authorUserId as string,
      );
      return {
        ...base,
        newsHeadline: payload.headline as string,
        newsBody: (payload.body as string | undefined) ?? null,
        newsUrl: (payload.url as string | undefined) ?? null,
        newsImageUrl: (payload.imageUrl as string | undefined) ?? null,
        newsAuthor,
      };
    }

    if (activity.type === 'eventPosted') {
      const event = await this.prisma.event.findUnique({
        where: { id: payload.eventId as string },
      });
      if (!event) {
        throw new NotFoundException('Event no longer exists');
      }
      const [eventGoingCount, myRsvp] = await Promise.all([
        this.prisma.eventRsvp.count({
          where: { eventId: event.id, status: 'going' },
        }),
        viewerUserId
          ? this.prisma.eventRsvp.findUnique({
              where: {
                eventId_userId: { eventId: event.id, userId: viewerUserId },
              },
            })
          : Promise.resolve(null),
      ]);
      return {
        ...base,
        eventId: event.id,
        eventTitle: event.title,
        eventStartAt: event.startAt.toISOString(),
        eventVenueId: event.venueId,
        eventCourt: event.court,
        eventCapacity: event.capacity,
        eventGoingCount,
        eventMyRsvp: myRsvp?.status ?? null,
      };
    }

    if (activity.type === 'poll') {
      const poll = await this.prisma.poll.findUnique({
        where: { id: payload.pollId as string },
        include: { votes: true },
      });
      if (!poll) {
        throw new NotFoundException('Poll no longer exists');
      }
      const pollOptions = poll.options as string[];
      const pollCounts = pollOptions.map(
        (_, i) => poll.votes.filter((v) => v.optionIndex === i).length,
      );
      const pollMyVote = viewerUserId
        ? (poll.votes.find((v) => v.userId === viewerUserId)?.optionIndex ??
          null)
        : null;
      return {
        ...base,
        pollId: poll.id,
        pollQuestion: poll.question,
        pollOptions,
        pollCounts,
        pollTotalVotes: poll.votes.length,
        pollMyVote,
        pollEndsAt: poll.endsAt?.toISOString() ?? null,
      };
    }

    throw new BadRequestException(
      `Card rendering isn't supported for activity type "${activity.type}"`,
    );
  }

  /**
   * Phase 4 (Comment/Like rules) — resolves which Users this Activity's
   * card "belongs to" (i.e. the participant(s) it represents): the two
   * players of a matchResult, the two sides of a challenge, or the joiner
   * of a tournamentRegistration. Used both for authorization ("the card
   * owner can delete anyone's comment on it") and for the engagement
   * notification fan-out ("notify the card owner"). Walks the same
   * ENTRY_PAYLOAD_KEYS the personal-feed-privacy filter above already
   * uses — one definition of "whose card is this," not a redefinition.
   * Returns [] for a card with no resolvable entry (never throws) — a
   * missing/foreign Activity is the caller's job to have already checked.
   */
  async getParticipantUserIds(activityId: string): Promise<string[]> {
    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
    });
    if (!activity) return [];
    const payload = activity.payload as Record<string, unknown>;
    const userIds = new Set<string>();
    // v1 §8.2 — a Friendly Match matchResult's participants are direct
    // User ids (no Entry to resolve), same "card owner" role as the
    // Entry-resolved ids below.
    for (const key of USER_ID_PAYLOAD_KEYS) {
      const uid = payload[key] as string | undefined;
      if (uid) userIds.add(uid);
    }
    const entryIds = ENTRY_PAYLOAD_KEYS.map(
      (key) => payload[key] as string | undefined,
    ).filter((v): v is string => Boolean(v));
    if (entryIds.length) {
      const entries = await this.prisma.entry.findMany({
        where: { id: { in: entryIds } },
        select: { memberUserIds: true },
      });
      for (const entry of entries) {
        for (const uid of entry.memberUserIds as string[]) userIds.add(uid);
      }
    }
    return [...userIds];
  }

  /**
   * Stage 8.6 item 3 — the Home feed's real data source, replacing the
   * Stage 2 mock. Privacy is community-scoped (Telegram doc §1): an
   * Activity with a `communityId` is visible to any ACTIVE member of that
   * community — joining is the consent. An Activity with no `communityId`
   * (a personal/friendly match) is visible only to its own participants,
   * resolved via the Entry each payload id points at. `Entry.memberUserIds`
   * is a JSON string array, so — same convention as
   * `users/me-aggregates.service.ts` — membership is resolved with
   * `.includes()` in application code rather than a Prisma JSON filter.
   *
   * Cursor pagination on `createdAt` (`before`): since the personal-match
   * branch can only be evaluated after fetching (its filter depends on the
   * caller's own Entry ids, not a column), a page is assembled by fetching
   * candidate batches and filtering until enough real items are collected
   * or the table is exhausted — a few extra queries in the worst case, not
   * a correctness concern at this stage's data volumes (same "fine for now"
   * precedent as me-aggregates.service.ts's header comment).
   */
  async listMyFeed(
    userId: string,
    opts: { before?: Date; limit: number },
  ): Promise<FeedPage> {
    const [memberships, entries] = await Promise.all([
      this.prisma.membership.findMany({
        where: { userId, status: 'active' },
        select: { communityId: true },
      }),
      this.prisma.entry.findMany({ select: { id: true, memberUserIds: true } }),
    ]);
    const communityIds = memberships.map((m) => m.communityId);
    const myEntryIds = new Set(
      entries
        .filter((e) => (e.memberUserIds as string[]).includes(userId))
        .map((e) => e.id),
    );
    // B9 (Roadmap V2) — no early-return here anymore: `worldNews` is a
    // genuine platform-wide broadcast (no communityId, no Entry-based
    // ownership) that every caller can see regardless of their own
    // memberships/entries, so "this caller has neither" no longer implies
    // "this caller's feed is necessarily empty" the way it used to.

    const isMine = (activity: ActivityWithRelations): boolean => {
      if (activity.communityId) return true; // already membership-filtered below
      // A genuine platform-wide broadcast — no per-user ownership concept
      // applies (see the comment above); every caller sees it.
      if (activity.type === 'worldNews') return true;
      const payload = activity.payload as Record<string, unknown>;
      // v1 §8.2 — a Friendly Match matchResult's participants are direct
      // User ids, not Entry ids, so they need their own membership check
      // rather than going through myEntryIds.
      if (USER_ID_PAYLOAD_KEYS.some((key) => payload[key] === userId)) {
        return true;
      }
      return ENTRY_PAYLOAD_KEYS.some((key) =>
        myEntryIds.has(payload[key] as string),
      );
    };

    const collected: ActivityWithRelations[] = [];
    let cursor = opts.before;
    const batchSize = Math.max(opts.limit * 2, 20);
    for (let guard = 0; guard < 10 && collected.length <= opts.limit; guard++) {
      const rows = await this.prisma.activity.findMany({
        where: {
          type: { in: SUPPORTED_FEED_TYPES },
          deletedAt: null, // Roadmap V2 C1 — moderation-deleted, never in a real feed
          OR: [{ communityId: { in: communityIds } }, { communityId: null }],
          ...(cursor ? { createdAt: { lt: cursor } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: batchSize,
        include: { competition: true, community: true },
      });
      if (!rows.length) break;
      collected.push(...rows.filter(isMine));
      cursor = rows[rows.length - 1].createdAt;
      if (rows.length < batchSize) break; // table exhausted
    }

    const hasMore = collected.length > opts.limit;
    const page = collected.slice(0, opts.limit);
    const items = await Promise.all(
      page.map((a) => this.buildCardData(a, userId)),
    );
    return {
      items,
      nextBefore: hasMore
        ? page[page.length - 1].createdAt.toISOString()
        : null,
    };
  }
}
