import { ActivityCardData } from '../activity/activity.service';

/**
 * Stage 8 Phase B deliverable 2 — caption composition (Telegram doc §5).
 * Composed server-side as a final string, not a template-key+params job
 * (unlike RealTelegramNotifier's per-recipient DMs): a group post has one
 * fixed audience in one fixed `groupLanguage`, so there's no "render per
 * recipient at delivery" need — `api/` already knows the target language
 * at enqueue time. Its own small locale table, same rationale as
 * bot/src/i18n.ts's file header: this is a separate Node process/module
 * graph from src/i18n/index.ts, kept to exactly the keys captions need.
 *
 * Only matchResult/challengeIssued/challengeAccepted — the same three
 * types activity.service.ts's getCardData() supports (a caption without a
 * card to pair it with can't be posted, per the "always both" rule).
 */
export type CaptionLocale = 'en' | 'fa' | 'ar' | 'tr' | 'de';
export const CAPTION_LOCALES: readonly CaptionLocale[] = [
  'en',
  'fa',
  'ar',
  'tr',
  'de',
];

function resolveLocale(locale: string): CaptionLocale {
  return (CAPTION_LOCALES as readonly string[]).includes(locale)
    ? (locale as CaptionLocale)
    : 'en';
}

const SPORT_NAMES: Record<string, Record<CaptionLocale, string>> = {
  tennis: { en: 'Tennis', fa: 'تنیس', ar: 'التنس', tr: 'Tenis', de: 'Tennis' },
  padel: { en: 'Padel', fa: 'پادل', ar: 'البادل', tr: 'Padel', de: 'Padel' },
  pickleball: {
    en: 'Pickleball',
    fa: 'پیکل‌بال',
    ar: 'بيكل بول',
    tr: 'Pickleball',
    de: 'Pickleball',
  },
};

type Templates = {
  matchResultTitle: (winner: string, loser: string) => string;
  matchResultSummary: (score: string) => string;
  challengeIssuedTitle: (challenger: string, challenged: string) => string;
  challengeIssuedSummary: (date: string) => string;
  challengeAcceptedTitle: (challenger: string, challenged: string) => string;
  challengeAcceptedSummary: string;
};

const T: Record<CaptionLocale, Templates> = {
  en: {
    matchResultTitle: (w, l) => `${w} defeated ${l}`,
    matchResultSummary: (score) => `Final score: ${score}`,
    challengeIssuedTitle: (a, b) => `${a} challenged ${b}`,
    challengeIssuedSummary: (date) => `Respond by ${date}`,
    challengeAcceptedTitle: (a, b) => `${a} accepted ${b}'s challenge`,
    challengeAcceptedSummary: 'Waiting for players to schedule',
  },
  fa: {
    matchResultTitle: (w, l) => `${w} برابر ${l} پیروز شد`,
    matchResultSummary: (score) => `نتیجه نهایی: ${score}`,
    challengeIssuedTitle: (a, b) => `${a}‏ ${b} را به چالش دعوت کرد`,
    challengeIssuedSummary: (date) => `پاسخ تا ${date}`,
    challengeAcceptedTitle: (a, b) => `${a} چالش ${b} را پذیرفت`,
    challengeAcceptedSummary: 'در انتظار زمان‌بندی بازیکنان',
  },
  ar: {
    matchResultTitle: (w, l) => `${w} هزم ${l}`,
    matchResultSummary: (score) => `النتيجة النهائية: ${score}`,
    challengeIssuedTitle: (a, b) => `قام ${a} بتحدّي ${b}`,
    challengeIssuedSummary: (date) => `الرد قبل ${date}`,
    challengeAcceptedTitle: (a, b) => `قبل ${a} تحدّي ${b}`,
    challengeAcceptedSummary: 'في انتظار جدولة اللاعبين',
  },
  tr: {
    matchResultTitle: (w, l) => `${w}, ${l} karşısında kazandı`,
    matchResultSummary: (score) => `Final skoru: ${score}`,
    challengeIssuedTitle: (a, b) => `${a}, ${b} oyuncusuna meydan okudu`,
    challengeIssuedSummary: (date) => `${date} tarihine kadar yanıt ver`,
    challengeAcceptedTitle: (a, b) =>
      `${a}, ${b} adlı oyuncunun meydan okumasını kabul etti`,
    challengeAcceptedSummary: 'Oyuncuların zamanlama yapması bekleniyor',
  },
  de: {
    matchResultTitle: (w, l) => `${w} besiegte ${l}`,
    matchResultSummary: (score) => `Endstand: ${score}`,
    challengeIssuedTitle: (a, b) => `${a} forderte ${b} heraus`,
    challengeIssuedSummary: (date) => `Antwort bis ${date}`,
    challengeAcceptedTitle: (a, b) => `${a} nahm die Forderung von ${b} an`,
    challengeAcceptedSummary: 'Warten auf Terminvereinbarung der Spieler',
  },
};

