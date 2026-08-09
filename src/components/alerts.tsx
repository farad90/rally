/**
 * Rally alerts — Roadmap V2 A4: reads the real Activity/Notification
 * pipeline (`GET /me/notifications`) instead of hitting `GET /me/challenges`
 * directly. `NotificationEvent.params` never carries a display name (every
 * param is an id — see `api/src/notifications/notifications.service.ts`'s
 * call sites), so a `notif_challenge_received` row is still cross-referenced
 * against `useCompetitionsStore.myChallenges` (already fetched for the
 * Accept/Decline action) purely to resolve the opponent's name for as long
 * as that challenge is still pending — once it's been responded to
 * elsewhere, the row falls back to the generic, name-free `notif_*` copy.
 * Read/unread is now `NotificationEvent.readAt`, not the old 24h-old
 * heuristic; tapping a non-actionable row (or resolving a challenge one)
 * marks it read via `POST /me/notifications/:id/read`.
 *
 * UX Reset Phase 2 (§24) — tapping a row now also navigates to the
 * relevant object, via `resolveNotificationTarget` below. Params are
 * whatever the backend's own `notify()` call site happened to pass —
 * confirmed by reading every real emission site in `api/src/` before
 * building this, not guessed. Deliberately NOT wired for the
 * `notif_{like,comment,comment_mention,comment_reply,comment_like}_new`
 * family — their natural target is a specific Activity's comment thread,
 * and this app has no per-activity permalink screen for a real user yet
 * (only the bot's headless `card-render/[activityId]` kiosk route renders
 * a single card) — building one is real, separate follow-up work, not a
 * routing tweak. Those keep today's mark-read-only behavior.
 * `notif_challenge_received` is unaffected — already fully actionable
 * inline (Accept/Decline), its row intentionally has no `onPress` at all.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Card, useFonts2 } from '@/components/ui';
import { color, space } from '@/theme/tokens';
import { fmtRel } from '@/i18n';
import { useCompetitionsStore } from '@/store/competitions';
import { useNotificationsStore } from '@/store/notifications';
import { resolveContact, useChatStore } from '@/store/chat';

interface AlertItem {
  id: string;
  templateKey: string;
  createdAt: number;
  read: boolean;
  name: string | null;
  challengeId: string | null;
  params: Record<string, unknown>;
}

const CHAT_ROUTED_KEYS = new Set([
  'notif_friendly_match_proposed',
  'notif_friendly_match_accepted',
  'notif_friendly_match_declined',
  'notif_friendly_match_expired',
]);

const COMPETITION_ROUTED_KEYS = new Set([
  'notif_registration_joined',
  'notif_registration_requested',
  'notif_registration_approved',
  'notif_registration_declined',
  'notif_waitlist_promoted',
  'notif_fixture_scheduled',
  'notif_match_result_confirmed',
  'notif_fixture_needs_review',
  'notif_result_awaiting_confirmation',
  'notif_result_disputed',
  'notif_challenge_accepted',
]);

/** Pure-ish route resolver (the one async branch — training-request — is
 *  the same resolveContact -> openOrCreateDm chain app/coach/[id].tsx's
 *  own "Contact" button already uses, no new primitive). Returns without
 *  navigating for any templateKey/param shape it doesn't recognize —
 *  never throws, a tap on an unroutable row is just a no-op past markRead. */
