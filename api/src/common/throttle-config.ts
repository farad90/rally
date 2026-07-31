/**
 * A2 (Roadmap V2) — shared rate-limit config, split out so both the
 * global default (app.module.ts) and the stricter auth-route overrides
 * (auth.controller.ts) can be test-aware from one place.
 *
 * Real limits would break the e2e suite outright: every e2e test runs
 * through the actual HTTP guard stack (not a mocked one), and
 * `auth.e2e-spec.ts` alone makes ~18 calls to the four endpoints this
 * throttles at 5/15min. Jest sets `NODE_ENV=test` by default (confirmed —
 * no script in this repo overrides it), so that's the real, reliable
 * signal to relax limits under, rather than skipping throttling in a way
 * that could accidentally also skip it in production.
 */
const isTest = process.env.NODE_ENV === 'test';

/** The global default applied to every route via APP_GUARD. */
export const GLOBAL_THROTTLE = isTest
  ? { ttl: 60_000, limit: 100_000 }
  : { ttl: 60_000, limit: 100 };

/** Stricter override for OTP request / signup / login / reset-password. */
export const AUTH_THROTTLE = {
  default: isTest
    ? { limit: 100_000, ttl: 60_000 }
    : { limit: 5, ttl: 900_000 },
};
