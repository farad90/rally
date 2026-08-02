import { Bot } from 'grammy';
import { config } from './config';
import { logger } from './logger';
import { registerStartHandler } from './handlers/start';
import { registerHelpHandler } from './handlers/help';
import { registerCompetitionsHandler } from './handlers/competitions';
import { registerNeedsHandler } from './handlers/needs';
import { registerActionHandlers } from './handlers/actions';
import { syncMenuButton } from './menu-button';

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
  logger.error({ err: err.error, updateId: err.ctx.update.update_id }, 'Unhandled bot error');
});

// Skeleton health-check — proves the wiring works end to end once a real
// token is supplied.
bot.command('ping', async (ctx) => {
  await ctx.reply('pong — Rally bot is running.');
});

// Deliverable 3 — /start join_<communityId> (membership bridge) + a plain
// /start fallback.
registerStartHandler(bot);

// Deliverable 5 — the real per-chat-locale menu (v2.2 §13.2-§13.4):
// /competitions, /needs, /help, plus the Accept/Decline callback handlers
// notification-worker.ts's structured-message keyboards call into.
registerHelpHandler(bot);
registerCompetitionsHandler(bot);
registerNeedsHandler(bot);
registerActionHandlers(bot);

// Roadmap V2 C9 — grammY's `bot.start()` promise only resolves once
// polling has been stopped (it's the long-running loop itself), so
// index.ts deliberately never awaits it — this flag is the only way for
// health-server.ts to know whether polling actually reached "started"
// without awaiting that same promise itself.
let polling = false;

export function isBotPolling(): boolean {
  return polling;
}

export async function startBot(): Promise<void> {
  await bot.init();
  logger.info({ username: bot.botInfo.username }, 'Rally bot starting (long polling)…');
  await syncMenuButton(bot);
  await bot.start({
    onStart: () => {
      polling = true;
      logger.info('Rally bot is polling for updates.');
    },
  });
}

export async function stopBot(): Promise<void> {
  await bot.stop();
  polling = false;
}
