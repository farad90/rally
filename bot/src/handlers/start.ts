import { Bot } from 'grammy';
import { callApi, getUserSession, RallyApiError } from '../api-client';
import { resolveLocaleFallback, t } from '../i18n';

interface VerifyMemberResult {
  verified: boolean;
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
): Promise<string> {
  const trimmed = payload?.trim();
  if (!trimmed || !trimmed.startsWith('join_')) {
    // Deliverable 5 replaces this with the real per-chat-locale menu. No
    // Rally session may exist yet, so this is the one place a Telegram-
    // client-language guess stands in for the real user.locale.
    return t('start_welcome', resolveLocaleFallback(telegramLanguageCode));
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
    return t(result.verified ? 'start_join_verified' : 'start_join_not_verified', locale);
  } catch (err) {
    if (err instanceof RallyApiError && err.status === 404) {
      return t('start_not_linked', locale);
    }
    return t('start_error', locale);
  }
}

export function registerStartHandler(bot: Bot): void {
  bot.command('start', async (ctx) => {
    const reply = await resolveStartReply(
      ctx.match,
      String(ctx.from!.id),
      ctx.from?.language_code,
    );
    await ctx.reply(reply);
  });
}
