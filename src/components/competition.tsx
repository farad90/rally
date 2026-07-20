/**
 * Rally Competitions tab shell — v2 IA (v2 doc §4.2, "action-first, not
 * format-first"): Needs-you → Playing → Organizing (role-gated) →
 * Discover strip → History, with a format filter row as a lens above
 * the sections. Hosts LadderView for the one real competition; Table/
 * Bracket renderers are stubs until Stage 3's competition-page work adds
 * their data. Mock data lives in this file (per project workflow).
 */
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Card, Chip, ChipRow, useFonts2 } from '@/components/ui';
import { AVATAR, ENTRIES, LadderView, STANDINGS, UPCOMING_FIXTURES, YOU_ENTRY_ID } from '@/components/ladder';
import { COMPETITION } from '@/components/feed';
import { findOpponent, latestMessage, useChatStore } from '@/store/chat';
import { color, radius, shadow, space } from '@/theme/tokens';
import { fmtNum } from '@/i18n';

/* ------------------------------------------------------------------ */
/* Mock data — competition/club names are UGC → never localized.       */
/* ------------------------------------------------------------------ */
type FormatFilter = 'fmt_all' | 'fmt_ladders' | 'fmt_tournaments' | 'fmt_leagues' | 'fmt_team' | 'fmt_box';
const FORMAT_KEYS: FormatFilter[] = ['fmt_all', 'fmt_ladders', 'fmt_tournaments', 'fmt_leagues', 'fmt_team', 'fmt_box'];

/** Mock: whether the viewer holds an organizer/club role anywhere. Stage 3
 *  doesn't have a persisted role/session yet — the Me tab's role pill is
 *  a local demo cycle, not shared app state. */
const HAS_ORGANIZER_ROLE = true;

const ORGANIZING = [
  { id: 'o1', name: 'Bayview Padel Ladder', unscheduled: 12 },
];

interface DiscoverItem { id: string; name: string; sportKey: 'sport_tennis' | 'sport_padel'; format: Exclude<FormatFilter, 'fmt_all'>; }
const DISCOVER: DiscoverItem[] = [
  { id: 'd1', name: 'Spring Doubles Open', sportKey: 'sport_tennis', format: 'fmt_tournaments' },
  { id: 'd2', name: 'Metro Padel League', sportKey: 'sport_padel', format: 'fmt_leagues' },
];

