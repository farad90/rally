import React from 'react';
import { useTranslation } from 'react-i18next';
import { Screen, ScreenTitle } from '@/components/ui';
import { AlertsScreen } from '@/components/alerts';

export default function Alerts() {
  const { t } = useTranslation();
  return (
    <Screen>
      <ScreenTitle>{t('tab_alerts')}</ScreenTitle>
      <AlertsScreen />
    </Screen>
  );
}
