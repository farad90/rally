-- AlterTable
ALTER TABLE "competitions" ADD COLUMN     "listed" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "entries" ADD COLUMN     "guestPlayerIds" JSONB NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "guest_players" (
    "id" TEXT NOT NULL,
    "owner_user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "guest_players_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "guest_players_phone_idx" ON "guest_players"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "guest_players_owner_user_id_phone_key" ON "guest_players"("owner_user_id", "phone");

-- AddForeignKey
ALTER TABLE "guest_players" ADD CONSTRAINT "guest_players_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

