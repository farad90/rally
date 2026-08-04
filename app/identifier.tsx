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
  const { mode, method: rawMethod } = useLocalSearchParams<{ mode: Mode; method: 'email' | 'mobile' }>();
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const requestOtp = useAuthStore((s) => s.requestOtp);

  // This is a top-level, always-mounted route (see this file's own header
  // comment) — expo-router's own known fallback-routing quirk (documented
  // at length in app/_layout.tsx's guard effect) can occasionally land
  // here with no params at all, from a stale bare "/" resolution rather
  // than a real tap on "Continue with Email". `method` defaults to
  // 'email' rather than silently falling through to a "Mobile number"
  // form nobody's UI ever offers (mobile signup is deferred to v2 —
  // src/components/auth.tsx's AuthMethodButtons doc comment) — a
  // confusing, out-of-nowhere screen a real user hit repeatedly before
  // this fix. Deliberately NOT also firing our own router.replace() here
  // for the missing-`mode` case (an earlier version of this fix did) —
  // app/_layout.tsx's own guard effect already has a carefully-ordered,
  // deferred redirect for exactly this same stray-mount scenario, and a
  // second competing replace() call racing it is what caused a real,
  // reproducible "Maximum update depth exceeded" crash loop (confirmed
  // live: happened on a cold page load into an already-authenticated
  // session, not just on this screen's own re-render). Rendering a
  // harmless, correctly-defaulted-to-email form and letting _layout's
  // own mechanism silently correct the stray mount shortly after is
  // strictly safer than adding a second navigation actor.
  const method: 'email' | 'mobile' = rawMethod === 'mobile' ? 'mobile' : 'email';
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
