import { Bot } from 'grammy';
import { config } from './config';
import { registerStartHandler } from './handlers/start';

/**
 * Stage 8 deliverable 2 — bot service skeleton. Long-polling for local dev
 * (grammY's default `bot.start()`); switching to webhook mode for
 * production is a one-line change (`bot.api.setWebhook(url)` + an HTTP
 * endpoint instead of `bot.start()`) — not built now, per the brief.
 *
 * Real command/menu logic (deliverable 5), the membership-bridge deep link
 * (deliverable 3), and notification delivery (deliverable 4) register
 * themselves onto this same `bot` instance from their own modules — this
 * file only owns creation, error handling, and startup/shutdown.
 */
export const bot = new Bot(config.telegramBotToken);

bot.catch((err) => {
  console.error(`Unhandled bot error for update ${err.ctx.update.update_id}:`, err.error);
});

// Skeleton health-check — proves the wiring works end to end once a real
// token is supplied.
bot.command('ping', async (ctx) => {
  await ctx.reply('pong — Rally bot is running.');
});

// Deliverable 3 — /start join_<communityId> (membership bridge) + a plain
// /start fallback. Deliverable 5 extends the fallback into the real
// per-chat-locale menu (/competitions, /needs, /help).
registerStartHandler(bot);

export async function startBot(): Promise<void> {
  await bot.init();
  console.log(`Rally bot @${bot.botInfo.username} starting (long polling)…`);
  await bot.start({
    onStart: () => console.log('Rally bot is polling for updates.'),
  });
}

export async function stopBot(): Promise<void> {
  await bot.stop();
}
