/**
 * Me — profile identity + entry point to Settings. The inline language
 * switcher shipped in Stage 1 moved to app/settings/language.tsx (Stage 6
 * deliverable 5) — this screen just links there now, per FRONTEND-DONE.md's
 * note not to duplicate it.
 */
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Screen, ScreenTitle } from '@/components/ui';
import { ProfileScreen } from '@/components/profile';
import { color, radius, shadow } from '@/theme/tokens';

export default function Me() {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <Screen>
      <View style={s.titleRow}>
        <ScreenTitle>{t('tab_me')}</ScreenTitle>
        <Pressable onPress={() => router.push('/settings')} style={[s.gearBtn, shadow.card]} hitSlop={8}>
          <Feather name="settings" size={17} color={color.ink} />
        </Pressable>
      </View>
      <ProfileScreen />
    </Screen>
  );
}

const s = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gearBtn: {
    width: 36, height: 36, borderRadius: radius.chip, backgroundColor: color.card,
    borderWidth: 1, borderColor: color.line, alignItems: 'center', justifyContent: 'center',
  },
});
