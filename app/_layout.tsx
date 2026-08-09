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
import { QueryClientProvider } from '@tanstack/react-query';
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
import { TourProvider } from '@/components/tour/TourProvider';
import { queryClient } from '@/lib/queryClient';
import { initSentry, Sentry } from '@/lib/sentry';
import { initAnalytics } from '@/lib/analytics';
import { useWebGestureNavigation } from '@/lib/webSwipeNavigation';
import { SECONDARY_SCREEN_OPTIONS } from '@/lib/navigationOptions';

SplashScreen.preventAutoHideAsync();

// Roadmap V2 A11/1.6 — initialized once, at module load, before the first
// render (a genuine no-op when EXPO_PUBLIC_SENTRY_DSN is unset — see
// src/lib/sentry.ts).
initSentry();
// Roadmap V2 C4 (Phase 0 decision 0.6) — same module-load timing, same
// no-op-when-unconfigured convention (see src/lib/analytics.ts).
initAnalytics();

function RootLayout() {
  const [fontsLoaded] = useFonts({
    Archivo_700Bold, Archivo_800ExtraBold,
    Inter_400Regular, Inter_500Medium, Inter_700Bold,
    IBMPlexMono_600SemiBold,
    Vazirmatn_400Regular, Vazirmatn_500Medium, Vazirmatn_700Bold, Vazirmatn_800ExtraBold,
  });
  const hydrated = useAuthStore((s) => s.hydrated);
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
  useWebGestureNavigation();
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

  const showAuth = status !== 'authed';
  const showOnboarding = status === 'authed' && !onboarded;
  const showApp = status === 'authed' && onboarded;
  const activeGroup = showAuth ? 'auth' : showOnboarding ? 'onboarding' : 'app';

  // Stage 8 Phase C — tracks which activeGroup this effect has already
  // resolved the bare-"/" ambiguity for. Without it, the effect (which
  // must stay keyed on `pathname` too — see the card-render/identifier
  // bailout below) re-fires the replace on EVERY in-group navigation, not
  // just on the group transition it exists to handle: a guest moving
  // /identifier -> /otp -> /profile-setup -> /terms never changes
  // activeGroup (still 'auth' throughout), but each of those pathname
  // changes used to re-trigger `router.replace('/(auth)')`, bouncing the
  // whole signup flow straight back to the landing screen after every
  // step — confirmed live: profile-setup was unreachable before this fix.
  const lastResolvedGroup = React.useRef<typeof activeGroup | null>(null);

  useEffect(() => {
    // Stage 8 Phase B — app/card-render/[activityId].tsx is a headless,
    // unauthenticated "kiosk" route Puppeteer navigates to directly (no
    // Rally session, and possibly a REUSED browser profile across
    // renders, so hasSeenLanguageScreen/status can't be relied on to stay
    // fresh). It's declared unconditionally below, same as identifier/otp
    // — this guard-transition redirect has no business ever firing there.
    if (!ready || pathname?.startsWith('/card-render') || pathname?.startsWith('/charter-render')) return;

    const alreadyResolved = lastResolvedGroup.current === activeGroup;
    // Stage 8 Phase C — identifier/otp/telegram-connect are ALSO declared
    // unconditionally (see the Stack below — shared across pre-auth signup/
    // login AND post-auth Settings -> Account -> Link), so a guest tapping
    // "Continue with Email" and landing on /identifier is a legitimate,
    // intentional navigation, not a stale screen to snap away from — but
    // ONLY once this effect has already resolved the current activeGroup
    // once (`alreadyResolved`). On a genuine transition (including the
    // very first cold-load resolution), landing on /identifier is usually
    // NOT deliberate — it's react-navigation's own fallback for an
    // unresolved route (deliverable 6's original bug, see below), and
    // MUST still be corrected. Bailing unconditionally here (an earlier
    // version of this fix) suppressed that correction entirely: signup
    // completing (activeGroup auth -> onboarding while sitting on
    // /terms) landed on /identifier's fallback and stayed stuck there
    // forever, since every future re-render also matched this bailout —
    // confirmed live before this ordering fix.
    if (alreadyResolved && (
      pathname?.startsWith('/identifier') || pathname?.startsWith('/otp') || pathname?.startsWith('/telegram-connect')
    )) return;
    if (alreadyResolved) return; // already resolved — this is in-group navigation, not a transition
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
    // Stage 8 Phase C — on a real cold web load, the very first transition
    // out of "lang" fires this effect in the same commit that mounts the
    // Stack navigator itself, before react-navigation's navigationRef has
    // attached, so a synchronous router.replace() here throws "Attempted to
    // navigate before mounting the Root Layout component" (expo-router's
    // assertIsReady() guard) — a race native/Mini App testing never hit,
    // since those transitions happen well after the navigator's already
    // been interacted with. Deferring to a macrotask pushes past the
    // current synchronous commit + passive-effect flush (including the
    // navigator's own mount effects further down the tree), which is
    // reliably enough — confirmed live: without the defer, every cold web
    // load crashed here; with it, none did.
    //
    // lastResolvedGroup is set INSIDE the deferred callback, not
    // synchronously here — React's dev-mode double-invoke of effects
    // (mount -> cleanup -> mount, same commit) would otherwise mark the
    // group "resolved" on the first invocation, whose cleanup then cancels
    // that invocation's timeout, so the second (real) invocation sees
    // `alreadyResolved` already true and skips scheduling its own —
    // net result: the replace() never actually ran, permanently stranding
    // the session on whatever react-navigation's fallback resolved to.
    // Confirmed live: every transition landed on /identifier and stayed
    // there until this reorder.
    const id = setTimeout(() => {
      lastResolvedGroup.current = activeGroup;
      router.replace(target);
    }, 0);
    return () => clearTimeout(id);
  }, [activeGroup, ready, router, pathname]);

  if (!ready) return null;

  return (
    <QueryClientProvider client={queryClient}>
    <SafeAreaProvider>
      <StatusBar style="dark" backgroundColor="#F3F4F1" />
      <TourProvider>
      <ToastHost />
      <Stack screenOptions={{ headerShown: false }}>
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

        {/* v2.3 §3 — same headless-kiosk precedent as card-render, above,
            for the bot's charter PDF capture. */}
        <Stack.Screen name="charter-render/[competitionId]" />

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
          <Stack.Screen name="(auth)/login-password" />
          <Stack.Screen name="(auth)/forgot-password" />
          <Stack.Screen name="(auth)/profile-setup" />
          <Stack.Screen name="(auth)/terms" />
        </Stack.Protected>

        <Stack.Protected guard={showOnboarding}>
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>

        {/* UX Reset Phase 1 — every screen below shares ONE options object
            (SECONDARY_SCREEN_OPTIONS, src/lib/navigationOptions.ts): a
            plain horizontal card push (`<` back button + swipe-left-back),
            single source of truth. Supersedes the 2026-08-06 vertical
            drag-down-to-dismiss model — see CLAUDE.md's dated section. */}
        <Stack.Protected guard={showApp}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="account" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="messages" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="chat/[id]" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="coach/[id]" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="profile/[userId]" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="profile/edit" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="profile/followers" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="profile/following" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="profile/communities" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="community/[id]" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="community/new" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="create-event" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="create-poll" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="create-announcement" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="create-news" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="competition/new" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="competition/[id]" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="competition/report-result" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="partner-request" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="challenge/pick-opponent" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="challenge/schedule" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="challenge/friendly-match" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="match/report-score" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="match/rate" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="match/[id]" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="event/[id]" options={SECONDARY_SCREEN_OPTIONS} />
          <Stack.Screen name="settings" options={SECONDARY_SCREEN_OPTIONS} />
        </Stack.Protected>
      </Stack>
      </TourProvider>
    </SafeAreaProvider>
    </QueryClientProvider>
  );
}

// Sentry.wrap enables its React Navigation instrumentation (route-change
// breadcrumbs/performance spans) and a top-level error boundary — a
// no-op passthrough when EXPO_PUBLIC_SENTRY_DSN is unset, same as
// initSentry() itself.
export default Sentry.wrap(RootLayout);
