/**
 * Telegram connect — TOP-LEVEL route (same reasoning as identifier.tsx):
 * shared by pre-login signup/login (app/(auth)/) and Settings → Account →
 * Link Telegram (reached only once authed).
 *
 * Stage 8.6: real Telegram identity is proven by a signed `initData`
 * payload that only an actual Telegram client (the Mini App webview) can
 * produce — there is no way to generate one from inside a plain native
 * app or browser tab, so outside the Mini App this screen shows an honest
 * explanation instead of a fake "Approve" button. Inside the Mini App,
 * `initData` is already sitting in `window.Telegram.WebApp` the moment
 * this screen mounts, so there's nothing for the user to approve here
 * either — the screen just makes the one real call and reports the
 * result, using the exact same store actions app/_layout.tsx's own
 * Mini App auto-login uses.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FontAwesome } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { getInitData, isTelegramWebApp } from '@/telegram/webapp';
import { color, radius, space } from '@/theme/tokens';

// Public (not secret) — the bot's own @username, used to deep-link out to
// the real Telegram app/client from outside the Mini App webview (item 4).
// Falls back to the real production bot's username so this works even if
// EXPO_PUBLIC_TELEGRAM_BOT_USERNAME isn't set in a given build's env — the
// env var still overrides it for any other environment (staging, a second
// bot, etc.).
const BOT_USERNAME = process.env.EXPO_PUBLIC_TELEGRAM_BOT_USERNAME || 'My-rally-app-bot';

type Mode = 'signup' | 'login' | 'link';
type ConnectStatus = 'connecting' | 'error';

export default function TelegramConnect() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode: Mode }>();
  const loginWithTelegramWebApp = useAuthStore((s) => s.loginWithTelegramWebApp);
  const linkTelegramWebApp = useAuthStore((s) => s.linkTelegramWebApp);
  const insideMiniApp = isTelegramWebApp();
  const [status, setStatus] = useState<ConnectStatus>('connecting');

  const connect = useCallback(async () => {
    const initData = getInitData();
    if (!initData) {
      setStatus('error');
      return;
    }
    setStatus('connecting');
    try {
      if (mode === 'link') {
        await linkTelegramWebApp(initData);
        router.dismissTo('/settings/account');
      } else {
        // Same real call for both signup and login — the backend tells
        // them apart by whether this Telegram identity already has an
        // account (see loginWithTelegramWebApp's implementation comment).
        await loginWithTelegramWebApp(initData);
        // app/_layout.tsx's guard effect takes it from here (auth -> onboarding/app).
      }
    } catch {
      setStatus('error');
    }
  }, [mode, loginWithTelegramWebApp, linkTelegramWebApp, router]);

  useEffect(() => {
    if (insideMiniApp) void connect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insideMiniApp]);

  return (
    <Screen>
      <StepHeader title={t('telegram_title')} onBack={() => router.back()} safeTop />
      <View style={s.body}>
        <View style={s.iconWrap}>
          <FontAwesome name="telegram" size={40} color={color.court} />
        </View>
        {insideMiniApp ? (
          <>
            <Text style={[s.text, { fontFamily: f.body }]}>
              {status === 'error' ? t('telegram_error') : t('telegram_connecting')}
            </Text>
            {status === 'error' && (
              <Btn label={t('telegram_retry_btn')} kind="court" onPress={connect} />
            )}
          </>
        ) : (
          <>
            <Text style={[s.text, { fontFamily: f.body }]}>{t('telegram_outside_body')}</Text>
            {BOT_USERNAME ? (
              <Btn
                label={t('telegram_open_app_btn')}
                kind="court"
                onPress={() => Linking.openURL(`https://t.me/${BOT_USERNAME}`).catch(() => {})}
              />
            ) : null}
          </>
        )}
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
