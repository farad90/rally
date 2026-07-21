/**
 * Onboarding step 3/4 — photo. If avatarSource === 'telegram' (Telegram
 * doc §4.1), the pulled avatar shows already filled in, editable via
 * "Change photo" (// MOCK — no real image picker wired yet; this just
 * clears the Telegram default back to initials, proving it's editable
 * and not locked, per CLAUDE.md).
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { Avatar, Btn, Screen, ScreenTitle, StepDots, StepHeader, useFonts2 } from '@/components/ui';
import { useOnboardingDraft } from '@/components/onboarding';
import { useAuthStore } from '@/store/auth';
import { color, space } from '@/theme/tokens';

export default function OnboardingPhoto() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const avatarSource = useOnboardingDraft((s) => s.avatarSource);
  const setAvatar = useOnboardingDraft((s) => s.setAvatar);
  const fromTelegram = avatarSource === 'telegram';

  const onChangePhoto = () => {
    // MOCK — no real image picker in this stage; toggling proves the
    // Telegram default is editable, not a permanent binding.
    setAvatar(fromTelegram ? 'initials' : 'telegram', fromTelegram ? null : (user?.avatarUrl ?? null));
  };

  const goNext = () => router.push('/bio');

  return (
    <Screen>
      <StepHeader onBack={() => router.back()} safeTop />
      <StepDots count={4} active={2} />
      <ScreenTitle>{t('onboarding_photo_title')}</ScreenTitle>

      <View style={s.body}>
        <View>
          <Avatar initials={user?.initials ?? '?'} tone={user?.tone ?? 'a1'} size={100} />
          {fromTelegram ? (
            <View style={s.badge}>
              <FontAwesome name="telegram" size={13} color={color.white} />
            </View>
          ) : null}
        </View>
        {fromTelegram ? <Text style={[s.hint, { fontFamily: f.body }]}>{t('onboarding_photo_from_telegram')}</Text> : null}
        <Pressable onPress={onChangePhoto} hitSlop={10}>
          <Text style={[s.change, { fontFamily: f.bodyMed }]}>{t('onboarding_photo_change')}</Text>
        </Pressable>
      </View>

      <Btn label={t('onboarding_next')} kind="court" onPress={goNext} />
      <Pressable onPress={goNext} style={s.skip} hitSlop={10}>
        <Text style={[s.skipText, { fontFamily: f.body }]}>{t('onboarding_photo_skip')}</Text>
      </Pressable>
    </Screen>
  );
}

const s = StyleSheet.create({
  body: { alignItems: 'center', gap: space.sm, marginVertical: space.xl },
  badge: {
    position: 'absolute', bottom: -2, end: -2, width: 26, height: 26, borderRadius: 13,
    backgroundColor: color.court, borderWidth: 2, borderColor: color.paper,
    alignItems: 'center', justifyContent: 'center',
  },
  hint: { fontSize: 12.5, color: color.ink2, marginTop: space.sm },
  change: { fontSize: 13, color: color.court, marginTop: space.xs },
  skip: { alignSelf: 'center', marginTop: space.md, padding: space.sm },
  skipText: { fontSize: 13, color: color.ink2 },
});
