import { CalendarSystem, PrismaClient } from '@prisma/client';

// Ports src/store/auth.ts's initialsFor/toneFor verbatim so a User row's
// `initials`/`tone` columns are byte-for-byte what the frontend would have
// computed locally — SessionUser stays a field-for-field contract.
const TONES = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'];

export function toneFor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++)
    h = (h + seed.charCodeAt(i)) % TONES.length;
  return TONES[h];
}

export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

/**
 * Phase 1 — Settings & Feature Additions: calendarSystem is a derived value,
 * never a direct user setting (UpdateMeDto has no calendarSystem field —
 * see users.service.ts's updateMe). Locale is the single source of truth;
 * this is the one place that mapping lives, called at signup
 * (auth.service.ts) and on every locale change (users.service.ts).
 * Mirrored on the frontend in src/i18n/index.ts's getCalendarForLocale for
 * instant local reflect ahead of the round trip.
 */
export function getCalendarForLocale(locale: string): CalendarSystem {
  if (locale === 'fa') return 'jalali';
  if (locale === 'ar') return 'hijri';
  return 'gregorian';
}

/**
 * Rally UX/Product PRD §9 — normalizes a display name into a candidate
 * username: lowercase, anything outside [a-z0-9] collapsed to a single
 * '_', leading/trailing '_' trimmed, truncated to 24 chars (leaving room
 * for generateUniqueUsername's numeric de-dupe suffix under the 30-char
 * cap). Falls back to a random-suffixed "user_" base when the name
 * produces an empty or sub-3-char slug — mirrors the SQL backfill in
 * migration 20260809120000_add_user_username for existing rows.
 */
export function usernameFor(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!slug || slug.length < 3) {
    const suffix = Math.random().toString(36).slice(2, 10);
    return (slug ? `${slug}_` : 'user_') + suffix;
  }
  return slug.slice(0, 24);
}

/**
 * Loops appending "_2", "_3", ... onto usernameFor's candidate until it
 * finds one not already taken — called at signup (auth.service.ts) the
 * same place initials/tone are derived, so every new user gets a real,
 * unique username with zero user action required. Bounded so a pathological
 * run of collisions can't loop forever; the final fallback appends a random
 * suffix instead, which is astronomically unlikely to collide itself.
 */
export async function generateUniqueUsername(
  prisma: PrismaClient,
  name: string,
): Promise<string> {
  const base = usernameFor(name);
  for (let attempt = 1; attempt <= 20; attempt++) {
    const candidate = attempt === 1 ? base : `${base}_${attempt}`.slice(0, 30);
    const existing = await prisma.user.findUnique({
      where: { username: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  return `${base.slice(0, 20)}_${Math.random().toString(36).slice(2, 10)}`;
}
