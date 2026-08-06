# ADR 0006 — Client-side set/game-score validation mirroring backend rules

**Status:** Accepted
**Date:** 2026-08-04

## Context

`src/components/score-entry.tsx`'s `ScoreEntryForm` allowed any numbers to be entered for a set score — a set winner did not need to have actually won at least 6 games with a valid margin, or be a valid tiebreak score. The backend (`api/src/competitions/format-rules/score-validation.ts` per `CLAUDE.md`'s "Sport is configuration, never code" convention) already encodes the real per-sport scoring rules, but the frontend had no equivalent check, so invalid scores were only caught (or not) after submission.

## Decision

- Added `isValidProSetUnit` / `isValidSetUnit` / `isValidPointsUnit` / `isValidScoreUnit` to `src/components/score-entry.tsx`, mirroring the backend's `score-validation.ts` logic rather than calling the backend synchronously per keystroke (no round-trip needed for a pure, already-known validation rule).
- `ScoreEntryForm` gained an optional `scoringConfig?: ScoringFormatConfig | null` prop; `app/competition/report-result.tsx` passes `competition?.scoringFormatConfig` through.
- A `setValidity` array is computed per set as the user types; a `hasInvalidSet` gate blocks submission, with a red-border (`scoreBoxError`) and inline `score_invalid_set` message on the offending row(s).

## Consequences

- This is **duplicated validation logic**, not shared code — a deliberate, accepted tradeoff: the frontend and backend rule sets must be kept in sync manually. If the backend's scoring rules ever change (e.g. a new sport preset, a changed golden-point rule), `score-validation.ts` (backend) and `score-entry.tsx`'s new client-side functions must be updated together, or the two will silently drift and the frontend will block/allow scores the backend disagrees with.
- The backend remains the authoritative, final check — this frontend validation is UX-only (fail fast, clear inline feedback), not a replacement for server-side validation.
- Sport-specific values (best-of-3, golden point, points-to-11, etc.) still flow entirely from `SportConfig` data via the passed `scoringConfig` — no `sport === 'x'` literal was introduced on the frontend, preserving the "sport is configuration, never code" hard convention.
