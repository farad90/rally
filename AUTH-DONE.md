# AUTH-DONE.md — Stage 6 (Auth, Onboarding, Settings) complete

Stage 6 is done per CLAUDE.md. This note is the binding contract for Stage 7
(NestJS backend) and Stage 8 (Telegram Bot/Mini App) to build against —
every `// MOCK` in the codebase, what it fakes, and what should replace it.

## What shipped

1. **Session store** — [src/store/auth.ts](src/store/auth.ts). `status:
   'guest'|'authenticating'|'authed'`, `user: SessionUser | null` with the
   exact shape specified in CLAUDE.md plus additive fields the later
   deliverables needed (`initials`/`tone` for the Avatar primitive,
   `coachVisibility`, `challengePolicy`, `notifications`, `sports`/`city`/
   `bio` from onboarding). Persisted to AsyncStorage. A local
   `accountBook`/`knownIdentifiers` map simulates "the backend" so
   login-with-a-previously-linked-identifier and
   login-with-a-never-seen-identifier behave differently, on purpose (see
   Deviations).
2. **Language confirmation** — [app/lang-confirm.tsx](app/lang-confirm.tsx),
   gated by `hasSeenLanguageScreen` in the same store.
3. **Auth screens** — [app/(auth)/](app/(auth)/) (landing, login,
   profile-setup, terms, forgot-password) plus three screens promoted to
   TOP-LEVEL routes because Settings reuses them post-login (see
   Deviations): [app/identifier.tsx](app/identifier.tsx),
   [app/otp.tsx](app/otp.tsx),
   [app/telegram-connect.tsx](app/telegram-connect.tsx). Shared chrome in
   [src/components/auth.tsx](src/components/auth.tsx).
4. **Onboarding** — [app/(onboarding)/](app/(onboarding)/) (sports → city →
   photo → bio → done). Answers accumulate in a small non-persisted draft
   store ([src/components/onboarding.tsx](src/components/onboarding.tsx))
   and land in the session via one `completeOnboarding()` call. Wired into
   [src/components/profile.tsx](src/components/profile.tsx) and `ui.tsx`'s
   `TopBar` — both now read name/city/bio/sports/initials/tone from the
   session instead of Stage 2's hardcoded mock consts.
5. **Settings** — [app/settings/](app/settings/) (index, account, privacy,
   notifications, language, help, about). Replaces the Stage 1 inline
   language switcher on Me, which now just links to
   [app/settings/language.tsx](app/settings/language.tsx).

Also: `setCalendarSystem`/`getCalendarSystem`/`fmtDate`'s `-u-ca-`
extension in [src/i18n/index.ts](src/i18n/index.ts) (i18n doc §3/§5); six
new shared primitives appended to
[src/components/ui.tsx](src/components/ui.tsx) (`StepHeader`, `StepDots`,
`TextField`, `OTPInput`, `Checkbox`, `ListRow`, `Toggle`).

## Deviations from the brief (Stage 7/8 must account for these)

