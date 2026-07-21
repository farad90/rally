-- DropIndex
DROP INDEX "follows_followerId_followeeType_followeeUserId_followeeComm_key";

-- Partial unique indexes: Postgres treats NULL <> NULL, so a plain compound
-- unique across the two nullable polymorphic FK columns (followeeUserId,
-- followeeCommunityId) would never actually prevent duplicates (every row
-- has a NULL in one of them). These enforce it per followeeType instead.
CREATE UNIQUE INDEX "follows_follower_followee_user_unique"
  ON "follows" ("followerId", "followeeUserId")
  WHERE "followeeType" = 'user';

CREATE UNIQUE INDEX "follows_follower_followee_community_unique"
  ON "follows" ("followerId", "followeeCommunityId")
  WHERE "followeeType" = 'community';
