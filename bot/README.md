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

## Mini App tunnel (deliverable 6)

Telegram requires HTTPS to load a Mini App inside the client, even in dev.
See the "Mini App" section below once deliverable 6 lands for the exact
ngrok (or equivalent) commands.
