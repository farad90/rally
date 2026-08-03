import { plainToInstance } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  validateSync,
} from 'class-validator';

class EnvVars {
  @IsString()
  DATABASE_URL!: string;

  @IsString()
  REDIS_HOST!: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  REDIS_PORT!: number;

  // Optional — local dev Redis (docker-compose.yml) has no auth configured,
  // but a real managed Redis (e.g. Liara's) requires one. Both BullMQ's
  // connection config and HealthService's own ioredis client read this.
  @IsOptional()
  @IsString()
  REDIS_PASSWORD?: string;

  @IsString()
  JWT_ACCESS_SECRET!: string;

  @IsString()
  JWT_ACCESS_TTL!: string;

  // Roadmap V2 B13 — no JWT_REFRESH_SECRET here on purpose: refresh
  // tokens are opaque random values (SessionService.issue, randomBytes(48))
  // stored server-side as a sha256 hash, never a JWT — nothing in this
  // codebase has ever signed or verified one with a secret. A real,
  // confirmed dead env var, removed rather than invented a use for.
  @IsString()
  JWT_REFRESH_TTL!: string;

  @IsString()
  TELEGRAM_BOT_TOKEN!: string;

  // Stage 8 — shared secret the bot service presents to prove it's the
  // trusted bot backend (not any public caller) when bridging a Telegram
  // user id to a real Rally session (POST /auth/telegram/bot-session).
  // Optional so existing .env files without it still validate; the
  // endpoint itself 503s if it's unset rather than accepting no secret.
  @IsOptional()
  @IsString()
  BOT_SERVICE_TOKEN?: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT!: number;

  // Absolute origin used to build uploaded-file URLs (api/src/media) —
  // optional so existing .env files still validate; falls back to
  // http://localhost:${PORT} when unset (fine for local dev, wrong behind
  // any tunnel/proxy — set this explicitly in that case).
  @IsOptional()
  @IsString()
  PUBLIC_API_URL?: string;

  // Roadmap V2 A12/1.1 — real OTP delivery (Kavenegar SMS + Liara SMTP
  // email — switched from the originally-planned Twilio+SendGrid after
  // confirming both are sanctions-blocked for Iranian numbers/developers).
  // All optional, same reasoning as BOT_SERVICE_TOKEN: KavenegarSmsProvider/
  // SmtpEmailProvider each check these themselves at send-time and
  // log-and-no-op when unset, so local dev/CI never need real vendor
  // accounts to boot or to run the test suite.
  @IsOptional()
  @IsString()
  KAVENEGAR_API_KEY?: string;

  // The name of a pre-approved message template configured in the
  // Kavenegar dashboard — required by their verify/lookup OTP endpoint,
  // see sms.provider.ts's own doc comment for why this can't be a
  // free-text body.
  @IsOptional()
  @IsString()
  KAVENEGAR_OTP_TEMPLATE?: string;

  @IsOptional()
  @IsString()
  SMTP_HOST?: string;

  @IsOptional()
  @IsString()
  SMTP_PORT?: string;

  @IsOptional()
  @IsString()
  SMTP_USER?: string;

  @IsOptional()
  @IsString()
  SMTP_PASS?: string;

  @IsOptional()
  @IsString()
  SMTP_FROM_EMAIL?: string;

  // Roadmap V2 A2/1.8 — comma-separated CORS allowlist (main.ts). Optional;
  // unset falls back to allow-all, correct for local dev but wrong for any
  // real deployment — see .env.example for the required-in-production note.
  @IsOptional()
  @IsString()
  ALLOWED_ORIGINS?: string;

  // Roadmap V2 A11/1.6 — read directly by src/instrument.ts (must run
  // before Nest's own DI/config machinery even exists, per Sentry's
  // required import-order), not through ConfigService. Declared here
  // anyway so it's part of the one documented env-var surface, same as
  // every other optional vendor credential in this file.
  @IsOptional()
  @IsString()
  SENTRY_DSN?: string;

  // Roadmap V2 1.5 — read directly by ObjectStorageService, not through
  // ConfigService (matches TwilioSmsProvider/SendGridEmailProvider's own
  // reasoning) — declared here anyway for the one documented env-var
  // surface. All optional; ObjectStorageService.configured is false
  // unless every one of these is set, and multer.config.ts's storage
  // engine falls back to local disk in that case.
  @IsOptional()
  @IsString()
  OBJECT_STORAGE_ENDPOINT?: string;

  @IsOptional()
  @IsString()
  OBJECT_STORAGE_BUCKET?: string;

  @IsOptional()
  @IsString()
  OBJECT_STORAGE_ACCESS_KEY_ID?: string;

  @IsOptional()
  @IsString()
  OBJECT_STORAGE_SECRET_ACCESS_KEY?: string;

  @IsOptional()
  @IsString()
  OBJECT_STORAGE_PUBLIC_URL?: string;

  @IsOptional()
  @IsString()
  OBJECT_STORAGE_REGION?: string;
}

export function validateEnv(config: Record<string, unknown>) {
  const validated = plainToInstance(EnvVars, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) {
    throw new Error(`Invalid environment configuration:\n${errors.toString()}`);
  }
  return validated;
}