const EMOJI: Partial<Record<ActivityCardData['type'], string>> = {
  matchResult: '🏆',
  challengeIssued: '⚡',
  challengeAccepted: '✅',
};

/** ASCII-only, unicode-letter/digit/underscore hashtag body — Telegram
 *  hashtags can't contain spaces or punctuation. */
function slugifyTag(text: string): string {
  return text
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '');
}

function formatScore(
  sets: Array<{ a: number; b: number }>,
  locale: CaptionLocale,
): string {
  const nf = new Intl.NumberFormat(locale);
  return sets.map((s) => `${nf.format(s.a)}-${nf.format(s.b)}`).join(', ');
}

function formatDate(iso: string, locale: CaptionLocale): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

/**
 * Builds the final caption string per Telegram doc §5's fixed structure:
 * `{emoji} {title}` / `{competition}` / `{summary}` / `{date}` /
 * `{Event ID}` / `{hashtags}`. Location is omitted for these three types —
 * none of them carry a real venue in ActivityCardData today (optional per
 * spec, not a gap).
 */
export function composeCaption(
  data: ActivityCardData,
  groupLanguage: string,
): string {
  const locale = resolveLocale(groupLanguage);
  const t = T[locale];
  const emoji = EMOJI[data.type] ?? '📣';

  let title: string;
  let summary: string;
  if (data.type === 'matchResult' && data.winner && data.loser) {
    title = t.matchResultTitle(data.winner.name, data.loser.name);
    summary = t.matchResultSummary(formatScore(data.sets ?? [], locale));
  } else if (
    data.type === 'challengeIssued' &&
    data.challenger &&
    data.challenged
  ) {
    title = t.challengeIssuedTitle(data.challenger.name, data.challenged.name);
    summary = t.challengeIssuedSummary(
      data.respondBy ? formatDate(data.respondBy, locale) : '',
    );
  } else if (
    data.type === 'challengeAccepted' &&
    data.challenger &&
    data.challenged
  ) {
    title = t.challengeAcceptedTitle(
      data.challenger.name,
      data.challenged.name,
    );
    summary = t.challengeAcceptedSummary;
  } else {
    throw new Error(`composeCaption: unsupported activity type "${data.type}"`);
  }

  const lines = [
    `${emoji} ${title}`,
    ...(data.competitionName ? [data.competitionName] : []),
    summary,
    formatDate(data.createdAt, locale),
    data.id,
    buildHashtags(data, locale),
  ];
  return lines.join('\n');
}

function buildHashtags(data: ActivityCardData, locale: CaptionLocale): string {
  // System tier — ASCII, stable across every locale, guarantees the
  // Event ID is findable no matter what language surrounds it.
  const system = [`#${data.id.replace('-', '')}`, '#Rally'];
  // Content tier — localized, in the group's own language.
  const content: string[] = [];
  const sportName = data.sportId
    ? SPORT_NAMES[data.sportId]?.[locale]
    : undefined;
  if (sportName) content.push(`#${slugifyTag(sportName)}`);
  if (data.competitionName)
    content.push(`#${slugifyTag(data.competitionName)}`);
  return [...system, ...content].filter((tag) => tag.length > 1).join(' ');
}
