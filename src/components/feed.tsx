/**
 * Rally feed — the whole domain lives in THIS file (per project workflow):
 * mock data + all 8 card types + the Feed list. New card types get APPENDED.
 *
 * Card types (rally-ux-ui-system.md §6):
 * 1 MatchResult · 2 ChallengeRequest · 3 AcceptedChallenge · 4 ScheduledMatch
 * 5 Event · 6 Poll · 7 Announcement · 8 WorldNews
 */
import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { ActionBar, Avatar, Btn, Card, CtxChip, Kicker, LtrRow, RoleChip, useFonts2 } from '@/components/ui';
import { color, radius, space } from '@/theme/tokens';
import { fmtDate, fmtNum, fmtRel } from '@/i18n';
import {
  Conversation, PendingChallenge, VENUES, findOpponent, latestMessage, slotDate, useChatStore,
} from '@/store/chat';

/* ------------------------------------------------------------------ */
/* Mock data — names/venues/competition titles are UGC → never localized. */
/* ------------------------------------------------------------------ */
/** v2: a stand-in for a real CompetitionConfig ref (src/types/engine.ts).
 *  Single source of truth — ladder.tsx and store/chat.ts both import
 *  this instead of holding their own copy of the name. */
export const COMPETITION = { id: 'c1', name: 'Metro Singles Ladder', type: 'ladder' as const };

type FeedItem =
  | { id: string; kind: 'match' }
  | { id: string; kind: 'challenge' }
  | { id: string; kind: 'accepted' }
  | { id: string; kind: 'scheduled' }
  | { id: string; kind: 'event' }
  | { id: string; kind: 'poll' }
  | { id: string; kind: 'announcement' }
  | { id: string; kind: 'news' };

const FEED: FeedItem[] = [
  { id: '1', kind: 'match' },
  { id: '2', kind: 'challenge' },
  { id: '3', kind: 'accepted' },
  { id: '4', kind: 'scheduled' },
  { id: '5', kind: 'event' },
  { id: '6', kind: 'poll' },
  { id: '7', kind: 'announcement' },
  { id: '8', kind: 'news' },
];

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */
function Head({ initials, tone, title, meta, ctx, role }: {
  initials?: string; tone?: string; title: React.ReactNode; meta: string; ctx?: string;
  role?: 'player' | 'org' | 'club';
}) {
  const f = useFonts2();
  return (
    <View style={st.head}>
      {initials ? <Avatar initials={initials} tone={tone} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
          <Text style={[st.name, { fontFamily: f.bodyBold }]}>{title}</Text>
          {role ? <RoleChip kind={role} /> : null}
        </View>
        <Text style={[st.meta, { fontFamily: f.body }]}>{meta}</Text>
      </View>
      {ctx ? <CtxChip label={ctx} /> : null}
    </View>
  );
}

/** Same unit-picking as src/components/alerts.tsx's relFromEpoch — real
 *  Activity.createdAt timestamps can be hours/days old, unlike the mock
 *  cards' hardcoded small deltas, so a single 'minute' unit reads absurd
 *  ("3313 min. ago"). */
function relFromIso(iso: string): string {
  const minutesAgo = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutesAgo < 60) return fmtRel(-minutesAgo, 'minute');
  if (minutesAgo < 60 * 24) return fmtRel(-Math.round(minutesAgo / 60), 'hour');
  return fmtRel(-Math.round(minutesAgo / (60 * 24)), 'day');
}

function useCountdown(minutesFromNow: number) {
  const { t } = useTranslation();
  const [end] = useState(() => Date.now() + minutesFromNow * 60000);
  const [, tick] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(iv);
  }, []);
  const ms = Math.max(0, end - Date.now());
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return t('cd_tpl', { h: fmtNum(h), m: fmtNum(m) });
}

/* ------------------------------------------------------------------ */
/* 1 · Match result                                                    */
/* ------------------------------------------------------------------ */
/** A resolved competitor — UGC name, never localized. Shared by
 *  MatchResultCard/ChallengeCard/AcceptedCard's real-data path
 *  (api/src/activity/activity.service.ts's ActivityCardParticipant). */
export interface CardParticipant { name: string; initials: string; tone: string; rank?: number; }

/**
 * Stage 8 Phase B — real data replaces the Stage 2 mock literals below when
 * `data` is passed (the headless card-render route always passes it; the
 * Home feed mock never does — same component, two callers, per CLAUDE.md's
 * "reuse the real card component" rule). The decorative photo strip and
 * rank-move line have no real counterpart yet (no photo uploads, no
 * rank-history tracking — APP-BACKEND-WIRED.md finding #7) so they're
 * mock-only, not faked for real Activities.
 */
