/**
 * Stage 8 Phase B deliverable 1 — headless screenshot target for the bot's
 * card-rasterization worker (bot/'s Puppeteer navigates here directly, no
 * Rally session — see app/_layout.tsx's card-render bypass). No tab bar,
 * no TopBar, no chrome: just the real card component
 * (src/components/feed.tsx) fed with real data from GET /activities/:id/card
 * — the exact same component the Home feed uses, per CLAUDE.md's "card
 * image is a rasterized version of the exact same card component" rule.
 *
 * `?locale=` (optional, defaults to the Community's groupLanguage — the
 * bot always passes it explicitly) switches only the surrounding template
 * strings; UGC (player/competition names) is never localized regardless.
 *
 * Signals render-completion to Puppeteer via `window.__RALLY_CARD_READY__`
 * (set one frame after data + fonts settle) rather than a fixed sleep —
 * `bot/`'s worker polls for it before screenshotting.
 */
import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { apiFetch } from '@/api/client';
import { ApiError } from '@/api/errors';
import { ActivityCardData } from '@/api/types';
import { AcceptedCard, ChallengeCard, MatchResultCard } from '@/components/feed';
import { color, space } from '@/theme/tokens';
import i18n, { LOCALES, LocaleId } from '@/i18n';

declare global {
  interface Window { __RALLY_CARD_READY__?: boolean }
}

export default function CardRender() {
  const { activityId, locale } = useLocalSearchParams<{ activityId: string; locale?: string }>();
  const [data, setData] = useState<ActivityCardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (locale && (Object.keys(LOCALES) as LocaleId[]).includes(locale as LocaleId)) {
      i18n.changeLanguage(locale);
    }
  }, [locale]);

  useEffect(() => {
    apiFetch<ActivityCardData>(`/activities/${activityId}/card`, { auth: false, toastOnNetworkError: false })
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'network_error'));
  }, [activityId]);

  useEffect(() => {
    if (!data) return;
    // Effects fire after the browser has already painted the committed
    // DOM — no rAF/timeout needed, and rAF specifically can be throttled
    // to never fire on a backgrounded/non-visible page (confirmed while
    // testing this route), which a screenshot-only page often is.
    window.__RALLY_CARD_READY__ = true;
  }, [data]);

  if (error) return <View testID="card-render-error" style={s.wrap} />;
  if (!data) return <View testID="card-render-loading" style={s.wrap} />;

  return (
    <View style={s.wrap}>
      <View style={s.card} testID="card-render-card">
        {data.type === 'matchResult' && data.winner && data.loser && data.sets ? (
          <MatchResultCard data={{ winner: data.winner, loser: data.loser, sets: data.sets, competitionName: data.competitionName, createdAt: data.createdAt }} />
        ) : null}
        {data.type === 'challengeIssued' && data.challenger && data.challenged ? (
          <ChallengeCard data={{ challenger: data.challenger, challenged: data.challenged, competitionName: data.competitionName, createdAt: data.createdAt, respondBy: data.respondBy }} />
        ) : null}
        {data.type === 'challengeAccepted' && data.challenger && data.challenged ? (
          <AcceptedCard data={{ challenger: data.challenger, challenged: data.challenged, competitionName: data.competitionName, createdAt: data.createdAt }} />
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', backgroundColor: color.paper, padding: space.lg },
  card: { width: 600 },
});
