/**
 * Rally alerts — Stage 3. Grouped list (New / Earlier): actionable rows
 * (challenge, friend request) mutate local state inline; informational
 * rows are display-only. Mock data lives in this file (per project
 * workflow). New alert kinds get APPENDED.
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Feather } from '@expo/vector-icons';
import { Btn, Card, useFonts2 } from '@/components/ui';
import { color, radius, space } from '@/theme/tokens';
import { fmtDate, fmtRel } from '@/i18n';

/* ------------------------------------------------------------------ */
/* Mock data — actor names are UGC → never localized.                  */
/* ------------------------------------------------------------------ */
type AlertKind =
  | 'challenge' | 'friend_request'
  | 'like' | 'comment' | 'mention' | 'reminder' | 'birthday' | 'opponent_available';

type ActionStatus = 'pending' | 'accepted' | 'declined';

interface AlertItem {
  id: string;
  kind: AlertKind;
  group: 'new' | 'earlier';
  actor?: string;
  minutesAgo: number;
  status?: ActionStatus;
  reminderTime?: Date;
}

const INITIAL_ALERTS: AlertItem[] = [
  { id: 'a1', kind: 'challenge', group: 'new', actor: 'Sam Ortiz', minutesAgo: 12, status: 'pending' },
  { id: 'a2', kind: 'friend_request', group: 'new', actor: 'Elif Aydın', minutesAgo: 40, status: 'pending' },
  { id: 'a3', kind: 'reminder', group: 'new', minutesAgo: 55, reminderTime: new Date(2026, 6, 19, 18, 0) },
  { id: 'a4', kind: 'like', group: 'new', actor: 'Lena Kovač', minutesAgo: 70 },
  { id: 'a5', kind: 'opponent_available', group: 'earlier', actor: 'Nadia Petrova', minutesAgo: 6 * 60 },
  { id: 'a6', kind: 'comment', group: 'earlier', actor: 'Marco Ruiz', minutesAgo: 9 * 60 },
  { id: 'a7', kind: 'mention', group: 'earlier', actor: 'Tomasz Sikora', minutesAgo: 26 * 60 },
  { id: 'a8', kind: 'birthday', group: 'earlier', actor: 'Aisha Rahman', minutesAgo: 30 * 60 },
  { id: 'a9', kind: 'friend_request', group: 'earlier', actor: 'Jon Beck', minutesAgo: 48 * 60, status: 'accepted' },
];

const ICON: Record<AlertKind, keyof typeof Feather.glyphMap> = {
  challenge: 'zap',
  friend_request: 'user-plus',
  reminder: 'clock',
  like: 'thumbs-up',
  comment: 'message-circle',
  mention: 'at-sign',
  birthday: 'gift',
  opponent_available: 'users',
};

const ACTIONABLE: AlertKind[] = ['challenge', 'friend_request'];
const PENDING_TONE: AlertKind[] = ['challenge', 'friend_request', 'reminder'];

function relMinutes(minutesAgo: number) {
  if (minutesAgo < 60) return fmtRel(-minutesAgo, 'minute');
  if (minutesAgo < 60 * 24) return fmtRel(-Math.round(minutesAgo / 60), 'hour');
  return fmtRel(-Math.round(minutesAgo / (60 * 24)), 'day');
}

/* ------------------------------------------------------------------ */
/* Row                                                                  */
/* ------------------------------------------------------------------ */
function IconChip({ kind }: { kind: AlertKind }) {
  const amber = PENDING_TONE.includes(kind);
  return (
    <View style={[st.chip, { backgroundColor: amber ? color.amberSoft : color.courtSoft }]}>
      <Feather name={ICON[kind]} size={16} color={amber ? color.amber : color.court} />
    </View>
  );
}

function AlertText({ item }: { item: AlertItem }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const line = (() => {
    switch (item.kind) {
      case 'challenge': return t('alert_challenge', { name: item.actor });
      case 'friend_request': return t('alert_friend_request', { name: item.actor });
      case 'like': return t('alert_like', { name: item.actor });
      case 'comment': return t('alert_comment', { name: item.actor });
      case 'mention': return t('alert_mention', { name: item.actor });
      case 'birthday': return t('alert_birthday', { name: item.actor });
      case 'opponent_available': return t('alert_opponent_available', { name: item.actor });
      case 'reminder': return t('alert_reminder', {
        time: fmtDate(item.reminderTime!, { hour: '2-digit', minute: '2-digit', hour12: false }),
      });
    }
  })();
  return (
    <Text style={[st.line, { fontFamily: f.body }]}>{line}</Text>
  );
}

