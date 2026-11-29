/**
 * Rally web i18n layer — i18next + ICU MessageFormat (same engine and key
 * catalog the retired Expo app used, so existing translations carry over).
 *
 * Rules (also in CLAUDE.md):
 *  - Every user-visible string goes through t('key'); never hardcode text.
 *  - Numbers / dates / relative times ONLY through fmtNum / fmtDate /
 *    fmtDateTime / fmtRelative below — never toLocaleString('fa-IR') etc.
 *  - UGC (names, community/competition titles, chat text) is never translated.
 *  - New keys go in web-strings.ts, in ALL five locales in the same commit.
 */
import i18n from 'i18next';
import ICU from 'i18next-icu';
import { initReactI18next, useTranslation } from 'react-i18next';
import { catalog } from './catalog';
import { webStrings } from './web-strings';

export type LocaleId = 'en' | 'fa' | 'ar' | 'tr' | 'de';

export interface LocaleConfig {
  id: LocaleId;
  label: string; // endonym, shown in its own script
  code: string;
  tag: string; // BCP-47 — drives Intl (digits, collation)
  dir: 'ltr' | 'rtl';
}

export const LOCALES: Record<LocaleId, LocaleConfig> = {
  fa: { id: 'fa', label: 'فارسی', code: 'FA', tag: 'fa-IR', dir: 'rtl' },
  en: { id: 'en', label: 'English', code: 'EN', tag: 'en-US', dir: 'ltr' },
  ar: { id: 'ar', label: 'العربية', code: 'AR', tag: 'ar-EG', dir: 'rtl' },
  tr: { id: 'tr', label: 'Türkçe', code: 'TR', tag: 'tr-TR', dir: 'ltr' },
  de: { id: 'de', label: 'Deutsch', code: 'DE', tag: 'de-DE', dir: 'ltr' },
};
export const LOCALE_IDS = Object.keys(LOCALES) as LocaleId[];

const STORAGE_KEY = 'rally.locale';

export function isLocaleId(v: unknown): v is LocaleId {
  return typeof v === 'string' && (LOCALE_IDS as string[]).includes(v);
}

/** Saved choice → browser language → Persian (primary market). */
export function detectInitialLocale(): LocaleId {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLocaleId(saved)) return saved;
  } catch {
    /* storage blocked — fall through */
  }
  for (const l of navigator.languages ?? [navigator.language]) {
    const short = l?.split('-')[0]?.toLowerCase();
    if (isLocaleId(short)) return short;
  }
  return 'fa';
}

export function currentLocale(): LocaleConfig {
  return LOCALES[i18n.language as LocaleId] ?? LOCALES.fa;
}

/** Calendar is always derived from locale (mirrors api/src/common/user-derived.ts). */
function calendarFor(id: LocaleId): string {
  if (id === 'fa') return 'persian';
  if (id === 'ar') return 'islamic';
  return 'gregory';
}

const resources = Object.fromEntries(
  LOCALE_IDS.map((id) => [id, { common: { ...catalog[id].common, ...webStrings[id] } }]),
);

function applyDocumentLocale(id: LocaleId) {
  document.documentElement.lang = LOCALES[id].tag;
  document.documentElement.dir = LOCALES[id].dir;
}

/** Switch language: persists, updates <html lang/dir>, re-renders via i18next. */
export async function setLocale(id: LocaleId): Promise<void> {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* ignore */
  }
  await i18n.changeLanguage(id);
  applyDocumentLocale(id);
}

/* ------------------------- Intl helpers ------------------------- */

export const fmtNum = (v: number, opts?: Intl.NumberFormatOptions): string =>
  new Intl.NumberFormat(currentLocale().tag, opts).format(v);

function dateTag(): string {
  const loc = currentLocale();
  return `${loc.tag}-u-ca-${calendarFor(loc.id)}`;
}

export const fmtDate = (d: Date | string | number, opts?: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(dateTag(), opts ?? { day: 'numeric', month: 'short' }).format(new Date(d));

export const fmtDateTime = (d: Date | string | number, opts?: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(
    dateTag(),
    opts ?? { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false },
  ).format(new Date(d));

export const fmtTime = (d: Date | string | number): string =>
  new Intl.DateTimeFormat(currentLocale().tag, { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(d));

/** "3 hours ago" in the active locale; ISO string or Date in. */
export function fmtRelative(value: string | Date | number): string {
  const diffMs = Date.now() - new Date(value).getTime();
  const rtf = new Intl.RelativeTimeFormat(currentLocale().tag, { numeric: 'auto', style: 'short' });
  const mins = Math.round(diffMs / 60000);
  if (Math.abs(mins) < 1) return rtf.format(0, 'second');
  if (Math.abs(mins) < 60) return rtf.format(-mins, 'minute');
  const hours = Math.round(mins / 60);
  if (Math.abs(hours) < 24) return rtf.format(-hours, 'hour');
  return rtf.format(-Math.round(hours / 24), 'day');
}

/** Hook for components that need the active locale reactively. */
export function useLocale(): LocaleConfig {
  const { i18n: instance } = useTranslation();
  return LOCALES[instance.language as LocaleId] ?? LOCALES.fa;
}

const initial = detectInitialLocale();

void i18n
  .use(ICU)
  .use(initReactI18next)
  .init({
    resources,
    lng: initial,
    fallbackLng: 'en',
    defaultNS: 'common',
    interpolation: { escapeValue: false },
    returnNull: false,
  });

applyDocumentLocale(initial);

/** Plain translate fn for non-hook call sites. The app remounts on language
 *  change (see main.tsx), so reading i18n at render time is always fresh. */
export const t = (key: string, opts?: Record<string, unknown>): string => i18n.t(key, opts ?? {}) as string;

export { useTranslation };
export default i18n;
