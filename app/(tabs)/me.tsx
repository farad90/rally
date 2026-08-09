/**
 * Me — profile identity. The page-title header + gear-icon Settings
 * button were removed (item 19/20) — Settings is now a plain text link
 * under the cover photo (ProfileHero, src/components/profile.tsx),
 * end-aligned, no icon.
 */
import React from 'react';
import { Screen } from '@/components/ui';
import { ProfileScreen } from '@/components/profile';

export default function Me() {
  return (
    <Screen topInset>
      <ProfileScreen />
    </Screen>
  );
}
