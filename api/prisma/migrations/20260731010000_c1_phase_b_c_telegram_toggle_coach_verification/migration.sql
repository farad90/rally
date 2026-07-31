-- Roadmap V2 C1 (Admin Web Panel v1, Phase B + C)

-- Phase B: per-community Telegram fan-out toggle, decoupled from linking.
ALTER TABLE "communities" ADD COLUMN "telegramEnabled" BOOLEAN NOT NULL DEFAULT true;

-- Phase C: coach/organizer verification queue.
CREATE TYPE "CoachVerificationStatus" AS ENUM ('unverified', 'pending', 'verified', 'rejected');

ALTER TABLE "coach_profiles" ADD COLUMN "verificationStatus" "CoachVerificationStatus" NOT NULL DEFAULT 'unverified';
ALTER TABLE "coach_profiles" ADD COLUMN "verificationNotes" TEXT;
ALTER TABLE "coach_profiles" ADD COLUMN "verifiedByUserId" TEXT;
ALTER TABLE "coach_profiles" ADD COLUMN "verifiedAt" TIMESTAMP(3);
