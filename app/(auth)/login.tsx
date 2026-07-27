/**
 * Login — same three symmetric methods as signup, but email/mobile route
 * straight to /login-password (identifier+password, no OTP) — see
 * AuthMethodButtons. Telegram still routes to /telegram-connect. No name/
 * password/terms step here, those only happen once, at signup.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Screen, StepHeader, useFonts2 } from '@/components/ui';
import { AuthMethodButtons } from '@/components/auth';
import { color, space } from '@/theme/tokens';

export default function Login() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();

  return (
    <Screen>
      <StepHeader title={t('login_title')} onBack={() => router.back()} safeTop />
      <View style={{ marginTop: space.xl }}>
        <AuthMethodButtons mode="login" />
      </View>

      <Pressable onPress={() => router.push('/forgot-password')} style={s.link} hitSlop={10}>
        <Text style={[s.linkText, { fontFamily: f.bodyMed }]}>{t('forgot_link')}</Text>
      </Pressable>

      <Pressable onPress={() => router.back()} style={s.footer} hitSlop={10}>
        <Text style={[s.footerText, { fontFamily: f.body }]}>
          {t('auth_no_account')}{' '}
          <Text style={[s.footerLink, { fontFamily: f.bodyBold }]}>{t('auth_signup_link')}</Text>
        </Text>
      </Pressable>
    </Screen>
  );
}

const s = StyleSheet.create({
  link: { alignSelf: 'center', marginTop: space.lg, padding: space.sm },
  linkText: { fontSize: 13, color: color.ink2 },
  footer: { alignSelf: 'center', marginTop: space.md, padding: space.sm },
  footerText: { fontSize: 13.5, color: color.ink2 },
  footerLink: { color: color.court },
});
