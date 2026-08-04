/**
 * OTP verification — TOP-LEVEL route for the same reason as identifier.tsx
 * (shared by signup and Settings → Account → Link). `mode` decides what
 * happens on verify:
 *  - signup: calls POST /auth/otp/verify (item 11) — a real, non-consuming
 *            correctness+expiry check, right here on the entry screen, so
 *            a wrong/expired code is never blamed on the user several
 *            steps later. The code then carries forward into profile-
 *            setup/terms, which make the real, consuming /auth/signup
 *            call — verifyAndExtend already gave it a 30-minute grace
 *            window (OtpService), so filling in name/password/terms can
 *            never make it "expire out from under them".
 *  - link:   calls linkAuthMethod() and returns to Settings → Account.
 * Login no longer routes here — it's password-first now (/login-password),
 * OTP being reserved for signup verification and password recovery.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, DevOtpHint, OTPInput, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { fmtNum } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { ApiError } from '@/api/errors';
import { color, space } from '@/theme/tokens';

type Mode = 'signup' | 'link';
type Method = 'email' | 'mobile';
const RESEND_SECONDS = 30;

export default function Otp() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { mode, method, identifier, devCode: initialDevCode } = useLocalSearchParams<{
    mode: Mode; method: Method; identifier: string; devCode?: string;
  }>();
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState(initialDevCode);
  const [seconds, setSeconds] = useState(RESEND_SECONDS);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const requestOtp = useAuthStore((s) => s.requestOtp);
  const verifyOtpCode = useAuthStore((s) => s.verifyOtpCode);
  const linkAuthMethod = useAuthStore((s) => s.linkAuthMethod);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = setTimeout(() => setSeconds((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);

  const ready = code.length === 6 && !verifying;

  const onVerify = async () => {
    if (!ready) return;
    setVerifying(true);
    setError(undefined);
    try {
      if (mode === 'signup') {
        // Item 11 — check correctness+expiry right here, not deferred to
        // the final signup call several steps later (name/password/terms).
        // A real failure (wrong/expired code) surfaces on THIS screen now.
        await verifyOtpCode(method, identifier, code);
        router.push({ pathname: '/profile-setup', params: { method, identifier, code } });
      } else {
        await linkAuthMethod(method, identifier, code);
        router.dismissTo('/settings/account');
      }
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) setError(t('auth_code_error'));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <Screen>
      <StepHeader title={t('otp_title')} onBack={() => router.back()} safeTop />
      <Text style={[s.sentTo, { fontFamily: f.body }]}>{t('otp_sent_to', { identifier })}</Text>

      <View style={{ marginVertical: space.xl }}>
        <OTPInput value={code} onChange={setCode} />
        <DevOtpHint code={devCode} />
        {error ? <Text style={[s.errorText, { fontFamily: f.body }]}>{error}</Text> : null}
      </View>

      <Btn label={verifying ? '…' : t('otp_verify')} kind={ready ? 'court' : 'ghost'} onPress={onVerify} />

      <Pressable
        onPress={seconds === 0 ? () => {
          requestOtp(method, identifier).then((r) => setDevCode(r.devCode)).catch(() => {});
          setSeconds(RESEND_SECONDS);
        } : undefined}
        style={s.resend}
        hitSlop={10}
      >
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
  errorText: { fontSize: 12.5, color: color.loss, textAlign: 'center', marginTop: space.sm },
});
