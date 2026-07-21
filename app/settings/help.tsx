/** Settings -> Help & Support. Stub list per CLAUDE.md. */
import React from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Card, ListRow, Screen, StepHeader } from '@/components/ui';

export default function SettingsHelp() {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <Screen>
      <StepHeader title={t('settings_section_help')} onBack={() => router.back()} />
      <Card>
        <ListRow label={t('help_faq')} icon="help-circle" onPress={() => Alert.alert(t('help_faq'), t('coming_soon'))} />
        <ListRow label={t('help_contact')} icon="mail" onPress={() => Alert.alert(t('help_contact'), t('coming_soon'))} />
      </Card>
    </Screen>
  );
}
