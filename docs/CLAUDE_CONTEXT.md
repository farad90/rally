# Rally — Current Application State

_A living snapshot, not a history. For the full chronological build log (every stage/phase/roadmap task with its own verification notes), see `CLAUDE.md`. For decision rationale, see `docs/adr/`. For product vision/systems detail, see `PRODUCT BIBLE.docx`._

**Last updated:** 2026-11-30

## Current direction (2026-11-30) — read this first

The product is **web-only**: `web/` (Vite + React PWA) is the frontend; the Expo app (`app/`, `src/`) is being retired (ADR-0008). Sections below that describe Expo as the frontend are historical.

- `web/` is multilingual (fa/en/ar/tr/de) and has: auth, feed, communities, ladders, challenges, chat, Friendly Match, Partner Finder, profiles, alerts, comments, settings and account deletion.
- Remaining gaps and the Telegram card-render dependency: `WEB-PARITY-REPORT.md`.
- Hosting moved off Liara to a self-hosted VPS runbook (`deploy/RUNBOOK-VPS.md`); the "Deployment" section below is outdated.
- Local dev note: a bare `docker compose up -d` currently fails because the Caddy service requires `DOMAIN`/`API_DOMAIN`.
- Follower, following and community-member responses return only public identity fields of other users (ADR-0009). A private community's member lists are readable by its active members only (ADR-0010). Open: a public community's pending, left and removed lists are readable by anyone.

---

## What Rally is

A global social + competitive platform for racket sports (tennis, padel, pickleball) — "Strava + Facebook + LinkedIn + tournament engine." Mobile-first Expo app (iOS/Android/PWA-web) + NestJS backend + a slimmed Telegram bot (Mini-App-first) + a standalone internal admin web panel.

## Repo layout

| Path | What it is |
|---|---|
| `app/`, `src/` | Expo Router mobile/PWA frontend |
| `api/` | NestJS backend (Prisma/Postgres, Redis/BullMQ, JWT auth) |
| `bot/` | Telegram bot (grammY) — notifications, card rasterization, PDF charter generation |
| `admin/` | Standalone Vite/React internal admin web app (no i18n, no design-token reuse — deliberately, it's staff-only tooling) |
| `docs/` | Architecture docs (`rally-*-v2.x.md`), this file, `docs/adr/` |
| `PRODUCT BIBLE.docx` | 27-chapter product vision document (see ADR-0001 for the chapter map) |

## Current build status

Every stage 1–9 (skeleton → auth → competition engine → Telegram → play loop) plus the entire Roadmap V2 (Priorities 1–5) is DONE except items explicitly blocked on a user decision:
- **A12** (real OTP delivery vendor + push notifications) — blocked on SMS/email + FCM/APNs vendor choice (SMTP/Kavenegar are already wired with graceful no-op fallback when unconfigured).
- **A11** (Sentry) — blocked on a user-provided DSN.
- **C2/C5/C6/C3** — blocked on hosting/vendor/product choices.
- **B10/B6/B11** (mobile tests / data-fetching migration / god-file splits) — intentionally left 🔶 in-progress, each with real infra + a first slice, per their own task scoping.

See `CLAUDE.md`'s build-state table for the authoritative, detailed status of every stage/task.

## This session's work (PWA bug-fix + polish batch, 2026-08-04)

A large batch of product-owner-reported PWA issues, all resolved except two blocked on the product owner's own action:

| # | Item | Status |
|---|---|---|
| 1 | App icon replacement | Done — regenerated all icon assets from provided SVG via headless Chrome |
| 2 | Remove language-confirm screen | Done — see ADR-0003 |
| 3 | Language dropdown too wide | Done — `minWidth` removed from popover panel |
| 4 | Telegram signup/login opens real Telegram app | Done — see ADR-0004 |
| 5 | Telegram Mini App activation | **Blocked on user** — requires running `setChatMenuButton` against the Bot API (no outbound internet from this sandbox) |
| 6 | Photo upload doesn't display + crop UI | Crop UI done (ADR-0005); persistence in production **blocked on user** configuring `OBJECT_STORAGE_*` on Liara |
| 7 | OTP digits not centered | Done — `textAlign: 'center'` moved into style object (bare prop is dropped on web) |
| 8 | Password complexity + live indicators | Done — see ADR-0007 |
| 9 | PWA input-focus zoom | Done — `fontSize: 16` on web for text inputs (iOS Safari's auto-zoom threshold) |
| 10 | Full ToS/Privacy Policy + scroll-to-end gate | Done — `src/content/legal.ts`, `app/(auth)/terms.tsx` rewrite |
| 11 | OTP correctness/expiry checked only at code-entry | Done — see ADR-0002 |
| 12 | Welcome email after signup | Done — `AuthService.sendWelcomeEmail`, email-signup only |
| 13 | Clear "you need to sign up first" messaging | Done — `requireExistingAccount` param on OTP request + login/forgot-password 404 handling |
| 14 | `3d.zino@gmail.com` "wrong code" investigation | Root-caused as already-registered-email collision; resolved via item 13's clearer messaging |
| 15 | Where to create a community | Done — new `app/community/new.tsx` + `create.tsx` routing |
| 16 | Score/set entry validation | Done — see ADR-0006 |
| 17 | Home filter chips → dropdown, replacing top-left avatar area | Done — `HomeFilterDropdown` in `app/(tabs)/index.tsx`; avatar access moved to TopBar (unchanged position, still reachable) |
| 18 | Me-tab icon shows real profile photo | Done — `MeTabIcon` in `app/(tabs)/_layout.tsx` |
| — | Remove page-title headers (Me/Explore/Competitions/Alerts); Me gets a plain "Settings" text link under cover photo | Done |
| — | Tab bar icon-only, no labels | Done — `tabBarShowLabel: false` |

**A real regression introduced and fixed during this session:** an earlier fix for a recurring "stray Mobile Number screen" bug added a competing `router.replace('/')` call inside `app/identifier.tsx`, which raced `app/_layout.tsx`'s own deferred-redirect mechanism and caused a reproducible "Maximum update depth exceeded" infinite loop on cold-load-while-authenticated. Root-caused via isolation testing against the pre-session original code, fixed by removing the competing navigation call and keeping only the safe method-defaults-to-email fix. Committed as `b1002c7`.

## Deployment

- **Hosting:** Liara (`rally-web.liara.run` for the PWA; separate services for `api`/`bot`).
- **No CI/CD auto-deploy is configured** — deployment is a manual, credentialed `liara login` + `liara deploy` CLI flow the product owner must run themselves from their own machine. Claude can run the credential-free `npm run build:pwa` step but cannot log in to Liara or push a deploy (no stored credentials, and entering credentials/tokens is outside what Claude will ever do regardless of authorization).
- As of this session's end: code is committed and pushed to `master`; the actual production deploy step is pending the product owner running it, and they reported an error running one of the `liara` commands with no further detail yet provided.

## Known open items / blockers

1. **Live deploy error** — product owner reported `liara login` or `liara deploy` "gave an error" with no further detail — awaiting the exact command + error text/screenshot to diagnose.
2. **Telegram Mini App activation** (item 5 above) — needs the product owner to run a Bot-API call or set `MINI_APP_URL` on the bot's Liara service.
3. **Production photo persistence** (item 6 above) — needs `OBJECT_STORAGE_*` configured on Liara; Liara's container disk is ephemeral.
4. **A12/A11** — blocked on vendor/DSN choices, see build-status table above.
