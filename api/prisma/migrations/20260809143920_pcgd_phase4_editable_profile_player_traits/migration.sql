-- CreateEnum
CREATE TYPE "PlayerTraitTag" AS ENUM ('competitive', 'fair_play', 'respectful', 'positive', 'strategic', 'consistent', 'fun_to_play_with', 'good_partner', 'communicative', 'supportive', 'reliable', 'challenging');

-- CreateTable
CREATE TABLE "player_trait_submissions" (
    "id" TEXT NOT NULL,
    "rater_user_id" TEXT NOT NULL,
    "rated_user_id" TEXT NOT NULL,
    "match_ref" TEXT NOT NULL,
    "match_ref_type" "ReviewMatchRefType" NOT NULL,
    "traits" "PlayerTraitTag"[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "player_trait_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "player_trait_submissions_rated_user_id_idx" ON "player_trait_submissions"("rated_user_id");

-- CreateIndex
CREATE INDEX "player_trait_submissions_rater_user_id_idx" ON "player_trait_submissions"("rater_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "player_trait_submissions_rater_user_id_rated_user_id_match__key" ON "player_trait_submissions"("rater_user_id", "rated_user_id", "match_ref");

-- AddForeignKey
ALTER TABLE "player_trait_submissions" ADD CONSTRAINT "player_trait_submissions_rater_user_id_fkey" FOREIGN KEY ("rater_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_trait_submissions" ADD CONSTRAINT "player_trait_submissions_rated_user_id_fkey" FOREIGN KEY ("rated_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
