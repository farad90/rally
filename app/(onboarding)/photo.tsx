/**
 * Onboarding step 3/4 — photo. If avatarSource === 'telegram' (Telegram
 * doc §4.1), the pulled avatar shows already filled in. "Change photo"
 * (Phase 1 — real image picker via src/lib/imagePicker.ts, replacing the
 * old MOCK toggle) uploads immediately through the same /me/avatar
 * endpoint account.tsx uses — the user already holds a real session by
 * this step — and mirrors the result into the onboarding draft so
 * completeOnboarding's own avatarUrl/avatarSource echo the same value.
 */
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { Avatar, Btn, Screen, ScreenTitle, StepDots, StepHeader, useFonts2 } from '@/components/ui';
import { ImageCropModal } from '@/components/ImageCropModal';
import { useOnboardingDraft } from '@/components/onboarding';
import { useAuthStore } from '@/store/auth';
import { ApiError } from '@/api/errors';
import { pickImage } from '@/lib/imagePicker';
import { color, space } from '@/theme/tokens';

export default function OnboardingPhoto() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const uploadAvatar = useAuthStore((s) => s.uploadAvatar);
  const avatarSource = useOnboardingDraft((s) => s.avatarSource);
  const setAvatar = useOnboardingDraft((s) => s.setAvatar);
  const fromTelegram = avatarSource === 'telegram';
  const [busy, setBusy] = useState(false);
  const [cropSourceUri, setCropSourceUri] = useState<string | null>(null);

  const onChangePhoto = async () => {
    const picked = await pickImage();
    if (!picked.ok) {
      if (picked.error === 'cancelled') return;
      const message = picked.error === 'permission' ? t('image_picker_permission_denied')
        : picked.error === 'type' ? t('image_picker_invalid_type')
        : t('image_picker_too_large');
      Alert.alert(t('upload_error_title'), message);
      return;
    }
    setCropSourceUri(picked.image.uri);
  };

  const onCropConfirm = async (croppedUri: string) => {
    setCropSourceUri(null);
    setBusy(true);
    try {
      await uploadAvatar(croppedUri, 'image/jpeg', `avatar-${Date.now()}.jpg`);
      setAvatar('upload', useAuthStore.getState().user?.avatarUrl ?? null);
    } catch (err) {
      Alert.alert(t('upload_error_title'), err instanceof ApiError ? err.message : t('upload_generic_error'));
    } finally {
      setBusy(false);
    }
  };

  const goNext = () => router.push('/bio');

  return (
    <Screen>
      <StepHeader onBack={() => router.back()} safeTop />
      <StepDots count={4} active={2} />
      <ScreenTitle>{t('onboarding_photo_title')}</ScreenTitle>

      <View style={s.body}>
        <View>
          <Avatar initials={user?.initials ?? '?'} tone={user?.tone ?? 'a1'} size={100} photoUrl={user?.avatarUrl} />
          {fromTelegram ? (
            <View style={s.badge}>
              <FontAwesome name="telegram" size={13} color={color.white} />
            </View>
          ) : null}
        </View>
        {fromTelegram ? <Text style={[s.hint, { fontFamily: f.body }]}>{t('onboarding_photo_from_telegram')}</Text> : null}
        <Pressable onPress={busy ? undefined : onChangePhoto} hitSlop={10}>
          <Text style={[s.change, { fontFamily: f.bodyMed }]}>{busy ? '…' : t('onboarding_photo_change')}</Text>
        </Pressable>
      </View>

      <Btn label={t('onboarding_next')} kind="court" onPress={goNext} />
      <Pressable onPress={goNext} style={s.skip} hitSlop={10}>
        <Text style={[s.skipText, { fontFamily: f.body }]}>{t('onboarding_photo_skip')}</Text>
      </Pressable>

      <ImageCropModal
        visible={cropSourceUri !== null}
        uri={cropSourceUri}
        shape="square"
        onCancel={() => setCropSourceUri(null)}
        onConfirm={onCropConfirm}
      />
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
