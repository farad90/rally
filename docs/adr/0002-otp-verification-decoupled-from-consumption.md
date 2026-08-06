# ADR 0002 — OTP correctness/expiry checked only at the code-entry screen, non-consuming verify

**Status:** Accepted
**Date:** 2026-08-04

## Context

The original OTP flow validated a code only at final consumption (signup completion, password reset completion) — several screens after code entry. This meant a user could type a correct code, then spend time on subsequent screens (profile setup, choosing a password), and only discover the code had expired or was somehow wrong at the very end, with no clear attribution of what went wrong or when. The product owner reported this directly: "the check for whether the emailed code is correct, and its expiry, should ONLY happen on the code-entry screen; the user shouldn't be blamed/blocked later for taking time after that."

## Decision

- Added a **non-consuming** verification path: `OtpService.verifyAndExtend()` checks the code is valid, and if so, **extends** its expiry by a grace window (`VERIFIED_GRACE_MINUTES = 30`) rather than consuming/invalidating it.
- New endpoint `POST /auth/otp/verify` (`OtpVerifyDto { method, identifier, code }`) is called from the code-entry screen itself (`app/otp.tsx` via `useAuthStore.verifyOtpCode`) the moment the user submits the code — this is the ONLY point at which "is this code right/expired" is judged from the user's perspective.
- Final consumption (real signup, real password reset) still validates the code again server-side (a second, real check can't be skipped — the extended-expiry window makes this check reliably still pass for a legitimately-fast-verified code), but by construction the user already got clear, immediate feedback earlier, so any code-entry-time failure is surfaced right there instead of several screens later.
- `forgot-password.tsx`'s rewrite calls `verifyOtpCode` before advancing to the next step, with a distinct `codeError` state.

## Consequences

- A user who verifies a code correctly and then takes 25 minutes filling in the rest of signup will not be rejected at the end — the grace window covers realistic completion time.
- The DB still holds one source of truth per code (extend, not duplicate) — no new table, no parallel verification-state model.
- Every other code-consuming flow (signup completion, password reset submission) is unaffected in shape — they still validate a code at the point of consumption; this change only adds an earlier, user-visible checkpoint plus the expiry extension so that earlier checkpoint isn't contradicted moments later.
