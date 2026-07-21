/**
 * Telegram approve — TOP-LEVEL route (same reasoning as identifier.tsx):
 * shared by pre-login signup/login (app/(auth)/) and Settings → Account →
 * Link Telegram (reached only once authed).
 *
 * Stage 7.5: deliberately still fully mocked, and stays that way until
 * Stage 8. Real Telegram identity is proven by a signed `initData` payload
 * that only an actual Telegram client (Login Widget or Mini App) can
 * produce — there is no way to generate one from inside this Expo app, so
 * there is nothing to "half-wire" here yet. Don't add a real `/auth/*`
 * call behind this button; it can't work outside Telegram. Stage 8
 * replaces this entire screen with a real deep link out to the bot + a
 * webhook/poll that waits for Telegram to report the approval.
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FontAwesome } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { color, radius, space } from '@/theme/tokens';

type Mode = 'signup' | 'login' | 'link';

export default function TelegramConnect() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode: Mode }>();
  const [approving, setApproving] = useState(false);
  const mockSignupTelegram = useAuthStore((s) => s.mockSignupTelegram);
  const mockLoginTelegram = useAuthStore((s) => s.mockLoginTelegram);
  const linkTelegram = useAuthStore((s) => s.linkTelegram);

  const onApprove = () => {
    // MOCK — simulates approving the connection inside Telegram. Stage 8
    // replaces this button with a real deep link out to the bot + a
    // webhook/poll that waits for Telegram to report the approval.
    setApproving(true);
    setTimeout(() => {
      if (mode === 'signup') mockSignupTelegram();
      else if (mode === 'login') mockLoginTelegram();
      else { linkTelegram(); router.dismissTo('/settings/account'); }
    }, 700);
  };

  return (
    <Screen>
      <StepHeader title={t('telegram_title')} onBack={() => router.back()} safeTop />
      <View style={s.body}>
        <View style={s.iconWrap}>
          <FontAwesome name="telegram" size={40} color={color.court} />
        </View>
        <Text style={[s.text, { fontFamily: f.body }]}>{t('telegram_approve_body')}</Text>
        <Btn
          label={approving ? t('telegram_approving') : t('telegram_approve_btn')}
          kind={approving ? 'ghost' : 'court'}
          onPress={approving ? undefined : onApprove}
        />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  body: { alignItems: 'center', paddingTop: space.xxl, gap: space.lg },
  iconWrap: {
    width: 88, height: 88, borderRadius: radius.card, backgroundColor: color.courtSoft,
    alignItems: 'center', justifyContent: 'center', marginBottom: space.sm,
  },
  text: { fontSize: 14, color: color.ink2, textAlign: 'center', lineHeight: 20, paddingHorizontal: space.lg },
});
