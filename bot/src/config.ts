import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var: ${name} (see bot/.env.example)`);
  }
  return value;
}

export const config = {
  telegramBotToken: required('TELEGRAM_BOT_TOKEN'),
  rallyApiUrl: required('RALLY_API_URL'),
  // Shared secret proving this process is the trusted bot service — see
  // api/src/auth/bot-session.controller.ts. Must match the backend's
  // BOT_SERVICE_TOKEN exactly.
  rallyServiceToken: required('RALLY_SERVICE_TOKEN'),
  redisHost: process.env.REDIS_HOST ?? 'localhost',
  redisPort: Number(process.env.REDIS_PORT ?? 6379),
  // Optional — local dev Redis (docker-compose.yml) has no auth
  // configured, but a real managed Redis (e.g. Liara's) requires one.
  redisPassword: process.env.REDIS_PASSWORD,
  // Stage 8 deliverable 6 — the Mini App's public HTTPS URL (an ngrok
  // tunnel in local dev, a real domain in production). Optional: without
  // it the bot still runs, it just skips setting the persistent
  // "🎾 Open Rally" menu button (see bot/README.md's Mini App section).
  miniAppUrl: process.env.MINI_APP_URL,
  // Roadmap V2 C9 — the port the internal health-check HTTP server
  // listens on (see health-server.ts). Not exposed to Telegram/the Mini
  // App at all, purely for a container orchestrator's own HEALTHCHECK.
  healthPort: Number(process.env.BOT_HEALTH_PORT ?? 3100),
  // Roadmap V2 A11/1.6 — optional; unset is a genuine no-op (see
  // instrument.ts), same convention as every other optional vendor
  // credential in this codebase.
  sentryDsn: process.env.SENTRY_DSN,
};
