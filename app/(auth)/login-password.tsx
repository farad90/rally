/**
 * Password login — identifier + password, no OTP. The everyday login path
 * for email/mobile (reached from login.tsx's method buttons via
 * AuthMethodButtons); Telegram is unaffected, routing through
 * /telegram-connect instead.
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Screen, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { ApiError } from '@/api/errors';
import { color, space } from '@/theme/tokens';

export default function LoginPassword() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { method } = useLocalSearchParams<{ method: 'email' | 'mobile' }>();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [notFound, setNotFound] = useState(false);
  const loginWithPassword = useAuthStore((s) => s.loginWithPassword);

  const isEmail = method === 'email';
  const identifierValid = isEmail
    ? /^\S+@\S+\.\S+$/.test(identifier.trim())
    : identifier.replace(/[^0-9]/g, '').length >= 7;
  const ready = identifierValid && password.length > 0 && !submitting;

  const onSubmit = async () => {
    if (!ready) return;
    setSubmitting(true);
    setError(undefined);
    setNotFound(false);
    try {
      await loginWithPassword(method, identifier.trim(), password);
      // app/_layout.tsx's Stack.Protected reacts to the store and swaps
      // navigators on its own once status flips to 'authed'.
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) {
        if (err.status === 404) setNotFound(true);
        else if (err.status === 429) setError(t('login_rate_limited_error'));
        else setError(t('login_password_error'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <StepHeader title={t('login_title')} onBack={() => router.back()} safeTop />
      <TextField
        label={t(isEmail ? 'identifier_email_label' : 'identifier_mobile_label')}
        value={identifier}
        onChangeText={setIdentifier}
        placeholder={t(isEmail ? 'identifier_email_placeholder' : 'identifier_mobile_placeholder')}
        keyboardType={isEmail ? 'email-address' : 'phone-pad'}
        autoCapitalize="none"
      />
      <TextField
        label={t('password_label')}
        value={password}
        onChangeText={setPassword}
        placeholder={t('login_password_placeholder')}
        secureTextEntry
      />

      {error ? <Text style={[s.errorText, { fontFamily: f.body }]}>{error}</Text> : null}
      {notFound ? (
        <View style={s.notFoundWrap}>
          <Text style={[s.errorText, { fontFamily: f.body }]}>{t('otp_no_account_message', { identifier })}</Text>
          <Pressable
            onPress={() => router.replace({ pathname: '/identifier', params: { mode: 'signup', method } })}
            hitSlop={8}
          >
            <Text style={[s.linkText, { fontFamily: f.bodyMed }]}>{t('otp_no_account_cta')}</Text>
          </Pressable>
        </View>
      ) : null}

      <Btn label={submitting ? '…' : t('login_submit')} kind={ready ? 'court' : 'ghost'} onPress={onSubmit} />

      <Pressable onPress={() => router.push('/forgot-password')} style={s.forgot} hitSlop={10}>
        <Text style={[s.linkText, { fontFamily: f.bodyMed }]}>{t('forgot_link')}</Text>
      </Pressable>
    </Screen>
  );
}

const s = StyleSheet.create({
  errorText: { fontSize: 12.5, color: color.loss, textAlign: 'center', marginTop: space.sm },
  notFoundWrap: { alignItems: 'center', marginTop: space.sm, gap: space.xs },
  linkText: { fontSize: 13, color: color.court },
  forgot: { alignSelf: 'center', marginTop: space.lg, padding: space.sm },
});
