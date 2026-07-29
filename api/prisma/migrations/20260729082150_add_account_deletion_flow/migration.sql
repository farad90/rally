-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('active', 'deactivated', 'pending_deletion', 'deleted');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "account_status" "AccountStatus" NOT NULL DEFAULT 'active',
ADD COLUMN     "deactivated_at" TIMESTAMP(3),
ADD COLUMN     "deletion_requested_at" TIMESTAMP(3),
ADD COLUMN     "deletion_scheduled_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "account_deletion_feedback" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "reason_code" TEXT NOT NULL,
    "reason_text" TEXT,
    "action" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_deletion_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "account_deletion_feedback_user_id_idx" ON "account_deletion_feedback"("user_id");

-- AddForeignKey
ALTER TABLE "account_deletion_feedback" ADD CONSTRAINT "account_deletion_feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
