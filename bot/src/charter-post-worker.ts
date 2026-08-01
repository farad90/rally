import { InputFile } from 'grammy';
import type { Browser } from 'puppeteer';
import { bot } from './bot';
import { config } from './config';
import { logger } from './logger';

// Must match api/src/notifications/telegram-charter-poster.ts's
// TELEGRAM_CHARTER_QUEUE/TelegramCharterJob exactly — two processes, one
// queue name, same Redis (card-post-worker.ts's existing pattern).
export const TELEGRAM_CHARTER_QUEUE = 'telegram-charter-posts';

export interface TelegramCharterJob {
  competitionId: string;
  groupId: string;
  groupLanguage: string;
  captionText: string;
}

/**
 * v2.3 §3 — the charter's counterpart to card-post-worker.ts's
 * processCardJob(): same headless-render-then-post shape, but
 * `page.pdf()` instead of an element screenshot (a proper multi-page
 * document, not a card image) and `sendDocument` instead of `sendPhoto`.
 * `Browser` stays a type-only import for the same reason as
 * card-post-worker.ts — see that file's header comment.
 *
 * Pinning is best-effort: v2.3 §3 wants the charter pinned "alongside the
 * membership-bridge pinned message," but the bot may not be a group admin
 * in every community (pin requires `can_pin_messages`), and a missing pin
 * permission is a real, expected state — not a reason to fail a job that
 * already successfully posted the document.
 */
export async function processCharterJob(
  data: TelegramCharterJob,
  browser: Browser,
): Promise<void> {
  if (!config.miniAppUrl) {
    throw new Error(
      'MINI_APP_URL is not set — charter rendering needs the hosted web build (see bot/README.md)',
    );
  }

  const page = await browser.newPage();
  try {
    const url = `${config.miniAppUrl}/charter-render/${data.competitionId}?locale=${data.groupLanguage}`;
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 30_000 });
    await page.waitForFunction('window.__RALLY_CARD_READY__ === true', {
      timeout: 15_000,
    });
    const pdf = await page.pdf({
      format: 'a4',
      printBackground: true,
      margin: { top: '16mm', bottom: '16mm', left: '14mm', right: '14mm' },
    });

    const message = await bot.api.sendDocument(
      data.groupId,
      new InputFile(pdf, 'charter.pdf'),
      { caption: data.captionText },
    );

    try {
      await bot.api.pinChatMessage(data.groupId, message.message_id, {
        disable_notification: true,
      });
    } catch (err) {
      logger.warn(
        { err, groupId: data.groupId },
        "Charter posted but couldn't be pinned (bot likely isn't an admin there)",
      );
    }
  } finally {
    await page.close();
  }
}
