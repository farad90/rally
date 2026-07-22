import { Bot, InlineKeyboard } from 'grammy';
import { callApi, callApiAsUser, getUserSession, RallyApiError } from '../api-client';
import { resolveLocaleFallback, t } from '../i18n';
import { storeAction, getAction } from '../action-store';
import { syncChatCommands } from '../commands';
import {
  LeaveBalance,
  MyChallengeSummary,
  MyCompetitionSummary,
  RallyCommunity,
  RallyCompetition,
  RallyStage,
} from '../rally-types';

const DEFAULT_LEAVE_DAYS = 7;

function roleLabel(role: MyCompetitionSummary['role'], locale: string): string {
  if (role === 'organizer') return t('comps_role_organizer', locale);
  if (role === 'both') return t('comps_role_both', locale);
  return t('comps_role_player', locale);
}

function myEntryId(stage: RallyStage, userId: string): string | undefined {
  return stage.entries.find((e) => e.memberUserIds.includes(userId))?.id;
}

function entryName(stage: RallyStage, entryId: string | null): string {
  if (!entryId) return '?';
  return stage.entries.find((e) => e.id === entryId)?.name ?? '?';
}

/**
 * Stage 8 deliverable 5 — the real per-ladder state machine (Telegram doc
 * §13.3): waiting on opponent / need to respond / need to schedule / need
 * to report / free to challenge. Every branch reads existing real fields
 * (Challenge.status/direction, Fixture.status/result) or calls the real
 * `GET /stages/:id/challengeable` — no ladder rule (reach, cooldown,
 * rematch limits) is re-decided here, only branched on.
 */
async function resolveLadderLine(
  stage: RallyStage,
  entryId: string,
  challenges: MyChallengeSummary[],
  accessToken: string,
  locale: string,
): Promise<string> {
  const incoming = challenges.find(
    (c) => c.stageId === stage.id && c.direction === 'incoming' && c.status === 'pending',
  );
  if (incoming) {
    return t('comps_state_need_respond', locale, { opponent: incoming.opponentName ?? '?' });
  }
  const outgoing = challenges.find(
    (c) => c.stageId === stage.id && c.direction === 'outgoing' && c.status === 'pending',
  );
  if (outgoing) {
    return t('comps_state_waiting', locale, { opponent: outgoing.opponentName ?? '?' });
  }

  const myFixtures = stage.fixtures.filter(
    (f) => f.entryAId === entryId || f.entryBId === entryId,
  );
  const needsSchedule = myFixtures.find((f) => f.status === 'pending');
  if (needsSchedule) {
    const opponentId = needsSchedule.entryAId === entryId
      ? needsSchedule.entryBId
      : needsSchedule.entryAId;
    return t('comps_state_need_schedule', locale, { opponent: entryName(stage, opponentId) });
  }
  const needsReport = myFixtures.find((f) => f.status === 'scheduled' && !f.result);
  if (needsReport) {
    const opponentId = needsReport.entryAId === entryId
      ? needsReport.entryBId
      : needsReport.entryAId;
    return t('comps_state_need_report', locale, { opponent: entryName(stage, opponentId) });
  }

  const challengeableIds = await callApi<string[]>(
    `/stages/${stage.id}/challengeable?entryId=${entryId}`,
    { accessToken },
  );
  if (challengeableIds.length === 0) return t('comps_state_free_none', locale);
  const names = challengeableIds.map((id) => entryName(stage, id)).join(', ');
  return t('comps_state_free', locale, { names });
}

interface PendingLeaveToggle {
  stageId: string;
  entryId: string;
}

async function buildCompetitionsBody(
  userId: string,
  accessToken: string,
  locale: string,
  competitions: MyCompetitionSummary[],
): Promise<{ text: string; keyboard: InlineKeyboard }> {
  const challenges = await callApi<MyChallengeSummary[]>('/me/challenges', { accessToken });
  const lines: string[] = [];
  const keyboard = new InlineKeyboard();

  for (const comp of competitions) {
    const detail = await callApi<RallyCompetition>(`/competitions/${comp.id}`, { accessToken });
    lines.push(`\n*${detail.name}* (${roleLabel(comp.role, locale)})`);

    for (const stage of detail.stages) {
      if (stage.type !== 'ladder') continue;
      const entryId = myEntryId(stage, userId);
      if (!entryId) continue; // organizer-only, no Entry of their own in this stage

      const line = await resolveLadderLine(stage, entryId, challenges, accessToken, locale);
      lines.push(line);

      const balance = await callApi<LeaveBalance>(
        `/stages/${stage.id}/leave-balance?entryId=${entryId}`,
        { accessToken },
      ).catch(() => null);
      if (balance?.activeLeave) {
        lines.push(
          t('comps_leave_active', locale, {
            date: new Date(balance.activeLeave.endDate).toLocaleDateString(locale),
          }),
        );
      } else if (balance && balance.daysRemaining >= DEFAULT_LEAVE_DAYS) {
        const actionId = storeAction<PendingLeaveToggle>({ stageId: stage.id, entryId });
        keyboard
          .text(t('comps_leave_button', locale, { days: DEFAULT_LEAVE_DAYS }), `leave:${actionId}`)
          .row();
      }
    }
  }

  return {
    text: lines.length ? lines.join('\n') : t('comps_empty', locale),
    keyboard,
  };
}