export interface MatchResultCardData {
  winner: CardParticipant; loser: CardParticipant;
  sets: Array<{ a: number; b: number }>;
  competitionName?: string | null; createdAt?: string;
}

export function MatchResultCard({ data }: { data?: MatchResultCardData } = {}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const winner = data?.winner ?? { name: 'Lena Kovač', initials: 'LK', tone: 'a2' };
  const loser = data?.loser ?? { name: 'Marco Ruiz', initials: 'MR', tone: 'a3' };
  const sets = data ? data.sets : [{ a: 6, b: 4 }, { a: 3, b: 6 }, { a: 7, b: 5 }];
  const ctxName = data ? (data.competitionName ?? undefined) : COMPETITION.name;
  const meta = data
    ? [data.createdAt ? relFromIso(data.createdAt) : null, data.competitionName]
        .filter(Boolean).join(' · ')
    : `${fmtRel(-2, 'hour')} · Riverside Racket Club`;
  return (
    <Card>
      <Head initials={winner.initials} tone={winner.tone} title={winner.name} role="player" meta={meta} ctx={ctxName} />
      <View style={st.body}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={[st.side, st.sideWin]}>
            <Avatar initials={winner.initials} tone={winner.tone} ring="win" />
            <Text style={[st.pname, { fontFamily: f.bodyBold }]}>{winner.name}</Text>
            <View style={[st.tag, { backgroundColor: color.win }]}>
              <Text style={[st.tagText, { color: color.white, fontFamily: f.bodyBold }]}>{t('winner')}</Text>
            </View>
          </View>
          <View style={{ justifyContent: 'center' }}>
            <Text style={[st.vs, { fontFamily: f.display }]}>{t('vs')}</Text>
          </View>
          <View style={[st.side, st.sideLose]}>
            <Avatar initials={loser.initials} tone={loser.tone} />
            <Text style={[st.pname, { fontFamily: f.bodyBold }]}>{loser.name}</Text>
            <View style={[st.tag, { backgroundColor: color.lossSoft }]}>
              <Text style={[st.tagText, { color: color.loss, fontFamily: f.bodyBold }]}>{t('defeated')}</Text>
            </View>
          </View>
        </View>

        {/* Scoreline — LTR island (scoreboard convention) */}
        <LtrRow style={{ justifyContent: 'center', gap: 6, marginTop: 12 }}>
          {sets.map((s, i) => (
            <View key={i} style={st.set}>
              <Text style={[st.setNum, { color: s.a > s.b ? color.win : color.ink }]}>{fmtNum(s.a)}</Text>
              <Text style={[st.setNum, { color: color.ink3 }]}>{fmtNum(s.b)}</Text>
            </View>
          ))}
        </LtrRow>

        {!data ? (
          <>
            <View style={st.rankMove}>
              <Feather name="arrow-up" size={14} color={color.win} />
              <Text style={[st.rankMoveText, { fontFamily: f.bodyMed }]}>
                {t('rank_move', { name: 'Lena', n: fmtNum(3), rank: fmtNum(4) })}
              </Text>
            </View>

            {/* Photo strip (mock tiles) */}
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 12 }}>
              <View style={[st.photo, { backgroundColor: '#17755C' }]} />
              <View style={[st.photo, { backgroundColor: '#B4652A' }]} />
              <View style={[st.photo, { backgroundColor: '#27536B', alignItems: 'center', justifyContent: 'center' }]}>
                <Text style={{ fontFamily: 'Archivo_700Bold', color: color.white, fontSize: 15 }}>+{fmtNum(3)}</Text>
              </View>
            </View>
          </>
        ) : null}
      </View>
      <ActionBar likes={data ? 0 : 128} comments={data ? 0 : 24} />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 2 · Challenge request                                               */
/* ------------------------------------------------------------------ */
export interface ChallengeCardData {
  challenger: CardParticipant; challenged: CardParticipant;
  competitionName?: string | null; createdAt?: string; respondBy?: string;
}

