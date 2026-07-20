/**
 * Account sheet — v2 IA stub, opened from the TopBar avatar. Will hold
 * one-tap role switching (player/organizer/club) and org/club dashboard
 * shortcuts per v2 doc §5.1; role-switch UI currently still lives on the
 * Me tab profile cover pending that move.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { StagePlaceholder, useFonts2 } from '@/components/ui';
import { color, space } from '@/theme/tokens';

export default function Account() {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <View style={s.sheet}>
      <View style={s.handle} />
      <Text style={[s.title, { fontFamily: f.display }]}>{t('account_title')}</Text>
      <StagePlaceholder />
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg, paddingTop: space.sm },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: color.line, alignSelf: 'center', marginBottom: space.md },
  title: { fontSize: 19, color: color.ink, marginBottom: space.md },
});
