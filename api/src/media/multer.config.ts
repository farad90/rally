import { randomUUID } from 'crypto';
import { existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import { UnsupportedMediaTypeException } from '@nestjs/common';
import { diskStorage, StorageEngine } from 'multer';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { ObjectStorageService } from './object-storage.service';

// Roadmap V2 1.5 — ObjectStorageOrDiskEngine attaches this extra field
// (its own custom StorageEngine metadata, exactly like multer's own
// `filename`/`path`/`destination` fields diskStorage attaches) so
// media.controller.ts has one single field to read regardless of which
// backend actually handled the upload.
// `namespace` is the only TypeScript syntax for ambient global declaration
// merging — there is no ES2015-module equivalent for augmenting an
// existing global (Express.Multer.File) from application code, so this
// is a genuine, permanent exception to the rule, not something to rewrite.
/* eslint-disable @typescript-eslint/no-namespace */
declare global {
  namespace Express {
    namespace Multer {
      interface File {
        publicUrl?: string;
      }
    }
  }
}
/* eslint-enable @typescript-eslint/no-namespace */

const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB — CLAUDE.md Phase 1 spec

// process.cwd() rather than __dirname — stays correct whether running from
// ts-node (src/) or the compiled dist/ (main.ts's static-asset serving
// imports this same constant, so the two never drift apart). Still used
// as the local-disk fallback destination when object storage isn't
// configured (see ObjectStorageStorage below).
export const UPLOADS_ROOT = join(process.cwd(), 'uploads');

/**
 * Roadmap V2 1.5 — a custom multer StorageEngine, not a decorator-time
 * choice between diskStorage/memoryStorage: `mediaMulterOptions()` is
 * evaluated once at module load (inside `@UseInterceptors(...)`), well
 * before Nest's DI container exists, so `ObjectStorageService` can't be
 * injected here the normal way — it's instantiated directly (its own
 * constructor reads process.env itself, exactly like KavenegarSmsProvider/
 * SmtpEmailProvider do for the same reason). At upload time, this
 * engine uploads to S3-compatible storage when configured; otherwise it
 * falls back to writing local disk, byte-for-byte the same behavior this
 * file had before this task — local dev/CI never need a real bucket.
 */
class ObjectStorageOrDiskEngine implements StorageEngine {
  private readonly objectStorage = new ObjectStorageService();
  private readonly disk: StorageEngine;

  constructor(private readonly subdir: 'avatars' | 'covers') {
    const dest = join(UPLOADS_ROOT, this.subdir);
    this.disk = diskStorage({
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
    });
  }

  _handleFile(
    req: Parameters<StorageEngine['_handleFile']>[0],
    file: Express.Multer.File,
    callback: (
      error?: Error | null,
      info?: Partial<Express.Multer.File>,
    ) => void,
  ): void {
    if (!this.objectStorage.configured) {
      this.disk._handleFile(req, file, (err, info) => {
        if (err) return callback(err);
        const filename = info?.filename ?? '';
        callback(null, {
          ...info,
          publicUrl: publicUploadUrl(this.subdir, filename, req),
        });
      });
      return;
    }

    const chunks: Buffer[] = [];
    file.stream.on('data', (chunk: Buffer) => chunks.push(chunk));
    file.stream.on('error', (err) => callback(err));
    file.stream.on('end', () => {
      const buffer = Buffer.concat(chunks);
      const key = `${this.subdir}/${randomUUID()}${ALLOWED_MIME_TYPES[file.mimetype] ?? '.jpg'}`;
      this.objectStorage
        .upload(key, buffer, file.mimetype)
        .then((publicUrl) => {
          callback(null, {
            size: buffer.length,
            publicUrl,
          });
        })
        .catch((err: Error) => callback(err));
    });
  }

  _removeFile(
    req: Parameters<StorageEngine['_removeFile']>[0],
    file: Express.Multer.File,
    callback: (error: Error | null) => void,
  ): void {
    if (!this.objectStorage.configured) {
      this.disk._removeFile(req, file, callback);
      return;
    }
    // Object storage deletion on upload failure is a real, separate S3
    // DeleteObject call this task's scope didn't extend to (the local-disk
    // path already didn't guarantee cleanup on every error either) — a
    // no-op here matches the existing risk profile rather than silently
    // expanding scope.
    callback(null);
  }
}

export function mediaMulterOptions(
  subdir: 'avatars' | 'covers',
): MulterOptions {
  return {
    storage: new ObjectStorageOrDiskEngine(subdir),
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

// Root cause of "uploaded photo never displays": with PUBLIC_API_URL unset,
// this used to hardcode `http://localhost:${PORT}` — correct only when the
// client and API run on the very same machine. Any physical device,
// emulator, LAN-IP dev setup, or tunnel gets back a URL its own network
// can't resolve, and RN's <Image> fails that fetch silently (no visible
// error — the upload itself succeeds, only the display breaks). Now, when
// PUBLIC_API_URL isn't set, we derive the origin from the very request the
// client just used to reach us (`req.protocol`/`Host` header) — that's
// always a host the client can reach by construction, since it's the host
// it just connected to. PUBLIC_API_URL still wins when set (needed behind
// a reverse proxy that rewrites the Host header, or to force https) — see
// env.validation.ts's own comment.
export function publicUploadUrl(
  subdir: 'avatars' | 'covers',
  filename: string,
  req?: { protocol?: string; get?: (field: string) => string | undefined },
): string {
  const requestOrigin = req?.get?.('host')
    ? `${req.protocol ?? 'http'}://${req.get('host')}`
    : undefined;
  const base =
    process.env.PUBLIC_API_URL ??
    requestOrigin ??
    `http://localhost:${process.env.PORT ?? 3000}`;
  return `${base}/uploads/${subdir}/${filename}`;
}
