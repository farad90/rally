/** Onboarding step 2/4 — city (mock text input, no geo lookup). */
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Btn, Screen, ScreenTitle, StepDots, StepHeader, TextField } from '@/components/ui';
import { useOnboardingDraft } from '@/components/onboarding';
import { space } from '@/theme/tokens';
import { View } from 'react-native';

export default function OnboardingCity() {
  const { t } = useTranslation();
  const router = useRouter();
  const city = useOnboardingDraft((s) => s.city);
  const setCity = useOnboardingDraft((s) => s.setCity);
  const [touched, setTouched] = useState(false);

  const onNext = () => {
    setTouched(true);
    if (!city.trim()) return;
    router.push('/photo');
  };

  return (
    <Screen>
      <StepHeader onBack={() => router.back()} safeTop />
      <StepDots count={4} active={1} />
      <ScreenTitle>{t('onboarding_city_title')}</ScreenTitle>
      <View style={{ marginTop: space.lg }}>
        <TextField
          value={city}
          onChangeText={setCity}
          placeholder={t('onboarding_city_placeholder')}
          error={touched && !city.trim() ? t('onboarding_city_error') : undefined}
        />
      </View>
      <Btn label={t('onboarding_next')} kind={city.trim() ? 'court' : 'ghost'} onPress={onNext} />
    </Screen>
  );
}