export async function resolveCompetitionsReply(
  telegramUserId: string,
  telegramLanguageCode: string | undefined,
  communityId: string | null | undefined,
): Promise<{ text: string; keyboard?: InlineKeyboard; locale: string }> {
  let locale: string = resolveLocaleFallback(telegramLanguageCode);
  try {
    const session = await getUserSession(telegramUserId);
    locale = session.user.locale;

    const all = await callApi<MyCompetitionSummary[]>('/me/competitions', {
      accessToken: session.accessToken,
    });
    if (all.length === 0) return { text: t('comps_empty', locale), locale };

    const communityIds = [...new Set(all.map((c) => c.communityId))];
    if (communityId === undefined && communityIds.length > 1) {
      const keyboard = new InlineKeyboard();
      for (const id of communityIds) {
        if (id === null) {
          keyboard.text(t('comps_community_none', locale), 'cf:none').row();
          continue;
        }
        const community = await callApi<RallyCommunity>(`/communities/${id}`, {}).catch(
          () => null,
        );
        keyboard.text(community?.name ?? id, `cf:${id}`).row();
      }
      return { text: t('comps_pick_community', locale), keyboard, locale };
    }

    const effectiveFilter = communityId === undefined ? communityIds[0] : communityId;
    const filtered = all.filter((c) =>
      effectiveFilter === 'none' ? c.communityId === null : c.communityId === effectiveFilter,
    );
    const { text, keyboard } = await buildCompetitionsBody(
      session.userId,
      session.accessToken,
      locale,
      filtered,
    );
    return { text, keyboard, locale };
  } catch (err) {
    if (err instanceof RallyApiError && err.status === 404) {
      return { text: t('start_not_linked', locale), locale };
    }
    return { text: t('action_error', locale), locale };
  }
}

export function registerCompetitionsHandler(bot: Bot): void {
  bot.command('competitions', async (ctx) => {
    const telegramUserId = String(ctx.from!.id);
    const { text, keyboard, locale } = await resolveCompetitionsReply(
      telegramUserId,
      ctx.from?.language_code,
      undefined,
    );
    await syncChatCommands(bot, telegramUserId, locale).catch(() => {});
    await ctx.reply(text, {
      parse_mode: 'Markdown',
      reply_markup: keyboard && keyboard.inline_keyboard.some((row) => row.length > 0) ? keyboard : undefined,
    });
  });

  bot.callbackQuery(/^cf:(.+)$/, async (ctx) => {
    const communityId = ctx.match![1];
    const { text, keyboard } = await resolveCompetitionsReply(
      String(ctx.from!.id),
      ctx.from?.language_code,
      communityId,
    );
    await ctx.editMessageText(text, {
      parse_mode: 'Markdown',
      reply_markup: keyboard && keyboard.inline_keyboard.some((row) => row.length > 0) ? keyboard : undefined,
    });
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery(/^leave:(.+)$/, async (ctx) => {
    const pending = getAction<PendingLeaveToggle>(ctx.match![1]);
    if (!pending) {
      await ctx.answerCallbackQuery({ text: t('action_error', 'en') });
      return;
    }
    const telegramUserId = String(ctx.from!.id);
    let locale: string = resolveLocaleFallback(ctx.from?.language_code);
    try {
      const session = await getUserSession(telegramUserId);
      locale = session.user.locale;
      const start = new Date();
      const end = new Date(start);
      end.setDate(end.getDate() + DEFAULT_LEAVE_DAYS);
      await callApiAsUser(telegramUserId, `/stages/${pending.stageId}/leaves`, {
        method: 'POST',
        body: { entryId: pending.entryId, startDate: start.toISOString(), endDate: end.toISOString() },
      });
      await ctx.answerCallbackQuery({
        text: t('comps_leave_started', locale, { date: end.toLocaleDateString(locale) }),
      });
    } catch {
      await ctx.answerCallbackQuery({ text: t('comps_leave_error', locale) });
    }
  });
}