- **`identifier.tsx`, `otp.tsx`, `telegram-connect.tsx` are top-level
  routes, not inside `app/(auth)/`.** `app/_layout.tsx`'s
  `Stack.Protected` only mounts the `(auth)` group for a guest, but
  Settings → Account → Link needs the same three screens *after* login.
  They're registered as always-mounted root siblings and take a `mode:
  'signup' | 'login' | 'link'` param so one screen serves all three
  callers.
- **`AuthMethodType`/telegram's identifier is a fixed demo constant**
  (`MOCK_TELEGRAM_PROFILE.telegramId = 'tg_demo_812'`) — there's no real
  Telegram OAuth in this stage, so every mock Telegram signup/login/link in
  a given install resolves to the same one demo identity. This is why the
  CLAUDE.md verification walkthrough's Telegram steps are internally
  consistent (a second "Continue with Telegram" always finds the same
  account) without it being a hidden cross-method-recognition hack.
- **Notifications' Telegram column is purely visual** (`disabled` `Toggle`,
  no state behind it) rather than a stored-but-inert boolean — CLAUDE.md
  asked for "just the toggle row so Settings doesn't need re-layout later,"
  and storing fake per-channel preferences for a channel with no delivery
  path felt worse than a disabled control with the
  `notif_telegram_hint` copy explaining why.
- **`'me'` in `src/store/chat.ts`/`src/components/explore.tsx` was left
  as a literal**, not replaced with the authenticated user's real id.
  Every mock signup/login in `src/store/auth.ts` intentionally issues the
  session user id `'me'` for exactly this reason — the existing Stage
  4/5 code that hardcodes `'me'` as the current-user id continues to work
  unchanged. A real per-account id only matters once Stage 7's backend
  assigns one; wiring `src/store/chat.ts` off a literal string to
  `useAuthStore().user.id` is a Stage 7 task, not this one — flagged here
  so it isn't lost, not solved by inventing dynamic ids the rest of the
  app doesn't yet consume.
- **Avatar photos are never real raster images anywhere in the app**
  (Stage 1–5 already only ever rendered initials-in-a-circle). Rather than
  add an image-picker dependency and a fake photo asset just for this
  stage, a Telegram-sourced avatar is represented as the existing
  initials `Avatar` plus a small Telegram badge overlay
  (`avatarSource: 'telegram'`, `avatarUrl: 'mock-asset://telegram-avatar-demo'`
  — a non-resolving placeholder URI, never rendered as an `<Image>`).
  "Editable, not locked" is demonstrated by a Change-photo action that
  toggles back to `'initials'`. Stage 7/8 should treat `avatarUrl` as the
  real field to populate once actual photo storage exists; the frontend
  doesn't need to change to consume a real URL, it just isn't exercised
  yet.

## For Stage 7 (backend) — endpoint contract per `// MOCK`

All in [src/store/auth.ts](src/store/auth.ts) unless noted.

| Mock action | Real contract |
|---|---|
| `mockSignupEmail(email, name, password)` | `POST /auth/signup { method: 'email', email, name, password }` |
| `mockSignupMobile(mobile, name)` | `POST /auth/signup { method: 'mobile', mobile, name }` (passwordless) |
| `mockLogin(type, identifier)` | `POST /auth/login { method, identifier, code }` |
| `mockLogout()` | Same, plus revoke the server-side session/token |
| `mockResetPassword(identifier, newPassword)` | `POST /auth/reset-password { identifier, code, newPassword }` |
| `mockDeleteAccount()` | `DELETE /me` |
| `linkAuthMethod(type, identifier)` | `POST /auth/link { type, identifier, code }` |
| `unlinkAuthMethod(type)` | `DELETE /auth/methods/:type` |
| `completeOnboarding(data)` | `PATCH /me/onboarding` |
| `otp.tsx`'s "any 6 digits verifies" | Real code validation happens server-side in the `/auth/login` and `/auth/signup` calls above — this screen never should have validated the code client-side even in a real build |
| `app/(onboarding)/photo.tsx`, `app/settings/account.tsx` "Change photo" | A real image picker (e.g. `expo-image-picker`, not yet installed) + an upload endpoint; `updateAvatar()`'s shape doesn't need to change |

`PartnerRequest`, `CoachProfile`, etc. shape contracts from
[FRONTEND-DONE.md](FRONTEND-DONE.md) still apply; `SessionUser` in
`src/store/auth.ts` is the equivalent field-for-field contract for the
user schema, including the additive fields beyond CLAUDE.md's original
shape.

## For Stage 8 (Telegram Bot/Mini App)

