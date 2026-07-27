/**
 * Auth landing — first screen of the auth flow (after language confirm).
 * Three equal entry buttons, no method visually primary (Telegram doc §4).
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LanguageSwitcher, useFonts2 } from '@/components/ui';
import { AuthMethodButtons, AuthWordmark } from '@/components/auth';
import { color, space } from '@/theme/tokens';

export default function AuthLanding() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[s.wrap, { paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom + space.xl }]}>
      <View style={[s.langCorner, { top: insets.top + space.sm }]}>
        <LanguageSwitcher />
      </View>
      <View style={{ flex: 1 }} />
      <AuthWordmark />
      <Text style={[s.tagline, { fontFamily: f.body }]}>{t('auth_tagline')}</Text>
      <View style={{ flex: 1 }} />

      <AuthMethodButtons mode="signup" />

      <Pressable onPress={() => router.push('/login')} style={s.footer} hitSlop={10}>
        <Text style={[s.footerText, { fontFamily: f.body }]}>
          {t('auth_have_account')}{' '}
          <Text style={[s.footerLink, { fontFamily: f.bodyBold }]}>{t('auth_login_link')}</Text>
        </Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.xl },
  langCorner: { position: 'absolute', end: space.xl, zIndex: 1 },
  tagline: { fontSize: 14, color: color.ink2, textAlign: 'center', marginTop: space.sm },
  footer: { alignSelf: 'center', marginTop: space.lg, padding: space.sm },
  footerText: { fontSize: 13.5, color: color.ink2 },
  footerLink: { color: color.court },
});
