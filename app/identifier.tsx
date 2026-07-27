/**
 * Identifier entry (email or mobile) — a TOP-LEVEL route, not inside
 * app/(auth)/, because it's shared by two flows that live in different
 * parts of the navigator: pre-login signup (app/(auth)/…) AND Settings →
 * Account → Link, reached only once already authenticated
 * (app/settings/account.tsx). A route nested inside app/(auth)/ would be
 * unreachable once authed (app/_layout.tsx's Stack.Protected only mounts
 * that group for a guest). `mode` distinguishes the two: 'signup' | 'link'.
 * Login no longer routes here — it's password-first now (/login-password),
 * OTP being reserved for signup verification and password recovery.
 */
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Screen, StepHeader, TextField } from '@/components/ui';
import { useAuthStore } from '@/store/auth';

type Mode = 'signup' | 'link';

export default function Identifier() {
  const { t } = useTranslation();
  const router = useRouter();
  const { mode, method } = useLocalSearchParams<{ mode: Mode; method: 'email' | 'mobile' }>();
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const requestOtp = useAuthStore((s) => s.requestOtp);

  const isEmail = method === 'email';
  const valid = isEmail
    ? /^\S+@\S+\.\S+$/.test(value.trim())
    : value.replace(/[^0-9]/g, '').length >= 7;

  const onContinue = async () => {
    if (!valid || submitting) return;
    const identifier = value.trim();
    setSubmitting(true);
    try {
      const { devCode } = await requestOtp(method, identifier);
      router.push({ pathname: '/otp', params: { mode, method, identifier, devCode: devCode ?? '' } });
    } catch {
      // network errors are already toasted by the api client; a validation
      // rejection (malformed identifier) can't happen given the checks above
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <StepHeader title={t(isEmail ? 'identifier_email_label' : 'identifier_mobile_label')} onBack={() => router.back()} safeTop />
      <TextField
        value={value}
        onChangeText={setValue}
        placeholder={t(isEmail ? 'identifier_email_placeholder' : 'identifier_mobile_placeholder')}
        keyboardType={isEmail ? 'email-address' : 'phone-pad'}
        autoCapitalize="none"
      />
      <Btn label={submitting ? '…' : t('identifier_continue')} kind={valid && !submitting ? 'court' : 'ghost'} onPress={onContinue} />
    </Screen>
  );
}