- `mockSignupTelegram()`/`mockLoginTelegram()`/`linkTelegram()` — replace
  with real Telegram Login: verify the signed `initData` payload from the
  Mini App (or the bot's deep-link flow), per Telegram doc §4.
- The avatar pull (`MOCK_TELEGRAM_AVATAR_URL`, same constant reused at
  signup and at link-time in `linkAuthMethod`) — replace with a real Bot
  API `getUserProfilePhotos()` call, download the image, and store it as
  Rally's own asset (never hot-linked), per Telegram doc §4.1. The
  one-time-default rule is already implemented correctly: it only
  overwrites `avatarUrl` when `avatarSource === 'initials'` (i.e., the
  user hasn't already set a custom photo) — Stage 8 only needs to swap
  the placeholder URL for a real fetch, not touch that guard.
- `app/telegram-connect.tsx`'s "Simulate: Approve in Telegram" button —
  replace with a real deep link out to the bot + a webhook/poll that waits
  for Telegram to report the approval back to the Mini App.

## Open follow-ups (flagged, not built — carried forward from FRONTEND-DONE.md)

- **Viewing another user's profile with Follow/Connect buttons** — no
  route exists yet for any profile but your own (Me) and a coach's
  (`app/coach/[id].tsx`). Now that `Connection`/`Follow` visibility tiers
  are documented (v2.3 §1.3) and Settings has the profile-visibility
  toggle that gates them, this is next in line.
- **A Community page's Join button + member list** — still no
  `Community`/`Membership` screens exist; clubs remain search-result/shelf
  cards only (Telegram doc §2).

Neither was scope-creeped into this stage per the brief's explicit
instruction.

## `// REVIEW` translation list

None. All Stage 6 strings (232 new keys) were translated with confidence
into all five locales — zero `// REVIEW` markers anywhere in
`src/i18n/index.ts`. **Caught and fixed during this stage's own
verification:** an off-by-one across the four sequential locale-block
edits meant German (`de`) never received the Stage 6 key block at all
(silently falling back to English on every new screen) — confirmed via a
key-set diff across all five locales before this note was written; all
five now carry the identical 232-key set.

## Verification performed

- `npm run typecheck` clean before every commit in this stage.
- `npx expo-doctor`: 18/18 checks passed.
- RTL/i18n code-review pass (not a substitute for a device walkthrough,
  see below): grepped every new file for `marginLeft/Right`,
  `paddingLeft/Right`, literal `left`/`right` style keys, and hardcoded
  `textAlign` — none found; confirmed every `t()` key used across the new
  screens resolves in `src/i18n/index.ts`; confirmed no hex colors outside
  the pre-existing `AVATAR_BG` mock palette; confirmed every numeral/date/
  countdown goes through `fmtNum`/`fmtDate`/`fmtRel` (OTP resend included).
- **Could not perform a live browser/device walkthrough this session.**
  The sandboxed preview browser available in this environment refuses
  the dev server's web-font asset requests
  (`GET /assets/?unstable_path=...` → `net::ERR_CONNECTION_REFUSED`), so
  `useFonts()` never resolves and the app sits on its splash screen
  indefinitely. This was verified to be a pre-existing environment
  limitation, **not** something Stage 6 introduced: stashing every Stage 6
  change and reloading the unmodified Stage 5 `HEAD` (commit `6f603ea`)
  reproduces the identical blank screen. `npx expo-doctor` and
  `npm run typecheck` both pass; the routing logic, RTL handling, and
  i18n completeness were verified by careful code reading instead of a
  screenshot-verified fa walkthrough. **The CLAUDE.md fa walkthrough
  (language confirm → Telegram signup → onboarding → Settings → toggle
  visibility/calendar → log out → log back in with Email) has not been
  visually confirmed and should be run on a real device/simulator or a
  standard desktop browser before this stage is trusted at the same
  confidence level as Stages 1–5.**

## Commits (this stage, newest last)

```
62706b7 Stage 6 infra: session store, i18n calendar system, new ui.tsx primitives
5dd54ae Add language confirmation screen (Stage 6 deliverable 2/5)
2f2a13b Add auth screens: signup, login, Telegram, forgot password (Stage 6 deliverable 3/5)
c733d18 Add onboarding flow, wire it into Me profile (Stage 6 deliverable 4/5)
db1bfef Add Settings screens (Stage 6 deliverable 5/5)
73b69f7 Fix: German locale was missing all Stage 6 strings
```
