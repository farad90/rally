# ADR 0003 — Remove the standalone language-confirmation screen

**Status:** Accepted
**Date:** 2026-08-04

## Context

`app/lang-confirm.tsx` was a dedicated first-run screen asking the user to confirm their language before reaching signup. The signup screen itself already carries a language switcher at the top. The product owner flagged this as pure redundant friction: "remove the language-selection screen entirely — language switch already exists at the top of the signup screen."

## Decision

- Deleted `app/lang-confirm.tsx` entirely.
- Removed the `hasSeenLanguageScreen` / `markLanguageScreenSeen` state, action, and persisted-partialize entry from `src/store/auth.ts`.
- Removed the `showLanguageGate` / `activeGroup === 'lang'` branch from `app/_layout.tsx`'s routing logic — `showAuth`/`showOnboarding`/`showApp`/`activeGroup` no longer reference a language gate at all.

## Consequences

- One fewer screen in the cold-start path for every new user — signup is reached directly, with the language switcher already visible at the top of that screen.
- No persisted "has the user seen the language screen" flag needed anymore — removed rather than left as dead state, matching this codebase's convention of not leaving unused persisted fields around.
- Any future onboarding-flow change must not reintroduce a language gate step without deleting this ADR's premise first — the switcher living on the signup screen itself is now the single, permanent home for language selection at first run.
