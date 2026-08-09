/**
 * Feed card renderers — split out of feed.tsx by Roadmap V2 B11 (split
 * god-files) once that file passed 1300 lines mixing two genuinely
 * different concerns: the individual card components (this file) and the
 * Feed screen's own list/pagination orchestration (feed.tsx). Same
 * multi-file-per-domain precedent already established for the
 * competition domain (competition-forms.tsx / competition-views.tsx) —
 * this is still the "feed" domain, not a one-file-per-component split.
 * feed.tsx re-exports `ActivityCard`/`COMPETITION` so neither of this
 * split's two external consumers (app/card-render/[activityId].tsx,
 * src/components/explore.tsx) needed a single import path changed.
 */
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ImageBackground, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { ActionBar, Avatar, Btn, Card, CtxChip, Kicker, LtrRow, RoleChip, TextField, useFonts2 } from '@/components/ui';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { CommentsModal } from '@/components/comments-modal';
import { color, radius, space } from '@/theme/tokens';
import { fmtDate, fmtNum, fmtRel } from '@/i18n';
import { apiFetch } from '@/api/client';
import { ApiError } from '@/api/errors';
import { ActivityCardData, LikeSummary, LikerDto, LikersPage } from '@/api/types';
import {
  Conversation, VENUES, findPerson, latestMessage, slotDate, useChatStore,
} from '@/store/chat';
import { useAuthStore } from '@/store/auth';
import { useFollowingQuery, useFollowMutation, useUnfollowMutation } from '@/queries/social';

/* ------------------------------------------------------------------ */
/* Mock data — names/venues/competition titles are UGC → never localized. */
/* ------------------------------------------------------------------ */
/** v2: a stand-in for a real CompetitionConfig ref (src/types/engine.ts).
 *  Single source of truth — ladder.tsx and store/chat.ts both import
 *  this instead of holding their own copy of the name. */
export const COMPETITION = { id: 'c1', name: 'Metro Singles Ladder', type: 'ladder' as const };

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */
function Head({ initials, tone, photoUrl, title, meta, ctx, role, userId }: {
  initials?: string; tone?: string; photoUrl?: string | null; title: React.ReactNode; meta: string; ctx?: string;
  role?: 'player' | 'org' | 'club'; userId?: string;
}) {
  const f = useFonts2();
  const router = useRouter();
  const body = (
    <View style={st.head}>
      {initials ? <Avatar initials={initials} tone={tone} photoUrl={photoUrl} /> : null}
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
  if (!userId) return body;
  return (
    <Pressable onPress={() => router.push({ pathname: '/profile/[userId]', params: { userId } })}>
      {body}
    </Pressable>
  );
}

/** Same unit-picking as src/components/alerts.tsx's relFromEpoch — real
 *  Activity.createdAt timestamps can be hours/days old, unlike the mock
 *  cards' hardcoded small deltas, so a single 'minute' unit reads absurd
 *  ("3313 min. ago"). */
export function relFromIso(iso: string): string {
  const minutesAgo = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutesAgo < 60) return fmtRel(-minutesAgo, 'minute');
  if (minutesAgo < 60 * 24) return fmtRel(-Math.round(minutesAgo / 60), 'hour');
  return fmtRel(-Math.round(minutesAgo / (60 * 24)), 'day');
}

function showActionError(err: unknown, title: string) {
  Alert.alert(title, err instanceof ApiError ? err.message : undefined);
}

