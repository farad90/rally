/**
 * Forgot password — email only for now (Telegram has no password to
 * forget; mobile is deferred to v2 alongside the rest of SMS OTP, see
 * src/components/auth.tsx's AuthMethodButtons doc comment — `method` stays
 * a real state variable rather than a hardcoded literal so re-enabling
 * mobile later is just restoring the Chip toggle below, not new logic).
 * Self-contained multi-step screen (method+identifier -> code -> new
 * password) rather than three separate routes, since nothing else in the
 * app reuses these steps individually.
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Btn, DevOtpHint, OTPInput, Screen, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { ApiError } from '@/api/errors';
import { color, space } from '@/theme/tokens';

type Step = 'identifier' | 'code' | 'new-password';

export default function ForgotPassword() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const requestOtp = useAuthStore((s) => s.requestOtp);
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
            onChangeText={setIdentifier}
            placeholder={t(isEmail ? 'identifier_email_placeholder' : 'identifier_mobile_placeholder')}
            keyboardType={isEmail ? 'email-address' : 'phone-pad'}
            autoCapitalize="none"
          />
          <Btn
            label={submitting ? '…' : t('identifier_continue')}
            kind={identifierValid && !submitting ? 'court' : 'ghost'}
            onPress={async () => {
              if (!identifierValid || submitting) return;
              setSubmitting(true);
              try {
                const { devCode: code } = await requestOtp(method, identifier.trim());
                setDevCode(code);
                setStep('code');
              } catch {
                // network errors are already toasted by the api client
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
            <OTPInput value={code} onChange={setCode} />
            <DevOtpHint code={devCode} />
          </View>
          <Btn label={t('otp_verify')} kind={code.length === 6 ? 'court' : 'ghost'} onPress={() => code.length === 6 && setStep('new-password')} />
        </>
      ) : null}

      {step === 'new-password' ? (
        <>
          <TextField label={t('forgot_new_password_label')} value={newPassword} onChangeText={setNewPassword} placeholder={t('password_placeholder')} secureTextEntry
            error={resetError ?? (newPassword.length > 0 && newPassword.length < 6 ? t('password_error') : undefined)} />
          <Btn
            label={submitting ? '…' : t('forgot_reset_btn')}
            kind={newPassword.length >= 6 && !submitting ? 'court' : 'ghost'}
            onPress={async () => {
              if (newPassword.length < 6 || submitting) return;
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
});
