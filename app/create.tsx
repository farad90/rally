/**
 * Create menu — Stage 4 "+" modal. Report match / challenge are wired to
 * real flows; event/poll are stubbed (Stage 3/4 don't build those flows).
 */
import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useFonts2 } from '@/components/ui';
import { color, radius, shadow, space } from '@/theme/tokens';

const OPTIONS = [
  { key: 'report_match', icon: 'edit-3' as const, mode: 'report' as const },
  { key: 'challenge', icon: 'zap' as const, mode: 'challenge' as const },
  { key: 'event', icon: 'calendar' as const, mode: null },
  { key: 'poll', icon: 'bar-chart-2' as const, mode: null },
];

export default function CreateMenu() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();

  const onPress = (opt: (typeof OPTIONS)[number]) => {
    if (opt.mode) {
      router.push({ pathname: '/challenge/pick-opponent', params: { mode: opt.mode } });
    } else {
      Alert.alert(t('coming_soon'));
    }
  };

  return (
    <View style={s.sheet}>
      <View style={s.handle} />
      <Text style={[s.title, { fontFamily: f.display }]}>{t('create_title')}</Text>
      {OPTIONS.map((opt) => (
        <Pressable key={opt.key} style={[s.row, shadow.card]} onPress={() => onPress(opt)}>
          <View style={s.iconWrap}>
            <Feather name={opt.icon} size={18} color={color.court} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.rowTitle, { fontFamily: f.bodyBold }]}>{t(`create_${opt.key}`)}</Text>
            <Text style={[s.rowSub, { fontFamily: f.body }]}>{t(`create_${opt.key}_sub`)}</Text>
          </View>
          <Feather name="chevron-right" size={18} color={color.ink3} />
        </Pressable>
      ))}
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
  iconWrap: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: color.courtSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  rowTitle: { fontSize: 14, color: color.ink },
  rowSub: { fontSize: 12, color: color.ink2, marginTop: 2 },
});
