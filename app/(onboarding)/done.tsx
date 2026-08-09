/**
 * Onboarding done — writes the accumulated draft into the real session
 * via completeOnboarding(). app/_layout.tsx reacts to onboarded flipping
 * true and routes into (tabs) on its own; no manual navigation here.
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Feather } from '@expo/vector-icons';
import { Btn, Screen, ScreenTitle, useFonts2 } from '@/components/ui';
import { useOnboardingDraft } from '@/components/onboarding';
import { useAuthStore } from '@/store/auth';
import { color, space } from '@/theme/tokens';

export default function OnboardingDone() {
  const { t } = useTranslation();
  const f = useFonts2();
  const draft = useOnboardingDraft();
  const reset = useOnboardingDraft((s) => s.reset);
  const completeOnboarding = useAuthStore((s) => s.completeOnboarding);
  const [submitting, setSubmitting] = useState(false);

  const onFinish = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await completeOnboarding({
        sports: draft.sports, city: draft.city, bio: draft.bio,
        avatarUrl: draft.avatarUrl, avatarSource: draft.avatarSource,
      });
      reset();
      // app/_layout.tsx routes to (tabs) once user.onboarded flips true.
    } catch {
      // network errors are already toasted by the api client; the user
      // stays on this screen and can retry
      setSubmitting(false);
    }
  };

  return (
    <Screen scroll={false} topInset>
      <View style={s.body}>
        <View style={s.iconWrap}>
          <Feather name="check-circle" size={48} color={color.court} />
        </View>
        <ScreenTitle>{t('onboarding_done_title')}</ScreenTitle>
        <Text style={[s.sub, { fontFamily: f.body }]}>{t('onboarding_done_sub')}</Text>
        <View style={{ width: '100%', marginTop: space.xl }}>
          <Btn label={submitting ? '…' : t('onboarding_done_cta')} kind={submitting ? 'ghost' : 'court'} onPress={onFinish} />
        </View>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  iconWrap: {
    width: 88, height: 88, borderRadius: 44, backgroundColor: color.courtSoft,
    alignItems: 'center', justifyContent: 'center', marginBottom: space.lg,
  },
  sub: { fontSize: 14, color: color.ink2, textAlign: 'center', marginTop: space.sm, lineHeight: 20 },
});
