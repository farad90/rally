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
 */
import React from 'react';
import { ScrollViewStyleReset } from 'expo-router/html';

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <ScrollViewStyleReset />
        <script src="https://telegram.org/js/telegram-web-app.js" />
      </head>
      <body>{children}</body>
    </html>
  );
}
