# ADR-0009: other users appear in API responses with public identity fields only

**Date:** 2026-11-30 · **Status:** Accepted

## Context

`GET /follows/followers`, `GET /follows/following` and `GET /communities/:id/members` nested the whole `User`
row (`include: { user: true }`). Followers and members need no sign-in, so anyone could read contact handles
(WhatsApp, Telegram, Instagram), age, bio, city, settings, account status, scheduled deletion date and the
`isPlatformAdmin` staff flag, including for private profiles. Passwords and sign-in identifiers are stored in
`AuthMethod` and were not part of these rows.

## Decision

- A `User` relation returned to a client always uses an explicit select. For another person shown in a list
  that is `PUBLIC_USER_SELECT` (`api/src/common/public-user.ts`): id, name, username, initials, tone, avatarUrl.
- The followed community in `GET /follows/following` is limited to id and name.
- Tests spell the field list out, so widening the shared select fails them.

## Not decided here

This decision does not change who may call these endpoints. Access to private communities' member lists was
decided afterwards in ADR-0010.
