/**
 * Stage 8 deliverable 6 — Telegram Web App SDK integration. Loaded only
 * when the app is actually running inside Telegram's webview (the Mini
 * App); everywhere else (native iOS/Android, a plain browser tab)
 * `window.Telegram` simply doesn't exist and every function here is a
 * safe no-op. No script tag to add manually — Telegram injects
 * `window.Telegram.WebApp` into any page it opens as a Mini App
 * automatically; this module just reads it.
 */

interface TelegramWebApp {
  initData: string;
  ready: () => void;
  expand: () => void;
  colorScheme: 'light' | 'dark';
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function isTelegramWebApp(): boolean {
  return typeof window !== 'undefined' && !!window.Telegram?.WebApp?.initData;
}

/** Call once on app boot inside the Mini App — tells Telegram the app is
 *  ready to be shown and expands it to full height (v2.2 §3: same screens,
 *  same code, not a cramped inline webview). */
export function initTelegramWebApp(): void {
  const webApp = window.Telegram?.WebApp;
  if (!webApp) return;
  webApp.ready();
  webApp.expand();
}

/** The raw, HMAC-signed initData string — sent as-is to
 *  POST /auth/login|signup {method:'telegram', initData}. Never parsed or
 *  trusted client-side; verification happens server-side
 *  (api/src/auth/telegram-auth.service.ts, already real since Stage 7). */
export function getInitData(): string | undefined {
  return window.Telegram?.WebApp?.initData;
}
