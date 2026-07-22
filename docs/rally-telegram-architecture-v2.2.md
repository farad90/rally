# Rally — Telegram Integration Architecture (v2.2 addendum)

Extends *UX/UI System v2.0* and *Coach & Student Architecture v2.1*. Reconciles the Telegram brief with the Competition Engine and the auth model already built (Stage 6), and folds Telegram into the **Activity Engine** the v2 docs already implied — so nothing here duplicates business logic, exactly as the brief demands.

---

## 0. Reconciliation — two corrections before anything else

| Brief said | Correction | Why |
|---|---|---|
| "Each **Ladder** owns one Super Group" | Each **Community** (the general entity behind "Club" — see new §2) owns one Super Group, shared by every competition/event it runs | v2 replaced ladder-first with the Competition Engine, and a real club runs many competitions/events at once — they shouldn't fragment into one Telegram group each |
| "Telegram ID becomes **the** primary identity, no passwords, no usernames" | Telegram is a **third first-class auth method** alongside phone and email (Stage 6), used to **link** an existing account or **create** one | Rally ships in Iran/Turkey/Italy/Poland-adjacent markets; assuming universal Telegram adoption breaks the moment a player in Warsaw or Ankara has no Telegram account. "Almost every user is on Telegram" ≠ "every user" |

Both corrections keep the brief's actual goal intact — frictionless Telegram-native workflows — while keeping the product honest for users who aren't Telegram-native. Everything below is written against the corrected model.

---

## 1. Three clients, one backend, one Activity Engine

```
Mobile App  ·  Telegram Bot  ·  Admin Web Panel
        \            |            /
         \           |           /
          ─────  Rally API  ─────          (single backend, all three clients call it)
                     |
              Activity Engine
                     |
   creates a canonical Activity record (permanent Event ID)
                     |
        ┌────────────┼────────────────┐
        ▼            ▼                ▼
  Mobile feed   Notification      Telegram fan-out
     card       pipeline          (if competition has
  (v1/v2 card    (i18n doc §8 —    telegramIntegration
   anatomy)      per-recipient     enabled): group post
                 locale, now       (card + caption) +
                 +Telegram DM      bot DMs to linked
                 as a channel)     members
```

*("Telegram Bot" here covers both the native chat surface and the Mini App it opens — see §3 for the actual split between the two.)*

**The Activity is the single source of truth** — not three separate posting paths. A `MatchResult`, `ChallengeIssued`, `ChallengeAccepted`, `RankingChanged`, `EventReminder`, `TournamentRegistration`, `Poll`, `Announcement`, `PlayerPromotion`, `Achievement` are all `Activity` records:

```
Activity {
  id                permanent, e.g. EVT-9A73
  type              matchResult | challengeIssued | challengeAccepted |
                     rankingChanged | tournamentRegistration |
                     eventReminder | announcement | poll |
                     playerPromotion | achievement | membershipJoined |
                     charterPublished  // see rally-social-graph-and-
                                       // ladder-rules-v2.3.md §3
  competitionRef?    which competition this belongs to, if any
  communityRef?      which community this belongs to (drives group routing —
                     set directly for community-wide posts like a club
                     announcement, or inherited from competitionRef's
                     parent community for competition-scoped posts)
  payload            typed per `type`, sourced from the Competition Engine
                     (Fixture, Result, StandingPolicy output — v2 §2.1)
  visibility         derived from the actors' privacy settings (Stage 6 §5)
  createdAt
}
```

Mobile feed cards (already built, Stages 2–3), the notification pipeline (i18n doc §8), and the Telegram fan-out are three **renderers of the same Activity** — matching the brief's "never duplicate business logic" instruction, and matching the same architectural pattern the Competition Engine already uses (one data shape, multiple renderers, v2 §2.4).

---

## 2. Community & Membership — the entity this was missing, and how it owns the Telegram group

### 2.1 Community — a general, joinable entity

The architecture so far had Clubs (v1/v2: club pages, club_manager role, club chat, members) but never formally defined **membership as a stateful, requestable relationship** — the same gap the Coach doc's `Relationship` entity filled for coach↔student. Fixing that:

