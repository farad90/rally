-- Roadmap V2 C1 (Admin Web Panel v1, Phase A)
-- AlterTable: platform-staff flag, never self-service (see schema.prisma's
-- comment above User.isPlatformAdmin) — only api/scripts/grant-admin.ts sets it.
ALTER TABLE "users" ADD COLUMN "is_platform_admin" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable: Activity moderation soft-delete, mirrors comments.deleted_at/deleted_by.
ALTER TABLE "activities" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "activities" ADD COLUMN "deleted_by" TEXT;
