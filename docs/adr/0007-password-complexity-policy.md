# ADR 0007 — Enforced password complexity, shown live during entry

**Status:** Accepted
**Date:** 2026-08-04

## Context

Password fields (signup, reset-password) previously only enforced `@MinLength(6)`, with no complexity requirement and no in-context feedback. The product owner asked for listed requirements below the field with live checkmarks/red-marks as the user types.

## Decision

- Backend: `api/src/auth/dto/signup.dto.ts` now exports `PASSWORD_REGEX` / `PASSWORD_ERROR_MESSAGE`; both `signup.dto.ts`'s `password` field and `reset-password.dto.ts`'s `newPassword` field use `@Matches(PASSWORD_REGEX, { message: PASSWORD_ERROR_MESSAGE })` — one shared regex/message pair, imported rather than duplicated, so the two DTOs can never silently diverge on what "valid" means.
- Frontend: `src/components/ui.tsx` gained `PASSWORD_RULES`, `isPasswordValid()`, and a `PasswordRequirements` component rendering each rule with a live pass/fail indicator, driven purely off the current field value (no network round-trip).
- Wired into `app/(auth)/profile-setup.tsx` (signup) and `app/(auth)/forgot-password.tsx` (reset) — both render `<PasswordRequirements password={...} />` below the password field and gate submission on `isPasswordValid`.
- i18n: `password_req_length` / `password_req_uppercase` / `password_req_lowercase` / `password_req_number` / `password_req_special` added across all 5 locales, replacing the old single `password_error` key (removed).

## Consequences

- Any existing user whose password predates this rule can still log in (this only gates NEW password creation — signup and reset — not login) — no forced migration/reset was triggered.
- ~17 backend e2e spec files used weak literal passwords (e.g. `'secret123'`) that no longer satisfy the new regex — fixed via a bulk safe replace to `'Secret123!'` for literals representing a real credential under test, while deliberately leaving literals that exist specifically to test rejection (`'wrong'`, `'wrong-password'`, `'whatever1'`) untouched. Any future e2e test adding a new password literal must satisfy `PASSWORD_REGEX` or it will fail DTO validation before reaching the behavior under test.
- The frontend's `isPasswordValid`/`PASSWORD_RULES` must be kept in sync with the backend's `PASSWORD_REGEX` by hand (same category of duplicated-validation tradeoff as ADR-0006) — there is no shared package between `api/` and the mobile app to import a single source of truth from.