```
Community { id, name, sport(s), visibility: public|private,
            joinPolicy: open | request-approval | invite-only,
            telegramIntegration?: { groupId, groupLanguage } }

Membership { community, user, status: requested → active → left|removed,
             role: member | manager }
```

**"Community" is the general architectural term; "Club" stays the label everyone sees**, since that's the dominant real-world instance — no rename of existing screens, no new role (`club_manager` already *is* the community-manager role). This is the same generalize-the-model / keep-the-familiar-label move used for `Relationship` in the Coach doc.

**No new tab, no new discovery surface.** Communities are what Explore's existing "Clubs" search section (v2 §5) already points at — a community page gets a **Join** button (open policy → instant Membership `active`; request-approval → `requested`, manager approves/declines from the community's admin view; invite-only → requires an invite link/code). Unlike the Coach relationship, community membership doesn't need a visibility toggle — being a listed member of a club isn't the sensitive case that coach↔student was; it's shown plainly on both the member's profile and the community page.

**What Membership actually grants — confirmed:** an `active` Membership is what makes a community's competitions, events, and announcements appear for you at all (in Home's feed scope, Competitions' "Open near you," and as a member of its Telegram group per §2.3) — this is the "join their community to see their news and take part in their events/competitions" flow exactly as described. A specific competition's own `registration` config (v2 §2.3 — open/invite/approval, capacity, waitlist) still governs entry into *that* competition on top of community membership — e.g. a community member sees and can register for the club's ladder, but a 16-cap tournament inside that same community can still fill up or require separate approval. Membership is the gate to the community; registration is the gate to each specific competition within it.

### 2.2 One Telegram group per Community, not per Competition

Corrected per §0: `telegramIntegration` lives on **Community**, not on each `CompetitionConfig`. Every competition and event a community runs shares its one group — a club running a ladder and a tournament in parallel doesn't fragment into two groups. `CompetitionConfig` keeps an optional `communityRef`; a competition with no parent community (a one-off organizer's ad hoc tournament) can still carry its own standalone `telegramIntegration` as a fallback, so nothing is lost for organizers who aren't running an established club. Everything else from the original §2 (broadcast-only, no personal actions in-group, `groupLanguage` asked explicitly at connection time) is unchanged — it just now describes the Community's group instead of a per-competition one.

### 2.3 The Telegram membership bridge — what was asked

**The core ask: if a community's existing Telegram group is connected, everyone already in that group should be able to become a Rally community member with near-zero friction** — not a separate request-and-wait flow for people the organizer has already, in effect, vetted by having them in the group.

Mechanism, using what Telegram's Bot API actually allows:

```
1. Community manager connects an existing supergroup (bot added as admin).
2. Rally bot posts + pins in the group: "🎾 Join {Community} on Rally →"
   — a deep link (t.me/RallyBot?start=join_<communityId>).
3. Any group member taps it → opens a DM with the bot.
4. Bot calls Telegram's getChatMember(groupId, thatUser) to verify they
   are CURRENTLY a member of the linked group.
5. Verified → Membership goes `active` immediately — bypassing the
   community's normal joinPolicy entirely, even request-approval or
   invite-only, because organizer-controlled group membership already
   IS the vetting (same "co-membership is consent" reasoning as §7).
   If they don't have a Rally account yet, this doubles as Telegram-first
   signup (§4) chained straight into instant membership.
```

**This bridge is one-directional, and that asymmetry is worth stating plainly rather than glossing over:** Telegram's platform rules don't let a bot silently add arbitrary users to a group. So the reverse case — a Rally community member who isn't yet in the Telegram group — gets an ordinary **"Join our Telegram group"** invite-link button instead (Telegram's normal join flow, one tap, just not silent/automatic). Community membership and group membership converge quickly in practice, but Rally can only *automate* the group→Rally direction, not the reverse.

The generic request-to-join flow (§2.1) remains the primary mechanism for anyone discovering a community through Explore without ever having touched its Telegram group — the bridge is an additional frictionless path for groups with an established Telegram presence already, not a replacement for it.

**One default I'm setting rather than asking about:** verified Telegram co-membership overrides `invite-only` too, not just `open`/`request-approval` — on the reasoning above that the organizer already controls who's in the room. If you'd rather invite-only communities stay invite-only even for existing Telegram members, say so and I'll add that as an explicit exception.

