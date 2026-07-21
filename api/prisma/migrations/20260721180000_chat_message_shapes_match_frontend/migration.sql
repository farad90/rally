-- AlterEnum
BEGIN;
CREATE TYPE "ConversationType_new" AS ENUM ('dm', 'group', 'competition', 'club', 'event', 'marketplace_thread');
ALTER TABLE "conversations" ALTER COLUMN "type" TYPE "ConversationType_new" USING ("type"::text::"ConversationType_new");
ALTER TYPE "ConversationType" RENAME TO "ConversationType_old";
ALTER TYPE "ConversationType_new" RENAME TO "ConversationType";
DROP TYPE "public"."ConversationType_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "MessageKind_new" AS ENUM ('text', 'schedule_proposal', 'score_submission', 'system', 'training_request');
ALTER TABLE "messages" ALTER COLUMN "kind" TYPE "MessageKind_new" USING ("kind"::text::"MessageKind_new");
ALTER TYPE "MessageKind" RENAME TO "MessageKind_old";
ALTER TYPE "MessageKind_new" RENAME TO "MessageKind";
DROP TYPE "public"."MessageKind_old";
COMMIT;

-- AlterTable
ALTER TABLE "messages" DROP COLUMN "structuredPayload",
DROP COLUMN "structuredType",
ADD COLUMN     "fixtureId" TEXT,
ADD COLUMN     "payload" JSONB;

-- DropEnum
DROP TYPE "StructuredType";

-- CreateIndex
CREATE INDEX "messages_fixtureId_idx" ON "messages"("fixtureId");

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "fixtures"("id") ON DELETE SET NULL ON UPDATE CASCADE;

