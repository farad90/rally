/**
 * Hand-typed interfaces for the Stage 7 backend's HTTP surface (api/src/**).
 * No OpenAPI/Swagger exists on the backend (confirmed absent) so these are
 * maintained by hand against the actual controllers/DTOs/Prisma schema —
 * keep in sync when api/ changes shape. Two date encodings coexist on the
 * wire: mapped responses (SessionUser, WireConversation, WireMessage) use
 * epoch-ms numbers; raw Prisma-row responses (Competition, Membership,
 * Relationship, Follow, Challenge, Result, NotificationEvent, ...) use ISO
 * 8601 strings, since Nest just JSON.stringifies whatever the service
 * returns.
 */

/* ------------------------------------------------------------------ */
/* Auth / Users                                                        */
/* ------------------------------------------------------------------ */
export type AuthMethodType = 'email' | 'mobile' | 'telegram';
export type Visibility = 'public' | 'private';
export type ChallengePolicy = 'anyone' | 'connections';
export type CalendarSystem = 'gregorian' | 'jalali' | 'hijri';
export type AccountStatus = 'active' | 'deactivated' | 'pending_deletion' | 'deleted';
export type NotificationCategory = 'challenges' | 'messages' | 'competitions' | 'community';
export type SportId = 'tennis' | 'padel' | 'pickleball';

export interface WireAuthMethod {
  type: AuthMethodType;
  identifier: string;
  verifiedAt: number; // epoch ms
}

