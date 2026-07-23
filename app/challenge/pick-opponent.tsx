/**
 * Report-match flow — step 1: pick an opponent to report an ad-hoc
 * "already played" match against.
 *
 * Stage 7.5: this used to also serve the "challenge" flow (→ confirm →
 * send); that's gone (see app/create.tsx's header comment) since real
 * challenging needs a real ladder's entries, not a global picker. `mode`
 * is always `'report'` now — kept as a param rather than hardcoded since
 * app/match/report-score.tsx branches on `opponentId` being present.
 *
 * Stage 8 deliverable 6 — real search via GET /users/search (deliverable
 * 1), closing the gap WIRING-PROGRESS.md/APP-BACKEND-WIRED.md flagged:
 * there was no real user-directory to pick a target from. Replaces the
 * mock OPPONENTS FlatList.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { UserSearchPicker, useFonts2 } from '@/components/ui';
import { color, space } from '@/theme/tokens';
import { UserSearchResult } from '@/api/types';

export default function PickOpponent() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();

  const onPick = (user: UserSearchResult) => {
    // Ad-hoc "already played" report: no conversation exists yet — score
    // entry creates it (see report-score.tsx's reportAdHocMatch call).
    router.replace({ pathname: '/match/report-score', params: { opponentId: user.id } });
  };

  return (
    <View style={s.sheet}>
      <View style={s.handle} />
      <Text style={[s.title, { fontFamily: f.display }]}>{t('pick_opponent_title')}</Text>
      <UserSearchPicker onPick={onPick} />
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg, paddingTop: space.sm },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: color.line, alignSelf: 'center', marginBottom: space.md },
  title: { fontSize: 19, color: color.ink, marginBottom: space.md },
});
