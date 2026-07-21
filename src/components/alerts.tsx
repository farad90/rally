/**
 * Rally alerts — Stage 7.5 deliverable 4d. Real data replaces the Stage 3
 * mock wholesale: incoming pending challenges (`GET /me/challenges`),
 * actionable (Accept/Decline call the real respond endpoint).
 *
 * Dropped, not faked: `like`/`comment`/`mention`/`reminder`/`birthday`/
 * `opponent_available` had zero backend data source (no likes/comments/
 * mentions/birthdays exist anywhere in the schema — the Activity/
 * Notification Engine only ever emits challenge/result/relationship/
 * membership events, per `api/src/notifications/notifications.service.ts`'s
 * actual call sites).
 *
 * `friend_request` is ALSO dropped, for a real reason found while wiring:
 * `GET /follows/followers` (the only followers-listing endpoint) hardcodes
 * `status: 'active'` in its query (`api/src/social/follows.service.ts`) —
 * there is no endpoint anywhere that lists PENDING follow requests
 * targeting a user. Accept/decline endpoints exist, but nothing surfaces
 * which follow ids need a response. Adding a 4th backend endpoint for
 * this wasn't part of the minimal-endpoints scope already agreed for this
 * stage (GET /me/competitions, GET /me/challenges, GET /communities) — so
 * this is flagged here and left for a future pass rather than silently
 * expanding that scope or shipping a store function that would always
 * return empty.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Feather } from '@expo/vector-icons';
import { Btn, Card, useFonts2 } from '@/components/ui';
import { color, space } from '@/theme/tokens';
import { fmtRel } from '@/i18n';
import { useCompetitionsStore } from '@/store/competitions';

interface AlertItem {
  id: string;
  createdAt: number;
  name: string | null;
}

function relFromEpoch(ms: number): string {
  const minutesAgo = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (minutesAgo < 60) return fmtRel(-minutesAgo, 'minute');
  if (minutesAgo < 60 * 24) return fmtRel(-Math.round(minutesAgo / 60), 'hour');
  return fmtRel(-Math.round(minutesAgo / (60 * 24)), 'day');
}
function isNew(ms: number): boolean {
  return Date.now() - ms < 24 * 60 * 60 * 1000;
}

/* ------------------------------------------------------------------ */
/* Row                                                                  */
/* ------------------------------------------------------------------ */
function AlertRow({ item, busy, onAccept, onDecline }: {
  item: AlertItem; busy: boolean; onAccept: () => void; onDecline: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <View>
      <View style={st.rowTop}>
        <View style={st.chip}>
          <Feather name="zap" size={16} color={color.amber} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[st.line, { fontFamily: f.body }]}>{t('alert_challenge', { name: item.name ?? '' })}</Text>
          <Text style={[st.meta, { fontFamily: f.body }]}>{relFromEpoch(item.createdAt)}</Text>
        </View>
        {isNew(item.createdAt) ? <View style={st.unreadDot} /> : null}
      </View>
      <View style={st.actionsRow}>
        <Btn label={t('accept')} kind={busy ? 'ghost' : 'court'} onPress={busy ? undefined : onAccept} />
        <Btn label={t('decline')} kind="ghost" onPress={busy ? undefined : onDecline} />
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Section                                                              */
/* ------------------------------------------------------------------ */
function Section({ title, items, busyId, onAccept, onDecline }: {
  title: string; items: AlertItem[]; busyId: string | null;
  onAccept: (item: AlertItem) => void; onDecline: (item: AlertItem) => void;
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
  const myChallenges = useCompetitionsStore((s) => s.myChallenges);
  const fetchMyChallenges = useCompetitionsStore((s) => s.fetchMyChallenges);
  const respondToChallenge = useCompetitionsStore((s) => s.respondToChallenge);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    fetchMyChallenges('pending').catch(() => {});
  }, [fetchMyChallenges]);

  const items: AlertItem[] = myChallenges
    .filter((c) => c.direction === 'incoming' && c.status === 'pending')
    .map((c) => ({ id: c.id, createdAt: new Date(c.createdAt).getTime(), name: c.opponentName }))
    .sort((a, b) => b.createdAt - a.createdAt);

  const respond = async (item: AlertItem, accept: boolean) => {
    setBusyId(item.id);
    try {
      await respondToChallenge(item.id, accept);
    } catch {
      // network/validation errors are already toasted by the api client
    } finally {
      setBusyId(null);
    }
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

  const newItems = items.filter((i) => isNew(i.createdAt));
  const earlierItems = items.filter((i) => !isNew(i.createdAt));

  return (
    <View>
      <Section title={t('group_new')} items={newItems} busyId={busyId} onAccept={(i) => respond(i, true)} onDecline={(i) => respond(i, false)} />
      <Section title={t('group_earlier')} items={earlierItems} busyId={busyId} onAccept={(i) => respond(i, true)} onDecline={(i) => respond(i, false)} />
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
  chip: { width: CHIP_SIZE, height: CHIP_SIZE, borderRadius: CHIP_SIZE / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: color.amberSoft },
  line: { fontSize: 13.5, color: color.ink, lineHeight: 19 },
  meta: { fontSize: 11.5, color: color.ink3, marginTop: 2 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.court, marginTop: 5 },

  actionsRow: { flexDirection: 'row', gap: space.sm, marginTop: space.sm + 2, marginStart: ROW_INDENT },

  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  emptyText: { fontSize: 13, color: color.ink2, flex: 1 },
});
