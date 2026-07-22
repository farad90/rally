import { Bot } from 'grammy';
import { callApi, getUserSession, RallyApiError } from '../api-client';
import { resolveLocaleFallback, t } from '../i18n';
import { syncChatCommands } from '../commands';
import { MyChallengeSummary } from '../rally-types';

/**
 * Stage 8 deliverable 5 — /needs. Flat, cross-community list from the
 * real `GET /me/challenges` — deliberately no community picker, unlike
 * /competitions (v2.2 §13.4's reasoning: "needs attention" is a single
 * urgent triage list, not something you'd want to navigate a club picker
 * to reach).
 */
export async function resolveNeedsReply(
  telegramUserId: string,
  telegramLanguageCode: string | undefined,
): Promise<{ text: string; locale: string }> {
  let locale: string = resolveLocaleFallback(telegramLanguageCode);
  try {
    const session = await getUserSession(telegramUserId);
    locale = session.user.locale;
    const challenges = await callApi<MyChallengeSummary[]>('/me/challenges?status=pending', {
      accessToken: session.accessToken,
    });
    const incoming = challenges.filter((c) => c.direction === 'incoming');
    const text = incoming.length === 0
      ? t('needs_empty', locale)
      : incoming
          .map((c) =>
            t('needs_item', locale, {
              opponent: c.opponentName ?? '?',
              competition: c.competitionName,
            }),
          )
          .join('\n');
    return { text, locale };
  } catch (err) {
    if (err instanceof RallyApiError && err.status === 404) {
      return { text: t('start_not_linked', locale), locale };
    }
    return { text: t('action_error', locale), locale };
  }
}

export function registerNeedsHandler(bot: Bot): void {
  bot.command('needs', async (ctx) => {
    const telegramUserId = String(ctx.from!.id);
    const { text, locale } = await resolveNeedsReply(telegramUserId, ctx.from?.language_code);
    await syncChatCommands(bot, telegramUserId, locale).catch(() => {});
    await ctx.reply(text);
  });
}
