# Rally — mobile app (Stage 1 · Expo SDK 54)

Fresh Expo project targeting **SDK 54** · React Native 0.81 · React 19 · **Expo Router v6** · TypeScript.

## Setup & verification (run in this order)

```bash
npm install            # 1 — installs SDK 54-compatible versions
npx expo install --fix # 2 — official Expo alignment pass: rewrites any expo
                       #     package to the exact version your installed SDK
                       #     expects (this is NOT --force / --legacy-peer-deps)
npx expo-doctor        # 3 — should report all checks passing
npx expo start         # 4 — press i / a, or scan the QR with Expo Go (SDK 54)
```

Step 2 exists because a handful of Expo satellite packages get re-versioned
between SDK releases; `expo install --fix` is Expo's own mechanism for pinning
them to your SDK, deterministically and without peer-dep hacks. After it runs
once, commit the updated `package.json` + lockfile and the project is fully
pinned.

Type check: `npm run typecheck`

## What's in Stage 1
- Five-tab shell (Home · Alerts · Ladders · Discover · Me), ball-dot active indicator
- Design tokens: `src/theme/tokens.ts`
- i18n: `src/i18n/index.ts` — en / fa / ar / tr / de, ICU MessageFormat,
  Vazirmatn for fa & ar, Intl-driven digits + Jalali calendar, RTL flip
- Working language switcher in **Me** (RTL change reloads in dev via DevSettings;
  in production the flip applies on next launch — expo-updates comes with the
  OTA stage later)
- Localized Home top bar + filter chips

## Conventions (project workflow)
- Frontend-first; NestJS + PostgreSQL after screens
- APPEND to `tokens.ts` / `i18n/index.ts` / `components/ui.tsx`; no per-domain files
- Zero hardcoded strings — everything through `t()`, `fmtNum`, `fmtDate`

## Next stages
2. Home feed — 8 card types on mock data
3. Ladders, Notifications, Profile
4. Challenge / schedule / report flows
5. Backend

## Backend (Stage 7.5 — running the app against the real API)

The app talks to the real NestJS backend in [`api/`](api/) — see
[`BACKEND-DONE.md`](BACKEND-DONE.md) for the full backend contract and
[`WIRING-PROGRESS.md`](WIRING-PROGRESS.md) for what's wired so far.

1. From the repo root: `docker compose up -d` — starts Postgres 16 + Redis 7.
2. `cd api && cp .env.example .env` (defaults match `docker-compose.yml`),
   then `npx prisma migrate dev && npx prisma db seed`.
3. `cd api && npm run start:dev` — API listens on `http://localhost:3000`.
4. From the repo root: `cp .env.example .env`, then set
   `EXPO_PUBLIC_API_URL` to point at the API:
   - iOS Simulator / Android Emulator: `http://localhost:3000` usually
     works as-is (Android emulator occasionally needs
     `http://10.0.2.2:3000` instead).
   - Physical device on the same Wi-Fi (or some simulators): your
     machine's LAN IP, e.g. `http://192.168.1.23:3000` — find it with
     `ipconfig` (Windows) / `ifconfig` (macOS/Linux).
   - Expo tunnel (`npx expo start --tunnel`): the device can't reach
     `localhost` over a tunnel — run the API somewhere reachable over that
     network path, or skip `--tunnel` while testing against a local
     backend.
5. `npx expo start` — restart the dev server after editing `.env` (Expo
   only re-reads `EXPO_PUBLIC_*` vars on startup, not via Fast Refresh).

Auth tokens: the refresh token is stored in `expo-secure-store`; the access
token lives only in memory and is re-derived from the refresh token on
every app boot. OTP delivery (Roadmap V2 A12/1.1) is real when
`TWILIO_*`/`SENDGRID_*` are configured in `api/.env`; unconfigured (the
local-dev default), the API still returns the raw code in its response
outside `NODE_ENV=production` — logged by the API process too (or query
`SELECT code FROM otp_codes ORDER BY "createdAt" DESC LIMIT 1;` against
the local Postgres).

### Push notifications (Roadmap V2 A12/1.2)

Real push delivery talks directly to Expo's push API (no APNs/FCM
credentials needed in this app — Expo's push service brokers those).
Registration is a silent no-op until an EAS project exists for this app:
run `npx eas init` once (requires an Expo account) to populate
`extra.eas.projectId` in `app.json`, then rebuild. Until then — and on
web/simulators, or if the user declines the permission prompt — the rest
of the app is completely unaffected (in-app and Telegram notifications
still work regardless).

### Running api/ and bot/ in Docker instead (Roadmap V2 A7)

The steps above (`npm run start:dev`) are still the normal day-to-day
dev flow — a bare `docker compose up -d` only ever starts Postgres/Redis,
unchanged. `api/` and `bot/` also have real Dockerfiles now, useful for
testing the actual production build or for a non-native deployment
target; they live behind Compose's `full` profile so they never start
by accident:

1. `cp api/.env.example api/.env` and `cp bot/.env.example bot/.env`,
   filling in real secrets — same files the native dev flow already
   needs.
2. `docker compose --profile full up -d --build` — builds and starts
   Postgres, Redis, `api` (runs `prisma migrate deploy` on boot, then
   serves on `http://localhost:3000`), and `bot`, in real dependency
   order (`bot` only starts once `api`'s own `/health/ready` reports
   healthy).
3. `docker compose --profile full down` to stop everything.
