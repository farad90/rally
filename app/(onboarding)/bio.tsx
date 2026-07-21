/** Onboarding step 4/4 — short bio, optional/skippable. */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Btn, Screen, ScreenTitle, StepDots, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { useOnboardingDraft } from '@/components/onboarding';
import { color, space } from '@/theme/tokens';

export default function OnboardingBio() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const bio = useOnboardingDraft((s) => s.bio);
  const setBio = useOnboardingDraft((s) => s.setBio);

  const goNext = () => router.push('/done');

  return (
    <Screen>
      <StepHeader onBack={() => router.back()} safeTop />
      <StepDots count={4} active={3} />
      <ScreenTitle>{t('onboarding_bio_title')}</ScreenTitle>
      <View style={{ marginTop: space.lg }}>
        <TextField value={bio} onChangeText={setBio} placeholder={t('onboarding_bio_placeholder')} multiline />
      </View>
      <Btn label={t('onboarding_next')} kind="court" onPress={goNext} />
      <Pressable onPress={goNext} style={s.skip} hitSlop={10}>
        <Text style={[s.skipText, { fontFamily: f.body }]}>{t('onboarding_bio_skip')}</Text>
      </Pressable>
    </Screen>
  );
}

const s = StyleSheet.create({
  skip: { alignSelf: 'center', marginTop: space.md, padding: space.sm },
  skipText: { fontSize: 13, color: color.ink2 },
});