export function ChallengeCard({ data }: { data?: ChallengeCardData } = {}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const cd = useCountdown(17 * 60 + 42); // mock-only — see below
  const [state, setState] = useState<'open' | 'accepted' | 'declined'>('open');
  const challenger = data?.challenger ?? { name: 'Aisha Rahman', initials: 'AR', tone: 'a5', rank: 9 };
  const challenged = data?.challenged ?? { name: 'Sam Ortiz', initials: 'SO', tone: 'a1', rank: 7 };
  const meta = data
    ? [data.createdAt ? relFromIso(data.createdAt) : null, data.competitionName]
        .filter(Boolean).join(' · ')
    : `${fmtRel(-38, 'minute')} · ${COMPETITION.name}`;
  return (
    <Card>
      <Kicker icon="zap" label={t('kicker_challenge')} />
      <Head title={t('challenge_line', { a: challenger.name, b: challenged.name })} meta={meta} />
      <View style={st.body}>
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 14 }}>
          <View style={st.duelP}>
            <Avatar initials={challenger.initials} tone={challenger.tone} size={54} />
            <Text style={[st.pname, { fontFamily: f.bodyBold }]}>{challenger.name}</Text>
            {challenger.rank != null ? <Text style={[st.meta, { fontFamily: f.body }]}>{t('rank_no', { n: fmtNum(challenger.rank) })}</Text> : null}
          </View>
          <View style={st.bolt}><Feather name="zap" size={16} color={color.ink} /></View>
          <View style={st.duelP}>
            <Avatar initials={challenged.initials} tone={challenged.tone} size={54} />
            <Text style={[st.pname, { fontFamily: f.bodyBold }]}>{challenged.name}</Text>
            {challenged.rank != null ? <Text style={[st.meta, { fontFamily: f.body }]}>{t('rank_no', { n: fmtNum(challenged.rank) })}</Text> : null}
          </View>
        </View>

        {/* A static screenshot can't tick — real data shows the fixed
            deadline instead of the mock's live countdown. */}
        <View style={st.countdown}>
          <Feather name="clock" size={14} color={color.amber} />
          <Text style={[st.countdownText, { fontFamily: f.bodyMed }]}>
            {data
              ? (data.respondBy ? t('respond_by', { date: fmtDate(new Date(data.respondBy), { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) }) : '')
              : t('remaining', { t: cd })}
          </Text>
        </View>

        {!data && state !== 'open' ? (
          <View style={[st.strip, { marginTop: 12 }]}>
            <View style={[st.pulse, { backgroundColor: state === 'accepted' ? color.win : color.loss }]} />
            <Text style={[st.stripText, { fontFamily: f.bodyMed }]}>
              {state === 'accepted' ? t('challenge_accepted_strip') : t('decline')}
            </Text>
          </View>
        ) : !data ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <Btn label={t('accept')} kind="court" onPress={() => setState('accepted')} />
            <Btn label={t('decline')} kind="ghost" onPress={() => setState('declined')} />
          </View>
        ) : null}
      </View>
      <ActionBar likes={data ? 0 : 17} comments={data ? 0 : 5} />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 3 · Accepted challenge                                              */
/* ------------------------------------------------------------------ */
export interface AcceptedCardData {
  challenger: CardParticipant; challenged: CardParticipant;
  competitionName?: string | null; createdAt?: string;
}

