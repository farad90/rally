-- CreateEnum
CREATE TYPE "EntryStatus" AS ENUM ('active', 'pending', 'waitlisted', 'withdrawn');

-- AlterTable
-- updatedAt keeps a DEFAULT so this backfills existing rows; Prisma's
-- @updatedAt directive still explicitly sets it on every future write.
ALTER TABLE "entries"
  ADD COLUMN "status" "EntryStatus" NOT NULL DEFAULT 'active',
  ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
