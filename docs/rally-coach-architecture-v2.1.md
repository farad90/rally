# Rally — Coach & Student Architecture (v2.1 addendum)

Extends *UX/UI System v2.0*. Design goal: ship a thin, honest Coach MVP whose seams are exactly where the future coaching platform will bolt on — so v2 features (dashboard, lessons, payments, academies, AI coaching) attach without re-architecture. Nothing here adds a tab, a screen type, or a new navigation pattern; the coach system rides entirely on rails v2 already built: roles, profile, Explore, the relationship-capable graph, and structured chat messages.

---

## 1. Role model — Coach as a capability

Unchanged philosophy: **one account = one human = many roles**. `coach` joins `player | organizer | club_manager | vendor` as a capability on the account, never a user type.

**Acquisition (MVP):** Account sheet → "Become a coach" → a short activation form that *is* the coach facet (§2): sports, coaching level, experience, languages, venues. Completing it grants the role. Self-declared in v1; certifications are optional uploads stored now, displayed as "certificate on file" — third-party/federation **verification is a future state on the same field**, not a new system (badge flips from grey to court-green when verified).

**Effects of holding the role:** `COACH` role chip available when authoring posts (teal family, distinct from amber organizer chips); coach facet visible on profile; account appears in Explore's Coaches section; can receive student requests. Role switching changes authoring context and dashboard shortcuts exactly as v2 §1 defines — the future Coach Desk will hang off the Account sheet precisely where the Organizer Desk already does.

---

## 2. Profile — one person, two facets

No second profile page. The profile gains a **facet switcher** (segmented pill under the hero: `Player | Coach`), shown only when the person holds the coach role. One identity, two lenses — the player facet keeps stats/competitions/achievements from v1; the coach facet shows:

photo + name + bio + location (shared identity) · **sports coached** with per-sport coaching level · experience (years) · **languages** (critical for a five-locale product — a Persian-speaking coach in Berlin is a real search need) · clubs/venues where they coach (linked to club pages) · certifications (optional, §1) · social links (shared).

Reserved-but-hidden fields (schema now, UI later): `studentCountPublic`, `rating`, `reviewCount`, `availability`. They render nothing in v1; when reviews ship, the profile doesn't change shape.

**Deep-link behavior:** opening a profile from a Coaches search result lands on the coach facet; from anywhere else, the player facet. Same page, entry-point-aware default.

---

## 3. Discovery — through Explore, no new surface

Exactly as v2 §5 anticipated: **Coaches** is a section of universal search (Players · Clubs · Competitions · Events · Venues · **Coaches** · Partner requests), with a "see all" filter view: sport, location/distance, coaching level, languages. `availability` and `rating` filters are defined in the search contract now but disabled until their data exists.

Zero-state: a **"Coaches near you"** shelf appears in Explore *only when local supply exists* (≥3 coaches in radius) — an empty shelf in a cold-start city does more harm than no shelf. Shelf ranking is the same ranked-surface mechanism as every other shelf (and therefore inherits the future promoted-placement hook untouched).

---

## 4. The Relationship model — the real architectural addition

Rather than a bespoke coach↔student link, v2.1 introduces a **generic Relationship entity** — because "permission-based, time-bounded, visibility-controlled link between two accounts" is a pattern Rally will need again (mentorship, captain↔team member, training partners):

```
Relationship {
  id
  type            'coaching'            // extensible enum
  parties         { coach: userId, student: userId }
  status          requested → active → ended        (or: declined)
  requestedBy     userId                 // either side may initiate
  startedAt / endedAt                    // active vs previous = status + dates
  visibility      { coachSide: public|private, studentSide: public|private }
}
```

Rules that make it safe and honest:

- **Consent to exist:** created only by request + accept. Either party can end it unilaterally (status → ended; history kept privately for both).
- **Consent to display:** public display requires **both** sides public — a coach's student list shows only students who also opted in, and a player's "Coach: John Smith" line shows only if the coach agreed too. Default: **private**. One-sided "public" shows the relationship only to that person themself, clearly labeled "only you see this".
- **Current vs previous:** derived, never duplicated — `active` = current; `ended` = previous, with date ranges ("2024–2026").
- A player may have multiple current coaches (different sports — the padel coach and the tennis coach coexist); the profile line groups by sport.

Profile rendering (MVP): player facet gains an optional **"Coach"** line (avatar + name → coach profile); coach facet gains **"Students"** (avatar stack + count, expandable list) — both governed by the visibility rules above. Student *count* without names stays private until the reserved `studentCountPublic` field ships.

---

## 5. Messaging — riding the structured-message system

Zero new chat machinery. The v2 conversation model (§6) already covers everything the MVP needs:

