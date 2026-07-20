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