---

## 3. Telegram Bot — the Mini App is the full client; native chat is slimmed and notification-driven

**Revised from the earlier draft.** The original design (§3.1 below, v1) aimed for "full feature parity" by rebuilding every app screen as native bot button/step flows. That over-engineers the actual goal. **Confirmed, locked: the primary access point for a Telegram-first user is Rally's real app, opened inside Telegram as a Mini App (Telegram Web App) — not a parallel bot-native UI.** Native bot chat shrinks to exactly two jobs.

### 3.1 The Mini App — primary access, always available

Telegram's Web App mechanism lets a bot open a real website inside Telegram's own webview, with the user automatically authenticated via Telegram's signed `initData` payload — verified against the same Telegram-linked identity already designed in §4. **This is Rally's actual responsive app, not a rebuilt bot UI** — same screens, same code, same session, just running inside Telegram's shell.

- A persistent **"🎾 Open Rally"** menu button (Telegram's dedicated Web-App button slot beside the message input — always visible, not a buried command) opens the Mini App at any time.
- Because it's the literal app, there's no feature gap to maintain here and no bot-specific "app-only boundary" to police — an organizer can create a competition, configure LadderRules (v2.3/v2.4), browse Explore, message anyone, exactly as on their phone. Those workflows were always going to be app screens; the Mini App is simply one more place those same screens run.
- Notifications still arrive as native bot chat messages (§3.2) — the Mini App is pull/on-demand, not a push surface. Tapping "open in app" from a notification deep-links the Mini App straight to the relevant screen (e.g. the schedule picker) rather than rebuilding that picker natively in chat.

### 3.2 Native bot chat — two jobs only

1. **Push notifications as structured messages** — challenge received, schedule proposal, score report, training request, RSVP, poll, community announcements (§13.5). Unchanged from the original design — these arrive proactively; the user doesn't navigate to find them.
2. **Two native lookup actions** for a fast answer without opening the Mini App: **My competitions** and **Needs attention** (§13.3/13.4). Nothing else lives natively — no Explore, no Partner Finder, no Settings, no Messages browsing, no activity digest. Anyone who wants those taps "🎾 Open Rally."

**⚖ Natural-language parsing stays deferred, same reasoning as before** ("I beat Ali 6-4 6-3 today" → auto-detect) — even more so now that there's less native surface to justify the investment. Structured flows only in v1.

---

## 4. Telegram Login / account linking

**Confirmed, locked:** a user can sign up with **any one** of email, mobile, or Telegram — fully symmetric, no method is primary. All three are equal doors into the same account, and any of the other two can be linked later from Settings → Account, in any order:

```
Sign up with email    ─┐
Sign up with mobile   ─┼──► one account ──► link the others anytime, any order
Sign up with Telegram ─┘       (Me → Settings → Account → Link email /
                                 Link mobile / Link Telegram)
```

Onboarding (Stage 6 flow: sports, level, city) runs identically regardless of entry method — for Telegram-first signups, `/start` immediately opens the Mini App straight into onboarding (§3.1), so it's the same screens either way, not a rebuilt bot conversation version of them. One account can hold email **and/or** mobile **and/or** Telegram as linked identities — the same "one account, multiple somethings" pattern already used for roles (v2 §1) and sports ratings (v2 §7), applied to auth methods. No user is ever forced to add a method they don't use, and none is required to add more than one.

### 4.1 Default profile photo — pulled from Telegram

**Confirmed:** when an account signs up or links via Telegram, its profile photo defaults to that Telegram account's current profile photo (fetched via the Bot API at signup/link time and stored as Rally's own avatar asset — not hot-linked, since a Telegram photo can change or be removed later and Rally's copy shouldn't). This is a one-time default, not a permanent binding: the user can replace it with any other photo afterward from Me → edit profile, exactly like any other avatar edit, and Rally never re-syncs it automatically after that first pull. Accounts created via email/mobile with no Telegram linked keep the existing initials-avatar fallback (already built, Stages 1–3) until the person uploads their own photo.

---

## 5. Card + caption — dual output, always both

Every group post ships as **image + structured caption**, never one alone, exactly as specified. Caption structure is fixed and machine-generated from the Activity record (§1) — never hand-typed:

