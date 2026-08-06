# ADR 0005 — Client-side crop UI before avatar/cover upload

**Status:** Accepted
**Date:** 2026-08-04

## Context

Avatar/cover photo upload (built in Phase 1, see `CLAUDE.md`) had two reported problems: (1) the uploaded photo didn't visibly display after selection, and (2) there was no way for the user to choose which region of a photo becomes the profile/cover image — the product owner asked for an Instagram/Facebook-style crop experience.

## Decision

- New shared component `src/components/ImageCropModal.tsx`: drag-to-reposition (PanResponder + `Animated.ValueXY`), a custom zoom slider (delta-tracking PanResponder, no external slider dependency), and a real crop+resize performed via `expo-image-manipulator`'s `manipulateAsync` on confirm — the actual pixel crop happens client-side before upload, not just a visual preview.
- Both `app/settings/account.tsx` and `app/(onboarding)/photo.tsx` were rewired: picking an image no longer uploads immediately — it sets `cropTarget`/`cropSourceUri` state, opens `ImageCropModal`, and only the confirmed, cropped output is uploaded via the existing `uploadAvatar`/`uploadCoverPhoto` actions.
- The "doesn't display after selection" half of the complaint was traced separately to Liara's ephemeral container disk — uploaded files don't persist across redeploys/restarts unless `OBJECT_STORAGE_*` env vars are configured for a real persistent object store. This is a deployment/infra action item for the product owner, not a code defect — flagged, not silently worked around.

## Consequences

- No new backend endpoint was needed — `POST /me/avatar` / `POST /me/cover-photo` (Phase 1) already accept a final image file; this ADR only changes what the client sends them (a cropped, resized image instead of the raw picker output).
- `expo-image-manipulator` is a new native-adjacent dependency, installed via `npx expo install` per this repo's hard rule for any native-code dependency.
- Until `OBJECT_STORAGE_*` is configured on the production Liara service, uploaded photos will continue to not persist reliably in production regardless of how correct the crop UI is — this is a known, communicated limitation, not resolved by this ADR's own scope.