/* ------------------------------------------------------------------ */
/* Needs-you                                                           */
/* ------------------------------------------------------------------ */
function NeedsYou() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const conversations = useChatStore((s) => s.conversations);
  const messages = useChatStore((s) => s.messages);
  const needsSchedule = conversations.filter((c) => {
    const m = latestMessage(messages, c.id);
    return m?.kind === 'schedule_proposal' && m.schedule?.status === 'pending';
  });

  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('needs_you_title')}</Text>
      {needsSchedule.length === 0 ? (
        <Card>
          <View style={st.emptyRow}>
            <Feather name="check-circle" size={16} color={color.win} />
            <Text style={[st.emptyText, { fontFamily: f.body }]}>{t('needs_you_empty')}</Text>
          </View>
        </Card>
      ) : (
        <Card>
          <View style={{ padding: space.md, gap: space.md }}>
            {needsSchedule.map((conversation, i) => {
              const opponent = findOpponent(conversation.opponentId!)!;
              return (
                <View key={conversation.id} style={[st.needsRow, i > 0 && st.needsRowDivider]}>
                  <View style={[st.pulse, { backgroundColor: color.amber }]} />
                  <Text style={[st.needsText, { fontFamily: f.bodyMed }]}>
                    {t('waiting_schedule')} · {opponent.name}
                  </Text>
                  <Pressable
                    style={st.needsBtn}
                    onPress={() => router.push({ pathname: '/chat/[id]', params: { id: conversation.id } })}
                  >
                    <Text style={[st.needsBtnText, { fontFamily: f.bodyBold }]}>{t('schedule_now')}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </Card>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Playing                                                              */
/* ------------------------------------------------------------------ */
function PlayingCard() {
  const { t } = useTranslation();
  const f = useFonts2();
  const [expanded, setExpanded] = useState(false);
  const you = STANDINGS.find((s) => s.entryId === YOU_ENTRY_ID)!;
  const nextFixture = UPCOMING_FIXTURES[0];
  const nextOpponentId = nextFixture?.entryIds.find((id) => id !== YOU_ENTRY_ID);
  const nextOpponent = nextOpponentId ? ENTRIES.find((e) => e.id === nextOpponentId) : undefined;
  const moveWord = you.movement.dir === 'up' ? t('moved_up', { n: fmtNum(you.movement.n) })
    : you.movement.dir === 'down' ? t('moved_down', { n: fmtNum(you.movement.n) })
      : t('no_move');

  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('playing_title')}</Text>
      <Pressable onPress={() => setExpanded((e) => !e)}>
        <Card>
          <View style={{ padding: space.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Text numberOfLines={1} style={[st.playingName, { fontFamily: f.bodyBold, flex: 1 }]}>{COMPETITION.name}</Text>
              <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={color.ink3} />
            </View>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
              <View style={st.miniChip}><Text style={st.miniChipText}>{t('sport_tennis')}</Text></View>
              <View style={st.miniChip}><Text style={st.miniChipText}>{t('fmt_ladders')}</Text></View>
            </View>
            <Text style={[st.statusLine, { fontFamily: f.body }]}>
              {t('rank_no', { n: fmtNum(you.rank) })} · {moveWord}
              {nextOpponent ? ` · ${t('vs')} ${nextOpponent.name}` : ''}
            </Text>
          </View>
        </Card>
      </Pressable>
      {expanded ? <LadderView /> : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Organizing (role-gated)                                              */
/* ------------------------------------------------------------------ */
function Organizing() {
  const { t } = useTranslation();
  const f = useFonts2();
  if (!HAS_ORGANIZER_ROLE) return null;
  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('organizing_title')}</Text>
      <Card>
        <View style={{ padding: space.md, gap: space.md }}>
          {ORGANIZING.map((org, i) => (
            <View key={org.id} style={[st.orgRow, i > 0 && st.needsRowDivider]}>
              <View style={st.orgIcon}><Feather name="settings" size={15} color={color.amber} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={[st.playingName, { fontFamily: f.bodyBold }]}>{org.name}</Text>
                <Text style={[st.orgPulse, { fontFamily: f.body }]}>
                  {t('organizing_pulse', { n: fmtNum(org.unscheduled) })}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Discover strip                                                       */
/* ------------------------------------------------------------------ */
function DiscoverStrip({ items }: { items: DiscoverItem[] }) {
  const { t } = useTranslation();
  const f = useFonts2();
  if (items.length === 0) return null;
  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('discover_title')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: 2 }}>
        {items.map((item) => (
          <View key={item.id} style={[st.discoverCard, shadow.card]}>
            <Text numberOfLines={2} style={[st.discoverName, { fontFamily: f.bodyBold }]}>{item.name}</Text>
            <Text style={[st.discoverMeta, { fontFamily: f.body }]}>{t(item.sportKey)} · {t(item.format)}</Text>
          </View>
        ))}
      </ScrollView>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* History                                                              */
/* ------------------------------------------------------------------ */
function History() {
  const { t } = useTranslation();
  const f = useFonts2();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen((o) => !o)} style={st.historyHead}>
        <Text style={[st.sectionTitle, { fontFamily: f.bodyBold, marginTop: 0, marginBottom: 0 }]}>{t('history_title')}</Text>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={color.ink3} />
      </Pressable>
      {open ? (
        <Card>
          <View style={st.emptyRow}>
            <Text style={[st.emptyText, { fontFamily: f.body }]}>{t('history_empty')}</Text>
          </View>
        </Card>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Screen                                                               */
/* ------------------------------------------------------------------ */
export function CompetitionsScreen() {
  const { t } = useTranslation();
  const [format, setFormat] = useState<FormatFilter>('fmt_all');

  const showLadder = format === 'fmt_all' || format === 'fmt_ladders';
  const discoverItems = DISCOVER.filter((d) => format === 'fmt_all' || format === d.format);

  return (
    <View>
      <ChipRow>
        {FORMAT_KEYS.map((k) => (
          <Chip key={k} label={t(k)} active={format === k} onPress={() => setFormat(k)} />
        ))}
      </ChipRow>

      <NeedsYou />
      {showLadder ? <PlayingCard /> : null}
      <Organizing />
      <DiscoverStrip items={discoverItems} />
      <History />
    </View>
  );
}

/* ------------------------------------------------------------------ */
const st = StyleSheet.create({
  sectionTitle: { fontSize: 13, color: color.ink2, marginTop: space.md, marginBottom: 10 },

  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  emptyText: { fontSize: 13, color: color.ink2, flex: 1 },

  needsRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  needsRowDivider: { borderTopWidth: 1, borderTopColor: color.line, paddingTop: space.md },
  pulse: { width: 8, height: 8, borderRadius: 4 },
  needsText: { fontSize: 13, color: color.ink, flex: 1 },
  needsBtn: { backgroundColor: color.court, borderRadius: radius.chip, paddingVertical: 7, paddingHorizontal: 12 },
  needsBtnText: { fontSize: 12, color: color.white },

  playingName: { fontSize: 14, color: color.ink },
  miniChip: { backgroundColor: color.courtSoft, borderRadius: radius.tag, paddingVertical: 3, paddingHorizontal: 8 },
  miniChipText: { fontSize: 10.5, color: color.court },
  statusLine: { fontSize: 12.5, color: color.ink2, marginTop: 8 },

  orgRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  orgIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: color.amberSoft, alignItems: 'center', justifyContent: 'center' },
  orgPulse: { fontSize: 12, color: color.ink2, marginTop: 2 },

  discoverCard: {
    width: 152, backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.module, padding: space.md, gap: 6,
  },
  discoverName: { fontSize: 13, color: color.ink, lineHeight: 17 },
  discoverMeta: { fontSize: 11, color: color.ink3 },

  historyHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.md, marginBottom: 10 },
});
