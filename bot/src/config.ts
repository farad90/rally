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
};
