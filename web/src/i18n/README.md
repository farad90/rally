# web i18n

Rally web is multilingual: **fa (default market), en, ar, tr, de**. Engine = i18next + ICU MessageFormat.

## Rules
- Every user-visible string goes through `t('key')` from `src/i18n`. No hardcoded text, in any language.
- Numbers / dates / relative times only via `fmtNum` / `fmtDate` / `fmtDateTime` / `fmtTime` / `fmtRelative`.
  Calendar is derived from locale (fa → Jalali, ar → Hijri, others → Gregorian). Never `toLocaleString('fa-IR')`.
- UGC (names, community/competition titles, chat text, notification params) is never translated.
- Backend sends template **keys** + params (e.g. `notif_*`, `partner_*`); copy lives here.
- Layout uses CSS logical properties (`inline-start/end`, `margin-inline-*`). No `left/right`. Direction is
  `document.documentElement.dir`, set by `setLocale()`.
- Switching language remounts the tree (`LocaleBoundary` in `main.tsx`), so plain non-hook `t()` / `fmt*` calls are always fresh.

## Where strings live
- `catalog.ts` — the ~600-key catalog inherited from the retired Expo app (all 5 locales). Reuse these first
  (`notif_*`, `role_*`, `sport_*`, `purpose_*`, `format_*`, `partner_*`, `comment_*`, `settings_*`, …).
- `strings/*.ts` — web-only keys, prefixed `w_`. One table per domain, registered in `web-strings.ts`.
  Each entry is `{ fa, en, ar, tr, de }`; the `Tr` type makes a missing locale a compile error.
  A duplicate key across tables throws at startup.

## Adding a string
1. Check `catalog.ts` for an existing key. 2. Otherwise add `w_<domain>_<name>` with all five locales.
3. In ICU text use the typographic apostrophe `’` (ASCII `'` starts an ICU quote). 4. `npx tsc -b --noEmit`.

## Locale selection
Saved choice (`localStorage rally.locale`) → browser language → `fa`. Signed-in users also sync it to
`PATCH /me { locale }`; a device with no saved choice adopts the account's locale on login.
