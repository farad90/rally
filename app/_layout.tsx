/**
 * Root layout: fonts (Latin + Arabic-script stacks + mono), i18n bootstrap,
 * session hydration, safe area, status bar. Splash holds until both fonts
 * AND the persisted session (src/store/auth.ts) are ready — routing below
 * would otherwise flash the wrong initial screen for one frame.
 *
 * Stage 6 routing gate (CLAUDE.md): guest -> (auth) · authed && !onboarded
 * -> (onboarding) · authed && onboarded -> (tabs). `Stack.Protected` mounts
 * exactly one of these groups at a time based on session state, so there's
 * no route-collision between each group's own "/" index screen — only the
 * active group's screens are ever part of the navigator.
 */
import React, { useEffect } from 'react';
import { Stack, useRouter, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Archivo_700Bold, Archivo_800ExtraBold } from '@expo-google-fonts/archivo';
import { Inter_400Regular, Inter_500Medium, Inter_700Bold } from '@expo-google-fonts/inter';
import { IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono';
import {
  Vazirmatn_400Regular, Vazirmatn_500Medium,
  Vazirmatn_700Bold, Vazirmatn_800ExtraBold,
} from '@expo-google-fonts/vazirmatn';
import '@/i18n'; // side-effect: initializes i18next before first render
import { useAuthStore } from '@/store/auth';
import { ToastHost } from '@/components/ui';
import { useToastStore } from '@/store/toast';
import { getInitData, initTelegramWebApp, isTelegramWebApp } from '@/telegram/webapp';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Archivo_700Bold, Archivo_800ExtraBold,
    Inter_400Regular, Inter_500Medium, Inter_700Bold,
    IBMPlexMono_600SemiBold,
    Vazirmatn_400Regular, Vazirmatn_500Medium, Vazirmatn_700Bold, Vazirmatn_800ExtraBold,
  });
  const hydrated = useAuthStore((s) => s.hydrated);
  const hasSeenLanguageScreen = useAuthStore((s) => s.hasSeenLanguageScreen);
  const status = useAuthStore((s) => s.status);
  const onboarded = useAuthStore((s) => s.user?.onboarded ?? false);
  const loginWithTelegramWebApp = useAuthStore((s) => s.loginWithTelegramWebApp);

  // Stage 8 deliverable 6 — inside Telegram's Mini App webview, auto-log-in
  // with the real, HMAC-signed initData before ever showing the guest auth
  // screens. Everywhere else (native, a plain browser tab) isTelegramWebApp()
  // is false and this is a no-op — same screens, same code, no parallel
  // auth path (per CLAUDE.md's Telegram doc §4 symmetric-auth rule).
  const [miniAppAuthPending, setMiniAppAuthPending] = React.useState(isTelegramWebApp());
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (!isTelegramWebApp()) return;
    initTelegramWebApp();
    const initData = getInitData();
    if (!initData) {
      setMiniAppAuthPending(false);
      return;
    }
    loginWithTelegramWebApp(initData)
      .catch(() => useToastStore.getState().show('toast_network_error', 'error'))
      .finally(() => setMiniAppAuthPending(false));
  }, [loginWithTelegramWebApp]);

  const ready = fontsLoaded && hydrated && !miniAppAuthPending;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  const showLanguageGate = !hasSeenLanguageScreen;
  const showAuth = !showLanguageGate && status !== 'authed';
  const showOnboarding = !showLanguageGate && status === 'authed' && !onboarded;
  const showApp = !showLanguageGate && status === 'authed' && onboarded;
  const activeGroup = showLanguageGate ? 'lang' : showAuth ? 'auth' : showOnboarding ? 'onboarding' : 'app';

  useEffect(() => {
    // Stage 8 Phase B — app/card-render/[activityId].tsx is a headless,
    // unauthenticated "kiosk" route Puppeteer navigates to directly (no
    // Rally session, and possibly a REUSED browser profile across
    // renders, so hasSeenLanguageScreen/status can't be relied on to stay
    // fresh). It's declared unconditionally below, same as identifier/otp
    // — this guard-transition redirect has no business ever firing there.
    if (!ready || activeGroup === 'lang' || pathname?.startsWith('/card-render')) return;
    // Stage 8 deliverable 6 — a real, reproducible React Navigation bug
    // found while debugging the Mini App's auth flow (confirmed via a
    // headless puppeteer harness, not guesswork): whenever a
    // Stack.Protected group's guard flips while one of its screens is
    // active, react-navigation doesn't reliably re-resolve the bare "/" to
    // the newly active group's screen — "/" is statically ambiguous here
    // (every group's own entry screen — "(auth)/index", "(tabs)/index" —
    // maps to the same "/", since route-group parens are stripped from the
    // URL) and it falls back to "identifier" (the first unconditional,
    // never-Protected screen in app/_layout.tsx), permanently stranding
    // the session there. Replacing with the GROUP-QUALIFIED path (parens
    // included) instead of bare "/" disambiguates correctly — confirmed via
    // direct testing: replace('/') -> stuck on "identifier"; replace('/(tabs)')
    // -> correctly lands on the real Home feed. "(onboarding)" has no
    // index.tsx of its own (its real entry is sports.tsx, the first step),
    // so "/(onboarding)" alone is an unmatched route — target the concrete
    // first step instead.
    const target = activeGroup === 'auth' ? '/(auth)' : activeGroup === 'onboarding' ? '/sports' : '/(tabs)';
    router.replace(target);
  }, [activeGroup, ready, router, pathname]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" backgroundColor="#F3F4F1" />
      <ToastHost />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={showLanguageGate}>
          <Stack.Screen name="lang-confirm" />
        </Stack.Protected>

        {/* Shared across signup/login (pre-auth) AND Settings -> Account ->
            Link (post-auth) — always mounted, never gated by session state.
            See app/identifier.tsx's header comment for why these can't
            live inside app/(auth)/. */}
        <Stack.Screen name="identifier" />
        <Stack.Screen name="otp" />
        <Stack.Screen name="telegram-connect" />

        {/* Stage 8 Phase B — headless card screenshot target for the bot's
            Puppeteer render step (bot/'s render worker navigates here
            directly, no Rally session). Unconditional and un-gated for the
            same reason identifier/otp are: it must render no matter what
            auth state a stale/reused browser profile happens to carry. */}
        <Stack.Screen name="card-render/[activityId]" />

        {/* app/(auth)/ has no _layout.tsx of its own on purpose: a route
            group with its own nested Stack is a SEPARATE navigator from
            this root one, and pushing between two navigators (e.g. this
            group <-> the top-level identifier/otp screens above, which
            every signup/login step passes through) breaks the back stack —
            Android's hardware back and StepHeader's chevron can skip
            screens or dead-end (documented Expo Router limitation:
            expo/expo#33576, #35140, #24691). Listing each screen here
            individually instead flattens them into this single root Stack,
            so the whole pre-auth flow (index -> identifier -> otp ->
            profile-setup -> terms) shares one real back stack. */}
        <Stack.Protected guard={showAuth}>
          <Stack.Screen name="(auth)/index" />
          <Stack.Screen name="(auth)/login" />
          <Stack.Screen name="(auth)/forgot-password" />
          <Stack.Screen name="(auth)/profile-setup" />
          <Stack.Screen name="(auth)/terms" />
        </Stack.Protected>

        <Stack.Protected guard={showOnboarding}>
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>

        <Stack.Protected guard={showApp}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="account" options={{ presentation: 'modal' }} />
          <Stack.Screen name="messages" options={{ presentation: 'modal' }} />
          <Stack.Screen name="chat/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="coach/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="profile/[userId]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="community/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="create" options={{ presentation: 'modal' }} />
          <Stack.Screen name="competition/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="partner-request" options={{ presentation: 'modal' }} />
          <Stack.Screen name="challenge/pick-opponent" options={{ presentation: 'modal' }} />
          <Stack.Screen name="challenge/schedule" options={{ presentation: 'modal' }} />
          <Stack.Screen name="match/report-score" options={{ presentation: 'modal' }} />
          <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
        </Stack.Protected>
      </Stack>
    </SafeAreaProvider>
  );
}