function AlertRow({ item, onAccept, onDecline }: {
  item: AlertItem; onAccept: (id: string) => void; onDecline: (id: string) => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const actionable = ACTIONABLE.includes(item.kind);
  return (
    <View style={st.row}>
      <View style={st.rowTop}>
        <IconChip kind={item.kind} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AlertText item={item} />
          <Text style={[st.meta, { fontFamily: f.body }]}>{relMinutes(item.minutesAgo)}</Text>
        </View>
        {item.group === 'new' ? <View style={st.unreadDot} /> : null}
      </View>

      {actionable && item.status === 'pending' ? (
        <View style={st.actionsRow}>
          <Btn label={item.kind === 'challenge' ? t('accept') : t('accept_generic')} kind="court" onPress={() => onAccept(item.id)} />
          <Btn label={t('decline')} kind="ghost" onPress={() => onDecline(item.id)} />
        </View>
      ) : null}

      {actionable && item.status && item.status !== 'pending' ? (
        <View style={st.strip}>
          <View style={[st.pulse, { backgroundColor: item.status === 'accepted' ? color.win : color.loss }]} />
          <Text style={[st.stripText, { fontFamily: f.bodyMed }]}>
            {item.status === 'accepted'
              ? (item.kind === 'challenge' ? t('challenge_accepted_strip') : t('friend_accepted_strip', { name: item.actor }))
              : t('decline')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Section                                                              */
/* ------------------------------------------------------------------ */
function Section({ title, items, onAccept, onDecline }: {
  title: string; items: AlertItem[]; onAccept: (id: string) => void; onDecline: (id: string) => void;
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
              <AlertRow item={item} onAccept={onAccept} onDecline={onDecline} />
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
  const [alerts, setAlerts] = useState(INITIAL_ALERTS);

  const setStatus = (id: string, status: ActionStatus) =>
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));

  const newItems = alerts.filter((a) => a.group === 'new');
  const earlierItems = alerts.filter((a) => a.group === 'earlier');

  return (
    <View>
      <Section
        title={t('group_new')}
        items={newItems}
        onAccept={(id) => setStatus(id, 'accepted')}
        onDecline={(id) => setStatus(id, 'declined')}
      />
      <Section
        title={t('group_earlier')}
        items={earlierItems}
        onAccept={(id) => setStatus(id, 'accepted')}
        onDecline={(id) => setStatus(id, 'declined')}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ */
const CHIP_SIZE = 36;
const ROW_INDENT = CHIP_SIZE + space.md;

const st = StyleSheet.create({
  sectionTitle: { fontSize: 13, color: color.ink2, marginTop: space.md, marginBottom: 10 },
  divider: { borderTopWidth: 1, borderTopColor: color.line, paddingTop: space.md },

  row: {},
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  chip: { width: CHIP_SIZE, height: CHIP_SIZE, borderRadius: CHIP_SIZE / 2, alignItems: 'center', justifyContent: 'center' },
  line: { fontSize: 13.5, color: color.ink, lineHeight: 19 },
  meta: { fontSize: 11.5, color: color.ink3, marginTop: 2 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.court, marginTop: 5 },

  actionsRow: { flexDirection: 'row', gap: space.sm, marginTop: space.sm + 2, marginStart: ROW_INDENT },
  strip: { flexDirection: 'row', alignItems: 'center', gap: space.sm + 1, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderStyle: 'dashed', borderRadius: 11, paddingVertical: space.sm + 1, paddingHorizontal: space.md - 1, marginTop: space.sm + 2, marginStart: ROW_INDENT },
  pulse: { width: 8, height: 8, borderRadius: 4 },
  stripText: { fontSize: 12.5, color: color.ink2, flex: 1, lineHeight: 18 },
});
