/**
 * Challenge flow — step 2: confirm and send. Creates a pending challenge
 * (pre-accept; no conversation exists yet per v2 §6.2) and returns to the
 * Home feed to show it.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Avatar, Btn, useFonts2 } from '@/components/ui';
import { COMPETITION } from '@/components/feed';
import { color, radius, space } from '@/theme/tokens';
import { findOpponent, useChatStore } from '@/store/chat';

export default function ConfirmChallenge() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { opponentId } = useLocalSearchParams<{ opponentId: string }>();
  const createChallenge = useChatStore((s) => s.createChallenge);
  const opponent = findOpponent(opponentId)!;

  const onSend = () => {
    createChallenge(opponentId);
    router.dismissTo('/');
  };

  return (
    <View style={s.sheet}>
      <View style={s.handle} />
      <Text style={[s.title, { fontFamily: f.display }]}>{t('confirm_challenge_title')}</Text>

      <View style={s.duelRow}>
        <View style={s.duelP}>
          <Avatar initials="ME" tone="a1" size={64} />
          <Text style={[s.pname, { fontFamily: f.bodyBold }]}>{t('you_tag')}</Text>
        </View>
        <View style={s.bolt}><Feather name="zap" size={16} color={color.ink} /></View>
        <View style={s.duelP}>
          <Avatar initials={opponent.initials} tone={opponent.tone} size={64} />
          <Text style={[s.pname, { fontFamily: f.bodyBold }]}>{opponent.name}</Text>
        </View>
      </View>

      <View style={s.ctxRow}>
        <Feather name="bar-chart-2" size={14} color={color.court} />
        <Text style={[s.ctxText, { fontFamily: f.bodyMed }]}>{COMPETITION.name}</Text>
      </View>

      <View style={{ marginTop: space.xl }}>
        <Btn label={t('send_challenge')} kind="court" onPress={onSend} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg, paddingTop: space.sm },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: color.line, alignSelf: 'center', marginBottom: space.md },
  title: { fontSize: 19, color: color.ink, marginBottom: space.xl, textAlign: 'center' },
  duelRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 20 },
  duelP: { alignItems: 'center', gap: space.sm, width: 120 },
  pname: { fontSize: 13.5, color: color.ink, textAlign: 'center' },
  bolt: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.ball, alignItems: 'center', justifyContent: 'center' },
  ctxRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    backgroundColor: color.courtSoft, borderRadius: radius.chip, paddingVertical: 9,
    marginTop: space.xl, alignSelf: 'center', paddingHorizontal: space.md,
  },
  ctxText: { fontSize: 12.5, color: color.court },
});
