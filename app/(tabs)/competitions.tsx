import React from 'react';
import { useTranslation } from 'react-i18next';
import { Screen, ScreenTitle } from '@/components/ui';
import { CompetitionsScreen } from '@/components/competition';

export default function Competitions() {
  const { t } = useTranslation();
  return (
    <Screen>
      <ScreenTitle>{t('tab_competitions')}</ScreenTitle>
      <CompetitionsScreen />
    </Screen>
  );
}
