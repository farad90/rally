/** Onboarding flow stack — pushed screens (sports/city/photo/bio/done), each builds its own StepHeader + StepDots. */
import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { useAuthStore } from '@/store/auth';
import { useOnboardingDraft } from '@/components/onboarding';

export default function OnboardingLayout() {
  useEffect(() => {
    // Seed the draft once per onboarding run — picks up a Telegram-sourced
    // avatar (Telegram doc §4.1) so the photo step shows it pre-filled.
    useOnboardingDraft.getState().seed(useAuthStore.getState().user);
  }, []);

  return <Stack screenOptions={{ headerShown: false }} />;
}
