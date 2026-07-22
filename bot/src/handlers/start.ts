import { Bot } from 'grammy';
import { callApi, getUserSession, RallyApiError } from '../api-client';
import { resolveLocaleFallback, t } from '../i18n';
import { syncChatCommands } from '../commands';

interface VerifyMemberResult {
  verified: boolean;
}

export interface StartReply {
  text: string;
  locale: string;
}

/**
 * Stage 8 deliverable 3 — the membership bridge (Telegram doc §2.3).
 * The community's pinned group message deep-links here as
 * `/start join_<communityId>`; grammY hands the payload (everything after
 * "/start ") to `ctx.match`. All the actual decision-making — does this
 * community have a linked group, is this Telegram user really a member of
 * it right now — happens in the real backend endpoint
 * (POST /communities/:id/telegram/verify-member -> RealTelegramVerifier);
 * this function only resolves identity and reports the result, per
 * CLAUDE.md's "bot never reimplements business logic" rule. Split out from
 * `registerStartHandler` so the branching is unit-testable without a live
 * grammY Context.
 */
export async function resolveStartReply(
  payload: string | undefined,
  telegramUserId: string,
  telegramLanguageCode: string | undefined,
): Promise<StartReply> {
  const trimmed = payload?.trim();
  if (!trimmed || !trimmed.startsWith('join_')) {
    // No Rally session may exist yet, so this is one of the few places a
    // Telegram-client-language guess stands in for the real user.locale.
    const locale = resolveLocaleFallback(telegramLanguageCode);
    return { text: t('start_welcome', locale), locale };
  }

  const communityId = trimmed.slice('join_'.length);
  let locale: string = resolveLocaleFallback(telegramLanguageCode);

  try {
    const session = await getUserSession(telegramUserId);
    locale = session.user.locale;
    const result = await callApi<VerifyMemberResult>(
      `/communities/${communityId}/telegram/verify-member`,
      { method: 'POST', body: { telegramUserId }, accessToken: session.accessToken },
    );
    return {
      text: t(result.verified ? 'start_join_verified' : 'start_join_not_verified', locale),
      locale,
    };
  } catch (err) {
    if (err instanceof RallyApiError && err.status === 404) {
      return { text: t('start_not_linked', locale), locale };
    }
    return { text: t('start_error', locale), locale };
  }
}

export function registerStartHandler(bot: Bot): void {
  bot.command('start', async (ctx) => {
    const telegramUserId = String(ctx.from!.id);
    const { text, locale } = await resolveStartReply(
      ctx.match,
      telegramUserId,
      ctx.from?.language_code,
    );
    await syncChatCommands(bot, telegramUserId, locale).catch(() => {});
    await ctx.reply(text);
  });
}