export interface SessionUserDto {
  id: string;
  name: string;
  username: string;
  initials: string;
  tone: string;
  locale: string;
  calendarSystem: CalendarSystem;
  avatarUrl: string | null;
  avatarSource: 'telegram' | 'upload' | 'initials';
  coverPhotoUrl: string | null;
  instagramHandle: string | null;
  whatsappNumber: string | null;
  telegramUsername: string | null;
  accountStatus: AccountStatus;
  deactivatedAt: string | null;
  deletionRequestedAt: string | null;
  deletionScheduledAt: string | null;
  authMethods: WireAuthMethod[];
  onboarded: boolean;
  profileVisibility: Visibility;
  coachVisibility: Visibility;
  challengePolicy: ChallengePolicy;
  notifications: Record<NotificationCategory, boolean>;
  sports: Array<{ sport: SportId; level: number }>;
  city: string;
  bio: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResult {
  user: SessionUserDto;
  tokens: TokenPair;
}

/** `devCode` is only populated outside production (api/src/auth/otp.service.ts)
 *  — there's no real SMS/email delivery yet, so this is how a dev/tester
 *  gets the code without querying Postgres or reading server logs by hand. */
export interface OtpRequestResult {
  devCode?: string;
}

/* ------------------------------------------------------------------ */
/* Chat                                                                 */
/* ------------------------------------------------------------------ */
export type WireConversationType = 'dm' | 'group' | 'competition' | 'club' | 'event' | 'marketplace-thread';

export interface WireConversation {
  id: string;
  type: WireConversationType;
  createdAt: number;
  contextRef?: { type: string; id: string | null; name: string | null };
  opponentId?: string | null;
  memberIds?: string[];
}

export type WireMessageKind = 'text' | 'schedule_proposal' | 'score_submission' | 'system' | 'training_request' | 'friendly_match_proposal';

// Player Connection & Game Discovery v1 §8.1.
export interface WireFriendlyMatch {
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  format: 'singles' | 'doubles';
  proposedByUserId: string;
  respondBy: string; // ISO
  respondedAt?: string; // ISO
}

export interface WireSchedule {
  status: 'pending' | 'accepted';
  dayOffset?: number;
  hour?: number;
  venueId?: string;
  court?: string;
}

export interface WireSetScore { you: number; opp: number; }

export interface WireScore {
  status: 'pending' | 'confirmed';
  sets: WireSetScore[];
  youWon: boolean;
}

export interface WireSystem { key: string; params?: Record<string, unknown>; }

export interface WireMessage {
  id: string;
  conversationId: string;
  kind: WireMessageKind;
  createdAt: number;
  schedule?: WireSchedule;
  score?: WireScore;
  system?: WireSystem;
  training?: { relationshipId: string; status: 'pending' | 'accepted' | 'declined' };
  friendlyMatch?: WireFriendlyMatch;
}

// GET /conversations/:id/messages — Roadmap V2 A9, cursor-paginated the
// same way GET /activities already is (ActivityFeedPage). `nextBefore` is
// an ISO string (matches ActivityFeedPage's convention), not epoch-ms like
// WireMessage.createdAt — it's a raw query-param cursor, not a display value.
export interface WireMessagePage {
  items: WireMessage[];
  nextBefore: string | null;
}

/* ------------------------------------------------------------------ */
/* Competition Engine                                                   */
/* ------------------------------------------------------------------ */
export type EntryType = 'player' | 'pair' | 'team';
export type FormatType = 'ladder' | 'bracket' | 'pool' | 'swiss' | 'team' | 'league' | 'box' | 'custom';
export type StageType = 'bracket' | 'pool' | 'ladder' | 'swiss';
// Matches the real Prisma `FixtureStatus` enum exactly (was previously out
// of sync with fictitious 'reported'/'confirmed'/'disputed' values that
// don't exist on the backend — confirmation state actually lives on
// `Result.confirmedByUserId`, not a separate Fixture status).
export type FixtureStatus = 'pending' | 'scheduled' | 'played' | 'walkover' | 'voided';

// Stage 8.9 registration state machine — `pending` (awaiting organizer
// approval), `waitlisted` (capacity full, queued), `withdrawn` (left,
// kept for historical Fixture/Result references) join `active`.
export type EntryStatus = 'active' | 'pending' | 'waitlisted' | 'withdrawn';

export interface Entry {
  id: string;
  stageId: string;
  type: EntryType;
  memberUserIds: string[];
  seed: number | null;
  name: string | null;
  rating: number | null;
  status: EntryStatus;
  createdAt: string;
}

export interface Result {
  id: string;
  fixtureId: string;
  scoreJson: { sets: Array<{ a: number; b: number }> };
  winnerEntryId: string | null;
  reportedByUserId: string | null;
  confirmedByUserId: string | null;
  disputedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Fixture {
  id: string;
  stageId: string;
  parentFixtureId: string | null;
  entryAId: string | null;
  entryBId: string | null;
  scheduledAt: string | null;
  venueId: string | null;
  court: string | null;
  round: number | null;
  status: FixtureStatus;
  result: Result | null;
  createdAt: string;
  updatedAt: string;
}

/** Matches the real Prisma model exactly — `record` is a free-form Json
 *  blob (`{wins, losses}` per seeding.service.ts/standings.service.ts),
 *  not top-level fields. No rank-history/movement or recent-form tracking
 *  exists anywhere on the backend — StandingEntry only ever holds a
 *  current snapshot. */
export interface StandingEntry {
  id: string;
  stageId: string;
  entryId: string;
  rank: number;
  points: number;
  record: { wins?: number; losses?: number };
  lastUpdated: string;
}

export interface Stage {
  id: string;
  competitionId: string;
  type: StageType;
  config: Record<string, unknown>;
  order: number;
  entries: Entry[];
  fixtures: Fixture[];
  standingEntries: StandingEntry[];
}

export interface RegistrationConfig {
  mode: 'open' | 'invite' | 'approval';
  capacity?: number;
  waitlist: boolean;
  invitedUserIds?: string[];
}

export interface Competition {
  id: string;
  communityId: string | null;
  sportId: SportId;
  name: string;
  formatType: FormatType;
  createdByUserId: string;
  registrationConfig?: RegistrationConfig;
  scoringFormatConfig?: ScoringFormatConfig;
  createdAt: string;
  updatedAt: string;
  stages: Stage[];
  initialStageId?: string;
}

/* ---- Charter (v2.3 §3) — mirrors api/src/competitions/format-rules/*.ts
 *  field-for-field. Only ladder/bracket/pool: swiss/team have no
 *  formatRulesConfig shape yet (api's resolve.ts), so no Competition can
 *  exist with any other formatType. */
export type Gender = 'men' | 'women' | 'mixed';
export type EntryTypeConfig = 'singles' | 'doubles';

export interface LadderRules {
  gender: Gender;
  entryType: EntryTypeConfig;
  capacity: number;
  initialSeeding: 'randomDraw' | 'registrationOrder' | 'organizerManualSeed' | 'ratingBased';
  lateJoinPolicy: 'appendToBottom' | 'insertByRating';
  registrationCutoff?: string;
  challengeResponseWindowHours: number;
  challengeReachUp: number;
  challengeReachDown: number;
  leaveDaysPerCycle: number;
  leavePlayersCountTowardReach: boolean;
  maxRematchesPerPairPerCycle: number;
  allowConsecutiveRematches: boolean;
  maxConcurrentChallengesPerPlayer: number;
  winnerCooldownHours: number;
  loserCooldownHours: number;
  resultUpdateMode: 'swap' | 'cascade';
  matchDeadlineDaysAfterAccept: number;
  resultReportingWindowHours: number;
  noShowPolicy: 'forfeitToChallenger' | 'voidChallenge' | 'organizerReview';
  declinePenalty: 'none' | 'cooldownPenalty' | 'rankingBlock';
  maxDeclinesBeforePenalty: number;
  endOfCycleFormat: 'pureLadder' | 'topNKnockout';
  topNKnockoutSize?: number;
}

export type BracketVariant = 'single' | 'double' | 'compass' | 'consolation' | 'feedIn';
export type CompassDirection = 'East' | 'West' | 'North' | 'South';

export interface BracketRules {
  variant: BracketVariant;
  drawSize?: number;
  byePolicy: 'topSeedsFirst' | 'random';
  seedingMethod: 'randomDraw' | 'ratingBased' | 'organizerManualSeed' | 'protectedSeeding';
  numberOfProtectedSeeds: number;
  consolationMatch: boolean;
  matchDeadlinePerRoundDays: number;
  walkoverPolicy: 'opponentAdvances' | 'organizerReview';
  resultReportingWindowHours: number;
  bracketResetOnFinal?: boolean;
  compassDirections?: CompassDirection[];
  consolationEntryRounds?: number[];
  feedInRounds?: number[];
}

export type PoolVariant = 'roundRobin' | 'groupKnockout' | 'swiss';
export type Tiebreaker = 'headToHead' | 'setRatio' | 'gameRatio' | 'random' | 'buchholz';
export type CrossGroupSeeding = 'avoidSameGroupEarly' | 'straightSeeded';

export interface PoolRules {
  variant: PoolVariant;
  legs: 'single' | 'double';
  pointsPerWin: number;
  pointsPerLoss: number;
  tiebreakerOrder: Tiebreaker[];
  walkoverPolicy: 'opponentAdvances' | 'organizerReview';
  resultReportingWindowHours: number;
  numberOfGroups?: number;
  advancingPerGroup?: number;
  crossGroupSeeding?: CrossGroupSeeding;
  numberOfRounds?: number;
  byeHandling?: 'lowestUnpairedRanked' | 'random';
}

export type FormatRulesConfig = LadderRules | BracketRules | PoolRules;

export type ScoringFormatConfig =
  | { sport: 'tennis'; preset: 'standardBestOf3' | 'bestOf3MatchTiebreak' | 'proSet'; noAd: boolean }
  | { sport: 'padel'; goldenPoint: boolean }
  | { sport: 'pickleball'; pointsToWin: 11 | 15 | 21; winBy2: boolean; gamesToWin: 1 | 2 | 3 };

export interface CharterData {
  competitionId: string;
  competitionName: string;
  communityName: string | null;
  sportId: SportId;
  formatType: 'ladder' | 'bracket' | 'pool';
  createdAt: string;
  scoringFormatConfig: ScoringFormatConfig;
  formatRulesConfig: FormatRulesConfig;
}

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

/* Additions for Stage 7.5 — see WIRING-PROGRESS.md 4a */
export type MyCompetitionRole = 'organizer' | 'player' | 'both';

export interface MyCompetitionSummary {
  id: string;
  name: string;
  sportId: SportId;
  formatType: FormatType;
  communityId: string | null;
  role: MyCompetitionRole;
  stages: Array<{ id: string; type: StageType; order: number }>;
}

export interface MyChallengeSummary {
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
  opponentName: string | null;
}

/* ------------------------------------------------------------------ */
/* Communities                                                          */
/* ------------------------------------------------------------------ */
export type CommunityVisibility = 'public' | 'private';
export type JoinPolicy = 'open' | 'request_approval' | 'invite_only';
export type MembershipStatus = 'requested' | 'active' | 'left' | 'removed';
// Rally UX/Product PRD §6 (Phase 2) — Founder (exactly one per Community,
// ultimate control) and Admin (granular, Founder-assigned permissions)
// replace the old flat 'manager'. Neither is a global User role — both
// are scoped to one Membership row.
export type MembershipRole = 'member' | 'admin' | 'founder';
// The PRD's exact 7-item granular permission list a Founder can grant an
// Admin. A Founder's own authority is implicit — never represented as a
// stored "all 7" on their own Membership row.
export type CommunityPermission =
  | 'manage_members'
  | 'manage_competitions'
  | 'manage_events'
  | 'manage_polls'
  | 'manage_announcements'
  | 'manage_news'
  | 'moderate_content';

export interface Community {
  id: string;
  name: string;
  sports: SportId[];
  visibility: CommunityVisibility;
  joinPolicy: JoinPolicy;
  telegramGroupId: string | null;
  telegramGroupLanguage: string | null;
  createdAt: string;
}

// GET /me/communities-managed's own extended shape — what the caller can
// actually do in each community they Found/Admin, not just that they
// manage *something* (closes the + menu's old blanket-gate coarseness).
export interface ManagedCommunity extends Community {
  myRole: 'founder' | 'admin';
  myPermissions: CommunityPermission[];
}

export interface Membership {
  id: string;
  communityId: string;
  userId: string;
  status: MembershipStatus;
  role: MembershipRole;
  // Only meaningful when role = 'admin' — a Founder's authority is
  // implicit and never stored here.
  adminPermissions: CommunityPermission[];
  joinedVia: 'request' | 'telegram_bridge' | null;
  requestedAt: string;
  updatedAt: string;
  user?: { id: string; name: string; username: string; initials: string; tone: string; avatarUrl: string | null };
}

/* ------------------------------------------------------------------ */
/* Social — Relationship / Follow / Profile                            */
/* ------------------------------------------------------------------ */
export type RelationshipType = 'coaching' | 'connection';
export type RelationshipStatus = 'requested' | 'active' | 'ended' | 'declined' | 'removed';

export interface Relationship {
  id: string;
  type: RelationshipType;
  partyAId: string;
  partyBId: string;
  status: RelationshipStatus;
  requestedById: string;
  visibilityA: Visibility;
  visibilityB: Visibility;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
}

export type FolloweeType = 'user' | 'community';
export type FollowStatus = 'pending' | 'active';

export interface Follow {
  id: string;
  followerId: string;
  followeeType: FolloweeType;
  followeeUserId: string | null;
  followeeCommunityId: string | null;
  status: FollowStatus;
  createdAt: string;
  follower?: { id: string; name: string; username: string; initials: string; tone: string; avatarUrl: string | null };
  // Rally UX/Product PRD Phase 4 — populated by FollowsService.listFollowing
  // (the target-viewing branch); the caller-only default branch of
  // listFollowing also now includes this, but every pre-existing consumer
  // (Follow-button state, TourProvider's migration check) only ever reads
  // `followeeUserId`/`migratedFromRelationshipId`, unaffected.
  followeeUser?: { id: string; name: string; username: string; initials: string; tone: string; avatarUrl: string | null };
  // Phase 5 (Follow-Only Social Graph) — set only on the two Follow rows
  // that migration backfilled from a formerly-active Connection
  // Relationship; null for every organic Follow. Also the real signal
  // the `follow_system` tour auto-triggers on — see TourProvider.tsx.
  migratedFromRelationshipId: string | null;
}

// Single-tier as of Phase 5 (Follow-Only Social Graph) — 'connection'
// removed, an active/approved 'follow' now unlocks the same full payload
// 'connection' used to. See CLAUDE.md's Phase 5 section.
export type ProfileTier = 'none' | 'follow' | 'public';

export interface ProfileBasics {
  id: string;
  name: string;
  username: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
  avatarSource: 'telegram' | 'upload' | 'initials';
  sports: Array<{ sport: SportId; level: number }>;
  communities: Array<{ id: string; name: string }>;
}

export interface VisibleProfile extends ProfileBasics {
  tier: ProfileTier;
  recentActivity?: unknown[];
  bio?: string;
  city?: string;
  achievements?: unknown[];
}

// Rally UX/Product PRD Phase 4 — GET /users/:id/matches. `items` reuse the
// exact same ActivityCardData shape the feed/Match page already render
// (winner/loser/sets/matchRefType/matchRef) — no separate row DTO.
export interface MatchHistoryPage {
  items: ActivityCardData[];
  nextBefore: string | null;
}

// GET /users/:id/active-competitions. `rank` is only ever set for a
// `stageType: 'ladder'` entry — every other stage type gets a translated
// stage-type label client-side instead (a documented simplification, see
// MeAggregatesService.getActiveCompetitions's own doc comment).
export interface ActiveCompetitionEntry {
  entryId: string;
  competitionId: string;
  competitionName: string;
  sportId: string;
  stageType: 'ladder' | 'bracket' | 'pool' | 'swiss';
  rank: number | null;
}

// GET /users/:id/communities. ANY active role, unlike ManagedCommunity
// (community.ts, Founder/Admin only).
export interface ProfileCommunityEntry {
  communityId: string;
  name: string;
  role: MembershipRole;
}

/* ------------------------------------------------------------------ */
/* Notifications                                                        */
/* ------------------------------------------------------------------ */
export type NotificationChannel = 'in_app' | 'push' | 'telegram';

export interface NotificationEvent {
  id: string;
  userId: string;
  templateKey: string;
  params: Record<string, unknown>;
  channels: NotificationChannel[];
  createdAt: string;
  readAt: string | null;
}

/* ------------------------------------------------------------------ */
/* Venues (Stage 8 deliverable 1)                                      */
/* ------------------------------------------------------------------ */
export interface VenueAvailability {
  venueId: string;
  date: string; // YYYY-MM-DD
  busy: Array<{ court: string | null; hour: number }>;
}

/* ------------------------------------------------------------------ */
/* User search (Stage 8 deliverable 1, wired in deliverable 6)          */
/* ------------------------------------------------------------------ */
export interface UserSearchResult {
  id: string;
  name: string;
  username: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
  avatarSource: 'telegram' | 'upload' | 'initials';
  // B8 (Roadmap V2) additions — real Explore "Players" search/shelf.
  city: string;
  sports: Array<{ sport: string; level: number }>;
}

/* ------------------------------------------------------------------ */
/* Coach profile (B8, Roadmap V2) — api/src/coach/coach.service.ts      */
/* ------------------------------------------------------------------ */
export interface MyCoachProfile {
  active: boolean;
  sportsCoached: Array<{ sport: string; level: number }>;
  experienceYears: number;
  languages: string[];
  venues: string[];
  certificationOnFile: boolean;
}

export interface CoachDirectoryEntry {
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
}

/* ------------------------------------------------------------------ */
/* Activity card render data (Stage 8 Phase B deliverable 1)            */
/* GET /activities/:id/card — api/src/activity/activity.service.ts's    */
/* ActivityCardData, field-for-field.                                   */
/* ------------------------------------------------------------------ */
export interface ActivityCardParticipant {
  name: string;
  // Only set when this participant resolves to a single real User (a pair/
  // team Entry has no one username to show) — mirrors `userId?` below.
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
  competitionName: string | null;
  communityName: string | null;
  sportId: string | null;
  winner?: ActivityCardParticipant;
  loser?: ActivityCardParticipant;
  sets?: Array<{ a: number; b: number }>;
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
  // Phase 4 (Comment/Like rules) — public engagement counts. likedByMe is
  // only ever true from GET /activities (authenticated) — the headless
  // card-render route (GET /activities/:id/card) has no session, so it's
  // always false there.
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
  // Player Connection & Game Discovery v1 §11 — present only on matchResult
  // cards, lets the "Rate" action submit POST /reviews without re-deriving
  // which polymorphic id/type this specific card needs.
  matchRefType?: 'fixture' | 'activity';
  matchRef?: string;
}

// GET /activities — Stage 8.6 item 3, the Home feed's real data source.
export interface ActivityFeedPage {
  items: ActivityCardData[];
  nextBefore: string | null;
}

/* ------------------------------------------------------------------ */
/* Comment/Like (Phase 4 — Settings & Feature Additions; extended by the  */
/* Instagram-style comments rebuild).                                    */
/* GET/POST/PATCH/DELETE /activities/:id/comments, /comments/:id,       */
/* GET /comments/:id/replies, GET/POST/DELETE /comments/:id/likes,      */
/* POST /comments/:id/report, GET/POST/DELETE /activities/:id/likes.    */
/* api/src/engagement/comments.service.ts's CommentDto, field-for-field.*/
/* ------------------------------------------------------------------ */
export interface MentionRef {
  userId: string;
  name: string;
  username: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
}

export interface CommentDto {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorInitials: string;
  authorTone: string;
  authorAvatarUrl: string | null;
  content: string | null; // null when deleted — render the "[deleted]" placeholder
  deleted: boolean;
  createdAt: string;
  editedAt: string | null;
  // Server-computed authorization — the frontend renders these, it never
  // re-derives "am I the author / card owner / community admin" itself.
  canEdit: boolean;
  canDelete: boolean;
  // Player Connection & Game Discovery v1 §14.6 — null on a top-level
  // comment, otherwise the top-level comment this is a reply to (never
  // another reply — CommentsService.resolveParentCommentId redirects a
  // reply-to-a-reply server-side, so depth is always 0 or 1).
  parentCommentId: string | null;
  // Instagram-style comments rebuild.
  likesCount: number;
  likedByMe: boolean;
  repliesCount: number; // only meaningful on a top-level comment
  mentions: MentionRef[]; // resolved CURRENT display data, see mentions.ts
}

export interface CommentsPage {
  items: CommentDto[];
  nextBefore: string | null;
}

export interface LikeSummary {
  count: number;
  likedByMe: boolean;
}

// Player Connection & Game Discovery v1 §14.4 — the likes-list modal.
// api/src/engagement/likes.service.ts's LikerDto/LikersPage, field-for-field.
export interface LikerDto {
  likeId: string;
  userId: string;
  name: string;
  username: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
  likedAt: string;
}

export interface LikersPage {
  items: LikerDto[];
  nextBefore: string | null;
}

/* ------------------------------------------------------------------ */
/* Trust & Reviews (Player Connection & Game Discovery v1 §11).         */
/* POST /reviews, GET /users/:userId/reviews/aggregate.                 */
/* api/src/reviews/reviews.service.ts's ReviewDto/ReviewAggregateDto,   */
/* field-for-field.                                                     */
/* ------------------------------------------------------------------ */
export interface ReviewDto {
  id: string;
  reviewerUserId: string;
  reviewedUserId: string;
  matchRef: string;
  matchRefType: 'fixture' | 'activity';
  sportsmanship: number;
  communication: number;
  punctuality: number;
  overall: number;
  wouldPlayAgain: boolean;
  createdAt: string;
}

export interface ReviewAggregateDto {
  reviewCount: number;
  averageSportsmanship: number | null;
  averageCommunication: number | null;
  averagePunctuality: number | null;
  averageOverall: number | null;
  wouldPlayAgainPercent: number | null;
}

/* ------------------------------------------------------------------ */
/* Player Traits (Rally UX/Product PRD Phase 4) — a genuinely separate   */
/* reputation system, ships ALONGSIDE Review above, not a replacement.   */
/* POST /player-traits, GET /users/:userId/player-traits/aggregate.      */
/* Mirrors api/src/player-traits/player-traits.service.ts field-for-     */
/* field, including MIN_SUBMISSIONS_FOR_DISPLAY's own threshold-hiding   */
/* behavior (traits below the threshold are simply absent from the       */
/* array, never a zero-count entry).                                     */
/* ------------------------------------------------------------------ */
export type PlayerTraitTag =
  | 'competitive' | 'fair_play' | 'respectful' | 'positive'
  | 'strategic' | 'consistent' | 'fun_to_play_with' | 'good_partner'
  | 'communicative' | 'supportive' | 'reliable' | 'challenging';

export interface PlayerTraitAggregateDto {
  totalSubmissions: number;
  traits: Array<{ tag: PlayerTraitTag; count: number }>;
}

/* ------------------------------------------------------------------ */
/* Onboarding Tour + Help Menu (Phase 3) — GET/POST /tours/*.           */
/* Mirrors api/src/tours/tours.service.ts's TourProgressDto field-for-  */
/* field. `completedAt` is a raw Prisma Date field Nest JSON-serializes */
/* as-is (ISO 8601 string) — same "unmapped response" convention as     */
/* Competition/Membership/etc, not the epoch-ms convention SessionUser  */
/* uses. */
/* ------------------------------------------------------------------ */
export interface WireTourProgress {
  tourKey: string;
  completedAt: string;
  skipped: boolean;
}

/* ------------------------------------------------------------------ */
/* Feature flags (Roadmap V2 C4) — GET /feature-flags. Resolved per the */
/* caller server-side (rollout-percentage hashing, if any); the mobile   */
/* app only ever sees the final key -> boolean map, never a percentage.  */
/* ------------------------------------------------------------------ */
export type FeatureFlags = Record<string, boolean>;

/* ------------------------------------------------------------------ */
/* Career stats (Roadmap V2 follow-up) — GET /me/stats. Replaces the     */
/* previously-hardcoded STATS/ACHIEVEMENTS constants in profile.tsx.     */
/* ------------------------------------------------------------------ */
export interface MyStatsAchievements {
  streak: boolean;
  champion: boolean;
  century: boolean;
  earlyBird: boolean;
  social: boolean;
  fairplay: boolean;
}

export interface MyStats {
  matches: number;
  wins: number;
  losses: number;
  rank: number | null;
  achievements: MyStatsAchievements;
}

/* ------------------------------------------------------------------ */
/* Venue directory (Roadmap V2 follow-up) — GET/POST /venues.           */
/* Replaces the previously-hardcoded 3-item VENUES mock (src/store/     */
/* chat.ts) — the app now has a real, crowdsourced court directory.     */
/* ------------------------------------------------------------------ */
export interface Venue {
  id: string;
  name: string; // UGC — never localized
  city: string | null;
  courts: string[];
  communityId: string | null;
  createdByUserId: string;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Competition discovery (Roadmap V2 follow-up) — GET /competitions.    */
/* Replaces Explore's previously-hardcoded COMPETITIONS mock and the    */
/* Competitions tab's never-built Discover strip.                       */
/* ------------------------------------------------------------------ */
export interface DiscoverCompetition {
  id: string;
  name: string; // UGC — never localized
  sportId: string;
  formatType: string;
  communityId: string | null;
  community: { name: string } | null;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Event discovery (Roadmap V2 follow-up) — GET /events. Replaces        */
/* Explore's previously-hardcoded EVENTS mock.                          */
/* ------------------------------------------------------------------ */
export interface DiscoverEvent {
  id: string;
  title: string; // UGC — never localized
  sportId: string | null;
  startAt: string;
  venueId: string | null;
  court: string | null;
  capacity: number | null;
  communityId: string;
  communityName: string;
}

// Rally UX/Product PRD §8 (Phase 3) — GET /events/:id, the dedicated
// Event page's own data. api/src/posts/events.service.ts's getById,
// field-for-field.
export interface EventDetail extends DiscoverEvent {
  description: string | null;
  activityId: string | null;
  goingCount: number;
  myRsvp: 'going' | 'notGoing' | null;
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
}

/* ------------------------------------------------------------------ */
/* Partner Finder (Roadmap V2 follow-up) — GET/POST /partner-requests.  */
/* Replaces src/store/chat.ts's fully local/simulated implementation.   */
/* ------------------------------------------------------------------ */
export interface PartnerRequestParticipant {
  id: string;
  name: string; // UGC — never localized
  username: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
}

// Player Connection & Game Discovery v1 §9 — purpose (new axis, orthogonal
// to format/skill/location), city (the "no venue yet" fallback alongside
// venueId), format's mixedDoubles addition, and the new `expired` status
// (§9.4's auto-expiry sweep, distinct from creator-driven `cancelled`).
export type PartnerRequestPurpose = 'match' | 'practiceRally' | 'friendlyGame' | 'training';

export interface WirePartnerRequest {
  id: string;
  sportId: string;
  purpose: PartnerRequestPurpose;
  levelMin: number;
  levelMax: number;
  scheduledAt: string;
  venueId: string | null;
  city: string | null;
  format: 'singles' | 'doubles' | 'mixedDoubles';
  playersNeeded: number;
  status: 'open' | 'filled' | 'cancelled' | 'expired';
  createdAt: string;
  creator: PartnerRequestParticipant;
  applicants: PartnerRequestParticipant[];
  accepted: PartnerRequestParticipant[];
}
