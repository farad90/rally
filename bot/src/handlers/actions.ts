import { Bot } from 'grammy';
import { callApiAsUser } from '../api-client';
import { getUserSession } from '../api-client';
import { resolveLocaleFallback, t } from '../i18n';

/**
 * Stage 8 deliverable 5 — structured-message keyboards attached to
 * notification DMs (notification-worker.ts). Calls the exact same
 * endpoints the mobile app's chat/Alerts screens already call
 * (POST /challenges/:id/respond, POST /relationships/:id/accept|decline)
 * — no parallel bot-side business logic, per CLAUDE.md's architecture
 * reminder. Score confirm/dispute and schedule accept/propose-another
 * have no real trigger point yet: no notify() call site exists for
 * schedule_proposal or score_submission (those are chat messages, not
 * NotificationEvents) — building keyboards for them would mean inventing
 * a new notification trigger outside this deliverable's stated scope.
 * Documented as a gap in BOT-DONE.md rather than silently faked.
 */
export async function resolveChallengeResponse(
  telegramUserId: string,
  telegramLanguageCode: string | undefined,
  challengeId: string,
  accept: boolean,
): Promise<string> {
  let locale: string = resolveLocaleFallback(telegramLanguageCode);
  try {
    const session = await getUserSession(telegramUserId);
    locale = session.user.locale;
    await callApiAsUser(telegramUserId, `/challenges/${challengeId}/respond`, {
      method: 'POST',
      body: { accept },
    });
    return t(accept ? 'action_challenge_accepted' : 'action_challenge_declined', locale);
  } catch {
    return t('action_error', locale);
  }
}

export async function resolveRelationshipResponse(
  telegramUserId: string,
  telegramLanguageCode: string | undefined,
  relationshipId: string,
  accept: boolean,
): Promise<string> {
  let locale: string = resolveLocaleFallback(telegramLanguageCode);
  try {
    const session = await getUserSession(telegramUserId);
    locale = session.user.locale;
    await callApiAsUser(
      telegramUserId,
      `/relationships/${relationshipId}/${accept ? 'accept' : 'decline'}`,
      { method: 'POST' },
    );
    return t(accept ? 'action_relationship_accepted' : 'action_relationship_declined', locale);
  } catch {
    return t('action_error', locale);
  }
}

export function registerActionHandlers(bot: Bot): void {
  bot.callbackQuery(/^chal:(accept|decline):(.+)$/, async (ctx) => {
    const [, action, challengeId] = ctx.match!;
    const reply = await resolveChallengeResponse(
      String(ctx.from.id),
      ctx.from.language_code,
      challengeId,
      action === 'accept',
    );
    await ctx.answerCallbackQuery({ text: reply });
    await ctx.editMessageReplyMarkup(undefined).catch(() => {});
  });

  bot.callbackQuery(/^rel:(accept|decline):(.+)$/, async (ctx) => {
    const [, action, relationshipId] = ctx.match!;
    const reply = await resolveRelationshipResponse(
      String(ctx.from.id),
      ctx.from.language_code,
      relationshipId,
      action === 'accept',
    );
    await ctx.answerCallbackQuery({ text: reply });
    await ctx.editMessageReplyMarkup(undefined).catch(() => {});
  });
}
