-- AlterEnum
ALTER TYPE "CalendarSystem" ADD VALUE 'hijri';

-- AlterTable
ALTER TABLE "entries" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "cover_photo_url" TEXT,
ADD COLUMN     "instagram_handle" TEXT,
ADD COLUMN     "telegram_username" TEXT,
ADD COLUMN     "whatsapp_number" TEXT;
