/**
 * Challenge flow — step 1: pick an opponent. Reused for both the
 * "challenge" flow (→ confirm → send) and the "report match" shortcut
 * (→ straight into score entry) via the `mode` param.
 */
import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, useFonts2 } from '@/components/ui';
import { color, radius, shadow, space } from '@/theme/tokens';
import { fmtNum } from '@/i18n';
import { OPPONENTS } from '@/store/chat';

export default function PickOpponent() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();

  const onPick = (opponentId: string) => {
    if (mode === 'report') {
      // Ad-hoc "already played" report: no conversation exists yet — score
      // entry creates it (see report-score.tsx's reportAdHocMatch call).
      router.replace({ pathname: '/match/report-score', params: { opponentId } });
    } else {
      router.push({ pathname: '/challenge/confirm', params: { opponentId } });
    }
  };

  return (
    <View style={s.sheet}>
      <View style={s.handle} />
      <Text style={[s.title, { fontFamily: f.display }]}>{t('pick_opponent_title')}</Text>
      <FlatList
        data={OPPONENTS}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{ paddingBottom: space.xl }}
        renderItem={({ item }) => (
          <Pressable style={[s.row, shadow.card]} onPress={() => onPick(item.id)}>
            <Avatar initials={item.initials} tone={item.tone} size={42} />
            <View style={{ flex: 1 }}>
              <Text style={[s.name, { fontFamily: f.bodyBold }]}>{item.name}</Text>
              <Text style={[s.rank, { fontFamily: f.body }]}>{t('rank_no', { n: fmtNum(item.rank) })}</Text>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg, paddingTop: space.sm },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: color.line, alignSelf: 'center', marginBottom: space.md },
  title: { fontSize: 19, color: color.ink, marginBottom: space.md },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    backgroundColor: color.card, borderRadius: radius.card, padding: space.md, marginBottom: space.sm,
  },
  name: { fontSize: 14, color: color.ink },
  rank: { fontSize: 12, color: color.ink2, marginTop: 2 },
});
