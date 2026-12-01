# Rally — Competitions with non-members

Goal: an organizer can run a competition among any set of players, including
people without an account; those people can later claim their history by
mobile number; draws and results can be exported as PDF and image.

## Phases

| Phase | Scope | Status |
| ----- | ----- | ------ |
| 1 | Backend: guest players, phone normalization, link-only competitions, organizer result entry and correction | Done |
| 2 | `web/`: create and view single elimination, round robin/league, group + knockout; organizer result entry | Not started |
| 3 | PDF and image export of draws, tables, results (browser-rendered; never includes numbers) | Not started |
| 4 | Mobile verification in `web/`, then claim and merge | Not started — needs SMS delivery (Kavenegar) |
| Later | Other bracket variants, team, box, custom, a real Swiss pairing | Not started |

## Phase 1 contract

- `POST /competitions` — each entry may carry `guests: [{ guestPlayerId } | { name, phone? }]`
  next to `memberUserIds` (which may be empty). `listed?: boolean` defaults to
  `true` inside a community and `false` for a standalone competition.
  Guests are rejected for ladders (a ladder is player-driven).
- Entries expose `guestPlayerIds`; `Entry.name` is the display name.
- `GET|POST /guest-players`, `PATCH|DELETE /guest-players/:id` — owner only.
  Phones are stored as E.164 and never appear in competition responses.
- `POST /fixtures/:id/result/override` (`{ sets: [{a,b}] }`, organizer only)
  enters a result, or corrects one that already took effect.
- `POST /fixtures/:id/schedule` is unchanged.

### What a correction refuses

- anything after the next stage was drawn (group → knockout, box cycle, a
  compass direction that has already spawned the next one)
- a different winner when the next bracket match was already played
- a different winner in double elimination, compass, consolation, feed-in
  (score-only fixes are fine)
- a different winner in a standard ladder, or in a rubber of a decided tie
- walkovers, and a team tie itself (correct its matches)

## Rules for phase 4 (claim and merge)

- Offer a claim only for a **verified** mobile (`AuthMethod{type:'mobile'}`);
  an unverified number must never unlock someone's history.
- The person accepts or declines per competition.
- Never tell an organizer whether a number has an account.
- Skip a competition where the person already has their own entry.
- Merge in one transaction (`guestPlayerIds` → `memberUserIds`), keep an audit
  record, delete nothing.

## Known gaps

- No way to add or replace an entry after a competition is created (ladder and
  self-service join aside).
- `protectedSeeding` (the bracket default) currently draws at random.
- `swiss` currently generates a full round robin.
- Group + knockout needs `numberOfGroups`; without it there is one group.
- Registered users can be put into a competition without their consent, and
  organizer-entered results reach their match history, feed and notifications.
- The organizer cannot award a walkover for a no-show; a result needs a score.
- Link-only hides a competition from discovery only: a registered
  participant's profile still links to it, guest names included.
- Mobile numbers already stored on accounts are not rewritten; lookups fall
  back to the exact original text.
