-- CreateEnum
CREATE TYPE "ChallengeStatus" AS ENUM ('pending', 'accepted', 'declined', 'expired', 'cancelled');

-- CreateTable
CREATE TABLE "challenges" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "challengerEntryId" TEXT NOT NULL,
    "challengedEntryId" TEXT NOT NULL,
    "status" "ChallengeStatus" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondBy" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3),
    "fixtureId" TEXT,

    CONSTRAINT "challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ladder_leaves" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ladder_leaves_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "challenges_fixtureId_key" ON "challenges"("fixtureId");

-- CreateIndex
CREATE INDEX "challenges_stageId_idx" ON "challenges"("stageId");

-- CreateIndex
CREATE INDEX "challenges_challengerEntryId_idx" ON "challenges"("challengerEntryId");

-- CreateIndex
CREATE INDEX "challenges_challengedEntryId_idx" ON "challenges"("challengedEntryId");

-- CreateIndex
CREATE INDEX "ladder_leaves_stageId_idx" ON "ladder_leaves"("stageId");

-- CreateIndex
CREATE INDEX "ladder_leaves_entryId_idx" ON "ladder_leaves"("entryId");

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "stages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_challengerEntryId_fkey" FOREIGN KEY ("challengerEntryId") REFERENCES "entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_challengedEntryId_fkey" FOREIGN KEY ("challengedEntryId") REFERENCES "entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "fixtures"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ladder_leaves" ADD CONSTRAINT "ladder_leaves_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "stages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ladder_leaves" ADD CONSTRAINT "ladder_leaves_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
