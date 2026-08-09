/** Settings -> About. App version + Terms/Privacy stubs per CLAUDE.md. */
import React from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { Card, ListRow, Screen, StepHeader } from '@/components/ui';

export default function SettingsAbout() {
  const { t } = useTranslation();
  const router = useRouter();
  const version = Constants.expoConfig?.version ?? '0.1.0';

  return (
    <Screen>
      <StepHeader title={t('settings_section_about')} onBack={() => router.back()} safeTop />
      <Card>
        <ListRow label={t('about_version')} value={version} />
        <ListRow label={t('about_terms')} icon="file-text" onPress={() => Alert.alert(t('about_terms'), t('coming_soon'))} />
        <ListRow label={t('about_privacy')} icon="shield" onPress={() => Alert.alert(t('about_privacy'), t('coming_soon'))} />
      </Card>
    </Screen>
  );
}
