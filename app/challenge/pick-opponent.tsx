/**
 * Report-match flow — step 1: pick an opponent to report an ad-hoc
 * "already played" match against. Also doubles as the target picker for
 * the `+` menu's "Challenge" action (Rally UX/Product PRD §5) — real
 * challenging still needs a real ladder's entries for a Ladder Challenge
 * (unchanged, see src/components/ladder.tsx), but a Friendly Match
 * challenge just needs a real target user, which this screen's own
 * `GET /users/search` picker already provides.
 *
 * `mode` (`'report' | 'challenge'`) picks which flow `onPick` continues
 * into — kept as a param rather than two separate screens since the only
 * difference is the destination route.
 *
 * Stage 8 deliverable 6 — real search via GET /users/search (deliverable
 * 1), closing the gap WIRING-PROGRESS.md/APP-BACKEND-WIRED.md flagged:
 * there was no real user-directory to pick a target from. Replaces the
 * mock OPPONENTS FlatList.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StepHeader, UserSearchPicker, useFonts2 } from '@/components/ui';
import { color, space } from '@/theme/tokens';
import { UserSearchResult } from '@/api/types';

export default function PickOpponent() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();

  const onPick = (user: UserSearchResult) => {
    if (mode === 'challenge') {
      // Reuses the exact same Friendly Match composer already reachable
      // from a profile's own Challenge button — no new challenge-
      // composition logic, just a second entry point into it.
      router.push({ pathname: '/challenge/friendly-match', params: { targetUserId: user.id } });
      return;
    }
    // Ad-hoc "already played" report: no conversation exists yet — score
    // entry creates it (see report-score.tsx's reportAdHocMatch call).
    router.replace({ pathname: '/match/report-score', params: { opponentId: user.id } });
  };

  return (
    <View style={s.sheet}>
      <StepHeader title={t('pick_opponent_title')} onBack={() => router.back()} safeTop />
      <UserSearchPicker onPick={onPick} />
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg },
});
