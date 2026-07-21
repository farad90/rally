/*
  Warnings:

  - Added the required column `initials` to the `users` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tone` to the `users` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "auth_methods" ADD COLUMN     "passwordHash" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "initials" TEXT NOT NULL,
ADD COLUMN     "tone" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "otp_codes" (
    "id" TEXT NOT NULL,
    "method" "AuthMethodType" NOT NULL,
    "identifier" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "otp_codes_method_identifier_idx" ON "otp_codes"("method", "identifier");
