# ADR 0001 — Documentation-as-part-of-the-feature process

**Status:** Accepted
**Date:** 2026-08-04

## Context

Rally's engineering conventions (`CLAUDE.md`) already tracked build state stage-by-stage in exhaustive detail. However, three other knowledge artifacts existed with no enforced update discipline:

- `PRODUCT BIBLE.docx` — a 27-chapter Word document describing the product vision, systems, and business rules (Vision & Constitution, Users & Identity, Event System, Feed Engine, Match System, Challenge System, Ladder System, Tournament System, Player Profile, Reputation System, Club System, Social System, Notification System, Discovery System, Growth System, Gamification, Rivalry System, Achievement System, Search System, Sharing System, Admin & Organizer Tools, Business Rules, Monetization, API & Integration, Analytics, and a closing Rally Constitution chapter — confirmed by direct extraction of `word/document.xml`'s heading-styled paragraphs).
- No Architecture Decision Record trail existed anywhere in the repo — significant technical/product decisions (e.g. why OTP verification is decoupled from signup completion, why Telegram auth opens the native app instead of an in-app flow) were only ever recorded as prose inside `CLAUDE.md`'s dated stage write-ups, not as discrete, individually-referenceable records.
- No single "current state of the app" document existed — `CLAUDE.md` is a chronological build log (accurate, but requires reading the whole file to reconstruct current state), not a snapshot.

The product owner explicitly requested, as a standing rule for all future sessions: never let documentation fall behind the implementation; update the Product Bible, an ADR, and a current-state doc as part of completing any feature or behavior change — not as a deferred follow-up.

## Decision

Adopt a three-artifact documentation discipline, applied at the same time a feature or behavior change is completed:

1. **Product Bible** (`PRODUCT BIBLE.docx`) — update the relevant chapter(s) when product behavior changes. This is the aspirational/vision-level product document; `CLAUDE.md` remains the engineering build log. They are complementary, not duplicates.
2. **ADRs** (`docs/adr/NNNN-title.md`) — one file per significant decision, plain Markdown, sequential numbering starting at 0001. Captures *why*, not just *what* — the alternatives considered and the reason the chosen path won.
3. **`docs/CLAUDE_CONTEXT.md`** — a living snapshot of current application state, kept in sync with every change, distinct from `CLAUDE.md`'s stage-by-stage history.

## Consequences

- Every future session's feature work carries a documentation step as part of definition-of-done, not as separate cleanup work.
- The Product Bible, being a real `.docx`, requires the docx-editing skill's unzip → edit `word/document.xml` → validate → rezip procedure — a heavier edit than a Markdown file, so edits should be targeted to the specific relevant chapter rather than broad rewrites.
- `docs/CLAUDE_CONTEXT.md` and `CLAUDE.md` can drift if only one is updated — both must be touched when application state changes materially.
