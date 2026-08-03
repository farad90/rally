import * as Sentry from '@sentry/nestjs';

/**
 * Roadmap V2 A11/1.6 — crash reporting (Sentry, per the founder's Phase 0
 * vendor decision). MUST be imported first in main.ts, before anything
 * else, per @sentry/nestjs's own required setup order (it needs to patch
 * Node's http/other modules before the rest of the app requires them).
 *
 * A missing SENTRY_DSN is a deliberate no-op, not a startup failure — this
 * mirrors every other optional-vendor-credential pattern in this codebase
 * (KavenegarSmsProvider, SmtpEmailProvider): local dev/CI/staging without
 * a real Sentry project keep working completely unchanged.
 *
 * PII scrubbing (Phase 0 decision 0.4's agreed policy): comment/chat
 * message bodies and raw phone/email identifiers must never reach Sentry.
 * `sendDefaultPii: false` (the default) already excludes request bodies/
 * cookies/headers from being attached automatically; `beforeSend` below is
 * the second, explicit layer — it redacts any of this app's own
 * known-sensitive field names if an error's extra context ever includes
 * them, rather than relying on Sentry's defaults alone.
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
  'codeHash',
  'code',
]);

function redactSensitiveKeys(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value))
    return value.map((v) => redactSensitiveKeys(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    out[key] = SENSITIVE_KEYS.has(key)
      ? '[Redacted]'
      : redactSensitiveKeys(val, depth + 1);
  }
  return out;
}

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV ?? 'development',
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.2 : 1.0,
    sendDefaultPii: false,
    beforeSend(event) {
      if (event.extra)
        event.extra = redactSensitiveKeys(event.extra) as typeof event.extra;
      if (event.contexts) {
        event.contexts = redactSensitiveKeys(
          event.contexts,
        ) as typeof event.contexts;
      }
      return event;
    },
  });
}

export { redactSensitiveKeys };