- **Contact coach:** button on the coach facet → opens/reuses a `dm`. Plain conversation; no gate.
- **Student request:** a **structured message type** (like schedule proposals in v2 §6.3): a request card in the dm — "{player} wants to train with you · Tennis" — with Accept / Decline. Accept → Relationship `active` + a system line in the thread; Decline → `declined`, thread remains a normal dm. Either side can send the request (coaches recruit too).
- Ending a relationship posts a quiet system line in the same dm; the conversation itself never auto-deletes.

**Future-ready, zero cost now:** lesson proposals will be the *existing* schedule-card message type with a `lesson` flavor; training-plan shares will be rich embeds; payment requests will be one more structured message type. The chat rails are already the right shape — that is the point of §6.3.

---

## 6. Future modules — attachment points (build nothing now)

| Future module | Attaches at | Why zero re-architecture |
|---|---|---|
| Coach Desk (students, lesson calendar, attendance, notes, payments) | Account sheet → desk, parallel to Organizer Desk | Desk pattern + Relationship graph + calendar already exist |
| Lesson scheduling | Structured schedule messages + smart calendar conflict guard | Both shipped in Stages 4 / v1 spec |
| Payments | Same monetization hooks as entry fees (v2 §9) | One payments question solved once, everywhere |
| Academy management | An **organization entity reusing club-page architecture** (members, courts, programs, chat) with coach/student roles attached | Clubs already model org-with-members-and-courts |
| Reviews & ratings | Reserved profile fields + a review entity gated on an *ended-or-active Relationship* (only real students review — abuse resistance built into the graph) | Fields reserved in §2 |
| AI coaching (match analysis, training suggestions) | AI surface per i18n doc §10, consuming match history the engine already records | Data + locale plumbing exist |

## 7. MVP scope (hard boundary)

**Ship:** coach role + activation · coach profile facet · Explore/Search discovery · Relationship model with request/accept and per-side visibility · coach↔student dm with the student-request structured message.
**Do not ship:** lesson marketplace, payments, training analytics, attendance, academy dashboards, AI coaching, reviews — no UI, no partial stubs; only the reserved fields named in §2/§4.

## 8. Updated flows & i18n

**Become a coach:** Account sheet → Become a coach → facet form → role granted → appears in search.
**Find a coach:** Explore → search/shelf → coach facet → Contact (dm) or Request-to-train card → accept → relationship active → optional mutual visibility toggle.
**End coaching:** either profile → relationship sheet → End → moves to "previous", visibility rules persist for history.

Glossary additions (locked, native review): **Student** — fa **شاگرد** (the established coaching term, not دانش‌آموز) · ar **متدرّب** · tr **öğrenci** · de **Schüler:in**. "Request to train" — fa **«درخواست تمرین با مربی»** (confirmed by native review — locked); de *Trainingsanfrage*.

## 9. Build placement — distributed across existing stages, no new stage

- **Stage 3** (Me): profile facet switcher + coach facet on mock data; "Become a coach" stub in Account sheet.
- **Stage 4** (Messages): student-request structured message; Relationship state in the local store.
- **Stage 5** (Explore): Coaches search section + conditional shelf + filters.
- **Stage 6** (Backend): `relationships` table exactly as §4; `coach_profiles` facet table with reserved columns.

---

## 10. CLAUDE.md delta — append verbatim

```markdown
## Coach & Student (v2.1 — docs/rally-coach-architecture-v2.1.md)
- Coach is a ROLE on the one-account model, never a user type. No coach tab,
  no coach screen type: facet on profile, section in Explore search, structured
  message in chat.
- Profile = one page, facet switcher (Player | Coach) when role held. Reserved
  fields (rating, availability, studentCountPublic) exist in types but render
  NOTHING in v1.
- Relationship is a GENERIC entity: { type:'coaching', parties, status:
  requested|active|ended|declined, requestedBy, startedAt/endedAt,
  visibility per side }. Public display requires BOTH sides public; default
  private. Current vs previous is derived from status+dates, never duplicated.
- Student request = structured chat message (Accept/Decline) in a normal dm —
  reuse the schedule-card message pattern, no new chat machinery.
- Hard MVP boundary: NO lessons, payments, analytics, attendance, academies,
  reviews, AI coaching — not even stubs.
- Stage placement: facet → Stage 3 · request message + relationship store →
  Stage 4 · Explore coach search/shelf → Stage 5 · relationships +
  coach_profiles tables → Stage 6.
- i18n: student = fa شاگرد · ar متدرّب · tr öğrenci · de Schüler:in. All new
  keys ×5 locales, same commit.
```
