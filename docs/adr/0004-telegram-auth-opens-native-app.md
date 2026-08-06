# ADR 0004 — Telegram signup/login opens the real Telegram app, not an in-app flow

**Status:** Accepted
**Date:** 2026-08-04

## Context

Telegram-based signup/login previously attempted to handle the identity exchange inside Rally's own web/app UI. The product owner wanted the real Telegram app itself to open and let the user complete the action there — i.e., a deep link to the bot (`https://t.me/<bot_username>`), consistent with how Telegram Login Widget / bot-based auth is conventionally used, and consistent with this codebase's own existing v2.2 architecture decision that the Telegram Mini App (not a rebuilt in-app flow) is the primary integration surface (see `CLAUDE.md`'s "Telegram Integration — v2.2" section — "Bot = Mini App first, native chat slimmed").

## Decision

- `app/telegram-connect.tsx`: when not already running inside the Telegram Mini App context (`!insideMiniApp`), render an "Open Telegram" button that calls `Linking.openURL('https://t.me/${BOT_USERNAME}')`, handing the rest of the flow to the real Telegram client.
- `BOT_USERNAME` is sourced from `process.env.EXPO_PUBLIC_TELEGRAM_BOT_USERNAME`, defaulting to `'My-rally-app-bot'` (the bot username the product owner provided) — added to `.env.example` with an explanatory comment so the default is documented and overridable per-environment.
- When already inside the Mini App (`window.Telegram.WebApp` present), the existing Mini-App-native flow is unchanged.

## Consequences

- No new backend auth surface was needed — this only changes what the frontend does when Telegram auth is initiated from OUTSIDE the Mini App context (e.g. a browser/PWA session).
- Activating the bot's menu button (`setChatMenuButton`) to actually launch the Mini App from inside Telegram is a separate, still-open action item (ADR-independent) that requires the bot owner to run a one-time Bot API call — not something achievable from within this codebase alone.
- Any future change to how Telegram identity is exchanged must preserve the "opens the real Telegram client for anything outside the Mini App" behavior — this was an explicit, direct product request, not an incidental implementation detail.
