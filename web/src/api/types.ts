// Wire types — field names/shapes copied verbatim from api/src (see the
// research pass this rebuild started from). Keep in sync by hand; this
// app deliberately has no shared-types package with api/ (two independent
// codebases, same convention the mobile app and admin/ already use).

export type Sport = 'tennis' | 'padel' | 'pickleball';

export interface SportLevel {
  sport: Sport;
  level: number;
}

/** GET /users/search — used by any user-picker (doubles partner, etc). */
export interface UserSearchResult {
  id: string;
  name: string;
  username: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
  city: string | null;
  sports: SportLevel[];
}

export type NotificationCategory = 'challenges' | 'messages' | 'competitions' | 'community';

export interface SessionUser {
  id: string;
  name: string;
  username: string;
  initials: string;
  tone: string;
  locale: string;
  calendarSystem: string;
  avatarUrl: string | null;
  avatarSource: 'telegram' | 'upload' | 'initials';
  coverPhotoUrl: string | null;
  accountStatus: string;
  onboarded: boolean;
  profileVisibility: 'public' | 'private';
  notifications: Record<NotificationCategory, boolean>;
  authMethods: Array<{ type: 'email' | 'mobile' | 'telegram'; identifier: string }>;
  deletionScheduledAt: string | null;
  sports: SportLevel[];
  city: string | null;
  bio: string | null;
  age: number | null;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export type ProfileTier = 'public' | 'follow' | 'none';

/**
 * GET /users/:id/profile — ProfileVisibilityService.getVisibleProfile.
 * `bio`/`city`/`achievements` only present when tier !== 'none' (a
 * private profile the viewer isn't following gets basics only — see
 * `tier` itself to branch the UI, never assume these fields exist).
 */
export interface PlayerProfile {
  tier: ProfileTier;
  id: string;
  name: string;
  username: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
  avatarSource: string;
  sports: SportLevel[];
  communities: Array<{ id: string; name: string }>;
  bio?: string | null;
  city?: string | null;
  achievements?: unknown[];
}

/** GET /users/:id/active-competitions — Entry.status:'active' only. */
export interface ActiveCompetitionEntry {
  entryId: string;
  competitionId: string;
  competitionName: string;
  sportId: string;
  stageType: 'ladder' | 'bracket' | 'pool' | 'swiss';
  rank: number | null;
}

export interface AuthResult {
  user: SessionUser;
  tokens: TokenPair;
}

// ---- Follows (v2.3 §1.2) ----

export type FolloweeType = 'user' | 'community';
export type FollowStatus = 'active' | 'pending';

export interface Follow {
  id: string;
  followerId: string;
  followeeType: FolloweeType;
  followeeUserId: string | null;
  followeeCommunityId: string | null;
  status: FollowStatus;
  createdAt: string;
  // Only present on GET /follows/following — nested target for rendering
  // without a second round trip (see FollowsService.listFollowing).
  followeeUser?: { id: string; name: string; username: string; initials: string; tone: string; avatarUrl: string | null };
  followeeCommunity?: { id: string; name: string };
  // Only present on GET /follows/followers.
  follower?: { id: string; name: string; username: string; initials: string; tone: string; avatarUrl: string | null };
}

// ---- Communities ----

export type MembershipRole = 'member' | 'admin' | 'founder';
export type CommunityVisibility = 'public' | 'private';
export type JoinPolicy = 'open' | 'request_approval' | 'invite_only';

export interface Community {
  id: string;
  name: string;
  sports: string[];
  visibility: CommunityVisibility;
  joinPolicy: JoinPolicy;
  createdAt: string;
}

export interface Membership {
  id: string;
  communityId: string;
  userId: string;
  status: 'requested' | 'active' | 'left' | 'removed';
  role: MembershipRole;
  user?: { id: string; name: string; username: string; initials: string; tone: string; avatarUrl: string | null };
}

export interface MyCommunityRef {
  communityId: string;
  name: string;
  role: MembershipRole;
}

export type CommunityPermission =
  | 'manage_members'
  | 'manage_competitions'
  | 'manage_events'
  | 'manage_polls'
  | 'manage_announcements'
  | 'manage_news'
  | 'moderate_content';

export interface ManagedCommunity extends Community {
  myRole: 'founder' | 'admin';
  myPermissions: CommunityPermission[];
}

// ---- Competitions / Ladder ----

export type FormatType =
  | 'ladder'
  | 'bracket'
  | 'pool'
  | 'swiss'
  | 'team'
  | 'league'
  | 'box'
  | 'custom';

export interface Entry {
  id: string;
  stageId: string;
  type: 'player' | 'pair' | 'team';
  memberUserIds: string[];
  seed: number | null;
  name: string | null;
  rating: number | null;
  status: 'active' | 'pending' | 'waitlisted' | 'withdrawn';
  /** Who is in the entry, members first then guests. Resolved by the server so
   *  a viewer without an account still gets names and photos; never a phone. */
  people?: EntryPerson[];
}

export interface EntryPerson {
  name: string;
  /** Only for a guest: the same name in Latin letters, for other languages. */
  nameEn?: string | null;
  initials: string;
  tone: string;
  avatarUrl: string | null;
  guest: boolean;
  /** Only for a guest: the organizer's record, to change the photo. */
  guestPlayerId?: string;
}

export type PlaySlotKind = 'at' | 'notBefore' | 'after';

/** The organizer's place for a match in the order of play. `time` is the
 *  venue's wall-clock ("16:00"), never a UTC instant. */
export interface PlaySlot {
  day: string;
  court: string;
  seq: number;
  kind: PlaySlotKind;
  time?: string;
}

/** One set. A set that went to a tiebreak is stored as 7-6 plus the tiebreak points. */
export interface SetScore {
  a: number;
  b: number;
  tb?: { a: number; b: number };
}

export interface FixtureResult {
  id: string;
  fixtureId: string;
  /** `sets` is absent for walkovers and for a team tie's derived result. */
  scoreJson: { sets?: SetScore[]; walkover?: boolean };
  winnerEntryId: string | null;
  reportedByUserId: string | null;
  confirmedByUserId: string | null;
  disputedAt: string | null;
}

export interface Fixture {
  id: string;
  stageId: string;
  parentFixtureId: string | null;
  entryAId: string | null;
  entryBId: string | null;
  status: 'pending' | 'scheduled' | 'played' | 'walkover' | 'voided';
  round: number | null;
  result: FixtureResult | null;
  playSlot?: PlaySlot | null;
}

export interface StandingEntry {
  id: string;
  stageId: string;
  entryId: string;
  rank: number;
  points: number;
  record?: { wins?: number; losses?: number; gamesFor?: number; gamesAgainst?: number; tied?: boolean };
}

export interface Stage {
  id: string;
  competitionId: string;
  type: 'ladder' | 'bracket' | 'pool' | 'swiss';
  order: number;
  entries: Entry[];
  fixtures: Fixture[];
  standingEntries: StandingEntry[];
  // Format-specific rules (LadderRules/TeamRules/etc, api/src/competitions/
  // format-rules/resolve.ts) — untyped here, same "depends on formatType"
  // convention as Competition.scoringFormatConfig below. Only `teamSize`
  // (TeamRules) is actually read client-side today (registration join).
  config?: Record<string, unknown>;
}

export interface Competition {
  id: string;
  communityId: string | null;
  sportId: string;
  name: string;
  formatType: FormatType;
  createdByUserId: string;
  createdAt: string;
  /** false = "link only", left out of discovery. */
  listed?: boolean;
  stages: Stage[];
  initialStageId?: string;
  /** api/src/competitions/format-rules/scoring-format.ts's ScoringFormatConfig
   * — untyped here (the exact shape depends on sportId), see src/lib/
   * scoreValidation.ts for the typed union + validator built from it. */
  scoringFormatConfig?: Record<string, unknown>;
  // Doubles extension — RegistrationService.RegistrationConfigJson.
  // `entryFormat: 'pair'` means self-service join requires exactly one
  // named partner; absent/'player' is every existing competition,
  // unchanged. `formatType: 'team'` never reads this (its own
  // stages[0].config.teamSize governs roster size instead).
  registrationConfig?: { mode?: string; entryFormat?: 'player' | 'pair' };
  /** Order of play settings, set with the plan. */
  schedulingConfig?: { courts?: string[]; matchMinutes?: number };
}

export interface CompetitionSummary {
  id: string;
  name: string;
  sportId: string;
  formatType: FormatType;
  communityId: string | null;
  community: { name: string } | null;
  createdAt: string;
}

/** GET /me/competitions */
export interface MyCompetition {
  id: string;
  name: string;
  sportId: string;
  formatType: FormatType;
  communityId: string | null;
  role: 'organizer' | 'player' | 'both';
}

// ---- Challenges ----

export type ChallengeStatus = 'pending' | 'accepted' | 'declined' | 'expired' | 'cancelled';

export interface Challenge {
  id: string;
  stageId: string;
  challengerEntryId: string;
  challengedEntryId: string;
  status: ChallengeStatus;
  createdAt: string;
  respondBy: string;
  respondedAt: string | null;
  fixtureId: string | null;
}

export interface MyChallenge {
  id: string;
  stageId: string;
  competitionId: string;
  competitionName: string;
  status: ChallengeStatus;
  createdAt: string;
  respondBy: string;
  direction: 'incoming' | 'outgoing';
  myEntryId: string;
  opponentEntryId: string;
  opponentName: string;
}

// ---- Activity feed ----

export interface ActivityCardParticipant {
  name: string;
  username?: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
  rank?: number;
  userId?: string;
}

export interface ActivityCardData {
  id: string;
  type: string;
  createdAt: string;
  competitionName?: string | null;
  communityName?: string | null;
  sportId?: string | null;
  winner?: ActivityCardParticipant;
  loser?: ActivityCardParticipant;
  // Doubles Friendly Match — set only when the confirmed friendly match's
  // accepted proposal named a partner on each side.
  winnerPartner?: ActivityCardParticipant;
  loserPartner?: ActivityCardParticipant;
  sets?: SetScore[];
  matchRefType?: 'fixture' | 'activity';
  matchRef?: string;
  challenger?: ActivityCardParticipant;
  challenged?: ActivityCardParticipant;
  respondBy?: string;
  joined?: ActivityCardParticipant;
  entryA?: ActivityCardParticipant;
  entryB?: ActivityCardParticipant;
  scheduledAt?: string;
  venueId?: string | null;
  court?: string | null;
  announcementTitle?: string | null;
  announcementBody?: string;
  announcementAuthor?: ActivityCardParticipant;
  eventId?: string;
  eventTitle?: string;
  eventStartAt?: string;
  eventVenueId?: string | null;
  eventCourt?: string | null;
  eventCapacity?: number | null;
  eventGoingCount?: number;
  eventMyRsvp?: 'going' | 'notGoing' | null;
  pollId?: string;
  pollQuestion?: string;
  pollOptions?: string[];
  pollCounts?: number[];
  pollTotalVotes?: number;
  pollMyVote?: number | null;
  pollEndsAt?: string | null;
  newsHeadline?: string;
  newsBody?: string | null;
  newsUrl?: string | null;
  newsImageUrl?: string | null;
  newsAuthor?: ActivityCardParticipant;
  likesCount?: number;
  commentsCount?: number;
  likedByMe?: boolean;
}

export interface FeedPage {
  items: ActivityCardData[];
  nextBefore: string | null;
}

// ---- Chat / Friendly Match (v1 §8) ----

/** POST /conversations/dm + GET /conversations/:id — a `dm`-type
 * Conversation, opponentId already relative to the viewer (see
 * mappers.ts's toWireConversation). createdAt is epoch ms, not ISO. */
export interface DmConversation {
  id: string;
  type: string;
  createdAt: number;
  /** dm conversations only (see chat/mappers.ts's toWireConversation). */
  opponentId?: string | null;
  /** group conversations only — every OTHER member's id (viewer excluded). */
  memberIds?: string[];
}

export type FriendlyMatchStatus = 'pending' | 'accepted' | 'declined' | 'expired';

export interface FriendlyMatchPayload {
  status: FriendlyMatchStatus;
  format: 'singles' | 'doubles';
  proposedByUserId: string;
  respondBy: string;
  respondedAt?: string;
  // Doubles only — each side's own partner, set at propose/accept time
  // respectively. Both absent for 'singles'.
  proposerPartnerUserId?: string;
  responderPartnerUserId?: string;
}

export interface ScoreMessagePayload {
  status: 'pending' | 'confirmed';
  sets: Array<{ you: number; opp: number }>;
  youWon: boolean;
}

export interface SystemMessagePayload {
  key: string;
  params?: Record<string, unknown>;
}

/** GET /conversations/:id/messages — kind directly names which of the
 * optional payload fields is populated (see chat/mappers.ts's toWireMessage). */
export interface WireMessage {
  id: string;
  conversationId: string;
  kind: string;
  createdAt: number;
  friendlyMatch?: FriendlyMatchPayload;
  score?: ScoreMessagePayload;
  system?: SystemMessagePayload;
}

export interface MessagePage {
  items: WireMessage[];
  nextBefore: string | null;
}

// ---- Notifications ----

/** GET /me/notifications — raw NotificationEvent rows (i18n doc §8:
 * template-key + params, rendered client-side per locale, never a baked
 * string from the backend). */
export interface NotificationEvent {
  id: string;
  userId: string;
  templateKey: string;
  params: Record<string, unknown>;
  channels: string[];
  readAt: string | null;
  createdAt: string;
}

// ---- Venues ----

export interface Venue {
  id: string;
  name: string;
  city: string | null;
  courts: number | null;
  communityId: string | null;
  createdByUserId: string;
}

// ---- Partner Finder (v1 §9) ----

export type PartnerRequestPurpose = 'match' | 'practiceRally' | 'friendlyGame' | 'training';
export type PartnerRequestStatus = 'open' | 'filled' | 'cancelled' | 'expired';
export type PartnerRequestFormat = 'singles' | 'doubles' | 'mixedDoubles';

export interface PartnerRequestParticipant {
  id: string;
  name: string;
  username: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
}

/** PartnerRequestsService.toDto — creator/applicants/accepted already
 * resolved to real display data, not raw id arrays. */
export interface PartnerRequest {
  id: string;
  sportId: string;
  purpose: PartnerRequestPurpose;
  levelMin: number;
  levelMax: number;
  scheduledAt: string;
  venueId: string | null;
  city: string | null;
  format: PartnerRequestFormat;
  playersNeeded: number;
  status: PartnerRequestStatus;
  createdAt: string;
  creator: PartnerRequestParticipant;
  applicants: PartnerRequestParticipant[];
  accepted: PartnerRequestParticipant[];
}

export interface CreatePartnerRequestInput {
  sportId: string;
  purpose?: PartnerRequestPurpose;
  levelMin: number;
  levelMax: number;
  scheduledAt: string;
  venueId?: string;
  city?: string;
  format: PartnerRequestFormat;
  playersNeeded: number;
}
