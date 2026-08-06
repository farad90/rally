/**
 * Stage 8 deliverable 6 — custom web document shell (Expo Router's
 * documented `+html.tsx` convention), replacing the framework default
 * (node_modules/expo-router/build/static/html.js) ONLY to add one thing:
 * Telegram's own Web App SDK script tag.
 *
 * Real gap found and fixed: `window.Telegram.WebApp` is NOT injected by
 * Telegram automatically into an arbitrary page opened via the bot's menu
 * button — Telegram's own docs require the Mini App's HTML to explicitly
 * load `https://telegram.org/js/telegram-web-app.js` itself. Without it,
 * `src/telegram/webapp.ts`'s `isTelegramWebApp()` is always false (no
 * `window.Telegram` at all), so the Mini App's auto-login
 * (`loginWithTelegramWebApp`) never even attempts — confirmed live: the
 * Mini App rendered and the language-confirm fix worked, but tapping
 * through always landed on the normal guest sign-up screen instead of
 * auto-authenticating, even though we're genuinely inside Telegram.
 *
 * Stage 8 Phase C deliverable 3 — the second addition: a width cap on
 * `#root` (react-native-web's mount point) for standalone-web viewers on a
 * real desktop browser. NOT a desktop redesign (explicitly out of scope) —
 * every screen still renders at its existing mobile layout; this just
 * stops that layout from stretching edge-to-edge on a wide window. 400px
 * matches the phone-frame width already used throughout every JSX mockup
 * in docs/prototypes/ (e.g. rally-v2.jsx's `maxWidth: 400` frame). Narrower
 * viewports (real phones, the Telegram Mini App webview) are always
 * <= 400px already, so `max-width` is a no-op there — nothing changes for
 * the Mini App or native. ToastHost (src/components/ui.tsx) is the only
 * app-level absolutely-positioned overlay, and it's a plain `position:
 * absolute` inside the normal render tree (not a portal to `document.body`
 * the way RN's `Modal` would be), so it's naturally contained by `#root`
 * and gets clipped to the same column with no extra work.
 */
import React from 'react';
import { ScrollViewStyleReset } from 'expo-router/html';
import { color } from '@/theme/tokens';

/**
 * Player Connection & Game Discovery v1 §14.1 — browser interaction hygiene,
 * for both the standalone web build and the Telegram Mini App (this file
 * already loads Telegram's own Web App SDK above). `touch-action:
 * manipulation` kills double-tap-to-zoom while leaving real scroll/swipe
 * gestures alone; `user-scalable=no`/`maximum-scale=1` on the viewport meta
 * tag below removes pinch-zoom too.
 *
 * `user-select`/`-webkit-touch-callout` are scoped to UI CHROME only
 * (ARIA-role interactive elements, icons, images) — never a blanket
 * body-wide `user-select: none`. Real text (comment bodies, names, scores)
 * and every `TextField`/`TextArea` input stays selectable/focusable by
 * the browser's own default, so A8's accessibility work isn't regressed by
 * this pass.
 */
const responsiveStyle = `
html, body { background-color: #DCDDD7; touch-action: manipulation; }
#root {
  max-width: 400px;
  min-height: 100vh;
  margin: 0 auto;
  background-color: ${color.paper};
}
[role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="menuitem"], nav, svg {
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
}
img {
  -webkit-user-drag: none;
  user-drag: none;
  -webkit-touch-callout: none;
}
`;

// PWA install/icon metadata + a runtime-registered service worker
// (public/sw.js — a hand-written, dependency-free cache, see its own doc
// comment). Registered via a plain inline script rather than a React
// effect: this file renders the actual HTML document shell (not a normal
// screen), so there's no client-side mount lifecycle to hook into here —
// the same reason the Telegram SDK above is a plain <script> tag, not an
// import. Guarded by `'serviceWorker' in navigator` so this is a silent
// no-op on any environment without SW support (native, old browsers).
const swRegisterScript = `
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
`;

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, maximum-scale=1, user-scalable=no" />
        <meta name="theme-color" content="#0E5F4B" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Rally" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="icon" href="/favicon.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: responsiveStyle }} />
        <script src="https://telegram.org/js/telegram-web-app.js" />
        <script dangerouslySetInnerHTML={{ __html: swRegisterScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
