/**
 * Terms & Privacy consent — last signup step. Accepting creates the real
 * account (signupEmail/signupMobile) — this is where the OTP `code`
 * carried from app/otp.tsx actually gets validated server-side, since
 * there's no separate "verify code" endpoint (see app/otp.tsx's header
 * comment). `onboarded: false` on success, which app/_layout.tsx picks up
 * and routes into app/(onboarding)/.
 */
import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Checkbox, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { ApiError } from '@/api/errors';
import { color, space } from '@/theme/tokens';

export default function Terms() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { method, identifier, code, name, password } = useLocalSearchParams<{
    method: 'email' | 'mobile'; identifier: string; code: string; name: string; password: string;
  }>();
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const signupEmail = useAuthStore((s) => s.signupEmail);
  const signupMobile = useAuthStore((s) => s.signupMobile);

  const onCreate = async () => {
    if (!agreed || submitting) return;
    setSubmitting(true);
    setError(undefined);
    try {
      if (method === 'email') await signupEmail(identifier, name, password, code);
      else await signupMobile(identifier, name, password, code);
      // app/_layout.tsx routes to (onboarding) once status flips to 'authed'.
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) setError(t('auth_code_error'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <StepHeader title={t('terms_title')} onBack={() => router.back()} safeTop />
      <Text style={[s.body, { fontFamily: f.body }]}>{t('terms_body')}</Text>

      <Checkbox checked={agreed} onChange={setAgreed} label={t('terms_checkbox')} />

      <View style={s.links}>
        <Text style={[s.linkText, { fontFamily: f.bodyMed }]} onPress={() => Alert.alert(t('terms_link_tos'))}>
          {t('terms_link_tos')}
        </Text>
        <Text style={[s.linkSep, { fontFamily: f.body }]}> · </Text>
        <Text style={[s.linkText, { fontFamily: f.bodyMed }]} onPress={() => Alert.alert(t('terms_link_privacy'))}>
          {t('terms_link_privacy')}
        </Text>
      </View>

      {error ? <Text style={[s.errorText, { fontFamily: f.body }]}>{error}</Text> : null}

      <View style={{ marginTop: space.lg }}>
        <Btn label={submitting ? '…' : t('terms_create_account')} kind={agreed && !submitting ? 'court' : 'ghost'} onPress={onCreate} />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  body: { fontSize: 13.5, color: color.ink2, lineHeight: 20, marginBottom: space.lg },
  links: { flexDirection: 'row', marginTop: space.sm, marginStart: 31 },
  linkText: { fontSize: 12.5, color: color.court },
  linkSep: { fontSize: 12.5, color: color.ink3 },
  errorText: { fontSize: 12.5, color: color.loss, marginTop: space.md },
});
