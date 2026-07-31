import i18n, { LOCALES, fmtNum, fmtDate, fmtRel, getCalendarForLocale } from '@/i18n';

// CLAUDE.md's own hard rule: "Every new key added to all five locales in
// the same commit... never a missing locale (silent fallback masking is a
// bug)." This has been manually enforced by every prior stage/phase but
// never actually machine-checked — this is that check. Compares each
// locale's real, i18next-registered `common` bundle (not the raw source
// object) against `en`'s, so it catches drift in what actually loads at
// runtime, not just what the source file happens to contain.
describe('i18n translation completeness', () => {
  const localeIds = Object.keys(LOCALES) as (keyof typeof LOCALES)[];
  const enKeys = Object.keys(i18n.getResourceBundle('en', 'common')).sort();

  it('has at least one real key registered for en', () => {
    expect(enKeys.length).toBeGreaterThan(50);
  });

  it.each(localeIds.filter((id) => id !== 'en'))(
    '%s has exactly the same key set as en (no missing/extra keys)',
    (id) => {
      const bundle = i18n.getResourceBundle(id, 'common') as Record<string, string>;
      expect(bundle).toBeTruthy();
      const keys = Object.keys(bundle).sort();
      const missing = enKeys.filter((k) => !keys.includes(k));
      const extra = keys.filter((k) => !enKeys.includes(k));
      expect({ missing, extra }).toEqual({ missing: [], extra: [] });
    },
  );

  it.each(localeIds)('%s has no empty-string translation values', (id) => {
    const bundle = i18n.getResourceBundle(id, 'common') as Record<string, string>;
    const empty = Object.entries(bundle)
      .filter(([, v]) => typeof v === 'string' && v.trim() === '')
      .map(([k]) => k);
    expect(empty).toEqual([]);
  });
});

describe('LOCALES config', () => {
  it('every entry has a matching id/key and a BCP-47 tag', () => {
    (Object.keys(LOCALES) as (keyof typeof LOCALES)[]).forEach((key) => {
      const cfg = LOCALES[key];
      expect(cfg.id).toBe(key);
      expect(cfg.tag).toMatch(/^[a-z]{2}-[A-Z]{2}$/);
    });
  });

  it('fa and ar are rtl, en/tr/de are ltr', () => {
    expect(LOCALES.fa.dir).toBe('rtl');
    expect(LOCALES.ar.dir).toBe('rtl');
    expect(LOCALES.en.dir).toBe('ltr');
    expect(LOCALES.tr.dir).toBe('ltr');
    expect(LOCALES.de.dir).toBe('ltr');
  });
});

describe('getCalendarForLocale', () => {
  // Business Rules & Invariants: "calendarSystem is always derived from
  // locale, never a direct user setting." This is the frontend mirror of
  // api/src/common/user-derived.ts's getCalendarForLocale — same mapping.
  it('maps fa to jalali, ar to hijri, everything else to gregorian', () => {
    expect(getCalendarForLocale('fa')).toBe('jalali');
    expect(getCalendarForLocale('ar')).toBe('hijri');
    expect(getCalendarForLocale('en')).toBe('gregorian');
    expect(getCalendarForLocale('tr')).toBe('gregorian');
    expect(getCalendarForLocale('de')).toBe('gregorian');
    expect(getCalendarForLocale('unknown-locale')).toBe('gregorian');
  });
});

describe('fmtNum / fmtDate / fmtRel — Intl-backed formatting', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('fmtNum formats using the current locale', async () => {
    await i18n.changeLanguage('en');
    expect(fmtNum(1234.5)).toBe(new Intl.NumberFormat('en-US').format(1234.5));
  });

  it('fmtNum switches format when the locale changes (de uses different grouping)', async () => {
    await i18n.changeLanguage('de');
    expect(fmtNum(1234.5)).toBe(new Intl.NumberFormat('de-DE').format(1234.5));
  });

  it('fmtDate renders a real date string, not a raw Date toString', () => {
    const d = new Date('2026-03-15T00:00:00Z');
    const out = fmtDate(d, { year: 'numeric', month: 'long', day: 'numeric' });
    expect(out).not.toBe(d.toString());
    expect(out.length).toBeGreaterThan(0);
  });

  it('fmtRel produces a relative-time phrase', () => {
    const out = fmtRel(-1, 'day');
    expect(typeof out).toBe('string');
    expect(out.length).toBeGreaterThan(0);
  });
});
