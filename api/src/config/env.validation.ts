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