async function goToNotificationTarget(
  item: AlertItem,
  router: ReturnType<typeof useRouter>,
) {
  const p = item.params;
  if (CHAT_ROUTED_KEYS.has(item.templateKey)) {
    const conversationId = p.conversationId as string | undefined;
    if (conversationId) router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    return;
  }
  if (COMPETITION_ROUTED_KEYS.has(item.templateKey)) {
    const competitionId = p.competitionId as string | undefined;
    if (competitionId) router.push({ pathname: '/competition/[id]', params: { id: competitionId } });
    return;
  }
  if (item.templateKey === 'notif_membership_approved') {
    const communityId = p.communityId as string | undefined;
    if (communityId) router.push({ pathname: '/community/[id]', params: { id: communityId } });
    return;
  }
  if (item.templateKey === 'notif_training_request') {
    const fromUserId = p.fromUserId as string | undefined;
    if (!fromUserId) return;
    try {
      const contact = await resolveContact(fromUserId);
      const conversationId = await useChatStore.getState().openOrCreateDm(contact);
      router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch {
      // network/validation errors are already toasted by the api client
    }
  }
}

function relFromEpoch(ms: number): string {
  const minutesAgo = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (minutesAgo < 60) return fmtRel(-minutesAgo, 'minute');
  if (minutesAgo < 60 * 24) return fmtRel(-Math.round(minutesAgo / 60), 'hour');
  return fmtRel(-Math.round(minutesAgo / (60 * 24)), 'day');
}

/* ------------------------------------------------------------------ */
/* Row                                                                  */
/* ------------------------------------------------------------------ */
function AlertRow({ item, busy, onAccept, onDecline, onPress }: {
  item: AlertItem; busy: boolean; onAccept: () => void; onDecline: () => void; onPress: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const actionable = item.challengeId !== null;
  const isChallenge = item.templateKey === 'notif_challenge_received';
  const label = isChallenge && item.name
    ? t('alert_challenge', { name: item.name })
    : t(item.templateKey);
  return (
    <Pressable onPress={actionable ? undefined : onPress}>
      <View style={st.rowTop}>
        <View style={[st.chip, { backgroundColor: isChallenge ? color.amberSoft : color.courtSoft }]}>
          <Feather name={isChallenge ? 'zap' : 'bell'} size={16} color={isChallenge ? color.amber : color.court} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[st.line, { fontFamily: f.body }]}>{label}</Text>
          <Text style={[st.meta, { fontFamily: f.body }]}>{relFromEpoch(item.createdAt)}</Text>
        </View>
        {!item.read ? <View style={st.unreadDot} /> : null}
      </View>
      {actionable ? (
        <View style={st.actionsRow}>
          <Btn label={t('accept')} kind={busy ? 'ghost' : 'court'} onPress={busy ? undefined : onAccept} />
          <Btn label={t('decline')} kind="ghost" onPress={busy ? undefined : onDecline} />
        </View>
      ) : null}
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* Section                                                              */
/* ------------------------------------------------------------------ */
function Section({ title, items, busyId, onAccept, onDecline, onPress }: {
  title: string; items: AlertItem[]; busyId: string | null;
  onAccept: (item: AlertItem) => void; onDecline: (item: AlertItem) => void; onPress: (item: AlertItem) => void;
}) {
  const f = useFonts2();
  if (items.length === 0) return null;
  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{title}</Text>
      <Card>
        <View style={{ padding: space.md, gap: space.md }}>
          {items.map((item, i) => (
            <View key={item.id} style={i > 0 ? st.divider : undefined}>
              <AlertRow
                item={item}
                busy={busyId === item.id}
                onAccept={() => onAccept(item)}
                onDecline={() => onDecline(item)}
                onPress={() => onPress(item)}
              />
            </View>
          ))}
        </View>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Screen                                                               */
/* ------------------------------------------------------------------ */
export function AlertsScreen() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const myChallenges = useCompetitionsStore((s) => s.myChallenges);
  const fetchMyChallenges = useCompetitionsStore((s) => s.fetchMyChallenges);
  const respondToChallenge = useCompetitionsStore((s) => s.respondToChallenge);
  const notifications = useNotificationsStore((s) => s.items);
  const fetchNotifications = useNotificationsStore((s) => s.fetchNotifications);
  const markRead = useNotificationsStore((s) => s.markRead);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    fetchMyChallenges('pending').catch(() => {});
    fetchNotifications().catch(() => {});
  }, [fetchMyChallenges, fetchNotifications]);

  const pendingIncoming = new Map(
    myChallenges
      .filter((c) => c.direction === 'incoming' && c.status === 'pending')
      .map((c) => [c.id, c] as const),
  );

  const items: AlertItem[] = notifications
    .map((n) => {
      const challengeId = n.templateKey === 'notif_challenge_received'
        ? (n.params.challengeId as string | undefined) ?? null
        : null;
      const challenge = challengeId ? pendingIncoming.get(challengeId) : undefined;
      return {
        id: n.id,
        templateKey: n.templateKey,
        createdAt: new Date(n.createdAt).getTime(),
        read: n.readAt !== null,
        name: challenge?.opponentName ?? null,
        challengeId: challenge ? challengeId : null,
        params: n.params,
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt);

  const respond = async (item: AlertItem, accept: boolean) => {
    if (!item.challengeId) return;
    setBusyId(item.id);
    try {
      await respondToChallenge(item.challengeId, accept);
      await markRead(item.id).catch(() => {});
    } catch {
      // network/validation errors are already toasted by the api client
    } finally {
      setBusyId(null);
    }
  };

  const view = async (item: AlertItem) => {
    if (!item.read) await markRead(item.id).catch(() => {});
    await goToNotificationTarget(item, router);
  };

  if (items.length === 0) {
    return (
      <Card>
        <View style={st.emptyRow}>
          <Feather name="check-circle" size={16} color={color.win} />
          <Text style={[st.emptyText, { fontFamily: f.body }]}>{t('needs_you_empty')}</Text>
        </View>
      </Card>
    );
  }

  const newItems = items.filter((i) => !i.read);
  const earlierItems = items.filter((i) => i.read);

  return (
    <View>
      <Section title={t('group_new')} items={newItems} busyId={busyId} onAccept={(i) => respond(i, true)} onDecline={(i) => respond(i, false)} onPress={view} />
      <Section title={t('group_earlier')} items={earlierItems} busyId={busyId} onAccept={(i) => respond(i, true)} onDecline={(i) => respond(i, false)} onPress={view} />
    </View>
  );
}

/* ------------------------------------------------------------------ */
const CHIP_SIZE = 36;
const ROW_INDENT = CHIP_SIZE + space.md;

const st = StyleSheet.create({
  sectionTitle: { fontSize: 13, color: color.ink2, marginTop: space.md, marginBottom: 10 },
  divider: { borderTopWidth: 1, borderTopColor: color.line, paddingTop: space.md },

  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  chip: { width: CHIP_SIZE, height: CHIP_SIZE, borderRadius: CHIP_SIZE / 2, alignItems: 'center', justifyContent: 'center' },
  line: { fontSize: 13.5, color: color.ink, lineHeight: 19 },
  meta: { fontSize: 11.5, color: color.ink3, marginTop: 2 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.court, marginTop: 5 },

  actionsRow: { flexDirection: 'row', gap: space.sm, marginTop: space.sm + 2, marginStart: ROW_INDENT },

  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  emptyText: { fontSize: 13, color: color.ink2, flex: 1 },
});
