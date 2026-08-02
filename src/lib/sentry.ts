import * as Sentry from '@sentry/react-native';

/**
 * Roadmap V2 A11/1.6 — crash reporting (Sentry, per the founder's Phase 0
 * vendor decision). `EXPO_PUBLIC_SENTRY_DSN` follows this app's existing
 * `EXPO_PUBLIC_API_URL` convention (src/api/client.ts) — Expo inlines
 * `EXPO_PUBLIC_*` vars into the client bundle at build time. Unset is a
 * genuine no-op, same convention as every other optional vendor
 * credential across this codebase (api/'s TwilioSmsProvider,
 * SendGridEmailProvider, instrument.ts) — local dev/CI never need a real
 * Sentry project.
 *
 * PII scrubbing (Phase 0 decision 0.4's agreed policy): comment/chat
 * message bodies and raw phone/email identifiers must never reach
 * Sentry. `sendDefaultPii: false` (the default) already excludes
 * request/response bodies; `beforeSend` is the explicit second layer.
 */
const SENSITIVE_KEYS = new Set([
  'content',
  'text',
  'body',
  'bio',
  'identifier',
  'phone',
  'phoneNumber',
  'email',
  'password',
]);

function redactSensitiveKeys(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => redactSensitiveKeys(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    out[key] = SENSITIVE_KEYS.has(key)
      ? '[Redacted]'
      : redactSensitiveKeys(val, depth + 1);
  }
  return out;
}

export function initSentry(): void {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (!dsn) return;

  Sentry.init({
    dsn,
    environment: __DEV__ ? 'development' : 'production',
    tracesSampleRate: __DEV__ ? 1.0 : 0.2,
    sendDefaultPii: false,
    beforeSend(event) {
      if (event.extra) event.extra = redactSensitiveKeys(event.extra) as typeof event.extra;
      if (event.contexts) {
        event.contexts = redactSensitiveKeys(event.contexts) as typeof event.contexts;
      }
      return event;
    },
  });
}

export { redactSensitiveKeys };
export { Sentry };
