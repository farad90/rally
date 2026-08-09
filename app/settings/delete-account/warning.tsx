/**
 * Delete-account wizard, step 1/5 — Phase 2 (Settings & Feature Additions).
 * Reached from Settings' Danger zone (app/settings/index.tsx). Purely
 * informational; the actual reason/action/confirmation happen on the
 * following steps (see src/components/delete-account.tsx for the shared
 * draft store this whole flow accumulates into).
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { color, radius, space } from '@/theme/tokens';

export default function DeleteAccountWarning() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();

  return (
    <Screen>
      <StepHeader title={t('delete_account_title')} onBack={() => router.back()} safeTop />

      <View style={s.iconWrap}>
        <Feather name="alert-triangle" size={28} color={color.loss} />
      </View>

      <Text style={[s.body, { fontFamily: f.body }]}>{t('delete_account_warning_body')}</Text>

      <Btn label={t('identifier_continue')} kind="ink" onPress={() => router.push('/settings/delete-account/reason')} />
    </Screen>
  );
}

const s = StyleSheet.create({
  iconWrap: {
    width: 56, height: 56, borderRadius: radius.card, backgroundColor: color.card,
    borderWidth: 1, borderColor: color.line, alignItems: 'center', justifyContent: 'center',
    marginTop: space.lg, marginBottom: space.lg,
  },
  body: { fontSize: 14, color: color.ink, lineHeight: 21, marginBottom: space.xl },
});
