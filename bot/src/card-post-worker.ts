import { InputFile } from 'grammy';
import type { Browser } from 'puppeteer';
import { bot } from './bot';
import { config } from './config';

// Must match api/src/notifications/telegram-card-poster.ts's
// TELEGRAM_CARD_QUEUE/TelegramCardJob exactly — two processes, one queue
// name, same Redis (notification-worker.ts's existing pattern).
export const TELEGRAM_CARD_QUEUE = 'telegram-card-posts';

export interface TelegramCardJob {
  activityId: string;
  groupId: string;
  groupLanguage: string;
  captionText: string;
}

/**
 * Stage 8 Phase B deliverable 2 — `bot/`'s half of the render+post
 * pipeline: `api/` already decided this Activity is eligible and composed
 * the caption (telegram-card-poster.ts); this is the one thing `api/`
 * can't do — talk to a browser and to Telegram. No business logic here,
 * same boundary as notification-worker.ts.
 *
 * `Browser` is imported as a type only (never a runtime `require`) so this
 * file — and its test — never load the real `puppeteer` package. The
 * actual `puppeteer.launch()` call lives in card-post-worker-runtime.ts,
 * split out for exactly that reason: puppeteer's package entry is
 * ESM-only and breaks ts-jest's CJS transform if pulled into a spec's
 * module graph (confirmed while writing this file's tests). Mirrors
 * notification-worker.ts's own processX/startX split.
 */
export async function processCardJob(
  data: TelegramCardJob,
  browser: Browser,
): Promise<void> {
  if (!config.miniAppUrl) {
    throw new Error(
      'MINI_APP_URL is not set — card rendering needs the hosted web build (see bot/README.md)',
    );
  }

  const page = await browser.newPage();
  try {
    const url = `${config.miniAppUrl}/card-render/${data.activityId}?locale=${data.groupLanguage}`;
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 30_000 });
    await page.waitForFunction('window.__RALLY_CARD_READY__ === true', {
      timeout: 15_000,
    });
    const card = await page.$('[data-testid="card-render-card"]');
    if (!card) {
      throw new Error(
        `card-render/${data.activityId} rendered but produced no card element (unsupported activity type or fetch error)`,
      );
    }
    const screenshot = await card.screenshot({ type: 'png' });

    // Single sendPhoto call carries both image and caption together —
    // there's no separate "post caption" step to race against, satisfying
    // the "always both" rule by construction, not by careful sequencing.
    await bot.api.sendPhoto(data.groupId, new InputFile(screenshot), {
      caption: data.captionText,
    });
  } finally {
    await page.close();
  }
}
