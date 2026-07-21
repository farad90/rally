/**
 * OTP verification — TOP-LEVEL route for the same reason as identifier.tsx
 * (shared by signup, login, and Settings → Account → Link). `mode` decides
 * what happens on verify:
 *  - signup: no account exists yet — push into name/password collection.
 *  - login:  call mockLogin(); app/_layout.tsx's Stack.Protected reacts to
 *            the store and swaps navigators on its own, no manual nav here.
 *  - link:   call linkAuthMethod() and return to Settings → Account.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, OTPInput, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { fmtNum } from '@/i18n';
import { useAuthStore, AuthMethodType } from '@/store/auth';
import { color, space } from '@/theme/tokens';

type Mode = 'signup' | 'login' | 'link';
const RESEND_SECONDS = 30;

export default function Otp() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { mode, method, identifier } = useLocalSearchParams<{ mode: Mode; method: AuthMethodType; identifier: string }>();
  const [code, setCode] = useState('');
  const [seconds, setSeconds] = useState(RESEND_SECONDS);
  const [verifying, setVerifying] = useState(false);
  const mockLogin = useAuthStore((s) => s.mockLogin);
  const linkAuthMethod = useAuthStore((s) => s.linkAuthMethod);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = setTimeout(() => setSeconds((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);

  const ready = code.length === 6 && !verifying;

  const onVerify = () => {
    if (!ready) return;
    // MOCK — any 6-digit code is accepted here; Stage 7 validates it server-side.
    setVerifying(true);
    setTimeout(() => {
      if (mode === 'signup') {
        router.push({ pathname: '/profile-setup', params: { method, identifier } });
      } else if (mode === 'login') {
        mockLogin(method, identifier);
      } else {
        linkAuthMethod(method, identifier);
        router.dismissTo('/settings/account');
      }
    }, 500);
  };

  return (
    <Screen>
      <StepHeader title={t('otp_title')} onBack={() => router.back()} safeTop />
      <Text style={[s.sentTo, { fontFamily: f.body }]}>{t('otp_sent_to', { identifier })}</Text>

      <View style={{ marginVertical: space.xl }}>
        <OTPInput value={code} onChange={setCode} />
      </View>

      <Btn label={verifying ? '…' : t('otp_verify')} kind={ready ? 'court' : 'ghost'} onPress={onVerify} />

      <Pressable onPress={seconds === 0 ? () => setSeconds(RESEND_SECONDS) : undefined} style={s.resend} hitSlop={10}>
        <Text style={[s.resendText, { fontFamily: f.bodyMed }, seconds > 0 && s.resendTextDim]}>
          {seconds > 0 ? t('otp_resend_in', { n: fmtNum(seconds) }) : t('otp_resend')}
        </Text>
      </Pressable>
    </Screen>
  );
}

const s = StyleSheet.create({
  sentTo: { fontSize: 13.5, color: color.ink2, marginTop: space.sm },
  resend: { alignSelf: 'center', marginTop: space.lg, padding: space.sm },
  resendText: { fontSize: 13, color: color.court },
  resendTextDim: { color: color.ink3 },
});