export function AcceptedCard({ data }: { data?: AcceptedCardData } = {}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const a = data?.challenger ?? { name: 'Nadia Petrova', initials: 'NP', tone: 'a6' };
  const b = data?.challenged ?? { name: 'Jon Beck', initials: 'JB', tone: 'a4' };
  const meta = data
    ? [data.createdAt ? relFromIso(data.createdAt) : null, data.competitionName]
        .filter(Boolean).join(' · ')
    : `${fmtRel(-1, 'hour')} · Bayview Padel Ladder`;
  return (
    <Card>
      <Head initials={a.initials} tone={a.tone} role="player"
        title={t('accepted_line', { a: a.name, b: b.name })}
        meta={meta} />
      <View style={st.body}>
        <View style={st.strip}>
          <View style={[st.pulse, { backgroundColor: color.amber }]} />
          <Text style={[st.stripText, { fontFamily: f.bodyMed }]}>{t('waiting_schedule')}</Text>
        </View>
      </View>
      <ActionBar likes={data ? 0 : 9} />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 4 · Scheduled match                                                 */
/* ------------------------------------------------------------------ */
function ScheduledCard() {
  const { t } = useTranslation();
  const f = useFonts2();
  const day = new Date(2026, 0, 26);
  return (
    <Card>
      <Kicker icon="calendar" label={t('kicker_scheduled')} />
      <Head title="Marco Ruiz — Elif Aydın" meta={`${COMPETITION.name} · Court 2, Club Pinehurst`} ctx={COMPETITION.name} />
      <View style={st.body}>
        <View style={st.fixture}>
          <View style={st.fixtureTop}>
            <View>
              <Text style={[st.fixDay, { fontFamily: f.display }]}>
                {fmtDate(day, { weekday: 'short', day: 'numeric', month: 'long' })}
              </Text>
              <Text style={st.fixTime}>
                {fmtDate(new Date(2026, 0, 26, 18, 0), { hour: '2-digit', minute: '2-digit', hour12: false })}
                {' – '}
                {fmtDate(new Date(2026, 0, 26, 19, 30), { hour: '2-digit', minute: '2-digit', hour12: false })}
              </Text>
            </View>
            <View style={st.wx}>
              <Feather name="sun" size={14} color={color.amber} />
              <Text style={[st.wxText, { fontFamily: f.bodyMed }]}>{t('weather', { deg: fmtNum(21) })}</Text>
            </View>
          </View>
          <View style={st.mapStrip}>
            <View style={st.pin}>
              <Feather name="map-pin" size={12} color={color.ball} />
              <Text style={[st.pinText, { fontFamily: f.bodyBold }]}>Club Pinehurst · Court 2</Text>
            </View>
          </View>
          <View style={st.fixActions}>
            <Pressable style={st.fixBtn}>
              <Feather name="calendar" size={14} color={color.court} />
              <Text style={[st.fixBtnText, { fontFamily: f.bodyBold }]}>{t('add_cal')}</Text>
            </Pressable>
            <View style={st.fixDivider} />
            <Pressable style={st.fixBtn}>
              <Feather name="navigation" size={14} color={color.court} />
              <Text style={[st.fixBtnText, { fontFamily: f.bodyBold }]}>{t('directions')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
      <ActionBar likes={31} comments={8} />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 5 · Event                                                           */
/* ------------------------------------------------------------------ */
function EventCard() {
  const { t } = useTranslation();
  const f = useFonts2();
  const [rsvp, setRsvp] = useState<'none' | 'in' | 'out'>('none');
  return (
    <Card>
      <Head initials="CP" tone="a3" role="org" title="Club Pinehurst"
        meta={`${fmtRel(-5, 'hour')} · ${t('posted_event')}`} />
      <View style={st.body}>
        <View style={st.eventHero}>
          <View style={st.eventRing} />
          <Text style={[st.eventType, { fontFamily: f.bodyBold }]}>Padel · 8P</Text>
          <Text style={[st.eventTitle, { fontFamily: f.display }]}>Sunset Padel Night</Text>
          <View style={{ flexDirection: 'row', gap: 14, marginTop: 9 }}>
            <View style={st.eDetail}>
              <Feather name="calendar" size={12} color="rgba(255,255,255,.85)" />
              <Text style={[st.eDetailText, { fontFamily: f.bodyMed }]}>
                {fmtDate(new Date(2026, 0, 31, 17, 0), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}
              </Text>
            </View>
            <View style={st.eDetail}>
              <Feather name="map-pin" size={12} color="rgba(255,255,255,.85)" />
              <Text style={[st.eDetailText, { fontFamily: f.bodyMed }]}>Bayview Courts</Text>
            </View>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
          <View style={{ flexDirection: 'row' }}>
            {(['LK', 'TS', 'AR', 'NP'] as const).map((ini, i) => (
              <View key={ini} style={[i > 0 && { marginStart: -8 }, st.stackAv]}>
                <Avatar initials={ini} tone={(['a2', 'a4', 'a5', 'a6'] as const)[i]} size={28} />
              </View>
            ))}
          </View>
          <Text style={[st.meta, { fontFamily: f.bodyMed, color: color.ink2 }]}>
            {t('spots_filled', { filled: fmtNum(6), total: fmtNum(8) })}
          </Text>
        </View>

        {rsvp === 'none' ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <Btn label={t('going')} kind="court" onPress={() => setRsvp('in')} />
            <Btn label={t('not_going')} kind="ghost" onPress={() => setRsvp('out')} />
          </View>
        ) : (
          <View style={[st.strip, { marginTop: 12 }]}>
            <View style={[st.pulse, { backgroundColor: rsvp === 'in' ? color.win : color.ink3 }]} />
            <Text style={[st.stripText, { fontFamily: f.bodyMed }]}>
              {rsvp === 'in' ? t('youre_in', { n: fmtNum(7), total: fmtNum(8) }) : t('marked_out')}
            </Text>
          </View>
        )}
      </View>
      <ActionBar likes={54} comments={12} />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 6 · Poll (results reveal after voting — prevents herding)           */
/* ------------------------------------------------------------------ */
function PollCard() {
  const { t } = useTranslation();
  const f = useFonts2();
  const [voted, setVoted] = useState<number | null>(null);
  const opts: Array<{ label: string; pct: number }> = [
    { label: 'Friday evening', pct: 46 },
    { label: 'Saturday morning', pct: 33 },
    { label: 'Sunday morning', pct: 21 },
  ];
  return (
    <Card>
      <Head initials="MO" tone="a1" role="org" title="Metro Ladder Admins"
        meta={`${fmtRel(-1, 'day')} · ${t('poll_meta')}`} ctx={COMPETITION.name} />
      <View style={st.body}>
        {/* Poll question is UGC — stays in its original language */}
        <Text style={[st.pollQ, { fontFamily: f.bodyBold }]}>
          What day should the spring tournament start?
        </Text>
        <View style={{ gap: 8, marginTop: 10 }}>
          {opts.map((o, i) => (
            <Pressable key={i} disabled={voted != null} onPress={() => setVoted(i)}
              style={[st.opt, voted === i && { borderColor: color.court }]}>
              {voted != null && (
                <View style={[st.optFill, { width: `${o.pct}%` as const }]} />
              )}
              <Text style={[st.optLabel, { fontFamily: f.bodyMed }]}>
                {o.label}{voted === i ? '  ✓' : ''}
              </Text>
              {voted != null && (
                <Text style={st.optPct}>{fmtNum(o.pct / 100, { style: 'percent' } as Intl.NumberFormatOptions)}</Text>
              )}
            </Pressable>
          ))}
        </View>
        <Text style={[st.pollMeta, { fontFamily: f.body }]}>
          {t('votes', { n: fmtNum(112 + (voted != null ? 1 : 0)) })} · {t('ends_in', { n: fmtNum(2) })}
        </Text>
      </View>
      <ActionBar likes={21} comments={36} />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 7 · Organizer announcement                                          */
/* ------------------------------------------------------------------ */
function AnnouncementCard() {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <Card railColor={color.amber}>
      <Kicker icon="volume-2" label={t('kicker_announcement')} />
      <Head initials="CP" tone="a3" role="club" title="Club Pinehurst"
        meta={`${fmtRel(-1, 'day')} · ${t('to_members')}`} />
      <View style={st.body}>
        {/* Announcement body is UGC — original language */}
        <Text style={[st.textBody, { fontFamily: f.body }]}>
          Courts 3 and 4 will be resurfaced 2–5 February. Ladder matches on those
          days move to Bayview Courts — bookings transfer automatically.
        </Text>
      </View>
      <ActionBar likes={44} comments={7} />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 8 · World news (opt-in, transparency footnote)                      */
/* ------------------------------------------------------------------ */
function NewsCard() {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <Card railColor="#4A6FA5">
      <Kicker icon="globe" label={t('kicker_news')} />
      <View style={st.body}>
        <View style={st.newsThumb}>
          <Text style={[st.newsHeadline, { fontFamily: f.displayMed }]}>
            Melbourne week two: the four semifinalists, and how they got there
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 }}>
          <Feather name="info" size={12} color={color.ink3} />
          <Text style={[st.newsNote, { fontFamily: f.body }]}>{t('news_note')}</Text>
        </View>
      </View>
      <ActionBar likes={203} comments={67} />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Stage 4 · Dynamic activity cards — driven by the chat store          */
/* (src/store/chat.ts) instead of static mock data. Pre-accept challenges */
/* are resolved right on the card (v2 §6.2: no conversation exists yet); */
/* everything past acceptance is a pointer into the chat thread, where   */
/* the actual schedule/score actions live as structured messages.        */
/* ------------------------------------------------------------------ */
function PendingChallengeCard({ pending }: { pending: PendingChallenge }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const respondToChallenge = useChatStore((s) => s.respondToChallenge);
  const opponent = findOpponent(pending.opponentId)!;

  return (
    <Card>
      <Kicker icon="zap" label={t('kicker_challenge')} />
      <Head title={t('you_challenged_line', { name: opponent.name })}
        meta={`${fmtRel(0, 'minute')} · ${COMPETITION.name}`} />
      <View style={st.body}>
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 14 }}>
          <View style={st.duelP}>
            <Avatar initials="ME" tone="a1" size={54} />
            <Text style={[st.pname, { fontFamily: f.bodyBold }]}>{t('you_tag')}</Text>
          </View>
          <View style={st.bolt}><Feather name="zap" size={16} color={color.ink} /></View>
          <View style={st.duelP}>
            <Avatar initials={opponent.initials} tone={opponent.tone} size={54} />
            <Text style={[st.pname, { fontFamily: f.bodyBold }]}>{opponent.name}</Text>
          </View>
        </View>
        <View style={[st.strip, { marginTop: 14 }]}>
          <View style={[st.pulse, { backgroundColor: color.amber }]} />
          <Text style={[st.stripText, { fontFamily: f.bodyMed }]}>
            {t('waiting_response', { name: opponent.name })}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <Btn label={t('sim_accepts')} kind="court" onPress={() => respondToChallenge(pending.id, true)} />
          <Btn label={t('sim_declines')} kind="ghost" onPress={() => respondToChallenge(pending.id, false)} />
        </View>
      </View>
    </Card>
  );
}

function ConversationCard({ conversation }: { conversation: Conversation }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const messages = useChatStore((s) => s.messages);
  const opponent = findOpponent(conversation.opponentId!)!;
  const message = latestMessage(messages, conversation.id);
  const openThread = () => router.push({ pathname: '/chat/[id]', params: { id: conversation.id } });

  if (!message) return null;

  if (message.kind === 'schedule_proposal' && message.schedule!.status === 'pending') {
    return (
      <Card>
        <Head initials={opponent.initials} tone={opponent.tone} role="player"
          title={t('opponent_accepted_your_challenge', { name: opponent.name })}
          meta={`${fmtRel(0, 'minute')} · ${COMPETITION.name}`} />
        <View style={st.body}>
          <View style={st.strip}>
            <View style={[st.pulse, { backgroundColor: color.amber }]} />
            <Text style={[st.stripText, { fontFamily: f.bodyMed }]}>{t('waiting_schedule')}</Text>
          </View>
          <View style={{ marginTop: 12 }}>
            <Btn label={t('schedule_now')} kind="court" onPress={openThread} />
          </View>
        </View>
      </Card>
    );
  }

  if (message.kind === 'schedule_proposal' && message.schedule!.status === 'accepted') {
    const sch = message.schedule!;
    const venue = VENUES.find((v) => v.id === sch.venueId)!;
    const date = slotDate(sch.dayOffset!, sch.hour!);
    return (
      <Card>
        <Kicker icon="calendar" label={t('kicker_scheduled')} />
        <Head title={`${t('you_tag')} — ${opponent.name}`} meta={`${COMPETITION.name} · ${sch.court}, ${venue.name}`} ctx={COMPETITION.name} />
        <View style={st.body}>
          <View style={st.fixture}>
            <View style={st.fixtureTop}>
              <View>
                <Text style={[st.fixDay, { fontFamily: f.display }]}>
                  {fmtDate(date, { weekday: 'short', day: 'numeric', month: 'long' })}
                </Text>
                <Text style={st.fixTime}>
                  {fmtDate(date, { hour: '2-digit', minute: '2-digit', hour12: false })}
                </Text>
              </View>
            </View>
            <View style={st.mapStrip}>
              <View style={st.pin}>
                <Feather name="map-pin" size={12} color={color.ball} />
                <Text style={[st.pinText, { fontFamily: f.bodyBold }]}>{venue.name} · {sch.court}</Text>
              </View>
            </View>
          </View>
          <View style={{ marginTop: 12 }}>
            <Btn label={t('report_score_btn')} kind="court" onPress={openThread} />
          </View>
        </View>
      </Card>
    );
  }

  const sc = message.score!;
  if (sc.status === 'pending') {
    return (
      <Card>
        <Head initials={opponent.initials} tone={opponent.tone} role="player"
          title={`${t('you_tag')} — ${opponent.name}`}
          meta={`${fmtRel(0, 'minute')} · ${COMPETITION.name}`} />
        <View style={st.body}>
          <LtrRow style={{ justifyContent: 'center', gap: 6 }}>
            {sc.sets.map((s, i) => (
              <View key={i} style={st.set}>
                <Text style={[st.setNum, { color: s.you > s.opp ? color.win : color.ink }]}>{fmtNum(s.you)}</Text>
                <Text style={[st.setNum, { color: color.ink3 }]}>{fmtNum(s.opp)}</Text>
              </View>
            ))}
          </LtrRow>
          <View style={[st.strip, { marginTop: 12 }]}>
            <View style={[st.pulse, { backgroundColor: color.amber }]} />
            <Text style={[st.stripText, { fontFamily: f.bodyMed }]}>
              {t('waiting_confirm', { name: opponent.name })}
            </Text>
          </View>
          <View style={{ marginTop: 12 }}>
            <Btn label={t('sim_confirm')} kind="court" onPress={openThread} />
          </View>
        </View>
      </Card>
    );
  }

  // confirmed → published MatchResult
  const winner = sc.youWon ? t('you_tag') : opponent.name;
  const loser = sc.youWon ? opponent.name : t('you_tag');
  const winTone = sc.youWon ? 'a1' : opponent.tone;
  const loseTone = sc.youWon ? opponent.tone : 'a1';
  const winInitials = sc.youWon ? 'ME' : opponent.initials;
  const loseInitials = sc.youWon ? opponent.initials : 'ME';
  return (
    <Card>
      <Head initials={winInitials} tone={winTone} title={`${t('you_tag')} — ${opponent.name}`} role="player"
        meta={`${fmtRel(0, 'minute')} · ${COMPETITION.name}`} ctx={COMPETITION.name} />
      <View style={st.body}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={[st.side, st.sideWin]}>
            <Avatar initials={winInitials} tone={winTone} ring="win" />
            <Text style={[st.pname, { fontFamily: f.bodyBold }]}>{winner}</Text>
            <View style={[st.tag, { backgroundColor: color.win }]}>
              <Text style={[st.tagText, { color: color.white, fontFamily: f.bodyBold }]}>{t('winner')}</Text>
            </View>
          </View>
          <View style={{ justifyContent: 'center' }}>
            <Text style={[st.vs, { fontFamily: f.display }]}>{t('vs')}</Text>
          </View>
          <View style={[st.side, st.sideLose]}>
            <Avatar initials={loseInitials} tone={loseTone} />
            <Text style={[st.pname, { fontFamily: f.bodyBold }]}>{loser}</Text>
            <View style={[st.tag, { backgroundColor: color.lossSoft }]}>
              <Text style={[st.tagText, { color: color.loss, fontFamily: f.bodyBold }]}>{t('defeated')}</Text>
            </View>
          </View>
        </View>
        <LtrRow style={{ justifyContent: 'center', gap: 6, marginTop: 12 }}>
          {sc.sets.map((s, i) => {
            const a = sc.youWon ? s.you : s.opp;
            const b = sc.youWon ? s.opp : s.you;
            return (
              <View key={i} style={st.set}>
                <Text style={[st.setNum, { color: a > b ? color.win : color.ink }]}>{fmtNum(a)}</Text>
                <Text style={[st.setNum, { color: color.ink3 }]}>{fmtNum(b)}</Text>
              </View>
            );
          })}
        </LtrRow>
      </View>
      <ActionBar likes={0} comments={0} />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Feed list                                                           */
/* ------------------------------------------------------------------ */
const RENDERERS: Record<FeedItem['kind'], React.ComponentType> = {
  match: MatchResultCard,
  challenge: ChallengeCard,
  accepted: AcceptedCard,
  scheduled: ScheduledCard,
  event: EventCard,
  poll: PollCard,
  announcement: AnnouncementCard,
  news: NewsCard,
};

type ListRow =
  | { rowId: string; dynamic: 'pending'; pending: PendingChallenge }
  | { rowId: string; dynamic: 'conversation'; conversation: Conversation }
  | { rowId: string; dynamic: false; kind: FeedItem['kind'] };

export function Feed({ header }: { header?: React.ReactElement }) {
  const { i18n } = useTranslation();
  const pendingChallenges = useChatStore((s) => s.pendingChallenges);
  const conversations = useChatStore((s) => s.conversations);
  const messages = useChatStore((s) => s.messages);

  // Only ladder-challenge/ad-hoc-match dms belong on the Home feed as
  // activity cards — coach dms and Partner Finder groups (Stage 5) are
  // real conversations but not part of this lifecycle, so they're
  // excluded here by checking the kind of their latest message.
  const matchConversations = conversations.filter((c) => {
    const m = latestMessage(messages, c.id);
    return m?.kind === 'schedule_proposal' || m?.kind === 'score_submission';
  });

  const data: ListRow[] = [
    ...pendingChallenges.map((pending): ListRow => ({ rowId: pending.id, dynamic: 'pending', pending })),
    ...matchConversations.map((conversation): ListRow => ({ rowId: conversation.id, dynamic: 'conversation', conversation })),
    ...FEED.map((f): ListRow => ({ rowId: f.id, dynamic: false, kind: f.kind })),
  ];

  return (
    <FlatList
      key={i18n.language}
      data={data}
      keyExtractor={(it) => it.rowId}
      ListHeaderComponent={header}
      renderItem={({ item }) => {
        if (item.dynamic === 'pending') return <PendingChallengeCard pending={item.pending} />;
        if (item.dynamic === 'conversation') return <ConversationCard conversation={item.conversation} />;
        const C = RENDERERS[item.kind];
        return <C />;
      }}
      contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: space.xl }}
      showsVerticalScrollIndicator={false}
    />
  );
}

/* ------------------------------------------------------------------ */
const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 13 },
  name: { fontSize: 14, color: color.ink },
  meta: { fontSize: 12, color: color.ink3, marginTop: 2 },
  body: { paddingHorizontal: 14, paddingTop: 12 },

  side: { flex: 1, alignItems: 'center', gap: 7, paddingVertical: 12, paddingHorizontal: 6, borderRadius: radius.module, borderWidth: 1, borderColor: color.line },
  sideWin: { borderColor: 'rgba(23,138,76,.35)', backgroundColor: color.winSoft },
  sideLose: { backgroundColor: '#FAFAF9' },
  pname: { fontSize: 12.5, color: color.ink, textAlign: 'center' },
  tag: { borderRadius: radius.tag, paddingVertical: 2.5, paddingHorizontal: 8 },
  tagText: { fontSize: 9.5, textTransform: 'uppercase', letterSpacing: 0.4 },
  vs: { fontSize: 11, color: color.ink3, letterSpacing: 1 },

  set: { backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: 9, paddingVertical: 6, paddingHorizontal: 9, alignItems: 'center', gap: 3 },
  setNum: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 14, lineHeight: 16 },

  rankMove: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: color.winSoft, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 11, marginTop: 12 },
  rankMoveText: { fontSize: 12.5, color: color.win, flex: 1 },

  photo: { flex: 1, height: 84, borderRadius: 11 },

  duelP: { alignItems: 'center', gap: 6, width: 108 },
  bolt: { width: 36, height: 36, borderRadius: 18, backgroundColor: color.ball, alignItems: 'center', justifyContent: 'center' },
  countdown: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: color.amberSoft, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12, marginTop: 14 },
  countdownText: { fontSize: 12.5, color: color.amber },

  strip: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderStyle: 'dashed', borderRadius: 11, paddingVertical: 10, paddingHorizontal: 12 },
  pulse: { width: 8, height: 8, borderRadius: 4 },
  stripText: { fontSize: 12.5, color: color.ink2, flex: 1, lineHeight: 18 },

  fixture: { borderWidth: 1, borderColor: color.line, borderRadius: radius.module, overflow: 'hidden' },
  fixtureTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 13, backgroundColor: '#FAFBF9' },
  fixDay: { fontSize: 15, color: color.ink },
  fixTime: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 12.5, color: color.court, marginTop: 3, writingDirection: 'ltr' },
  wx: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: color.paper, borderRadius: radius.chip, paddingVertical: 6, paddingHorizontal: 11 },
  wxText: { fontSize: 12, color: color.ink2 },
  mapStrip: { height: 72, backgroundColor: '#DDE5DC', borderTopWidth: 1, borderTopColor: color.line, alignItems: 'center', justifyContent: 'center' },
  pin: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: color.ink, borderRadius: radius.chip, paddingVertical: 5, paddingHorizontal: 10 },
  pinText: { fontSize: 11, color: color.white },
  fixActions: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: color.line, backgroundColor: color.card },
  fixBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 11 },
  fixBtnText: { fontSize: 12.5, color: color.court },
  fixDivider: { width: 1, backgroundColor: color.line },

  eventHero: { backgroundColor: color.court, borderRadius: radius.module, padding: 14, overflow: 'hidden' },
  eventRing: { position: 'absolute', top: -34, end: -34, width: 130, height: 130, borderRadius: 65, borderWidth: 2, borderColor: 'rgba(216,242,75,.5)' },
  eventType: { fontSize: 10, color: color.ball, textTransform: 'uppercase', letterSpacing: 1 },
  eventTitle: { fontSize: 19, color: color.white, marginTop: 5 },
  eDetail: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  eDetailText: { fontSize: 12, color: 'rgba(255,255,255,.85)' },
  stackAv: { borderWidth: 2, borderColor: color.card, borderRadius: 16 },

  pollQ: { fontSize: 14, color: color.ink, lineHeight: 20 },
  opt: { borderWidth: 1, borderColor: color.line, borderRadius: 11, paddingVertical: 11, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', overflow: 'hidden', backgroundColor: color.card },
  optFill: { position: 'absolute', start: 0, top: 0, bottom: 0, backgroundColor: color.courtSoft },
  optLabel: { fontSize: 13.5, color: color.ink },
  optPct: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 12, color: color.ink2 },
  pollMeta: { fontSize: 11.5, color: color.ink3, marginTop: 10 },

  textBody: { fontSize: 14, color: color.ink, lineHeight: 21 },

  newsThumb: { height: 108, borderRadius: 12, backgroundColor: '#27536B', justifyContent: 'flex-end', padding: 12 },
  newsHeadline: { fontSize: 14, color: color.white, lineHeight: 19 },
  newsNote: { fontSize: 11, color: color.ink3, flex: 1, lineHeight: 16 },
});
