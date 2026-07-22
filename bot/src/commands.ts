import { Bot } from 'grammy';
import { SupportedLocale, SUPPORTED_LOCALES } from './i18n';

/**
 * Stage 8 deliverable 5 — v2.2 §13.2: command naming is per-chat, driven
 * by the real `user.locale`, NOT Telegram's client language, and re-set
 * on every language change. Telegram's Bot API supports exactly this via
 * `setMyCommands` with a `{type: 'chat', chat_id}` scope — commands shown
 * to one specific chat, independent of that user's Telegram client
 * language. Called opportunistically whenever a session resolves
 * (api-client.ts's `getUserSession`), not on a schedule — "re-set on
 * every language change" is satisfied for free since every call re-reads
 * the current `user.locale`.
 */
const COMMAND_DESCRIPTIONS: Record<SupportedLocale, Record<'competitions' | 'needs' | 'help', string>> = {
  en: { competitions: 'Your competitions', needs: 'What needs your attention', help: 'Help' },
  fa: { competitions: 'مسابقات شما', needs: 'موارد نیازمند توجه', help: 'راهنما' },
  ar: { competitions: 'مسابقاتك', needs: 'ما يحتاج انتباهك', help: 'مساعدة' },
  tr: { competitions: 'Yarışmalarınız', needs: 'Dikkat gerektirenler', help: 'Yardım' },
  de: { competitions: 'Deine Wettbewerbe', needs: 'Was Aufmerksamkeit braucht', help: 'Hilfe' },
};

const lastSyncedLocale = new Map<string, string>();

export async function syncChatCommands(
  bot: Bot,
  chatId: string,
  locale: string,
): Promise<void> {
  const resolved = (SUPPORTED_LOCALES as readonly string[]).includes(locale)
    ? (locale as SupportedLocale)
    : 'en';
  if (lastSyncedLocale.get(chatId) === resolved) return; // already current

  const labels = COMMAND_DESCRIPTIONS[resolved];
  await bot.api.setMyCommands(
    [
      { command: 'competitions', description: labels.competitions },
      { command: 'needs', description: labels.needs },
      { command: 'help', description: labels.help },
    ],
    { scope: { type: 'chat', chat_id: Number(chatId) } },
  );
  lastSyncedLocale.set(chatId, resolved);
}
