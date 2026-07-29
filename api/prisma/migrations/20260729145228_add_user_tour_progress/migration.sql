-- CreateTable
CREATE TABLE "user_tour_progress" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "tour_key" TEXT NOT NULL,
    "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "skipped" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "user_tour_progress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "user_tour_progress_user_id_idx" ON "user_tour_progress"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_tour_progress_user_id_tour_key_key" ON "user_tour_progress"("user_id", "tour_key");

-- AddForeignKey
ALTER TABLE "user_tour_progress" ADD CONSTRAINT "user_tour_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
