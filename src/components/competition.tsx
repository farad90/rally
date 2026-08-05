/**
 * Rally Competitions tab shell — Stage 7.5 deliverable 4b. Needs-you /
 * Playing / Organizing now read real data (`GET /me/competitions`, `GET
 * /me/challenges`, real chat conversations) instead of the Stage 3 mock
 * arrays. History stays as a static empty-state card (unchanged from
 * Stage 3 — nothing to wire).
 *
 * Discover strip (Roadmap V2 follow-up) — was dropped entirely at Stage
 * 7.5 for the same honest reason ("no real competition-discovery/search
 * endpoint — a mock discover list would be pure demo data with nothing
 * behind it"). `GET /competitions` now exists (see
 * src/queries/discover-competitions.ts), so this is real: standalone and
 * public-community competitions the caller isn't already playing/
 * organizing, per the v2 IA's own Needs-you → Playing → Organizing →
 * Discover → History ordering.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Card, Chip, ChipRow, useFonts2 } from '@/components/ui';
import { findPerson, latestMessage, useChatStore } from '@/store/chat';
import { useCompetitionsStore } from '@/store/competitions';
import { useDiscoverCompetitionsQuery } from '@/queries/discover-competitions';
import { MyCompetitionSummary } from '@/api/types';
import { color, radius, shadow, space } from '@/theme/tokens';

type FormatFilter = 'fmt_all' | 'fmt_ladders' | 'fmt_tournaments' | 'fmt_leagues' | 'fmt_team' | 'fmt_box';
const FORMAT_KEYS: FormatFilter[] = ['fmt_all', 'fmt_ladders', 'fmt_tournaments', 'fmt_leagues', 'fmt_team', 'fmt_box'];

function matchesFormat(c: MyCompetitionSummary, format: FormatFilter): boolean {
  if (format === 'fmt_all') return true;
  if (format === 'fmt_ladders') return c.formatType === 'ladder';
  if (format === 'fmt_tournaments') return c.formatType === 'bracket' || c.formatType === 'pool' || c.formatType === 'custom';
  if (format === 'fmt_leagues') return c.formatType === 'league';
  if (format === 'fmt_team') return c.formatType === 'team';
  if (format === 'fmt_box') return c.formatType === 'box';
  return false;
}

/* ------------------------------------------------------------------ */
/* Needs-you — merges two real "needs a response from you" sources:     */
/* an incoming pending Challenge (respond), and a pending schedule       */
/* card in an existing conversation (schedule). Both drive the same     */
/* per-ladder state machine v2.2 §13.3 describes for the Telegram bot.   */
/* ------------------------------------------------------------------ */
function NeedsYou() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const conversations = useChatStore((s) => s.conversations);
  const messages = useChatStore((s) => s.messages);
  const fetchConversations = useChatStore((s) => s.fetchConversations);
  const myChallenges = useCompetitionsStore((s) => s.myChallenges);
  const fetchMyChallenges = useCompetitionsStore((s) => s.fetchMyChallenges);
  const respondToChallenge = useCompetitionsStore((s) => s.respondToChallenge);
  const [responding, setResponding] = useState<string | null>(null);

  useEffect(() => {
    fetchConversations().catch(() => {});
    fetchMyChallenges('pending').catch(() => {});
  }, [fetchConversations, fetchMyChallenges]);

  const needsSchedule = conversations.filter((c) => {
    const m = latestMessage(messages, c.id);
    return m?.kind === 'schedule_proposal' && m.schedule?.status === 'pending';
  });
  const incomingChallenges = myChallenges.filter((c) => c.direction === 'incoming' && c.status === 'pending');

  const onRespond = async (challengeId: string, accept: boolean) => {
    setResponding(challengeId);
    try {
      await respondToChallenge(challengeId, accept);
    } catch {
      // network/validation errors are already toasted by the api client
    } finally {
      setResponding(null);
    }
  };

  const isEmpty = needsSchedule.length === 0 && incomingChallenges.length === 0;

  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('needs_you_title')}</Text>
      {isEmpty ? (
        <Card>
          <View style={st.emptyRow}>
            <Feather name="check-circle" size={16} color={color.win} />
            <Text style={[st.emptyText, { fontFamily: f.body }]}>{t('needs_you_empty')}</Text>
          </View>
        </Card>
      ) : (
        <Card>
          <View style={{ padding: space.md, gap: space.md }}>
            {incomingChallenges.map((challenge, i) => (
              <View key={challenge.id} style={[st.needsRow, i > 0 && st.needsRowDivider]}>
                <View style={[st.pulse, { backgroundColor: color.amber }]} />
                <Text style={[st.needsText, { fontFamily: f.bodyMed }]} numberOfLines={1}>
                  {t('kicker_challenge')} · {challenge.opponentName ?? ''}
                </Text>
                <Pressable
                  style={st.needsBtn}
                  disabled={responding === challenge.id}
                  onPress={() => onRespond(challenge.id, true)}
                >
                  <Text style={[st.needsBtnText, { fontFamily: f.bodyBold }]}>{t('accept_generic')}</Text>
                </Pressable>
                <Pressable
                  style={st.needsBtnGhost}
                  disabled={responding === challenge.id}
                  onPress={() => onRespond(challenge.id, false)}
                >
                  <Text style={[st.needsBtnGhostText, { fontFamily: f.bodyBold }]}>{t('decline')}</Text>
                </Pressable>
              </View>
            ))}
            {needsSchedule.map((conversation, i) => {
              const opponent = findPerson(conversation.opponentId ?? '');
              return (
                <View key={conversation.id} style={[st.needsRow, (i > 0 || incomingChallenges.length > 0) && st.needsRowDivider]}>
                  <View style={[st.pulse, { backgroundColor: color.amber }]} />
                  <Text style={[st.needsText, { fontFamily: f.bodyMed }]} numberOfLines={1}>
                    {t('waiting_schedule')}{opponent ? ` · ${opponent.name}` : ''}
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
function PlayingCompetitionCard({ competition }: { competition: MyCompetitionSummary }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();

  return (
    <Pressable onPress={() => router.push({ pathname: '/competition/[id]', params: { id: competition.id } })}>
      <Card>
        <View style={{ padding: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Text numberOfLines={1} style={[st.playingName, { fontFamily: f.bodyBold, flex: 1 }]}>{competition.name}</Text>
            <Feather name="chevron-right" size={16} color={color.ink3} />
          </View>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
            <View style={st.miniChip}><Text style={st.miniChipText}>{t(`sport_${competition.sportId}`)}</Text></View>
            <View style={st.miniChip}><Text style={st.miniChipText}>{t(`fmt_engine_${competition.formatType}`)}</Text></View>
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

function Playing({ items }: { items: MyCompetitionSummary[] }) {
  const { t } = useTranslation();
  const f = useFonts2();
  if (items.length === 0) return null;
  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('playing_title')}</Text>
      <View style={{ gap: space.sm }}>
        {items.map((c) => <PlayingCompetitionCard key={c.id} competition={c} />)}
      </View>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Organizing                                                           */
/* ------------------------------------------------------------------ */
function Organizing({ items }: { items: MyCompetitionSummary[] }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('organizing_title')}</Text>
      <Card>
        <View style={{ padding: space.md, gap: space.md }}>
          {items.map((org, i) => (
            <Pressable
              key={org.id}
              style={[st.orgRow, i > 0 && st.needsRowDivider]}
              onPress={() => router.push({ pathname: '/competition/[id]', params: { id: org.id } })}
            >
              <View style={st.orgIcon}><Feather name="settings" size={15} color={color.amber} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={[st.playingName, { fontFamily: f.bodyBold }]}>{org.name}</Text>
                <Text style={[st.orgPulse, { fontFamily: f.body }]}>
                  {t(`sport_${org.sportId}`)} · {t(`fmt_engine_${org.formatType}`)}
                </Text>
              </View>
              <Feather name="chevron-right" size={16} color={color.ink3} />
            </Pressable>
          ))}
          <Pressable
            style={[st.orgRow, items.length > 0 && st.needsRowDivider]}
            onPress={() => router.push('/competition/new')}
          >
            <View style={st.orgIcon}><Feather name="plus" size={15} color={color.court} /></View>
            <Text style={[st.playingName, { fontFamily: f.bodyBold, color: color.court }]}>{t('create_organizing_cta')}</Text>
          </Pressable>
        </View>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Discover — Roadmap V2 follow-up (see the file's own doc comment).    */
/* Excludes anything already in Playing/Organizing so this never just    */
/* re-lists the sections above it.                                      */
/* ------------------------------------------------------------------ */
function Discover({ excludeIds }: { excludeIds: Set<string> }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { data: all = [] } = useDiscoverCompetitionsQuery();
  const items = all.filter((c) => !excludeIds.has(c.id)).slice(0, 10);

  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('discover_title')}</Text>
      {items.length === 0 ? (
        <Card>
          <View style={st.emptyRow}>
            <Text style={[st.emptyText, { fontFamily: f.body }]}>{t('discover_empty')}</Text>
          </View>
        </Card>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {items.map((c) => (
            <Pressable
              key={c.id}
              style={[st.discoverCard, shadow.card]}
              onPress={() => router.push({ pathname: '/competition/[id]', params: { id: c.id } })}
            >
              <Text numberOfLines={1} style={[st.playingName, { fontFamily: f.bodyBold }]}>{c.name}</Text>
              <Text numberOfLines={1} style={[st.orgPulse, { fontFamily: f.body }]}>
                {t(`sport_${c.sportId}`)} · {t(`fmt_engine_${c.formatType}`)}
              </Text>
              {c.community ? (
                <Text numberOfLines={1} style={[st.orgPulse, { fontFamily: f.body, color: color.ink3 }]}>{c.community.name}</Text>
              ) : null}
            </Pressable>
          ))}
        </ScrollView>
      )}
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
  const mine = useCompetitionsStore((s) => s.mine);
  const fetchMine = useCompetitionsStore((s) => s.fetchMine);

  useEffect(() => {
    fetchMine().catch(() => {});
  }, [fetchMine]);

  const playing = mine.filter((c) => (c.role === 'player' || c.role === 'both') && matchesFormat(c, format));
  const organizing = mine.filter((c) => (c.role === 'organizer' || c.role === 'both') && matchesFormat(c, format));
  const mineIds = new Set(mine.map((c) => c.id));

  return (
    <View>
      <ChipRow>
        {FORMAT_KEYS.map((k) => (
          <Chip key={k} label={t(k)} active={format === k} onPress={() => setFormat(k)} />
        ))}
      </ChipRow>

      <NeedsYou />
      <Playing items={playing} />
      <Organizing items={organizing} />
      <Discover excludeIds={mineIds} />
      <History />
    </View>
  );
}

/* ------------------------------------------------------------------ */
const st = StyleSheet.create({
  sectionTitle: { fontSize: 13, color: color.ink2, marginTop: space.md, marginBottom: 10 },

  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  emptyText: { fontSize: 13, color: color.ink2, flex: 1 },

  discoverCard: { width: 200, backgroundColor: color.paper, borderRadius: radius.card, padding: space.md, gap: 2 },

  needsRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  needsRowDivider: { borderTopWidth: 1, borderTopColor: color.line, paddingTop: space.md },
  pulse: { width: 8, height: 8, borderRadius: 4 },
  needsText: { fontSize: 13, color: color.ink, flex: 1 },
  needsBtn: { backgroundColor: color.court, borderRadius: radius.chip, paddingVertical: 7, paddingHorizontal: 12 },
  needsBtnText: { fontSize: 12, color: color.white },
  needsBtnGhost: { borderWidth: 1, borderColor: color.line, borderRadius: radius.chip, paddingVertical: 7, paddingHorizontal: 12 },
  needsBtnGhostText: { fontSize: 12, color: color.ink2 },

  playingName: { fontSize: 14, color: color.ink },
  miniChip: { backgroundColor: color.courtSoft, borderRadius: radius.tag, paddingVertical: 3, paddingHorizontal: 8 },
  miniChipText: { fontSize: 10.5, color: color.court },

  orgRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  orgIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: color.amberSoft, alignItems: 'center', justifyContent: 'center' },
  orgPulse: { fontSize: 12, color: color.ink2, marginTop: 2 },

  historyHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.md, marginBottom: 10 },
});
