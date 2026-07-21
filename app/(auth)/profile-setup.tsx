/**
 * Name (+ password for email, passwordless for mobile) — signup only,
 * after OTP verification, before Terms & Privacy consent.
 */
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Screen, StepHeader, TextField } from '@/components/ui';

export default function ProfileSetup() {
  const { t } = useTranslation();
  const router = useRouter();
  const { method, identifier, code } = useLocalSearchParams<{ method: 'email' | 'mobile'; identifier: string; code: string }>();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState(false);

  const isEmail = method === 'email';
  const nameError = touched && !name.trim() ? t('name_error') : undefined;
  const passwordError = touched && isEmail && password.length < 6 ? t('password_error') : undefined;
  const valid = name.trim().length > 0 && (!isEmail || password.length >= 6);

  const onContinue = () => {
    setTouched(true);
    if (!valid) return;
    router.push({
      pathname: '/terms',
      params: { method, identifier, code, name: name.trim(), ...(isEmail ? { password } : {}) },
    });
  };

  return (
    <Screen>
      <StepHeader title={t('profile_setup_title')} onBack={() => router.back()} safeTop />
      <TextField label={t('name_label')} value={name} onChangeText={setName} placeholder={t('name_placeholder')} autoCapitalize="words" error={nameError} />
      {isEmail ? (
        <TextField label={t('password_label')} value={password} onChangeText={setPassword} placeholder={t('password_placeholder')} secureTextEntry error={passwordError} />
      ) : null}
      <Btn label={t('identifier_continue')} kind={valid ? 'court' : 'ghost'} onPress={onContinue} />
    </Screen>
  );
}
