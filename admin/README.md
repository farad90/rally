# Rally Admin (Web Panel v1)

Internal staff tool for Rally, separate from the mobile app on purpose (see
`ROADMAP-V2.md`'s C1 entry and `CLAUDE.md`'s dated Roadmap V2 sections for
the full rationale). A plain Vite + React + TypeScript SPA hitting the same
NestJS API the mobile app uses — no i18n, no design-token system (internal
tool, not the Rally product surface). Three screens, switched via plain
state (`src/store/nav.ts`) rather than a router — see that file's own
comment for why react-router-dom was deliberately left out.

- **Activity Log** (Phase A) — search by EVT id/type/community, soft-delete
  an errant post (hides it from every real user's feed) and restore it.
- **Communities** (Phase B) — link/relink/unlink a community's Telegram
  group, pause/resume fan-out without losing the link, and check whether
  the bot can actually reach a linked group ("bridge status").
- **Coach Verifications** (Phase C) — review the queue of coaches who
  claimed `certificationOnFile`, verify or reject with notes (a reason is
  required to reject). Organizer verification has no separate data model
  in the schema yet, so this queue is coach-only — a confirmed scope
  boundary, not an oversight.

## Run it

```bash
npm install
cp .env.example .env   # edit VITE_API_URL if the API isn't on localhost:3000
npm run dev
```

## Bootstrap the first admin

There is no self-service way to become an admin — `User.isPlatformAdmin` is
never exposed over any API route. From the `api/` folder, with a real
`userId` (find one via the mobile app, `psql`, or Prisma Studio):

```bash
cd ../api
npm run admin:grant -- <userId>
```

Then log in here with that account's normal Rally email + password (the
same `POST /auth/login` every mobile user goes through — no parallel auth
system).
