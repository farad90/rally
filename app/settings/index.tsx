/**
 * Settings — replaces the Me tab's old inline language switcher (Stage 1)
 * with a full screen + sub-screens, per CLAUDE.md Stage 6 deliverable 5.
 * Phase 2 (Settings & Feature Additions) — "Delete Account" no longer
 * shows an inline confirm Alert; it opens the 5-step wizard under
 * app/settings/delete-account/*.tsx. While a deletion is scheduled
 * (accountStatus === 'pending_deletion'), the Danger zone instead shows
 * the exact date + a Cancel action, straight from src/store/auth.ts's
 * cancelAccountDeletion — this is the "cancel here" path done.tsx promises.
 */
import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Card, ListRow, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { ApiError } from '@/api/errors';
import { fmtDate } from '@/i18n';
import { color, space } from '@/theme/tokens';

export default function SettingsIndex() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);
  const user = useAuthStore((s) => s.user);
  const cancelAccountDeletion = useAuthStore((s) => s.cancelAccountDeletion);
  const [busy, setBusy] = useState(false);

  const pendingDeletion = user?.accountStatus === 'pending_deletion';

  const onCancelDeletion = async () => {
    setBusy(true);
    try {
      await cancelAccountDeletion();
    } catch (err) {
      Alert.alert(t('upload_error_title'), err instanceof ApiError ? err.message : t('upload_generic_error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <StepHeader title={t('settings_title')} onBack={() => router.back()} safeTop />

      <Card>
        <ListRow label={t('settings_section_account')} icon="user" onPress={() => router.push('/settings/account')} />
        <ListRow label={t('settings_section_privacy')} icon="lock" onPress={() => router.push('/settings/privacy')} />
        <ListRow label={t('settings_section_notifications')} icon="bell" onPress={() => router.push('/settings/notifications')} />
        <ListRow label={t('settings_section_language')} icon="globe" onPress={() => router.push('/settings/language')} />
        <ListRow label={t('settings_section_help')} icon="help-circle" onPress={() => router.push('/settings/help')} />
        <ListRow label={t('settings_section_about')} icon="info" onPress={() => router.push('/settings/about')} />
      </Card>

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('settings_section_danger')}</Text>
      <Card>
        <ListRow label={t('danger_logout')} icon="log-out" onPress={() => { logout().catch(() => {}); }} />
        {pendingDeletion ? (
          <>
            <View style={s.pendingBanner}>
              <Text style={[s.pendingText, { fontFamily: f.body }]}>
                {user?.deletionScheduledAt
                  ? t('delete_account_pending_banner', { date: fmtDate(new Date(user.deletionScheduledAt), { year: 'numeric', month: 'long', day: 'numeric' }) })
                  : ''}
              </Text>
            </View>
            <ListRow
              label={busy ? '…' : t('delete_account_cancel_btn')}
              icon="rotate-ccw"
              onPress={busy ? undefined : onCancelDeletion}
            />
          </>
        ) : (
          <ListRow label={t('danger_delete_account')} icon="trash-2" danger onPress={() => router.push('/settings/delete-account/warning')} />
        )}
      </Card>

      <View style={{ height: space.xl }} />
    </Screen>
  );
}

const s = StyleSheet.create({
  section: { fontSize: 13, color: color.ink2, marginTop: space.lg, marginBottom: space.sm },
  pendingBanner: { paddingHorizontal: space.md, paddingVertical: 12, borderTopWidth: 1, borderTopColor: color.line },
  pendingText: { fontSize: 12.5, color: color.loss, lineHeight: 18 },
});