/* ------------------------------------------------------------------ */
/* §14.4 — likes list modal. Tap-to-load-more (same affordance A9's       */
/* "Load earlier messages" already established), not infinite scroll.     */
/* Rally UX/Product PRD Phase 6 — both exported (were module-private):    */
/* no current call site outside this file needs them directly yet         */
/* (ActivityEngagement already uses them internally, and is itself        */
/* exported/reused by app/match/[id].tsx and app/event/[id].tsx), but      */
/* exporting them is what the roadmap explicitly asked for and costs       */
/* nothing — a future "who's going"-style list can reuse LikerRow's row   */
/* shape directly without going through the full engagement wrapper.      */
/* ------------------------------------------------------------------ */
export function LikerRow({ liker }: { liker: LikerDto }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const myUserId = useAuthStore((s) => s.user?.id);
  const { data: following = [] } = useFollowingQuery();
  const followMutation = useFollowMutation();
  const unfollowMutation = useUnfollowMutation();
  const [busy, setBusy] = useState(false);

  const myFollow = following.find((flw) => flw.followeeType === 'user' && flw.followeeUserId === liker.userId);
  const isMe = myUserId === liker.userId;

  const onToggleFollow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (myFollow) await unfollowMutation.mutateAsync(myFollow.id);
      else await followMutation.mutateAsync(liker.userId);
    } catch {
      // network/validation errors are already toasted by the api client
    } finally {
      setBusy(false);
    }
  };

  const followLabel = myFollow?.status === 'active' ? t('following_btn') : myFollow?.status === 'pending' ? t('follow_requested_btn') : t('follow_btn');

  return (
    <Pressable
      style={st.likerRow}
      onPress={() => router.push({ pathname: '/profile/[userId]', params: { userId: liker.userId } })}
    >
      <Avatar initials={liker.initials} tone={liker.tone} photoUrl={liker.avatarUrl} size={40} />
      <View style={{ flex: 1 }}>
        <Text style={[st.likerName, { fontFamily: f.bodyMed }]} numberOfLines={1}>{liker.name}</Text>
        <Text style={[st.likerUsername, { fontFamily: f.body }]} numberOfLines={1}>{`@${liker.username}`}</Text>
      </View>
      {!isMe ? (
        <Pressable
          style={[st.likerFollowBtn, myFollow?.status === 'active' && st.likerFollowBtnOn]}
          onPress={onToggleFollow}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={followLabel}
        >
          <Text style={[st.likerFollowText, { fontFamily: f.bodyBold }, myFollow?.status === 'active' && st.likerFollowTextOn]}>
            {busy ? '…' : followLabel}
          </Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

export function LikesListModal({ activityId, visible, onClose }: { activityId: string; visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const [likers, setLikers] = useState<LikerDto[] | null>(null);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadFirstPage = useCallback(async () => {
    setLoading(true);
    try {
      const page = await apiFetch<LikersPage>(`/activities/${activityId}/likes/list`);
      setLikers(page.items);
      setNextBefore(page.nextBefore);
    } catch {
      setLikers([]);
      setNextBefore(null);
    } finally {
      setLoading(false);
    }
  }, [activityId]);

  React.useEffect(() => {
    if (visible && likers == null) loadFirstPage();
  }, [visible, likers, loadFirstPage]);

  React.useEffect(() => {
    if (!visible) {
      setLikers(null);
      setNextBefore(null);
    }
  }, [visible]);

  const loadMore = async () => {
    if (!nextBefore || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await apiFetch<LikersPage>(
        `/activities/${activityId}/likes/list?before=${encodeURIComponent(nextBefore)}`,
      );
      setLikers((prev) => [...(prev ?? []), ...page.items]);
      setNextBefore(page.nextBefore);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={st.likesModalBackdrop} onPress={onClose}>
        <Pressable style={st.likesModalSheet} onPress={(e) => e.stopPropagation()} accessibilityViewIsModal accessibilityRole="none">
          <View style={st.likesModalHandle} />
          <Text style={[st.likesModalTitle, { fontFamily: f.bodyBold }]} accessibilityRole="header">{t('likes_modal_title')}</Text>
          {loading ? (
            <ActivityIndicator color={color.court} style={{ marginVertical: space.lg }} />
          ) : (likers ?? []).length === 0 ? (
            <Text style={[st.commentsEmpty, { fontFamily: f.body, marginVertical: space.lg }]}>{t('likes_modal_empty')}</Text>
          ) : (
            <View style={{ maxHeight: 400 }}>
              {(likers ?? []).map((liker) => <LikerRow key={liker.likeId} liker={liker} />)}
              {nextBefore ? (
                <Pressable onPress={loadMore} style={st.likesModalLoadMore} disabled={loadingMore}>
                  <Text style={[st.likesModalLoadMoreText, { fontFamily: f.bodyMed }]}>
                    {loadingMore ? '…' : t('load_more_btn')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/**
 * Instagram-style comments rebuild — the card itself never renders
 * inline comments anymore (per the rebuild's own §1: "Do NOT show full
 * comments under every post... only comment icon + total comment
 * count"). Tapping either the comment icon or the count opens
 * `CommentsModal`, the real bottom-sheet thread (src/components/
 * comments-modal.tsx) — this component now only owns the Activity-level
 * like toggle, the likers-list modal (§14.4, unrelated to comments), and
 * the live comment count badge ActionBar itself displays.
 */
/**
 * Exported (Phase 3, dedicated Match/Event pages) so a standalone detail
 * screen can render the exact same real like/comment surface a feed card
 * gets, instead of rebuilding it — the underlying data shape
 * (activityId + counts) is identical whether the caller is a feed card or
 * a detail page.
 */
export function ActivityEngagement({ activityId, initialLikes, initialComments, initialLikedByMe }: {
  activityId: string; initialLikes: number; initialComments: number; initialLikedByMe: boolean;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const [likes, setLikes] = useState(initialLikes);
  const [liked, setLiked] = useState(initialLikedByMe);
  const [commentCount, setCommentCount] = useState(initialComments);
  const [showLikers, setShowLikers] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const errorTitle = t('upload_error_title');

  const toggleLike = async () => {
    const nextLiked = !liked;
    const delta = nextLiked ? 1 : -1;
    setLiked(nextLiked);
    setLikes((n) => n + delta);
    try {
      const summary = await apiFetch<LikeSummary>(`/activities/${activityId}/likes`, {
        method: nextLiked ? 'POST' : 'DELETE',
      });
      setLikes(summary.count);
      setLiked(summary.likedByMe);
    } catch (err) {
      setLiked(!nextLiked);
      setLikes((n) => n - delta);
      showActionError(err, errorTitle);
    }
  };

  return (
    <>
      <ActionBar
        likes={likes} comments={commentCount}
        liked={liked} onToggleLike={toggleLike}
        onToggleComments={() => setShowComments(true)} commentsExpanded={showComments}
      />
      {/* §14.4 — tapping the like count (not the heart, which toggles)
          opens the likers list, Instagram-style. */}
      {likes > 0 ? (
        <Pressable style={st.viewAllCommentsRow} onPress={() => setShowLikers(true)} hitSlop={4}>
          <Text style={[st.viewAllCommentsText, { fontFamily: f.body }]}>
            {t('likes_count_row', { n: fmtNum(likes) })}
          </Text>
        </Pressable>
      ) : null}
      <LikesListModal activityId={activityId} visible={showLikers} onClose={() => setShowLikers(false)} />
      {commentCount > 0 ? (
        <Pressable style={st.viewAllCommentsRow} onPress={() => setShowComments(true)} hitSlop={4}>
          <Text style={[st.viewAllCommentsText, { fontFamily: f.body }]}>
            {t('view_all_comments_row', { n: fmtNum(commentCount) })}
          </Text>
        </Pressable>
      ) : null}
      <CommentsModal
        activityId={activityId}
        visible={showComments}
        onClose={() => setShowComments(false)}
        commentCount={commentCount}
        onCountChange={setCommentCount}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 1 · Match result                                                    */
/* ------------------------------------------------------------------ */
/** A resolved competitor — UGC name, never localized. Shared by
 *  MatchResultCard/ChallengeCard/AcceptedCard's real-data path
 *  (api/src/activity/activity.service.ts's ActivityCardParticipant). */
export interface CardParticipant { name: string; initials: string; tone: string; avatarUrl?: string | null; rank?: number; userId?: string; }

/**
 * Real data only — the headless card-render route and the Home feed are
 * the only two callers, and both always have a resolved Activity by the
 * time they render this (per CLAUDE.md's "reuse the real card component"
 * rule). No decorative photo strip or rank-move line: neither has a real
 * counterpart yet (no photo uploads, no rank-history tracking), so they
 * were dropped rather than faked for real Activities.
 */
export interface MatchResultCardData {
  winner: CardParticipant; loser: CardParticipant;
  sets: Array<{ a: number; b: number }>;
  competitionName?: string | null; createdAt?: string;
  // Phase 4 (Comment/Like rules) — carried through only when this card is
  // backed by a real Activity (see ActivityCard's dispatcher below).
  activityId?: string; likesCount?: number; commentsCount?: number; likedByMe?: boolean;
  // Player Connection & Game Discovery v1 §11 — present only when the
  // backend resolved a real polymorphic match ref for this card (see
  // ActivityService.buildCardData); gates the "Rate this match" action.
  matchRefType?: 'fixture' | 'activity'; matchRef?: string;
}

export function MatchResultCard({ data }: { data: MatchResultCardData }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { winner, loser, sets } = data;
  const meta = [data.createdAt ? relFromIso(data.createdAt) : null, data.competitionName]
    .filter(Boolean).join(' · ');
  const goTo = (userId?: string) => userId && router.push({ pathname: '/profile/[userId]', params: { userId } });
  const myUserId = useAuthStore((s) => s.user?.id);
  // Permission-first (CLAUDE.md §14.10 / this doc's own hard rule) — only a
  // real participant of THIS match ever sees the action, never shown
  // disabled to a bystander.
  const opponent = myUserId === winner.userId ? loser : myUserId === loser.userId ? winner : undefined;
  const canRate = !!(data.matchRefType && data.matchRef && opponent);
  // Phase 3 (dedicated Match page) — only real Activity-backed cards have
  // a detail page to open (the headless card-render route and any
  // not-yet-backed mock path never do); tapping the card body opens it,
  // avatars/rate-action keep their own specific destinations.
  return (
    <Card onPress={data.activityId ? () => router.push({ pathname: '/match/[id]', params: { id: data.activityId! } }) : undefined}>
      <Head initials={winner.initials} tone={winner.tone} photoUrl={winner.avatarUrl} title={winner.name} role="player" meta={meta} ctx={data.competitionName ?? undefined} userId={winner.userId} />
      <View style={st.body}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable style={[st.side, st.sideWin]} onPress={() => goTo(winner.userId)}>
            <Avatar initials={winner.initials} tone={winner.tone} photoUrl={winner.avatarUrl} ring="win" />
            <Text style={[st.pname, { fontFamily: f.bodyBold }]}>{winner.name}</Text>
            <View style={[st.tag, { backgroundColor: color.win }]}>
              <Text style={[st.tagText, { color: color.white, fontFamily: f.bodyBold }]}>{t('winner')}</Text>
            </View>
          </Pressable>
          <View style={{ justifyContent: 'center' }}>
            <Text style={[st.vs, { fontFamily: f.display }]}>{t('vs')}</Text>
          </View>
          <Pressable style={[st.side, st.sideLose]} onPress={() => goTo(loser.userId)}>
            <Avatar initials={loser.initials} tone={loser.tone} photoUrl={loser.avatarUrl} />
            <Text style={[st.pname, { fontFamily: f.bodyBold }]}>{loser.name}</Text>
            <View style={[st.tag, { backgroundColor: color.lossSoft }]}>
              <Text style={[st.tagText, { color: color.loss, fontFamily: f.bodyBold }]}>{t('defeated')}</Text>
            </View>
          </Pressable>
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

        {canRate ? (
          <Pressable
            style={st.rateRow}
            onPress={() => router.push({
              pathname: '/match/rate',
              params: {
                reviewedUserId: opponent!.userId!,
                matchRef: data.matchRef!,
                matchRefType: data.matchRefType!,
                name: opponent!.name,
              },
            })}
            accessibilityRole="button"
            accessibilityLabel={t('rate_match_action')}
          >
            <Feather name="star" size={14} color={color.star} />
            <Text style={[st.rateText, { fontFamily: f.bodyMed }]}>{t('rate_match_action')}</Text>
          </Pressable>
        ) : null}
      </View>
      {data.activityId ? (
        <ActivityEngagement
          activityId={data.activityId}
          initialLikes={data.likesCount ?? 0}
          initialComments={data.commentsCount ?? 0}
          initialLikedByMe={data.likedByMe ?? false}
        />
      ) : (
        <ActionBar likes={0} comments={0} />
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 2 · Challenge request                                               */
/* ------------------------------------------------------------------ */
export interface ChallengeCardData {
  challenger: CardParticipant; challenged: CardParticipant;
  competitionName?: string | null; createdAt?: string; respondBy?: string;
  activityId?: string; likesCount?: number; commentsCount?: number; likedByMe?: boolean;
}

export function ChallengeCard({ data }: { data: ChallengeCardData }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { challenger, challenged } = data;
  const meta = [data.createdAt ? relFromIso(data.createdAt) : null, data.competitionName]
    .filter(Boolean).join(' · ');
  const goTo = (userId?: string) => userId && router.push({ pathname: '/profile/[userId]', params: { userId } });
  return (
    <Card>
      <Kicker icon="zap" label={t('kicker_challenge')} />
      <Head title={t('challenge_line', { a: challenger.name, b: challenged.name })} meta={meta} />
      <View style={st.body}>
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 14 }}>
          <Pressable style={st.duelP} onPress={() => goTo(challenger.userId)}>
            <Avatar initials={challenger.initials} tone={challenger.tone} photoUrl={challenger.avatarUrl} size={54} />
            <Text style={[st.pname, { fontFamily: f.bodyBold }]}>{challenger.name}</Text>
            {challenger.rank != null ? <Text style={[st.meta, { fontFamily: f.body }]}>{t('rank_no', { n: fmtNum(challenger.rank) })}</Text> : null}
          </Pressable>
          <View style={st.bolt}><Feather name="zap" size={16} color={color.ink} /></View>
          <Pressable style={st.duelP} onPress={() => goTo(challenged.userId)}>
            <Avatar initials={challenged.initials} tone={challenged.tone} photoUrl={challenged.avatarUrl} size={54} />
            <Text style={[st.pname, { fontFamily: f.bodyBold }]}>{challenged.name}</Text>
            {challenged.rank != null ? <Text style={[st.meta, { fontFamily: f.body }]}>{t('rank_no', { n: fmtNum(challenged.rank) })}</Text> : null}
          </Pressable>
        </View>

        {/* This card is read-only in the feed (and rasterized as a static
            screenshot for Telegram) — responding to a challenge lives in
            Alerts, backed by the real challenge-response flow. */}
        {data.respondBy ? (
          <View style={st.countdown}>
            <Feather name="clock" size={14} color={color.amber} />
            <Text style={[st.countdownText, { fontFamily: f.bodyMed }]}>
              {t('respond_by', { date: fmtDate(new Date(data.respondBy), { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) })}
            </Text>
          </View>
        ) : null}
      </View>
      {data.activityId ? (
        <ActivityEngagement
          activityId={data.activityId}
          initialLikes={data.likesCount ?? 0}
          initialComments={data.commentsCount ?? 0}
          initialLikedByMe={data.likedByMe ?? false}
        />
      ) : (
        <ActionBar likes={0} comments={0} />
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 3 · Accepted challenge                                              */
/* ------------------------------------------------------------------ */
export interface AcceptedCardData {
  challenger: CardParticipant; challenged: CardParticipant;
  competitionName?: string | null; createdAt?: string;
  activityId?: string; likesCount?: number; commentsCount?: number; likedByMe?: boolean;
}

export function AcceptedCard({ data }: { data: AcceptedCardData }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const a = data.challenger;
  const b = data.challenged;
  const meta = [data.createdAt ? relFromIso(data.createdAt) : null, data.competitionName]
    .filter(Boolean).join(' · ');
  return (
    <Card>
      <Head initials={a.initials} tone={a.tone} photoUrl={a.avatarUrl} role="player"
        title={t('accepted_line', { a: a.name, b: b.name })}
        meta={meta} userId={a.userId} />
      <View style={st.body}>
        <View style={st.strip}>
          <View style={[st.pulse, { backgroundColor: color.amber }]} />
          <Text style={[st.stripText, { fontFamily: f.bodyMed }]}>{t('waiting_schedule')}</Text>
        </View>
      </View>
      {data.activityId ? (
        <ActivityEngagement
          activityId={data.activityId}
          initialLikes={data.likesCount ?? 0}
          initialComments={data.commentsCount ?? 0}
          initialLikedByMe={data.likedByMe ?? false}
        />
      ) : (
        <ActionBar likes={0} />
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 3b · Tournament registration (stage 8.9) — reuses the `tournamentRegistration`
 *  ActivityType, declared since Stage 7 with no prior card component. */
/* ------------------------------------------------------------------ */
export interface TournamentRegistrationCardData {
  joined: CardParticipant;
  competitionName?: string | null;
  createdAt?: string;
  activityId?: string; likesCount?: number; commentsCount?: number; likedByMe?: boolean;
}

export function TournamentRegistrationCard({ data }: { data: TournamentRegistrationCardData }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { joined } = data;
  const meta = [data.createdAt ? relFromIso(data.createdAt) : null, data.competitionName]
    .filter(Boolean).join(' · ');
  return (
    <Card>
      <Head initials={joined.initials} tone={joined.tone} photoUrl={joined.avatarUrl} role="player"
        title={t('registration_joined_line', { name: joined.name })}
        meta={meta} ctx={data.competitionName ?? undefined} userId={joined.userId} />
      <View style={st.body}>
        <Pressable style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} onPress={() => joined.userId && router.push({ pathname: '/profile/[userId]', params: { userId: joined.userId } })}>
          <Avatar initials={joined.initials} tone={joined.tone} photoUrl={joined.avatarUrl} />
          <Text style={[st.pname, { fontFamily: f.bodyBold }]}>{joined.name}</Text>
        </Pressable>
      </View>
      {data.activityId ? (
        <ActivityEngagement
          activityId={data.activityId}
          initialLikes={data.likesCount ?? 0}
          initialComments={data.commentsCount ?? 0}
          initialLikedByMe={data.likedByMe ?? false}
        />
      ) : (
        <ActionBar likes={0} comments={0} />
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 4 · Scheduled match (B9 — real Fixture.scheduledAt, both scheduling    */
/* paths: ladder chat AND the organizer endpoint B2 built)                */
/* ------------------------------------------------------------------ */
export interface ScheduledCardData {
  entryA: CardParticipant; entryB: CardParticipant;
  scheduledAt: string; venueId?: string | null; court?: string | null;
  competitionName?: string | null; createdAt?: string;
  activityId?: string; likesCount?: number; commentsCount?: number; likedByMe?: boolean;
}

export function ScheduledCard({ data }: { data: ScheduledCardData }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const { entryA, entryB } = data;
  const when = new Date(data.scheduledAt);
  const venueName = VENUES.find((v) => v.id === data.venueId)?.name ?? data.venueId ?? undefined;
  const locationLine = [venueName, data.court].filter(Boolean).join(' · ');

  const addToCalendar = () => {
    const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
    const end = new Date(when.getTime() + 90 * 60_000);
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT',
      `DTSTART:${stamp(when)}`, `DTEND:${stamp(end)}`,
      `SUMMARY:${entryA.name} vs ${entryB.name}`,
      locationLine ? `LOCATION:${locationLine}` : '',
      'END:VEVENT', 'END:VCALENDAR',
    ].filter(Boolean).join('\n');
    Linking.openURL(`data:text/calendar;charset=utf8,${encodeURIComponent(ics)}`);
  };
  const openDirections = () => {
    if (!venueName) return;
    Linking.openURL(`https://maps.google.com/?q=${encodeURIComponent(venueName)}`);
  };

  return (
    <Card>
      <Kicker icon="calendar" label={t('kicker_scheduled')} />
      <Head title={t('scheduled_line', { a: entryA.name, b: entryB.name })}
        meta={[locationLine, data.competitionName].filter(Boolean).join(' · ')}
        ctx={data.competitionName ?? undefined} />
      <View style={st.body}>
        <View style={st.fixture}>
          <View style={st.fixtureTop}>
            <View>
              <Text style={[st.fixDay, { fontFamily: f.display }]}>
                {fmtDate(when, { weekday: 'short', day: 'numeric', month: 'long' })}
              </Text>
              <Text style={st.fixTime}>
                {fmtDate(when, { hour: '2-digit', minute: '2-digit', hour12: false })}
              </Text>
            </View>
          </View>
          {locationLine ? (
            <View style={st.mapStrip}>
              <View style={st.pin}>
                <Feather name="map-pin" size={12} color={color.ball} />
                <Text style={[st.pinText, { fontFamily: f.bodyBold }]}>{locationLine}</Text>
              </View>
            </View>
          ) : null}
          <View style={st.fixActions}>
            <Pressable style={st.fixBtn} onPress={addToCalendar}>
              <Feather name="calendar" size={14} color={color.court} />
              <Text style={[st.fixBtnText, { fontFamily: f.bodyBold }]}>{t('add_cal')}</Text>
            </Pressable>
            <View style={st.fixDivider} />
            <Pressable style={st.fixBtn} onPress={openDirections}>
              <Feather name="navigation" size={14} color={color.court} />
              <Text style={[st.fixBtnText, { fontFamily: f.bodyBold }]}>{t('directions')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
      {data.activityId ? (
        <ActivityEngagement
          activityId={data.activityId}
          initialLikes={data.likesCount ?? 0}
          initialComments={data.commentsCount ?? 0}
          initialLikedByMe={data.likedByMe ?? false}
        />
      ) : (
        <ActionBar likes={0} comments={0} />
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 5 · Event (B9 — real Event/EventRsvp, RSVP posts to /events/:id/rsvp)  */
/* ------------------------------------------------------------------ */
export interface EventCardData {
  eventId: string; eventTitle: string; eventStartAt: string;
  eventVenueId?: string | null; eventCourt?: string | null;
  eventCapacity?: number | null; eventGoingCount: number;
  eventMyRsvp: 'going' | 'notGoing' | null;
  communityName?: string | null; createdAt?: string;
  activityId?: string; likesCount?: number; commentsCount?: number; likedByMe?: boolean;
}

export function EventCard({ data }: { data: EventCardData }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const [rsvp, setRsvp] = useState(data.eventMyRsvp);
  const [going, setGoing] = useState(data.eventGoingCount);
  const [busy, setBusy] = useState(false);
  const start = new Date(data.eventStartAt);
  const venueName = VENUES.find((v) => v.id === data.eventVenueId)?.name ?? data.eventVenueId ?? undefined;
  const orgInitials = (data.communityName ?? '?').slice(0, 2).toUpperCase();

  const setRsvpStatus = async (status: 'going' | 'notGoing') => {
    const prevRsvp = rsvp;
    const prevGoing = going;
    setBusy(true);
    setRsvp(status);
    setGoing((n) => n + (status === 'going' ? 1 : 0) - (prevRsvp === 'going' ? 1 : 0));
    try {
      await apiFetch(`/events/${data.eventId}/rsvp`, { method: 'POST', body: { status } });
    } catch (err) {
      setRsvp(prevRsvp);
      setGoing(prevGoing);
      showActionError(err, t('action_error_title'));
    } finally {
      setBusy(false);
    }
  };

  // Phase 3 (dedicated Event page) — tapping the card body opens it, the
  // RSVP buttons/strip below keep their own specific behavior (they're
  // their own nested Pressables, same precedent as MatchResultCard).
  return (
    <Card onPress={() => router.push({ pathname: '/event/[id]', params: { id: data.eventId } })}>
      <Head initials={orgInitials} tone="a3" role="org" title={data.communityName ?? ''}
        meta={`${data.createdAt ? relFromIso(data.createdAt) : ''} · ${t('posted_event')}`} />
      <View style={st.body}>
        <View style={st.eventHero}>
          <View style={st.eventRing} />
          <Text style={[st.eventTitle, { fontFamily: f.display }]}>{data.eventTitle}</Text>
          <View style={{ flexDirection: 'row', gap: 14, marginTop: 9 }}>
            <View style={st.eDetail}>
              <Feather name="calendar" size={12} color="rgba(255,255,255,.85)" />
              <Text style={[st.eDetailText, { fontFamily: f.bodyMed }]}>
                {fmtDate(start, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}
              </Text>
            </View>
            {venueName ? (
              <View style={st.eDetail}>
                <Feather name="map-pin" size={12} color="rgba(255,255,255,.85)" />
                <Text style={[st.eDetailText, { fontFamily: f.bodyMed }]}>{venueName}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
          <Text style={[st.meta, { fontFamily: f.bodyMed, color: color.ink2 }]}>
            {data.eventCapacity != null
              ? t('spots_filled', { filled: fmtNum(going), total: fmtNum(data.eventCapacity) })
              : t('going_count', { n: fmtNum(going) })}
          </Text>
        </View>

        {rsvp == null ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <Btn label={t('going')} kind="court" onPress={busy ? undefined : () => setRsvpStatus('going')} />
            <Btn label={t('not_going')} kind="ghost" onPress={busy ? undefined : () => setRsvpStatus('notGoing')} />
          </View>
        ) : (
          <Pressable
            onPress={busy ? undefined : () => setRsvpStatus(rsvp === 'going' ? 'notGoing' : 'going')}
            style={[st.strip, { marginTop: 12 }]}
          >
            <View style={[st.pulse, { backgroundColor: rsvp === 'going' ? color.win : color.ink3 }]} />
            <Text style={[st.stripText, { fontFamily: f.bodyMed }]}>
              {rsvp === 'going' ? t('youre_in_event') : t('marked_out')}
            </Text>
          </Pressable>
        )}
      </View>
      {data.activityId ? (
        <ActivityEngagement
          activityId={data.activityId}
          initialLikes={data.likesCount ?? 0}
          initialComments={data.commentsCount ?? 0}
          initialLikedByMe={data.likedByMe ?? false}
        />
      ) : (
        <ActionBar likes={0} comments={0} />
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 6 · Poll (B9 — real Poll/PollVote; results reveal after voting,       */
/* prevents herding; posts to /polls/:id/vote, no vote-changing in v1)   */
/* ------------------------------------------------------------------ */
export interface PollCardData {
  pollId: string; pollQuestion: string; pollOptions: string[];
  pollCounts?: number[]; pollTotalVotes?: number; pollMyVote?: number | null;
  pollEndsAt?: string | null;
  communityName?: string | null; createdAt?: string;
  activityId?: string; likesCount?: number; commentsCount?: number; likedByMe?: boolean;
}

export function PollCard({ data }: { data: PollCardData }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const [myVote, setMyVote] = useState<number | null>(data.pollMyVote ?? null);
  const [counts, setCounts] = useState<number[]>(
    data.pollCounts ?? data.pollOptions.map(() => 0),
  );
  const [busy, setBusy] = useState(false);
  const total = counts.reduce((a, b) => a + b, 0);
  const orgInitials = (data.communityName ?? '?').slice(0, 2).toUpperCase();

  const vote = async (index: number) => {
    if (busy || myVote != null) return;
    setBusy(true);
    setMyVote(index);
    setCounts((prev) => prev.map((c, i) => (i === index ? c + 1 : c)));
    try {
      await apiFetch(`/polls/${data.pollId}/vote`, { method: 'POST', body: { optionIndex: index } });
    } catch (err) {
      setMyVote(null);
      setCounts((prev) => prev.map((c, i) => (i === index ? c - 1 : c)));
      showActionError(err, t('action_error_title'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <Head initials={orgInitials} tone="a1" role="org" title={data.communityName ?? ''}
        meta={`${data.createdAt ? relFromIso(data.createdAt) : ''} · ${t('poll_meta')}`} />
      <View style={st.body}>
        {/* Poll question is UGC — stays in its original language */}
        <Text style={[st.pollQ, { fontFamily: f.bodyBold }]}>{data.pollQuestion}</Text>
        <View style={{ gap: 8, marginTop: 10 }}>
          {data.pollOptions.map((label, i) => {
            const pct = total > 0 ? counts[i] / total : 0;
            return (
              <Pressable key={i} disabled={myVote != null || busy} onPress={() => vote(i)}
                style={[st.opt, myVote === i && { borderColor: color.court }]}>
                {myVote != null && (
                  <View style={[st.optFill, { width: `${Math.round(pct * 100)}%` as const }]} />
                )}
                <Text style={[st.optLabel, { fontFamily: f.bodyMed }]}>
                  {label}{myVote === i ? '  ✓' : ''}
                </Text>
                {myVote != null && (
                  <Text style={st.optPct}>{fmtNum(pct, { style: 'percent' } as Intl.NumberFormatOptions)}</Text>
                )}
              </Pressable>
            );
          })}
        </View>
        <Text style={[st.pollMeta, { fontFamily: f.body }]}>
          {t('votes', { n: fmtNum(total) })}
          {data.pollEndsAt
            ? ` · ${t('poll_ends_at', { date: fmtDate(new Date(data.pollEndsAt), { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) })}`
            : ''}
        </Text>
      </View>
      {data.activityId ? (
        <ActivityEngagement
          activityId={data.activityId}
          initialLikes={data.likesCount ?? 0}
          initialComments={data.commentsCount ?? 0}
          initialLikedByMe={data.likedByMe ?? false}
        />
      ) : (
        <ActionBar likes={0} comments={0} />
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 7 · Organizer announcement (B9 — real, stored in Activity.payload)    */
/* ------------------------------------------------------------------ */
export interface AnnouncementCardData {
  announcementTitle?: string | null; announcementBody: string;
  announcementAuthor?: CardParticipant;
  communityName?: string | null; createdAt?: string;
  activityId?: string; likesCount?: number; commentsCount?: number; likedByMe?: boolean;
}

export function AnnouncementCard({ data }: { data: AnnouncementCardData }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const author = data.announcementAuthor;
  return (
    <Card railColor={color.amber}>
      <Kicker icon="volume-2" label={t('kicker_announcement')} />
      <Head initials={author?.initials ?? '?'} tone={author?.tone ?? 'a3'} photoUrl={author?.avatarUrl} role="club"
        title={data.communityName ?? author?.name ?? ''}
        meta={`${data.createdAt ? relFromIso(data.createdAt) : ''} · ${t('to_members')}`} />
      <View style={st.body}>
        {data.announcementTitle ? (
          <Text style={[st.pname, { fontFamily: f.bodyBold, marginBottom: 4 }]}>{data.announcementTitle}</Text>
        ) : null}
        {/* Announcement body is UGC — original language */}
        <Text style={[st.textBody, { fontFamily: f.body }]}>{data.announcementBody}</Text>
      </View>
      {data.activityId ? (
        <ActivityEngagement
          activityId={data.activityId}
          initialLikes={data.likesCount ?? 0}
          initialComments={data.commentsCount ?? 0}
          initialLikedByMe={data.likedByMe ?? false}
        />
      ) : (
        <ActionBar likes={0} comments={0} />
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 8 · World news (B9 — real, platform-wide, any community manager may   */
/* post; opt-in transparency footnote kept from the original design)     */
/* ------------------------------------------------------------------ */
export interface NewsCardData {
  newsHeadline: string; newsBody?: string | null; newsUrl?: string | null; newsImageUrl?: string | null;
  newsAuthor?: CardParticipant; createdAt?: string;
  activityId?: string; likesCount?: number; commentsCount?: number; likedByMe?: boolean;
}

export function NewsCard({ data }: { data: NewsCardData }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const openLink = () => { if (data.newsUrl) Linking.openURL(data.newsUrl); };
  const headline = <Text style={[st.newsHeadline, { fontFamily: f.displayMed }]}>{data.newsHeadline}</Text>;

  return (
    <Card railColor="#4A6FA5">
      <Kicker icon="globe" label={t('kicker_news')} />
      <View style={st.body}>
        <Pressable onPress={data.newsUrl ? openLink : undefined}>
          {data.newsImageUrl ? (
            <ImageBackground source={{ uri: data.newsImageUrl }} style={st.newsThumb} imageStyle={{ borderRadius: 12 }}>
              {headline}
            </ImageBackground>
          ) : (
            <View style={st.newsThumb}>{headline}</View>
          )}
        </Pressable>
        {data.newsBody ? (
          <Text style={[st.textBody, { fontFamily: f.body, marginTop: 8 }]}>{data.newsBody}</Text>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 }}>
          <Feather name="info" size={12} color={color.ink3} />
          <Text style={[st.newsNote, { fontFamily: f.body }]}>{t('news_note')}</Text>
        </View>
      </View>
      {data.activityId ? (
        <ActivityEngagement
          activityId={data.activityId}
          initialLikes={data.likesCount ?? 0}
          initialComments={data.commentsCount ?? 0}
          initialLikedByMe={data.likedByMe ?? false}
        />
      ) : (
        <ActionBar likes={0} comments={0} />
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Dynamic activity cards — driven by the chat store (src/store/chat.ts) */
/* for a user's own in-progress matches: once a challenge is accepted,   */
/* everything is a pointer into the chat thread, where the actual        */
/* schedule/score actions live as structured messages.                   */
/* ------------------------------------------------------------------ */
export function ConversationCard({ conversation }: { conversation: Conversation }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const messages = useChatStore((s) => s.messages);
  const opponent = findPerson(conversation.opponentId!)!;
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
    const venueName = VENUES.find((v) => v.id === sch.venueId)?.name ?? sch.venueId;
    const date = slotDate(sch.dayOffset!, sch.hour!);
    return (
      <Card>
        <Kicker icon="calendar" label={t('kicker_scheduled')} />
        <Head title={`${t('you_tag')} — ${opponent.name}`} meta={`${COMPETITION.name} · ${sch.court}, ${venueName}`} ctx={COMPETITION.name} />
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
                <Text style={[st.pinText, { fontFamily: f.bodyBold }]}>{venueName} · {sch.court}</Text>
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

/** Maps one real Activity onto the card component for its type — the
 *  exact same dispatch app/card-render/[activityId].tsx uses to rasterize
 *  the same Activity for Telegram, exported so neither copy drifts.
 *  Returns null for any type with no card yet (see feed.tsx's own header). */
export function ActivityCard({ activity }: { activity: ActivityCardData }) {
  // Phase 4 (Comment/Like rules) — every real Activity card gets the same
  // engagement fields, spread once here rather than repeated per branch.
  const engagement = {
    activityId: activity.id,
    likesCount: activity.likesCount,
    commentsCount: activity.commentsCount,
    likedByMe: activity.likedByMe,
  };
  if (activity.type === 'matchResult' && activity.winner && activity.loser && activity.sets) {
    return (
      <MatchResultCard data={{
        winner: activity.winner, loser: activity.loser, sets: activity.sets,
        competitionName: activity.competitionName, createdAt: activity.createdAt,
        matchRefType: activity.matchRefType, matchRef: activity.matchRef,
        ...engagement,
      }} />
    );
  }
  if (activity.type === 'challengeIssued' && activity.challenger && activity.challenged) {
    return (
      <ChallengeCard data={{
        challenger: activity.challenger, challenged: activity.challenged,
        competitionName: activity.competitionName, createdAt: activity.createdAt, respondBy: activity.respondBy,
        ...engagement,
      }} />
    );
  }
  if (activity.type === 'challengeAccepted' && activity.challenger && activity.challenged) {
    return (
      <AcceptedCard data={{
        challenger: activity.challenger, challenged: activity.challenged,
        competitionName: activity.competitionName, createdAt: activity.createdAt,
        ...engagement,
      }} />
    );
  }
  if (activity.type === 'tournamentRegistration' && activity.joined) {
    return (
      <TournamentRegistrationCard data={{
        joined: activity.joined,
        competitionName: activity.competitionName, createdAt: activity.createdAt,
        ...engagement,
      }} />
    );
  }
  // B9 (Roadmap V2) — the 5 originally-mock card types, now real.
  if (activity.type === 'fixtureScheduled' && activity.entryA && activity.entryB && activity.scheduledAt) {
    return (
      <ScheduledCard data={{
        entryA: activity.entryA, entryB: activity.entryB, scheduledAt: activity.scheduledAt,
        venueId: activity.venueId, court: activity.court,
        competitionName: activity.competitionName, createdAt: activity.createdAt,
        ...engagement,
      }} />
    );
  }
  if (activity.type === 'announcement' && activity.announcementBody != null) {
    return (
      <AnnouncementCard data={{
        announcementTitle: activity.announcementTitle, announcementBody: activity.announcementBody,
        announcementAuthor: activity.announcementAuthor,
        communityName: activity.communityName, createdAt: activity.createdAt,
        ...engagement,
      }} />
    );
  }
  if (
    activity.type === 'eventPosted' &&
    activity.eventId && activity.eventTitle && activity.eventStartAt
  ) {
    return (
      <EventCard data={{
        eventId: activity.eventId, eventTitle: activity.eventTitle, eventStartAt: activity.eventStartAt,
        eventVenueId: activity.eventVenueId, eventCourt: activity.eventCourt,
        eventCapacity: activity.eventCapacity, eventGoingCount: activity.eventGoingCount ?? 0,
        eventMyRsvp: activity.eventMyRsvp ?? null,
        communityName: activity.communityName, createdAt: activity.createdAt,
        ...engagement,
      }} />
    );
  }
  if (activity.type === 'poll' && activity.pollId && activity.pollQuestion && activity.pollOptions) {
    return (
      <PollCard data={{
        pollId: activity.pollId, pollQuestion: activity.pollQuestion, pollOptions: activity.pollOptions,
        pollCounts: activity.pollCounts, pollTotalVotes: activity.pollTotalVotes, pollMyVote: activity.pollMyVote,
        pollEndsAt: activity.pollEndsAt,
        communityName: activity.communityName, createdAt: activity.createdAt,
        ...engagement,
      }} />
    );
  }
  if (activity.type === 'worldNews' && activity.newsHeadline) {
    return (
      <NewsCard data={{
        newsHeadline: activity.newsHeadline, newsBody: activity.newsBody,
        newsUrl: activity.newsUrl, newsImageUrl: activity.newsImageUrl,
        newsAuthor: activity.newsAuthor, createdAt: activity.createdAt,
        ...engagement,
      }} />
    );
  }
  return null;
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

  // Player Connection & Game Discovery v1 §11 — "Rate this match"
  rateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 12, paddingVertical: 6 },
  rateText: { fontSize: 12.5, color: color.star },

  // Comment/Like — the "N likes"/"View all N comments" trigger rows only;
  // the comment thread itself now lives entirely in comments-modal.tsx's
  // own stylesheet (Instagram-style comments rebuild).
  commentsEmpty: { fontSize: 12.5, color: color.ink3 },
  viewAllCommentsRow: { paddingHorizontal: 14, paddingTop: 10 },
  viewAllCommentsText: { fontSize: 12.5, color: color.ink2 },

  // §14.4 — likes list modal
  likesModalBackdrop: { flex: 1, backgroundColor: 'rgba(16,22,27,0.5)', justifyContent: 'flex-end' },
  likesModalSheet: { backgroundColor: color.paper, borderTopStartRadius: radius.card, borderTopEndRadius: radius.card, paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.xl, maxHeight: '75%' },
  likesModalHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: color.line, alignSelf: 'center', marginBottom: space.md },
  likesModalTitle: { fontSize: 16, color: color.ink, marginBottom: space.sm, textAlign: 'center' },
  likesModalLoadMore: { paddingVertical: 12, alignItems: 'center' },
  likesModalLoadMoreText: { fontSize: 13, color: color.court },
  likerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  likerName: { fontSize: 14, color: color.ink },
  likerUsername: { fontSize: 12, color: color.ink3, marginTop: 1 },
  likerFollowBtn: { borderRadius: radius.chip, paddingVertical: 7, paddingHorizontal: 14, backgroundColor: color.court },
  likerFollowBtnOn: { backgroundColor: color.card, borderWidth: 1, borderColor: color.line },
  likerFollowText: { fontSize: 12.5, color: color.white },
  likerFollowTextOn: { color: color.ink },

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
