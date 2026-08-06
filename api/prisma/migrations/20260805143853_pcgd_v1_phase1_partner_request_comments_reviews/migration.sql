-- CreateEnum
CREATE TYPE "PartnerRequestPurpose" AS ENUM ('match', 'practiceRally', 'friendlyGame', 'training');

-- CreateEnum
CREATE TYPE "ReviewMatchRefType" AS ENUM ('fixture', 'activity');

-- AlterEnum
ALTER TYPE "MessageKind" ADD VALUE 'friendly_match_proposal';

-- AlterEnum
ALTER TYPE "PartnerRequestStatus" ADD VALUE 'expired';

-- AlterTable
ALTER TABLE "comments" ADD COLUMN     "parent_comment_id" TEXT;

-- AlterTable
ALTER TABLE "partner_requests" ADD COLUMN     "city" TEXT,
ADD COLUMN     "purpose" "PartnerRequestPurpose" NOT NULL DEFAULT 'match';

-- CreateTable
CREATE TABLE "reviews" (
    "id" TEXT NOT NULL,
    "reviewer_user_id" TEXT NOT NULL,
    "reviewed_user_id" TEXT NOT NULL,
    "match_ref" TEXT NOT NULL,
    "match_ref_type" "ReviewMatchRefType" NOT NULL,
    "sportsmanship" INTEGER NOT NULL,
    "communication" INTEGER NOT NULL,
    "punctuality" INTEGER NOT NULL,
    "overall" INTEGER NOT NULL,
    "would_play_again" BOOLEAN NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reviews_reviewed_user_id_idx" ON "reviews"("reviewed_user_id");

-- CreateIndex
CREATE INDEX "reviews_reviewer_user_id_idx" ON "reviews"("reviewer_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_reviewer_user_id_reviewed_user_id_match_ref_key" ON "reviews"("reviewer_user_id", "reviewed_user_id", "match_ref");

-- CreateIndex
CREATE INDEX "comments_parent_comment_id_idx" ON "comments"("parent_comment_id");

-- CreateIndex
CREATE INDEX "partner_requests_status_scheduledAt_idx" ON "partner_requests"("status", "scheduledAt");

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_parent_comment_id_fkey" FOREIGN KEY ("parent_comment_id") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_reviewer_user_id_fkey" FOREIGN KEY ("reviewer_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_reviewed_user_id_fkey" FOREIGN KEY ("reviewed_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
