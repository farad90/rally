-- CreateEnum
CREATE TYPE "PartnerRequestStatus" AS ENUM ('open', 'filled', 'cancelled');

-- CreateTable
CREATE TABLE "partner_requests" (
    "id" TEXT NOT NULL,
    "creatorUserId" TEXT NOT NULL,
    "sportId" TEXT NOT NULL,
    "levelMin" DOUBLE PRECISION NOT NULL,
    "levelMax" DOUBLE PRECISION NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "venueId" TEXT,
    "format" TEXT NOT NULL,
    "playersNeeded" INTEGER NOT NULL,
    "applicantUserIds" JSONB NOT NULL DEFAULT '[]',
    "acceptedUserIds" JSONB NOT NULL DEFAULT '[]',
    "status" "PartnerRequestStatus" NOT NULL DEFAULT 'open',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "partner_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "partner_requests_creatorUserId_idx" ON "partner_requests"("creatorUserId");

-- AddForeignKey
ALTER TABLE "partner_requests" ADD CONSTRAINT "partner_requests_creatorUserId_fkey" FOREIGN KEY ("creatorUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
