// Roadmap V2 A11/1.6 — must be the very first import (before anything
// else, including @nestjs/core) per @sentry/nestjs's own required setup
// order: it patches Node's http and other modules before the rest of the
// app requires them. A no-op when SENTRY_DSN is unset (see instrument.ts).
import './instrument';

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { SentryGlobalFilter } from '@sentry/nestjs/setup';
import { HttpAdapterHost } from '@nestjs/core';
import { AppModule } from './app.module';
import { UPLOADS_ROOT } from './media/multer.config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Registered before the app's own routes/pipes so every unhandled
  // exception is reported to Sentry (a genuine no-op when SENTRY_DSN is
  // unset) before falling through to Nest's normal exception handling —
  // it re-throws, so MulterExceptionFilter's own controller-scoped
  // handling (media.controller.ts) is completely unaffected.
  const { httpAdapter } = app.get(HttpAdapterHost);
  app.useGlobalFilters(new SentryGlobalFilter(httpAdapter));
  // Roadmap V2 A2/1.8 — ALLOWED_ORIGINS (comma-separated) restricts CORS to
  // an explicit production allowlist (the mobile web build + Admin Panel
  // origins); unset falls back to the previous wide-open behavior, which
  // stays correct for local dev (Expo web's dev server origin varies by
  // port) but MUST be set in any real deployment — see .env.example.
  const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({
    origin: allowedOrigins && allowedOrigins.length > 0 ? allowedOrigins : true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  // Roadmap V2 1.5 — local-disk fallback only now. When OBJECT_STORAGE_*
  // is configured, ObjectStorageOrDiskEngine (media/multer.config.ts)
  // uploads new files to S3-compatible storage instead and this path
  // simply goes unused for them; left unconditional (harmless) so any
  // already-existing local files from before that migration still resolve.
  app.useStaticAssets(UPLOADS_ROOT, { prefix: '/uploads/' });
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
