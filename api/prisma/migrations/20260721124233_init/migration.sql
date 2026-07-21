-- CreateEnum
CREATE TYPE "AuthMethodType" AS ENUM ('email', 'mobile', 'telegram');

-- CreateEnum
CREATE TYPE "AvatarSource" AS ENUM ('telegram', 'upload', 'initials');

-- CreateEnum
CREATE TYPE "CalendarSystem" AS ENUM ('gregorian', 'jalali');

-- CreateEnum
CREATE TYPE "RoleType" AS ENUM ('player', 'coach', 'organizer', 'club_manager', 'vendor');

-- CreateEnum
CREATE TYPE "Visibility" AS ENUM ('public', 'private');

-- CreateEnum
CREATE TYPE "ChallengePolicy" AS ENUM ('anyone', 'connections');

-- CreateEnum
CREATE TYPE "RelationshipType" AS ENUM ('coaching', 'connection');

-- CreateEnum
CREATE TYPE "RelationshipStatus" AS ENUM ('requested', 'active', 'ended', 'declined', 'removed');

-- CreateEnum
CREATE TYPE "FolloweeType" AS ENUM ('user', 'community');

-- CreateEnum
CREATE TYPE "FollowStatus" AS ENUM ('pending', 'active');

-- CreateEnum
CREATE TYPE "CommunityVisibility" AS ENUM ('public', 'private');

-- CreateEnum
CREATE TYPE "JoinPolicy" AS ENUM ('open', 'request_approval', 'invite_only');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('requested', 'active', 'left', 'removed');

-- CreateEnum
CREATE TYPE "MembershipRole" AS ENUM ('member', 'manager');

-- CreateEnum
CREATE TYPE "JoinedVia" AS ENUM ('request', 'telegram_bridge');

-- CreateEnum
CREATE TYPE "FormatType" AS ENUM ('ladder', 'bracket', 'pool', 'swiss', 'team');

-- CreateEnum
CREATE TYPE "StageType" AS ENUM ('bracket', 'pool', 'ladder', 'swiss');

-- CreateEnum
CREATE TYPE "EntryType" AS ENUM ('player', 'pair', 'team');

-- CreateEnum
CREATE TYPE "FixtureStatus" AS ENUM ('pending', 'scheduled', 'played', 'walkover', 'voided');

-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('matchResult', 'challengeIssued', 'challengeAccepted', 'rankingChanged', 'tournamentRegistration', 'eventReminder', 'announcement', 'poll', 'playerPromotion', 'achievement', 'membershipJoined', 'charterPublished');

-- CreateEnum
CREATE TYPE "ConversationType" AS ENUM ('dm', 'group', 'competition', 'club', 'event', 'marketplace');

-- CreateEnum
CREATE TYPE "MessageKind" AS ENUM ('text', 'structured');