```
{emoji} {EVENT TITLE}
{Competition name}
{Summary}
{Date}
{Location — optional}
{Event ID}
{Hashtags}
```

**⚖ Proposal — two hashtag tiers**, because this is a five-language product and Telegram hashtag search needs to work the same way regardless of the group's `groupLanguage`:

- **System tags** (stable, ASCII, identical across every locale): `#EVT9A73`, `#Rally` — guarantee the Event ID is always findable no matter what language surrounds it.
- **Content tags** (localized, rendered in `groupLanguage`): sport, competition name, player names — e.g. a Persian-language ladder group posts `#تنیس #لیگ_تهران`, a German club posts `#Tennis #TurnierFrühling`. Telegram's hashtag search handles non-Latin scripts natively, so this is safe.

Card image generation and caption rendering are two outputs of one template per Activity `type` (localized per `groupLanguage`) — **confirmed: the card image is a rasterized version of the exact same card component already built for the app/web feed** (v1 card anatomy, §6), not a separate parallel design system. Concretely: the same React card component renders off-screen (headless browser — Puppeteer/Playwright, or an equivalent React-to-image service) with the Activity's data and the chosen `groupLanguage`, then gets captured as a PNG. One component, two outputs (on-screen in the app, rasterized for Telegram) — this is the same "one Activity, multiple renderers" principle as §1, applied one level deeper. It also guarantees the brief's own goal automatically: "the app and Telegram should always stay visually synchronized," because they're not two designs kept in sync by hand — they're one design in two modes.

---

## 6. Event ID

Every Activity gets a permanent ID (`EVT-XXXX`) at creation, stored on the Activity record itself (§1) — not a Telegram-specific concept bolted on after. It's already the same identifier the mobile feed card, the notification, and the admin panel reference; Telegram is simply one more surface that displays it. Searching an Event ID inside Telegram finds the original post because the caption always includes it verbatim (§5) — no separate index needed.

---

## 7. Privacy — community-scoped, not a per-post toggle

**Confirmed, locked, and simpler than originally drafted:** joining a community (§2.1) — and by extension any competition it runs — is itself consent to be visible **within that community**: results, challenges, standings, and community-wide announcements are not confidential among a community's own members, by design. So there is no per-actor "should this post?" check to run: if an Activity carries a `communityRef` (§1 — set directly for community-wide posts, or inherited from its `competitionRef`'s parent community) and that community has `telegramIntegration` enabled, it posts, full stop. Stage 6's general profile-privacy settings (connections-only, etc.) govern a player's **public profile and cross-community discoverability** (Explore, the global Home feed scope) — a different axis — not what their own communities already see about their own matches within those communities.

**Personal / friendly matches played outside any community are simply never eligible for group posting** — not a privacy exception, just a routing fact: an Activity with no `communityRef` (directly or inherited) has no group to route to, because groups belong to communities, not to players. This removes the depersonalize-or-suppress question entirely.

**Coach↔student Activities still never reach any group** — training requests and relationship changes (Coach doc v2.1 §4) never carry a `communityRef` in the first place, so this falls out of the same routing rule rather than needing a special-case filter.

Card-sharing from the mobile app (§8) posts the same way: it's just a manual trigger for an Activity that already has a routable `communityRef` and an enabled group — no separate check needed, and no backdoor risk, because there was never a privacy gate to route around.

---

## 8. Card sharing from the app

"Share to Telegram" on any feed card (v1 card anatomy, §6) posts the **same Activity** (§1) — same image template, same caption, same Event ID — into the relevant community's group (via the card's competition → its parent community, or a standalone competition's own group per §2.2), if one exists and is enabled. If no Telegram integration is enabled anywhere in the chain, the button reads "Share" and falls back to the existing v1 share sheet (Instagram export + internal Rally chat) — it never silently fails.

---

## 9. Admin Web Panel — v1 scope only

Not specified in detail by the brief; scoping it thin on purpose, mirroring every other MVP boundary in this project. **v1 Admin Panel:** Activity log/search by Event ID, per-community Telegram integration toggle + group linking + membership bridge status, moderation (delete an errant post, re-post/edit caption), organizer verification queue (certifications, coach docs — Coach doc v2.1 §1). **Not v1:** analytics dashboards, bulk messaging tools, revenue/monetization views (v2 §9 hooks stay dormant here too) — these are real future modules, not this stage's job.

