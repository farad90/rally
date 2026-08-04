/**
 * Forgot password — email only for now (Telegram has no password to
 * forget; mobile is deferred to v2 alongside the rest of SMS OTP, see
 * src/components/auth.tsx's AuthMethodButtons doc comment — `method` stays
 * a real state variable rather than a hardcoded literal so re-enabling
 * mobile later is just restoring the Chip toggle below, not new logic).
 * Self-contained multi-step screen (method+identifier -> code -> new
 * password) rather than three separate routes, since nothing else in the
 * app reuses these steps individually.
 *
 * Items 11/13 — two real fixes on top of the original flow:
 *  - requestOtp now passes requireExistingAccount, so an unregistered
 *    identifier gets an immediate, honest 404 ("sign up instead") right
 *    at step 1, instead of silently sending a code nobody can ever use.
 *  - the code step now calls the real, non-consuming POST /auth/otp/verify
 *    (item 11) before advancing, instead of only checking `code.length
 *    === 6` client-side — a wrong/expired code surfaces right here, not
 *    three taps later after the user already typed a new password.
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Btn, DevOtpHint, isPasswordValid, OTPInput, PasswordRequirements, Screen, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { ApiError } from '@/api/errors';
import { color, space } from '@/theme/tokens';

type Step = 'identifier' | 'code' | 'new-password';

export default function ForgotPassword() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const requestOtp = useAuthStore((s) => s.requestOtp);
  const verifyOtpCode = useAuthStore((s) => s.verifyOtpCode);
  const resetPassword = useAuthStore((s) => s.resetPassword);

  const [step, setStep] = useState<Step>('identifier');
  // Not state-toggled anymore (mobile deferred to v2, see this file's own
  // header comment) — kept as a plain const, not a hardcoded literal
  // inline, so requestOtp's call site below doesn't need to change either.
  const method: 'email' | 'mobile' = 'email';
  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string | undefined>();
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resetError, setResetError] = useState<string | undefined>();
  const [codeError, setCodeError] = useState<string | undefined>();
  const [noAccount, setNoAccount] = useState(false);

  const isEmail = method === 'email';
  const identifierValid = isEmail ? /^\S+@\S+\.\S+$/.test(identifier.trim()) : identifier.replace(/[^0-9]/g, '').length >= 7;

  const back = () => {
    if (step === 'identifier') router.back();
    else if (step === 'code') setStep('identifier');
    else setStep('code');
  };

  return (
    <Screen>
      <StepHeader title={t('forgot_title')} onBack={back} safeTop />

      {step === 'identifier' ? (
        <>
          <TextField
            value={identifier}
            onChangeText={(v) => { setIdentifier(v); setNoAccount(false); }}
            placeholder={t(isEmail ? 'identifier_email_placeholder' : 'identifier_mobile_placeholder')}
            keyboardType={isEmail ? 'email-address' : 'phone-pad'}
            autoCapitalize="none"
          />
          {noAccount ? (
            <View style={s.noAccountWrap}>
              <Text style={[s.errorText, { fontFamily: f.body }]}>{t('otp_no_account_message', { identifier })}</Text>
              <Pressable
                onPress={() => router.replace({ pathname: '/identifier', params: { mode: 'signup', method } })}
                hitSlop={8}
              >
                <Text style={[s.linkText, { fontFamily: f.bodyMed }]}>{t('otp_no_account_cta')}</Text>
              </Pressable>
            </View>
          ) : null}
          <Btn
            label={submitting ? '…' : t('identifier_continue')}
            kind={identifierValid && !submitting ? 'court' : 'ghost'}
            onPress={async () => {
              if (!identifierValid || submitting) return;
              setSubmitting(true);
              setNoAccount(false);
              try {
                const { devCode: code } = await requestOtp(method, identifier.trim(), true);
                setDevCode(code);
                setStep('code');
              } catch (err) {
                if (err instanceof ApiError && !err.isNetworkError && err.status === 404) setNoAccount(true);
              } finally {
                setSubmitting(false);
              }
            }}
          />
        </>
      ) : null}

      {step === 'code' ? (
        <>
          <Text style={[s.hint, { fontFamily: f.body }]}>{t('otp_sent_to', { identifier })}</Text>
          <View style={{ marginVertical: space.xl }}>
            <OTPInput value={code} onChange={(v) => { setCode(v); setCodeError(undefined); }} />
            <DevOtpHint code={devCode} />
            {codeError ? <Text style={[s.errorText, { fontFamily: f.body }]}>{codeError}</Text> : null}
          </View>
          <Btn
            label={submitting ? '…' : t('otp_verify')}
            kind={code.length === 6 && !submitting ? 'court' : 'ghost'}
            onPress={async () => {
              if (code.length !== 6 || submitting) return;
              setSubmitting(true);
              setCodeError(undefined);
              try {
                await verifyOtpCode(method, identifier.trim(), code);
                setStep('new-password');
              } catch (err) {
                if (err instanceof ApiError && !err.isNetworkError) setCodeError(t('auth_code_error'));
              } finally {
                setSubmitting(false);
              }
            }}
          />
        </>
      ) : null}

      {step === 'new-password' ? (
        <>
          <TextField label={t('forgot_new_password_label')} value={newPassword} onChangeText={setNewPassword} placeholder={t('password_placeholder')} secureTextEntry
            error={resetError} />
          <PasswordRequirements password={newPassword} />
          <Btn
            label={submitting ? '…' : t('forgot_reset_btn')}
            kind={isPasswordValid(newPassword) && !submitting ? 'court' : 'ghost'}
            onPress={async () => {
              if (!isPasswordValid(newPassword) || submitting) return;
              setSubmitting(true);
              setResetError(undefined);
              try {
                await resetPassword(identifier, code, newPassword);
                router.replace('/login');
              } catch (err) {
                if (err instanceof ApiError && !err.isNetworkError) {
                  setResetError(t('auth_code_error'));
                  setStep('code');
                }
              } finally {
                setSubmitting(false);
              }
            }}
          />
        </>
      ) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  hint: { fontSize: 13.5, color: color.ink2, marginBottom: space.md },
  errorText: { fontSize: 12.5, color: color.loss, textAlign: 'center', marginTop: space.sm },
  noAccountWrap: { alignItems: 'center', marginTop: space.sm, marginBottom: space.md, gap: space.xs },
  linkText: { fontSize: 13, color: color.court },
});
