/**
 * Settings — replaces the Me tab's old inline language switcher (Stage 1)
 * with a full screen + sub-screens, per CLAUDE.md Stage 6 deliverable 5.
 */
import React from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Card, ListRow, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { color, space } from '@/theme/tokens';

export default function SettingsIndex() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const mockLogout = useAuthStore((s) => s.mockLogout);
  const mockDeleteAccount = useAuthStore((s) => s.mockDeleteAccount);

  const onDelete = () => {
    // Mock-only confirmation dialog — no real data is destroyed beyond
    // this session's local mock account (see mockDeleteAccount comment).
    Alert.alert(t('danger_delete_confirm_title'), t('danger_delete_confirm_body'), [
      { text: t('danger_cancel'), style: 'cancel' },
      { text: t('danger_delete_confirm_action'), style: 'destructive', onPress: () => mockDeleteAccount() },
    ]);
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
        <ListRow label={t('danger_logout')} icon="log-out" onPress={() => mockLogout()} />
        <ListRow label={t('danger_delete_account')} icon="trash-2" danger onPress={onDelete} />
      </Card>

      <View style={{ height: space.xl }} />
    </Screen>
  );
}

const s = StyleSheet.create({
  section: { fontSize: 13, color: color.ink2, marginTop: space.lg, marginBottom: space.sm },
});
