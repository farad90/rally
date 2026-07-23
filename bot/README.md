# Rally Bot

Telegram bot service — Stage 8 (see root `CLAUDE.md` and
`docs/rally-telegram-architecture-v2.2.md`). A thin client of the Rally API:
it never reimplements business logic (challenge reach, cooldowns, standings,
visibility rules all stay backend-side). Two jobs, per the locked v2.2 §3
design:

1. Push notifications as structured messages (challenge, schedule proposal,
   score report, training request, RSVP, poll).
2. Two lookup commands (`/competitions`, `/needs`) plus the Mini App menu
   button — everything richer (Explore, Settings, Messages, Partner Finder,
   creation flows) lives in the Mini App, not native bot chat.

## Local dev setup

1. `npm install`
2. Copy `.env.example` to `.env` and fill in:
   - `TELEGRAM_BOT_TOKEN` — from [@BotFather](https://t.me/BotFather).
   - `RALLY_API_URL` — the running backend, e.g. `http://localhost:3000`.
   - `RALLY_SERVICE_TOKEN` — must match the backend's `BOT_SERVICE_TOKEN`
     (`api/.env`) exactly. This is the shared secret that lets the bot
     exchange a Telegram user id for a real Rally session
     (`POST /auth/telegram/bot-session`) — see
     `api/src/auth/bot-session.controller.ts`.
3. Make sure the backend is running (`docker compose up -d` at the repo
   root, then `npm run start:dev` in `api/`).
4. `npm run dev` — starts the bot with long polling (no public URL needed
   for local dev; grammY polls Telegram directly).

Production deployment would swap long polling for webhook mode
(`bot.api.setWebhook(url)` + an HTTP endpoint instead of `bot.start()`) —
a one-line config change, not built in this phase.

## Mini App (deliverable 6)

The Mini App is the real Rally app — same code, same screens — exported
for web and opened inside Telegram's webview via `window.Telegram.WebApp`
(`src/telegram/webapp.ts`). Telegram requires HTTPS to load a Mini App
inside the client, even in local dev, so a plain `localhost` URL won't
work — you need a public HTTPS tunnel.

1. Build the web export (from the repo root):
   ```bash
   npx expo export --platform web
   ```
   This produces `dist/`. Serve it locally with the repo-root `serve.json`
   config (forces `Cache-Control: no-store` on every response — without
   it, a real device's webview can keep serving a stale build across
   reopens even after you've redeployed, which looks exactly like your
   fix didn't work):
   ```bash
   npx serve dist -l 5000 -c serve.json
   ```
2. Tunnel port 5000 with a Cloudflare quick tunnel (recommended —
   `localtunnel` shows a first-visit "friendly reminder" interstitial page
   to real browser traffic that a Mini App user can't click through inside
   Telegram's webview; ngrok's free tier works too but its URL is less
   stable across restarts):
   ```bash
   npx cloudflared tunnel --protocol http2 --url http://localhost:5000
   ```
   (`--protocol http2` is only needed on networks that block QUIC/UDP —
   omit it if the default works for you.) Copy the
   `https://<random>.trycloudflare.com` URL it prints.
3. Set `MINI_APP_URL` in `bot/.env` to that URL, then restart the bot
   (`npm run dev`) — it calls `setChatMenuButton` on startup, which sets
   the persistent "🎾 Open Rally" button for every chat.
4. Open a DM with the bot in Telegram (mobile or desktop) and tap the menu
   button (bottom-left, next to the message box) — it opens the tunnel
   URL inside Telegram's webview. `webapp.ts`'s `initTelegramWebApp()`
   calls `WebApp.ready()`/`.expand()`, reads the real `initData`, and logs
   in/signs up through the existing `POST /auth/login|signup
   {method:'telegram', initData}` (the real HMAC verification has worked
   since Stage 7 — this is the first thing that actually calls it from
   inside Telegram).

**Caveat**: a free quick tunnel's URL changes every time you restart it,
and the tunnel connection itself can go stale after a few hours even
without restarting — update `MINI_APP_URL` and restart the bot whenever
you get a new URL, or use a real deployed URL for anything longer-lived
than a single dev session. Not something to solve for production
deployment in this phase.