---

## 10. MVP scope (hard boundary, mirrors Coach doc §7 discipline)

**Ship:** Community + Membership entity with join policies (open/request-approval/invite-only) and a plain member list · Activity Engine (canonical record + Event ID) · mobile feed rendering (already built) · notification pipeline gains Telegram DM as a delivery channel · one Telegram group per Community (competitions/events under it share it) with card+caption auto-posting · the Telegram-verified membership bridge (§2.3) · structured bot flows for all listed personal actions · Telegram as a third auth/link method · Share-to-Telegram button · Admin Panel v1 scope (§9).

**Do not ship:** natural-language bot parsing (§3) · admin analytics/bulk tools · payments through any channel · per-competition custom card designs (one template set only).

---

## 11. Roadmap placement

This is backend-and-integration-heavy; it does not block the remaining frontend stages already in flight. Placement:

- **Stage 5 follow-up (small, frontend — Explore already built):** Explore's existing "Clubs" results (v2 §5) gain a **Join** action reflecting §2.1's join policies (instant, requested, or invite-code), and the club/community page gains a plain member list. Not a new stage — a focused patch to `src/components/explore.tsx` and a new community-page route.
- **Stage 6 (Auth/Onboarding/Settings, in progress):** add "Continue with Telegram" to the auth landing screen as a mock (no real bot yet) + a "Link Telegram" row in Settings → Account, both clearly `// MOCK` per the existing convention.
- **Stage 7 (NestJS backend):** Activity Engine, plus `communities` and `memberships` tables, are now first-class parts of the schema (alongside `competitions, stages, entries, fixtures, results, standings, progression_rules, conversations, messages` from v2 §12) — build these before, not after, the Telegram bot, since the mobile app's notification pipeline and Explore's join flow both read from them.
- **Stage 8 (Telegram Bot + card generation service):** new stage — bot framework: **grammY** (locked), structured conversation flows (§3), the membership bridge (§2.3 — `getChatMember` verification), card image generation service (headless rasterization of the same React card component, §5 — Puppeteer/Playwright), group posting.
- **Stage 9 (Admin Web Panel v1):** thin internal tool per §9, likely a small separate Next.js/React app hitting the same Rally API.

---

## 12. CLAUDE.md delta — append verbatim

