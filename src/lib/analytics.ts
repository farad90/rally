import { Platform } from 'react-native';

/**
 * Roadmap V2 C4 (Phase 0 decision 0.6) — analytics (PostHog), decided
 * months ago but never actually wired until now. `posthog-js` (the plain
 * browser SDK), not `posthog-react-native`: today's real, immediate
 * target is the web PWA (see this session's own launch-plan pivot — no
 * native build exists yet), and `posthog-react-native`'s peer-dependency
 * tree (expo-device, expo-application, react-native-device-info, native
 * session-replay, …) is real, heavy scope this app doesn't need yet for
 * a platform it isn't shipping today. Wiring the native SDK is genuine,
 * separate future work once a real native build exists — swapping it in
 * later only touches this one file, same interface-swap precedent as
 * every other vendor integration in this codebase (SmsProvider,
 * PushNotifier, TelegramVerifier).
 *
 * Same graceful-no-op-when-unconfigured convention as src/lib/sentry.ts:
 * unset `EXPO_PUBLIC_POSTHOG_KEY`, or any native platform (`Platform.OS
 * !== 'web'`), is a real no-op — local dev/CI/native never need a real
 * PostHog project to boot.
 */
let posthogInstance: typeof import('posthog-js').default | null = null;

export function initAnalytics(): void {
  if (Platform.OS !== 'web') return;
  const apiKey = process.env.EXPO_PUBLIC_POSTHOG_KEY;
  if (!apiKey) return;

  // Dynamic import: posthog-js touches `window`/`document` at module init
  // time, which would throw during React Native's own native module
  // resolution — safe here since this whole function already early-
  // returns on any non-web platform above.
  import('posthog-js').then(({ default: posthog }) => {
    posthog.init(apiKey, {
      api_host: process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com',
      capture_pageview: true,
      autocapture: true,
    });
    posthogInstance = posthog;
  });
}

/** Associates all subsequent events with a real logged-in user. Call on
 * every successful login/signup/session-restore; a genuine no-op before
 * initAnalytics() resolves or on native/unconfigured, same as every
 * other function here. */
export function identifyUser(userId: string, props?: Record<string, unknown>): void {
  posthogInstance?.identify(userId, props);
}

/** Clears the identified user — call on logout, so events after sign-out
 * aren't misattributed to whoever was last signed in on this device. */
export function resetAnalyticsIdentity(): void {
  posthogInstance?.reset();
}

export function trackEvent(name: string, props?: Record<string, unknown>): void {
  posthogInstance?.capture(name, props);
}
