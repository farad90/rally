/**
 * OTP verification — TOP-LEVEL route for the same reason as identifier.tsx
 * (shared by signup, login, and Settings → Account → Link). `mode` decides
 * what happens on verify:
 *  - signup: no /auth/signup call yet (needs name+password, not collected
 *            here) — just carries {method, identifier, code} forward into
 *            profile-setup/terms, which make the real call. A bad/expired
 *            code only surfaces there, since there's no separate "verify
 *            code" endpoint — this matches what AUTH-DONE.md already
 *            anticipated ("this screen never should have validated the
 *            code client-side even in a real build").
 *  - login:  calls login(); app/_layout.tsx's Stack.Protected reacts to the
 *            store and swaps navigators on its own, no manual nav here. A
 *            404 (unrecognized identifier) surfaces "no account found" with
 *            a link back to signup, per the real backend's documented
 *            deviation from the mock's silent-account-creation behavior.
 *  - link:   calls linkAuthMethod() and returns to Settings → Account.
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

type Mode = 'signup' | 'login' | 'link';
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
  const [notFound, setNotFound] = useState(false);
  const requestOtp = useAuthStore((s) => s.requestOtp);
  const login = useAuthStore((s) => s.login);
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
    setNotFound(false);
    try {
      if (mode === 'signup') {
        router.push({ pathname: '/profile-setup', params: { method, identifier, code } });
      } else if (mode === 'login') {
        await login(method, identifier, code);
      } else {
        await linkAuthMethod(method, identifier, code);
        router.dismissTo('/settings/account');
      }
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) {
        if (err.status === 404) setNotFound(true);
        else setError(t('auth_code_error'));
      }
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
        {notFound ? (
          <View style={s.notFoundWrap}>
            <Text style={[s.errorText, { fontFamily: f.body }]}>{t('otp_no_account_message', { identifier })}</Text>
            <Pressable
              onPress={() => router.replace({ pathname: '/identifier', params: { mode: 'signup', method } })}
              hitSlop={8}
            >
              <Text style={[s.resendText, { fontFamily: f.bodyMed }]}>{t('otp_no_account_cta')}</Text>
            </Pressable>
          </View>
        ) : null}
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
  notFoundWrap: { alignItems: 'center', marginTop: space.sm, gap: space.xs },
});