```markdown
## Telegram Integration (v2.2 — docs/rally-telegram-architecture-v2.2.md)
- Signup/login is fully symmetric across email, mobile, and Telegram —
  any one to start, link the other two anytime from Settings → Account,
  any order. No method is primary. Do not assume every user has Telegram.
- Community + Membership is a GENERIC entity (Community generalizes "Club" —
  no rename of existing screens/role; club_manager IS community manager):
  Membership { community, user, status: requested→active→left/removed,
  role: member|manager }. joinPolicy: open|request-approval|invite-only.
  No new tab — lives on Explore's existing "Clubs" section + a Join
  button + member list on the community page. Active Membership is what
  makes a community's competitions/events/news appear for you at all;
  each competition's OWN registration config (open/invite/approval,
  capacity, waitlist) still gates entry into that specific competition
  on top — membership gates the community, registration gates each
  competition inside it.
- Default avatar: an account created or linked via Telegram gets that
  Telegram account's profile photo as its Rally avatar automatically,
  pulled once at signup/link time (stored as Rally's own asset, not
  hot-linked). User can replace it anytime after; never auto-re-synced.
  Email/mobile-only accounts keep the initials-avatar fallback until
  they upload a photo.
- Every Competition (any format, not just ladders) can belong to a
  Community via communityRef; Telegram integration lives on the
  COMMUNITY (one shared group for everything it runs), not per
  competition. A standalone competition with no parent community may
  still carry its own telegramIntegration as a fallback.
  { enabled, groupId, groupLanguage }. Off by default.
- Telegram membership bridge: bot posts a pinned deep-link in a
  connected group; tapping it verifies the tapper via Telegram's
  getChatMember that they're currently in that group; if verified,
  Membership goes active IMMEDIATELY, overriding the community's normal
  joinPolicy (co-membership in the org-controlled group is itself the
  vetting). One-directional only — Rally cannot silently add someone TO
  the Telegram group; that direction is an ordinary invite-link tap.
- ONE Activity Engine is the source of truth for: mobile feed cards,
  the notification pipeline (i18n doc §8), and Telegram fan-out. Never
  implement posting logic three times — one Activity record, three
  renderers. Activity carries communityRef (direct, or inherited from
  its competitionRef's parent community) which drives ALL group routing.
- Group posts = image + caption, ALWAYS both, rendered in the
  competition's groupLanguage — asked EXPLICITLY from whoever connects
  the group at setup time (not inferred from entrants), one language per
  group, not per-recipient like personal notifications. Card image =
  the SAME React card component used in the app, rasterized headlessly
  (Puppeteer/Playwright) — never a separate template system. Hashtags:
  ASCII system tags (#EVT9A73, #Rally) + localized content tags in
  groupLanguage.
- Privacy is COMMUNITY-SCOPED, not a per-post check: any Activity with a
  communityRef (direct or inherited) posts to that community's group if
  enabled — joining a community IS consent to visibility within it. No
  visibility gate to implement. Activities with no communityRef
  (personal/friendly matches outside any community) never route to any
  group — there's no group to route to. Coach↔student Activities never
  carry a communityRef, so they never reach a group, by construction.
- Bot access is MINI-APP-FIRST (§3, revised from the original "full
  parity" draft): a persistent "🎾 Open Rally" Web-App button opens
  Rally's REAL app inside Telegram (Telegram Web App / initData auth
  against the linked Telegram identity, §4) — same screens, same code,
  not a rebuilt bot UI. This is where Explore, Messages, Settings,
  Partner Finder, and ALL organizer/creation actions live — no bot-native
  reimplementation of any of them, and no "app-only boundary" to police
  since it's literally the app.
  NATIVE BOT CHAT is slimmed to exactly two jobs: (1) push notifications
  as structured messages (unchanged, §13.5), (2) two lookup commands —
  My competitions, Needs attention (§13.3/13.4) — with a per-ladder state
  machine (waiting on opponent / need to respond / need to schedule /
  need to report / free-to-challenge-list) that DIRECTLY reads the
  LadderRules fields from v2.3 (reach, leave, rematch limits, concurrent-
  challenge cap) to compute who's challengeable. Anything richer
  (schedule picker, bracket view) deep-links INTO the Mini App rather
  than being rebuilt natively.
  REMOVED from native bot: Explore/search, Partner Finder, Settings,
  Messages inbox, activity digest, the old 6-item main menu, most slash
  commands (/explore /coach /messages /settings) — do not resurrect
  these as native flows, they're one tap away via the Mini App button.
- Bot v1 = structured button/step flows only for what remains native
  (mirrors chat's structured-message pattern from Stage 4). NO natural-
  language parsing in v1 — clearly future scope, do not build or stub it.
- Stage placement: Telegram-login mock + Settings link row → Stage 6 ·
  Activity Engine schema → Stage 7 (backend) · Bot (grammY, slimmed
  native scope per above) + Mini App wiring (Telegram Web App SDK,
  initData verification) + card generation (headless rasterization of
  the same card component) → Stage 8 (new) · Admin Panel v1 → Stage 9.
```

---

## 13. Bot menu design — slimmed to what native chat is actually for

Revised alongside §3 — most of the original menu (Latest activity, Explore, Find a partner, Settings) moved into the Mini App and is no longer native bot surface.

### 13.1 The one persistent entry point

Telegram's Web-App menu button (§3.1 — not a slash command, a dedicated always-visible button beside the input) reads **"🎾 Open Rally"** and opens the Mini App. This is the answer to "I want to do something" for a Telegram-first user; everything below exists only for quick native lookups.

### 13.2 Slash commands — trimmed to match

```
/start         — link/create account, or resume (opens the Mini App for onboarding)
/competitions  — My competitions (13.3)
/needs         — Needs attention (13.4)
/help          — support
```

