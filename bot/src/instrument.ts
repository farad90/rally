// Roadmap V2 A11/1.6 — crash reporting (Sentry, per the founder's Phase 0
// vendor decision). Imported first in index.ts, before any other module,
// matching the same "instrument before anything else runs" convention the
// api/ backend uses (see api/src/instrument.ts) — `dotenv/config` is
// loaded here directly (not via config.ts) so SENTRY_DSN is readable
// regardless of module import order. A missing SENTRY_DSN is a
// deliberate no-op (mirrors every other optional-vendor-credential
// pattern in this codebase), not a startup failure.
import 'dotenv/config';
import * as Sentry from '@sentry/node';

const SENSITIVE_KEYS = new Set([
  'content',
  'text',
  'body',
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

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV ?? 'development',
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.2 : 1.0,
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
