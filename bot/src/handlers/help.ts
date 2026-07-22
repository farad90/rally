import { Bot } from 'grammy';
import { getUserSession } from '../api-client';
import { resolveLocaleFallback, t } from '../i18n';
import { syncChatCommands } from '../commands';

/** Rendered in the real user.locale when linked, else a best-effort
 *  Telegram-language guess (same fallback rule as start.ts). */
export async function resolveHelpReply(
  telegramUserId: string,
  telegramLanguageCode: string | undefined,
): Promise<{ text: string; locale: string }> {
  let locale: string = resolveLocaleFallback(telegramLanguageCode);
  try {
    const session = await getUserSession(telegramUserId);
    locale = session.user.locale;
  } catch {
    // Not linked yet — fall back to the Telegram-language guess above.
  }
  return { text: t('help_text', locale), locale };
}

export function registerHelpHandler(bot: Bot): void {
  bot.command('help', async (ctx) => {
    const telegramUserId = String(ctx.from!.id);
    const { text, locale } = await resolveHelpReply(telegramUserId, ctx.from?.language_code);
    await syncChatCommands(bot, telegramUserId, locale).catch(() => {});
    await ctx.reply(text);
  });
}
