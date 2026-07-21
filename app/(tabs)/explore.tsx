import React from 'react';
import { useTranslation } from 'react-i18next';
import { Screen, ScreenTitle } from '@/components/ui';
import { ExploreScreen } from '@/components/explore';

export default function Explore() {
  const { t } = useTranslation();
  return (
    <Screen>
      <ScreenTitle>{t('tab_explore')}</ScreenTitle>
      <ExploreScreen />
    </Screen>
  );
}
