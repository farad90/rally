import React from 'react';
import { Screen } from '@/components/ui';
import { AlertsScreen } from '@/components/alerts';

export default function Alerts() {
  return (
    <Screen topInset>
      <AlertsScreen />
    </Screen>
  );
}
