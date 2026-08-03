/**
 * Rally auth domain file — Stage 6. Shared chrome for the app/(auth)/ and
 * app/(onboarding)/ route files plus the three top-level screens shared
 * between the pre-login flow and Settings → Account linking (identifier,
 * otp, telegram-connect — see those files for why they live at the app
 * root instead of inside app/(auth)/). Screens stay thin; layout/logic
 * that's reused across screens lives here (project workflow: one file
 * per domain).
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Btn } from '@/components/ui';
import { color, space } from '@/theme/tokens';

/** Wordmark, identical to TopBar's, for full-screen pre-auth chrome. */
export function AuthWordmark() {
  return (
    <View style={s.wordmarkRow}>
      <Text style={s.wordmark}>Rally</Text>
      <View style={s.ballDot} />
    </View>
  );
}

/**
 * Entry buttons — Email / Telegram. Same kind, same size, same order every
 * render: no method is visually primary (Telegram doc §4 — fully
 * symmetric). `mode` carries through to identifier/otp/telegram-connect so
 * they know whether they're creating an account or signing into an
 * existing one.
 *
 * Mobile (SMS OTP) is a deliberate, temporary v1 launch scoping decision —
 * deferred to v2, not removed: Kavenegar wasn't provisioned for this
 * launch, and shipping the button would silently no-op (SmsProvider logs
 * and returns instead of throwing when unconfigured — correct behavior
 * for local dev, wrong to expose to a real user with no code ever
 * arriving). `AuthMethodType`/`Method` unions across the auth screens
 * deliberately still include 'mobile' — the backend and every downstream
 * screen (identifier.tsx, otp.tsx, login-password.tsx) already handle it
 * generically, so re-enabling it in v2 is just adding this one button
 * back, not new engineering work.
 */
export function AuthMethodButtons({ mode }: { mode: 'signup' | 'login' }) {
  const { t } = useTranslation();
  const router = useRouter();

  // Login: email goes straight to identifier+password (no OTP) — the
  // everyday login path. Signup: identifier→otp still verifies ownership.
  const onMethod = (method: 'email') =>
    mode === 'login'
      ? router.push({ pathname: '/login-password', params: { method } })
      : router.push({ pathname: '/identifier', params: { mode, method } });
  const goTelegram = () =>
    router.push({ pathname: '/telegram-connect', params: { mode } });

  return (
    <View style={s.methods}>
      <Btn label={t('continue_with_email')} kind="ink" onPress={() => onMethod('email')} />
      <Btn label={t('continue_with_telegram')} kind="ink" onPress={goTelegram} />
    </View>
  );
}

const s = StyleSheet.create({
  wordmarkRow: { flexDirection: 'row', alignItems: 'flex-end', alignSelf: 'center', marginBottom: space.xl },
  wordmark: { fontFamily: 'Archivo_800ExtraBold', fontSize: 26, color: color.ink, letterSpacing: -0.5 },
  ballDot: {
    width: 11, height: 11, borderRadius: 5.5, backgroundColor: color.ball,
    borderWidth: 2, borderColor: color.ink, marginStart: 4, marginBottom: 5,
  },
  methods: { gap: space.md },
});
