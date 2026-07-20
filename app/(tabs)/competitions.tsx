import React from 'react';
import { useTranslation } from 'react-i18next';
import { Screen, ScreenTitle } from '@/components/ui';
import { LadderScreen } from '@/components/ladder';

export default function Ladders() {
  const { t } = useTranslation();
  return (
    <Screen>
      <ScreenTitle>{t('tab_ladders')}</ScreenTitle>
      <LadderScreen />
    </Screen>
  );
}