-- CreateEnum
CREATE TYPE "StructuredType" AS ENUM ('schedule_proposal', 'score_report', 'training_request', 'system_line');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('in_app', 'push', 'telegram');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "avatarUrl" TEXT,
    "avatarSource" "AvatarSource" NOT NULL DEFAULT 'initials',
    "locale" TEXT NOT NULL DEFAULT 'en',
    "calendarSystem" "CalendarSystem" NOT NULL DEFAULT 'gregorian',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "onboarded" BOOLEAN NOT NULL DEFAULT false,
    "profileVisibility" "Visibility" NOT NULL DEFAULT 'public',
    "coachVisibility" "Visibility" NOT NULL DEFAULT 'private',
    "challengePolicy" "ChallengePolicy" NOT NULL DEFAULT 'anyone',
    "notifications" JSONB NOT NULL DEFAULT '{"challenges":true,"messages":true,"competitions":true,"community":true}',
    "sports" JSONB NOT NULL DEFAULT '[]',
    "city" TEXT NOT NULL DEFAULT '',
    "bio" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_methods" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "AuthMethodType" NOT NULL,
    "identifier" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_methods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "refreshTokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "RoleType" NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "player_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bio" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "achievements" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "player_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coach_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sportsCoached" JSONB NOT NULL DEFAULT '[]',
    "experienceYears" INTEGER NOT NULL DEFAULT 0,
    "languages" JSONB NOT NULL DEFAULT '[]',
    "venues" JSONB NOT NULL DEFAULT '[]',
    "certifications" JSONB NOT NULL DEFAULT '[]',
    "certificationOnFile" BOOLEAN NOT NULL DEFAULT false,
    "ratingReserved" DOUBLE PRECISION,
    "reviewCountReserved" INTEGER,
    "availabilityReserved" JSONB,
    "studentCountPublicReserved" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "coach_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sport_configs" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scoringSchemas" JSONB NOT NULL,
    "entryShapes" JSONB NOT NULL,
    "ratingScale" JSONB NOT NULL,
    "statCatalog" JSONB NOT NULL,

    CONSTRAINT "sport_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "relationships" (
    "id" TEXT NOT NULL,
    "type" "RelationshipType" NOT NULL,
    "partyAId" TEXT NOT NULL,
    "partyBId" TEXT NOT NULL,
    "status" "RelationshipStatus" NOT NULL,
    "requestedById" TEXT NOT NULL,
    "visibilityA" "Visibility" NOT NULL DEFAULT 'private',
    "visibilityB" "Visibility" NOT NULL DEFAULT 'private',
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "relationships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follows" (
    "id" TEXT NOT NULL,
    "followerId" TEXT NOT NULL,
    "followeeType" "FolloweeType" NOT NULL,
    "followeeUserId" TEXT,
    "followeeCommunityId" TEXT,
    "status" "FollowStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "communities" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sports" JSONB NOT NULL DEFAULT '[]',
    "visibility" "CommunityVisibility" NOT NULL DEFAULT 'public',
    "joinPolicy" "JoinPolicy" NOT NULL DEFAULT 'open',
    "telegramGroupId" TEXT,
    "telegramGroupLanguage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "communities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "MembershipStatus" NOT NULL,
    "role" "MembershipRole" NOT NULL DEFAULT 'member',
    "joinedVia" "JoinedVia",
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competitions" (
    "id" TEXT NOT NULL,
    "communityId" TEXT,
    "sportId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "formatType" "FormatType" NOT NULL,
    "divisionConfig" JSONB NOT NULL DEFAULT '{}',
    "registrationConfig" JSONB NOT NULL DEFAULT '{}',
    "schedulingConfig" JSONB NOT NULL DEFAULT '{}',
    "rankingConfig" JSONB NOT NULL DEFAULT '{}',
    "venuesConfig" JSONB NOT NULL DEFAULT '{}',
    "officialsConfig" JSONB NOT NULL DEFAULT '{}',
    "statisticsConfig" JSONB NOT NULL DEFAULT '{}',
    "scoringFormatConfig" JSONB NOT NULL DEFAULT '{}',
    "formatRulesConfig" JSONB NOT NULL DEFAULT '{}',
    "telegramIntegrationOverride" JSONB,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "competitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stages" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "type" "StageType" NOT NULL,
    "config" JSONB NOT NULL DEFAULT '{}',
    "order" INTEGER NOT NULL,

    CONSTRAINT "stages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "entries" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "type" "EntryType" NOT NULL,
    "memberUserIds" JSONB NOT NULL,
    "seed" INTEGER,
    "name" TEXT,
    "rating" DOUBLE PRECISION,

    CONSTRAINT "entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fixtures" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "parentFixtureId" TEXT,
    "entryAId" TEXT,
    "entryBId" TEXT,
    "scheduledAt" TIMESTAMP(3),
    "venueId" TEXT,
    "court" TEXT,
    "round" INTEGER,
    "status" "FixtureStatus" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fixtures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "results" (
    "id" TEXT NOT NULL,
    "fixtureId" TEXT NOT NULL,
    "scoreJson" JSONB NOT NULL,
    "winnerEntryId" TEXT,
    "reportedByUserId" TEXT,
    "confirmedByUserId" TEXT,
    "disputedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "progression_rules" (
    "id" TEXT NOT NULL,
    "fromStageId" TEXT NOT NULL,
    "fromCondition" JSONB NOT NULL,
    "toStageId" TEXT,
    "toAction" TEXT NOT NULL,

    CONSTRAINT "progression_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "standings" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "points" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "record" JSONB NOT NULL DEFAULT '{}',
    "lastUpdated" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "standings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activities" (
    "id" TEXT NOT NULL,
    "type" "ActivityType" NOT NULL,
    "competitionId" TEXT,
    "communityId" TEXT,
    "payload" JSONB NOT NULL,
    "visibility" "Visibility" NOT NULL DEFAULT 'public',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_events" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "templateKey" TEXT NOT NULL,
    "params" JSONB NOT NULL DEFAULT '{}',
    "channels" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "notification_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" TEXT NOT NULL,
    "type" "ConversationType" NOT NULL,
    "contextRefType" TEXT,
    "contextRefId" TEXT,
    "contextRefName" TEXT,
    "communityId" TEXT,
    "competitionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_members" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT,
    "kind" "MessageKind" NOT NULL,
    "textBody" TEXT,
    "structuredType" "StructuredType",
    "structuredPayload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "auth_methods_userId_idx" ON "auth_methods"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "auth_methods_type_identifier_key" ON "auth_methods"("type", "identifier");

-- CreateIndex
CREATE INDEX "sessions_userId_idx" ON "sessions"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "roles_userId_type_key" ON "roles"("userId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "player_profiles_userId_key" ON "player_profiles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "coach_profiles_userId_key" ON "coach_profiles"("userId");

-- CreateIndex
CREATE INDEX "relationships_partyAId_idx" ON "relationships"("partyAId");

-- CreateIndex
CREATE INDEX "relationships_partyBId_idx" ON "relationships"("partyBId");

-- CreateIndex
CREATE INDEX "follows_followeeUserId_idx" ON "follows"("followeeUserId");

-- CreateIndex
CREATE INDEX "follows_followeeCommunityId_idx" ON "follows"("followeeCommunityId");

-- CreateIndex
CREATE UNIQUE INDEX "follows_followerId_followeeType_followeeUserId_followeeComm_key" ON "follows"("followerId", "followeeType", "followeeUserId", "followeeCommunityId");

-- CreateIndex
CREATE UNIQUE INDEX "memberships_communityId_userId_key" ON "memberships"("communityId", "userId");

-- CreateIndex
CREATE INDEX "competitions_communityId_idx" ON "competitions"("communityId");

-- CreateIndex
CREATE INDEX "competitions_sportId_idx" ON "competitions"("sportId");

-- CreateIndex
CREATE INDEX "stages_competitionId_idx" ON "stages"("competitionId");

-- CreateIndex
CREATE INDEX "entries_stageId_idx" ON "entries"("stageId");

-- CreateIndex
CREATE INDEX "fixtures_stageId_idx" ON "fixtures"("stageId");

-- CreateIndex
CREATE INDEX "fixtures_entryAId_idx" ON "fixtures"("entryAId");

-- CreateIndex
CREATE INDEX "fixtures_entryBId_idx" ON "fixtures"("entryBId");

-- CreateIndex
CREATE INDEX "fixtures_parentFixtureId_idx" ON "fixtures"("parentFixtureId");

-- CreateIndex
CREATE UNIQUE INDEX "results_fixtureId_key" ON "results"("fixtureId");

-- CreateIndex
CREATE INDEX "progression_rules_fromStageId_idx" ON "progression_rules"("fromStageId");

-- CreateIndex
CREATE INDEX "progression_rules_toStageId_idx" ON "progression_rules"("toStageId");

-- CreateIndex
CREATE UNIQUE INDEX "standings_entryId_key" ON "standings"("entryId");

-- CreateIndex
CREATE INDEX "standings_stageId_idx" ON "standings"("stageId");

-- CreateIndex
CREATE INDEX "activities_competitionId_idx" ON "activities"("competitionId");

-- CreateIndex
CREATE INDEX "activities_communityId_idx" ON "activities"("communityId");

-- CreateIndex
CREATE INDEX "notification_events_userId_idx" ON "notification_events"("userId");

-- CreateIndex
CREATE INDEX "conversations_communityId_idx" ON "conversations"("communityId");

-- CreateIndex
CREATE INDEX "conversations_competitionId_idx" ON "conversations"("competitionId");

-- CreateIndex
CREATE INDEX "conversation_members_userId_idx" ON "conversation_members"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "conversation_members_conversationId_userId_key" ON "conversation_members"("conversationId", "userId");

-- CreateIndex
CREATE INDEX "messages_conversationId_idx" ON "messages"("conversationId");

-- AddForeignKey
ALTER TABLE "auth_methods" ADD CONSTRAINT "auth_methods_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roles" ADD CONSTRAINT "roles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_profiles" ADD CONSTRAINT "player_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coach_profiles" ADD CONSTRAINT "coach_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relationships" ADD CONSTRAINT "relationships_partyAId_fkey" FOREIGN KEY ("partyAId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relationships" ADD CONSTRAINT "relationships_partyBId_fkey" FOREIGN KEY ("partyBId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relationships" ADD CONSTRAINT "relationships_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_followeeUserId_fkey" FOREIGN KEY ("followeeUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_followeeCommunityId_fkey" FOREIGN KEY ("followeeCommunityId") REFERENCES "communities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "communities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "communities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_sportId_fkey" FOREIGN KEY ("sportId") REFERENCES "sport_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stages" ADD CONSTRAINT "stages_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "competitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entries" ADD CONSTRAINT "entries_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "stages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "stages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_parentFixtureId_fkey" FOREIGN KEY ("parentFixtureId") REFERENCES "fixtures"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_entryAId_fkey" FOREIGN KEY ("entryAId") REFERENCES "entries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_entryBId_fkey" FOREIGN KEY ("entryBId") REFERENCES "entries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "results" ADD CONSTRAINT "results_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "fixtures"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "results" ADD CONSTRAINT "results_reportedByUserId_fkey" FOREIGN KEY ("reportedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "results" ADD CONSTRAINT "results_confirmedByUserId_fkey" FOREIGN KEY ("confirmedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "progression_rules" ADD CONSTRAINT "progression_rules_fromStageId_fkey" FOREIGN KEY ("fromStageId") REFERENCES "stages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "progression_rules" ADD CONSTRAINT "progression_rules_toStageId_fkey" FOREIGN KEY ("toStageId") REFERENCES "stages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "standings" ADD CONSTRAINT "standings_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "stages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "standings" ADD CONSTRAINT "standings_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "competitions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "communities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_events" ADD CONSTRAINT "notification_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "communities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "competitions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_members" ADD CONSTRAINT "conversation_members_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_members" ADD CONSTRAINT "conversation_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
