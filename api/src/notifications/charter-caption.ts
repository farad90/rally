import { CaptionLocale, CAPTION_LOCALES } from './card-caption';

/**
 * v2.3 §3 — the charter's Telegram caption is one fixed line (not the
 * multi-line structure card-caption.ts's composeCaption() builds for
 * matchResult/challenge cards): "📋 {Competition} rules are set — read the
 * full charter." Composed server-side for the same reason as
 * composeCaption() — one fixed audience in one fixed groupLanguage, known
 * at enqueue time.
 */
function resolveLocale(locale: string): CaptionLocale {
  return (CAPTION_LOCALES as readonly string[]).includes(locale)
    ? (locale as CaptionLocale)
    : 'en';
}

const T: Record<CaptionLocale, (competitionName: string) => string> = {
  en: (name) => `📋 ${name} rules are set — read the full charter.`,
  fa: (name) => `📋 قوانین ${name} نهایی شد — اساسنامه کامل را بخوانید.`,
  ar: (name) => `📋 تم تحديد قواعد ${name} — اقرأ الميثاق الكامل.`,
  tr: (name) => `📋 ${name} kuralları belirlendi — tam tüzüğü okuyun.`,
  de: (name) =>
    `📋 Die Regeln für ${name} stehen fest — lies die vollständige Satzung.`,
};

export function composeCharterCaption(
  competitionName: string,
  groupLanguage: string,
): string {
  return T[resolveLocale(groupLanguage)](competitionName);
}
