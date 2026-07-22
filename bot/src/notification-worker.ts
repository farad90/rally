import { Worker } from 'bullmq';
import { bot } from './bot';
import { config } from './config';
import { renderNotification } from './i18n';

// Must match api/src/notifications/real-telegram-notifier.ts's
// TELEGRAM_NOTIFICATIONS_QUEUE exactly — two processes, one queue name,
// same Redis (the existing setup DeadlinesService already uses backend-
// side, not a second queue system).
export const TELEGRAM_NOTIFICATIONS_QUEUE = 'telegram-notifications';

export interface TelegramNotificationJob {
  telegramUserId: string;
  templateKey: string;
  params: Record<string, unknown>;
  locale: string;
}

/**
 * Stage 8 deliverable 4 — the bot half of real Telegram notification
 * delivery. The backend enqueues (api/src/notifications/
 * real-telegram-notifier.ts); this drains the queue and does the one
 * thing the backend can't: call `bot.api.sendMessage` and render the text
 * in the recipient's real locale. No business logic here — the decision
 * to notify, the category gating, and the recipient resolution all
 * already happened backend-side. Split into a pure `processNotificationJob`
 * so the rendering call is unit-testable without a live grammY Bot.
 */
export async function processNotificationJob(
  data: TelegramNotificationJob,
): Promise<void> {
  const text = renderNotification(data.templateKey, data.locale);
  await bot.api.sendMessage(data.telegramUserId, text);
}

export function startNotificationWorker(): Worker<TelegramNotificationJob> {
  return new Worker<TelegramNotificationJob>(
    TELEGRAM_NOTIFICATIONS_QUEUE,
    (job) => processNotificationJob(job.data),
    { connection: { host: config.redisHost, port: config.redisPort } },
  );
}
