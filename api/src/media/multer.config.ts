import { randomUUID } from 'crypto';
import { existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import { UnsupportedMediaTypeException } from '@nestjs/common';
import { diskStorage } from 'multer';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';

const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB — CLAUDE.md Phase 1 spec

// process.cwd() rather than __dirname — stays correct whether running from
// ts-node (src/) or the compiled dist/ (main.ts's static-asset serving
// imports this same constant, so the two never drift apart).
export const UPLOADS_ROOT = join(process.cwd(), 'uploads');

export function mediaMulterOptions(
  subdir: 'avatars' | 'covers',
): MulterOptions {
  const dest = join(UPLOADS_ROOT, subdir);
  return {
    storage: diskStorage({
      destination: (_req, _file, cb) => {
        if (!existsSync(dest)) mkdirSync(dest, { recursive: true });
        cb(null, dest);
      },
      filename: (_req, file, cb) => {
        cb(
          null,
          `${randomUUID()}${ALLOWED_MIME_TYPES[file.mimetype] ?? '.jpg'}`,
        );
      },
    }),
    limits: { fileSize: MAX_FILE_SIZE_BYTES },
    fileFilter: (_req, file, cb) => {
      if (!(file.mimetype in ALLOWED_MIME_TYPES)) {
        cb(
          new UnsupportedMediaTypeException(
            'Only JPG, PNG, or WEBP images are allowed',
          ),
          false,
        );
        return;
      }
      cb(null, true);
    },
  };
}

export function publicUploadUrl(
  subdir: 'avatars' | 'covers',
  filename: string,
): string {
  const base =
    process.env.PUBLIC_API_URL ??
    `http://localhost:${process.env.PORT ?? 3000}`;
  return `${base}/uploads/${subdir}/${filename}`;
}
