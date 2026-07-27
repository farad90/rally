# AUTH-DONE.md — Auth, Onboarding, Settings (current state, post-Stage-8.6)

Originally the Stage 6 contract doc; rewritten during the Stage 8.6
wiring pass (`VERIFICATION-REPORT.md`) to describe what's actually true
today rather than the Stage 6 mock snapshot. Stale claims from the
original version (OTP-based login, `identifier`/`otp`'s `'login'` mode,
`'me'` as a hardcoded literal id) are removed outright, not annotated.

## Current surface

All three methods — email, mobile, Telegram — are real and fully
symmetric (Telegram doc §4): any one to start, link the other two
anytime from Settings → Account, any order, no method visually or
functionally primary.

| Flow | Real endpoint | Notes |
|---|---|---|
| Email/mobile signup | `POST /auth/signup` | `identifier` → `otp` → `profile-setup` → `terms`, real bcrypt password + DB row |
| Email/mobile login | `POST /auth/login` | Password-based (not OTP) — `login-password.tsx`, registered in `app/_layout.tsx`'s `Stack.Protected` list |
| Telegram signup/login | `POST /auth/signup` / `POST /auth/login` `{method:'telegram', initData}` | Only reachable inside the Telegram Mini App webview (`isTelegramWebApp()`) — `initData` can't be produced anywhere else. `app/telegram-connect.tsx` calls `loginWithTelegramWebApp` for both; outside the Mini App it shows an honest "open this in Telegram" message, no fake button |
| Email/mobile link | `POST /auth/link` | Settings → Account → Link |
| Telegram link | `POST /auth/link` `{type:'telegram', initData}` | Same Mini-App-only constraint as signup/login |
| Unlink (any method) | `DELETE /auth/methods/:type` | Refuses to remove the last remaining method |
| Forgot password | `POST /auth/reset-password` | OTP-verified, email/mobile only |
| Logout | `POST /auth/logout` | Best-effort server-side revoke, local state cleared either way |

Onboarding (`app/(onboarding)/` — sports → city → photo → bio → done)
completes into `PATCH /me/onboarding`, real end to end. Settings
(`app/settings/`) — account, privacy (`profileVisibility`, backed by the
real Connection/Follow two-tier rule; `challengePolicy` persists but
**is not enforced** anywhere in `challenges.service.ts` — see
`VERIFICATION-REPORT.md`'s remediation plan item 8), notifications,
language & region (`calendarSystem` wired into `fmtDate`'s `-u-ca-`
extension) — all real, `PATCH /me`.

## What changed in the Stage 8.6 pass

- **Fixed a real regression**: `/login-password` existed as a screen but
  was never registered in `app/_layout.tsx`'s `Stack.Protected` list —
  every "Continue with Email/Mobile" tap silently failed to navigate.
  Fixed, and a regression guard (`scripts/check-routes.js`, wired into
  `npm run typecheck`) now fails the build if any screen file exists
  under `app/` with no registered route.
- **Telegram auth is real now**, not mocked. `src/store/auth.ts`'s
  `mockSignupTelegram`/`mockLoginTelegram`/`linkTelegram` (and the local
  `accountBook`/`knownIdentifiers` demo-account simulator) are deleted
  entirely — no flag, no fallback. The real Mini App flow
  (`loginWithTelegramWebApp`, already used by `app/_layout.tsx`'s
  auto-login) is now also the flow `app/telegram-connect.tsx` uses for
  signup/login, plus a new `linkTelegramWebApp` action for linking.
- `'me'` as a hardcoded current-user literal was fixed in an earlier
  (Stage 7.5) pass, not this one — carried forward here since the
  original doc still claimed it as an open item.

## Known gaps (unchanged from before this pass)

- **Telegram Login Widget / non-Mini-App Telegram auth does not exist.**
  A signed `initData` payload can only be produced by an actual Telegram
  client inside the Mini App webview — a plain native app or browser tab
  has no real backend contract to call (confirmed: `telegram-auth.service.ts`
  verifies only the Mini App's `initData` format, not the Telegram Login
  Widget's different HMAC scheme). This is an intentional consequence of
  v2.2's "Mini-App-first" redesign, not an oversight — the "Open Rally"
  Mini App button is the one real Telegram entry point.
- `challengePolicy` ("connections only") persists and round-trips but has
  no server-side enforcement — see remediation item 8 in
  `VERIFICATION-REPORT.md`.
- No live device/browser walkthrough of the fa (Persian) auth flow has
  been re-recorded since Stage 8.6; the Stage 8.6 session did verify
  email + mobile signup/login/logout live against a running backend in
  English, plus a separate fa-locale pass on the Home feed and Settings
  screens (see `VERIFICATION-REPORT.md`'s Stage 8.6 resolution section).

## For Stage 9 (Admin Panel)

Nothing new here beyond what `BACKEND-DONE.md`/`VERIFICATION-REPORT.md`
already say — auth is a solved problem for whatever Stage 9 builds; no
admin-specific auth surface exists or is scoped yet.
