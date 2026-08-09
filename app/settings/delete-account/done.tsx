/**
 * Delete-account wizard, step 5/5 — confirmation after request-deletion
 * succeeds. The account stays active during the grace period (see api's
 * AccountDeletionService.requestDeletion) — this screen states the exact
 * final date and that Settings' Danger zone (app/settings/index.tsx) shows
 * a cancel option until then. router.replace'd in from confirm.tsx so
 * back-navigation doesn't return into the wizard.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Screen, useFonts2 } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { fmtDate } from '@/i18n';
import { color, radius, space } from '@/theme/tokens';

export default function DeleteAccountDone() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const scheduledAt = user?.deletionScheduledAt ? new Date(user.deletionScheduledAt) : null;

  return (
    <Screen topInset>
      <View style={s.iconWrap}>
        <Feather name="clock" size={28} color={color.ink} />
      </View>

      <Text style={[s.title, { fontFamily: f.display }]}>{t('delete_account_done_title')}</Text>
      <Text style={[s.body, { fontFamily: f.body }]}>
        {scheduledAt
          ? t('delete_account_done_body', { date: fmtDate(scheduledAt, { year: 'numeric', month: 'long', day: 'numeric' }) })
          : ''}
      </Text>
      <Text style={[s.hint, { fontFamily: f.body }]}>{t('delete_account_done_cancel_hint')}</Text>

      <Btn label={t('delete_account_done_back_btn')} kind="ink" onPress={() => router.replace('/settings')} />
    </Screen>
  );
}

const s = StyleSheet.create({
  iconWrap: {
    width: 56, height: 56, borderRadius: radius.card, backgroundColor: color.card,
    borderWidth: 1, borderColor: color.line, alignItems: 'center', justifyContent: 'center',
    marginTop: space.xl, marginBottom: space.lg, alignSelf: 'center',
  },
  title: { fontSize: 19, color: color.ink, textAlign: 'center', marginBottom: space.sm },
  body: { fontSize: 14, color: color.ink, lineHeight: 21, textAlign: 'center', marginBottom: space.sm },
  hint: { fontSize: 12.5, color: color.ink2, textAlign: 'center', marginBottom: space.xl },
});
