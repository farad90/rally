import { Bot } from 'grammy';
import { config } from './config';
import { logger } from './logger';

/**
 * Stage 8 deliverable 6 — the bot's persistent "🎾 Open Rally" menu
 * button (Telegram doc §3): opens the Mini App inside Telegram via
 * `setChatMenuButton`'s default (no `chat_id`) scope, applying to every
 * chat that hasn't set its own override. Skipped, not fatal, when
 * `MINI_APP_URL` isn't configured (local dev without a tunnel running
 * yet) — the native /competitions, /needs, /help commands still work.
 */
export async function syncMenuButton(bot: Bot): Promise<void> {
  if (!config.miniAppUrl) {
    logger.info('MINI_APP_URL not set — skipping the Mini App menu button.');
    return;
  }
  await bot.api.setChatMenuButton({
    menu_button: {
      type: 'web_app',
      text: '🎾 Open Rally',
      web_app: { url: config.miniAppUrl },
    },
  });
  logger.info({ miniAppUrl: config.miniAppUrl }, 'Mini App menu button set');
}
