# ADR-0008: `web/` is the only frontend; it stays multilingual

**Date:** 2026-11-29 · **Status:** Accepted

## Context

The repository held two frontends: the Expo app (`app/`, `src/`) and a smaller Vite + React PWA (`web/`).
The product owner only wants a web application. The backend is independent of either frontend.

## Decision

- `web/` is the product frontend. New UI is built there only.
- It keeps five locales: fa (default market), en, ar, tr, de. Conventions: `web/src/i18n/README.md`.
- The Expo app is retired only after the gaps in `WEB-PARITY-REPORT.md` are ported or deliberately dropped.
- No rewrite of the whole project: the API, bot and admin panel are unaffected.

## Consequences

- **The Telegram bot still depends on Expo:** Puppeteer renders `card-render/[activityId]` and
  `charter-render/[competitionId]`. Both must move to `web/` before Expo is deleted.
- The translation catalog was copied into `web/src/i18n/catalog.ts`, which is now the maintained copy.
- Native-only behaviour (gestures, tab pager, tours) is not ported.

## Decisions taken while porting settings (2026-11-30)

- Added `GET /follows/requests`. Pending follow requests could not be listed, so a private profile had no way
  to approve anyone. Only public identity fields of the requester are returned. Follow requests send no
  notification; they are found under Settings → Privacy.
- Not ported: the (disabled) Telegram notification column, coach visibility, help stubs, tours, social links,
  linking/unlinking sign-in methods.
- The legal text was copied unchanged. It still mentions features `web/` does not have (Help & Support,
  linking sign-in methods), so it needs an owner review before launch.
