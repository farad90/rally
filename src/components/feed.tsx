/**
 * Rally feed screen — Stage 8.6 item 3: reads real Activity records
 * (GET /activities) instead of Stage 2's mock array. All 8 of the
 * original card types are real as of B9 (Roadmap V2, 2026-07-31):
 * MatchResult/ChallengeRequest/AcceptedChallenge/TournamentRegistration
 * (already real) plus ScheduledMatch/Event/Poll/Announcement/WorldNews
 * (B9 — new `fixtureScheduled`/`announcement`/`eventPosted`/`poll`/
 * `worldNews` Activity types, backed by `api/src/posts/` for the
 * community-authored four; Scheduled reuses the existing Fixture-
 * scheduling flows). See CLAUDE.md's Roadmap V2 §B9 for the full writeup.
 *
 * Roadmap V2 B11 (split god-files) moved every individual card component
 * out to feed-cards.tsx once this file passed 1300 lines mixing two
 * genuinely different concerns — this file now owns only the Feed
 * screen's own list/pagination orchestration. `ActivityCard`/`COMPETITION`
 * are re-exported below so nothing outside the feed domain needed an
 * import path changed by that split.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { color, space } from '@/theme/tokens';
import { useFonts2 } from '@/components/ui';
import { apiFetch } from '@/api/client';
import { ActivityCardData, ActivityFeedPage } from '@/api/types';
import { Conversation, latestMessage, useChatStore } from '@/store/chat';
import { ActivityCard, ConversationCard } from '@/components/feed-cards';

export { ActivityCard, COMPETITION } from '@/components/feed-cards';

type ListRow =
  | { rowId: string; dynamic: 'conversation'; conversation: Conversation }
  | { rowId: string; dynamic: false; activity: ActivityCardData };

const PAGE_LIMIT = 20;

export function Feed({ header }: { header?: React.ReactElement }) {
  const { i18n, t } = useTranslation();
  const f = useFonts2();
  const conversations = useChatStore((s) => s.conversations);
  const messages = useChatStore((s) => s.messages);

  const [activities, setActivities] = useState<ActivityCardData[]>([]);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadFirstPage = useCallback(async () => {
    try {
      const page = await apiFetch<ActivityFeedPage>(`/activities?limit=${PAGE_LIMIT}`);
      setActivities(page.items);
      setNextBefore(page.nextBefore);
    } catch {
      // network errors are already toasted by apiFetch — an empty feed is
      // the correct fallback rendering, not a crash.
      setActivities([]);
      setNextBefore(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadFirstPage().finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [loadFirstPage]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await loadFirstPage(); } finally { setRefreshing(false); }
  }, [loadFirstPage]);

  const onEndReached = useCallback(async () => {
    if (!nextBefore || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await apiFetch<ActivityFeedPage>(
        `/activities?limit=${PAGE_LIMIT}&before=${encodeURIComponent(nextBefore)}`,
      );
      setActivities((prev) => [...prev, ...page.items]);
      setNextBefore(page.nextBefore);
    } catch {
      // leave nextBefore as-is — next onEndReached retries the same page
    } finally {
      setLoadingMore(false);
    }
  }, [nextBefore, loadingMore]);

  // Only ladder-challenge/ad-hoc-match dms belong on the Home feed as
  // activity cards — coach dms and Partner Finder groups (Stage 5) are
  // real conversations but not part of this lifecycle, so they're
  // excluded here by checking the kind of their latest message.
  const matchConversations = conversations.filter((c) => {
    const m = latestMessage(messages, c.id);
    return m?.kind === 'schedule_proposal' || m?.kind === 'score_submission';
  });

  const data: ListRow[] = [
    ...matchConversations.map((conversation): ListRow => ({ rowId: conversation.id, dynamic: 'conversation', conversation })),
    ...activities.map((activity): ListRow => ({ rowId: activity.id, dynamic: false, activity })),
  ];

  if (loading) {
    return (
      <View style={{ flex: 1 }}>
        {header}
        <View style={st.emptyWrap}><ActivityIndicator color={color.court} /></View>
      </View>
    );
  }

  return (
    <FlatList
      key={i18n.language}
      data={data}
      keyExtractor={(it) => it.rowId}
      ListHeaderComponent={header}
      ListEmptyComponent={
        <View style={st.emptyWrap}>
          <Feather name="activity" size={28} color={color.ink3} />
          <Text style={[st.emptyText, { fontFamily: f.body }]}>{t('feed_empty')}</Text>
        </View>
      }
      renderItem={({ item }) =>
        item.dynamic === 'conversation'
          ? <ConversationCard conversation={item.conversation} />
          : <ActivityCard activity={item.activity} />
      }
      refreshing={refreshing}
      onRefresh={onRefresh}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.4}
      ListFooterComponent={loadingMore ? <ActivityIndicator style={{ marginVertical: space.md }} color={color.court} /> : null}
      // §14.2 QA pass — found live while testing §14.6's reply flow: the
      // Home FAB (56px, `bottom: space.lg`, fixed/absolute so it never
      // scrolls with the list) sat on top of any interactive content that
      // happened to render underneath its footprint (e.g. a card's own
      // comment-post button once expanded near the bottom of the
      // viewport) — the FAB, painted later, silently ate the tap. The old
      // `space.xl` (24px) bottom padding left nowhere near the ~88px the
      // FAB actually needs to clear. Reserves real space instead of
      // relying on coincidence.
      contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: 96 }}
      showsVerticalScrollIndicator={false}
    />
  );
}

const st = StyleSheet.create({
  emptyWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: space.xxl, gap: space.sm },
  emptyText: { fontSize: 13.5, color: color.ink3 },
});
