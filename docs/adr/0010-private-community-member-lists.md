# ADR-0010: a private community's member lists are for its members

**Date:** 2026-12-01 · **Status:** Accepted

## Context

`GET /communities/:id/members` had no access check. Anyone, signed in or not, could see who belongs to a
private community and who has asked to join. ADR-0009 narrowed the fields but left access open.

## Decision

- For a **private** community the endpoint answers only an active member (any role), for every `status`
  value. Everyone else, including someone whose join request is still pending, gets `403`.
- Public communities are unchanged.
- The check is the existing `CommunitiesService.assertCommunityViewable`.

## Consequences

- Outsiders also lose the member count of a private community. The web page hides it.
- The legacy Expo community screen reads the caller's pending request from this list, so for a private
  community it no longer shows "Requested"; tapping join again answers `409`.
- The route uses `OptionalJwtAuthGuard`, so an expired access token gets `403`, not `401`, and does not by
  itself trigger a token refresh.

## Not decided here

- A **public** community's pending, left and removed lists (`?status=`) are still readable by anyone.
- Membership of a private community can still show up through other routes, such as a user's own community
  list (`GET /users/:id/communities`, gated by their profile visibility only).