Explore, coach, messages, and settings commands are gone — those live in the Mini App now, not as native flows. (The per-chat localization note from the original draft still applies: commands are set from `user.locale`, not Telegram's client language.)

### 13.3 "🏆 My competitions" — the core native flow

Lists every competition the user is part of. Tapping one shows a **per-competition status line** — not new logic, just a compact native rendering of state the app already tracks.

**For a Ladder**, exactly one state applies at a time (mutually exclusive — `maxConcurrentChallengesPerPlayer`, v2.3 §2.3, caps how many challenges a player can be in at once):

| State | What's shown |
|---|---|
| You challenged someone, awaiting their response | "منتظر پاسخ {opponent} هستید" + time left (`challengeResponseWindowHours` — v2.3, confirmed 24h) + a Cancel option |
| Someone challenged you, awaiting your response | "{challenger} شما را چالش داده" + `✅ Accept` `❌ Decline` (same structured message as §13.5) |
| Challenge accepted, no time/place agreed yet | "باید زمان و مکان بازی را با {opponent} هماهنگ کنید" — deep-links into the Mini App's schedule screen (the real venue/court/calendar-conflict picker; not worth rebuilding natively) |
| Match scheduled, not yet reported | shows date/time/venue, and once the match time has passed: "باید نتیجه را ثبت کنید" |
| **Free** — no active challenge | the list of people currently challengeable: walk `challengeReachUp`/`challengeReachDown` from your rank, then filter out anyone on leave (unless `leavePlayersCountTowardReach`), anyone already at their own `maxConcurrentChallengesPerPlayer` cap, and anyone blocked by `maxRematchesPerPairPerCycle` or `allowConsecutiveRematches` — **every filter here is a direct read of the LadderRules fields from v2.3**, not new logic; this list is arguably the clearest proof that those fields are load-bearing, not decorative. Each name gets a `⚡ Challenge` button. Empty list → a plain explanation ("کسی در دسترس چالش نیست — همه در بازه‌ی شما یا در چالش هستند یا در مرخصی"), never a blank screen. |

**For other formats** (bracket, pool, league, box, team), the status line is lighter since there's no open-challenge decision: "دور یک‌چهارم نهایی · بازی با {opponent} · {date/time}", "منتظر نتایج دور اول", or "به نیمه‌نهایی صعود کردید" — sourced from the same Stage/Fixture data (v2 §2.1), no separate logic per format.

### 13.4 "🔔 Needs attention" — the same states, flattened

Exactly the action-requiring rows from §13.3's table (respond to a challenge, agree a schedule, report a result) — pulled across *every* competition the user is in and shown as one flat list, so someone in three ladders doesn't have to open each one to check. Tapping an item does the same thing tapping it inside §13.3 would.

### 13.5 Structured message keyboards — unchanged, push-delivered

| Flow | Buttons |
|---|---|
| Challenge received | `✅ Accept` `❌ Decline` |
| Schedule proposal | `✅ Accept` `🕐 Propose another time` |
| Score report | `✅ Confirm` `⚠️ Dispute` |
| Training request | `✅ Accept` `❌ Decline` |
| Event RSVP | `✅ Yes` `❌ No` `🤔 Maybe` |
| Community join bridge (§2.3) | *(no buttons — the deep link itself completes the action)* |
| Poll | one button per option |

### 13.6 What's deliberately gone

No native Explore/search, no native Partner Finder, no native Settings, no native Messages inbox, no "Latest activity" digest, no six-item main menu. All of it is one tap away via **🎾 Open Rally** (§13.1) — removing them from native chat isn't a capability loss, it's not duplicating a UI that already exists and is strictly richer.

---

## 14. Open questions — one default worth confirming

Everything from earlier drafts is resolved: auth symmetry (§4), community-scoped privacy (§7), group language (§2.2 — asked from the creator/connector at setup), card generation approach (§5 — rasterize the same component, don't build a parallel system), bot framework (**grammY**, §3.1/§12), and the app-only boundary for competition/event creation and all community-manager actions (§3.1 — locked).

One new default I set rather than asked about (§2.3): the Telegram membership bridge auto-approves into a community **regardless of `joinPolicy`**, including `invite-only`, on the reasoning that organizer-controlled group membership already is the vetting. If you'd rather `invite-only` communities stay invite-only even for people already in the linked Telegram group, say so and I'll carve out that exception — everything else can proceed without further product decisions blocking it.
