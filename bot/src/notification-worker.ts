import { InlineKeyboard } from 'grammy';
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
 * Stage 8 deliverable 5 — structured-message keyboards on notification
 * DMs (Accept/Decline), calling the exact same endpoints the mobile
 * app's chat/Alerts screens already call
 * (actions.ts's resolveChallengeResponse/resolveRelationshipResponse via
 * callback query) — no parallel bot-side business logic. Only the
 * templateKeys with both a real actionable endpoint AND the id already
 * present in `params` get a keyboard; everything else (challenge
 * accepted, match result confirmed, membership approved) is informational
 * only, since there's nothing left to do about it from a DM.
 */
function keyboardFor(templateKey: string, params: Record<string, unknown>): InlineKeyboard | undefined {
  if (templateKey === 'notif_challenge_received' && typeof params.challengeId === 'string') {
    return new InlineKeyboard()
      .text('✅', `chal:accept:${params.challengeId}`)
      .text('❌', `chal:decline:${params.challengeId}`);
  }
  // notif_connection_request removed Phase 5 (Follow-Only Social Graph) —
  // the backend never emits it anymore; notif_training_request (coaching,
  // unaffected by Phase 5) still uses this same relationshipId-based
  // accept/decline keyboard.
  if (
    templateKey === 'notif_training_request' &&
    typeof params.relationshipId === 'string'
  ) {
    return new InlineKeyboard()
      .text('✅', `rel:accept:${params.relationshipId}`)
      .text('❌', `rel:decline:${params.relationshipId}`);
  }
  return undefined;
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
  const keyboard = keyboardFor(data.templateKey, data.params);
  await bot.api.sendMessage(data.telegramUserId, text, {
    reply_markup: keyboard,
  });
}

export function startNotificationWorker(): Worker<TelegramNotificationJob> {
  return new Worker<TelegramNotificationJob>(
    TELEGRAM_NOTIFICATIONS_QUEUE,
    (job) => processNotificationJob(job.data),
    {
      connection: {
        host: config.redisHost,
        port: config.redisPort,
        password: config.redisPassword,
      },
    },
  );
}
