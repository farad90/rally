/**
 * Roadmap V2 A12/1.2 — push notification text rendering. Mirrors
 * bot/src/i18n.ts's `renderNotification` precedent exactly (same scope,
 * same reasoning): a separate Node process/module graph from the mobile
 * app's src/i18n/index.ts, so this is its own small locale table rather
 * than an import; covers the same subset of real `templateKey`s the
 * backend's `NotificationsService.notify()` call sites emit that the
 * Telegram channel already renders, with a generic fallback for the rest
 * — "makes delivery real, not a redesign of the notification payload
 * shape" (bot/src/i18n.ts's own framing, unchanged here). Expanding
 * coverage to the mobile app's full 15-key `notif_*` set is real,
 * separate follow-up scope if wanted, not attempted in this pass.
 */
export const SUPPORTED_LOCALES = ['en', 'fa', 'ar', 'tr', 'de'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

const TEMPLATES: Record<string, Record<SupportedLocale, string>> = {
  notif_challenge_received: {
    en: 'You have a new ladder challenge — open Rally to respond.',
    fa: 'یک چالش جدید در لدر برای شما ثبت شد — رالی را باز کنید تا پاسخ دهید.',
    ar: 'لديك تحدٍ جديد في السلم — افتح رالي للرد عليه.',
    tr: "Yeni bir lig meydan okumanız var — yanıtlamak için Rally'yi açın.",
    de: 'Du hast eine neue Ladder-Forderung — öffne Rally, um zu antworten.',
  },
  notif_challenge_accepted: {
    en: 'Your challenge was accepted — open Rally to schedule the match.',
    fa: 'چالش شما پذیرفته شد — رالی را باز کنید تا زمان بازی را تنظیم کنید.',
    ar: 'تم قبول تحديك — افتح رالي لتحديد موعد المباراة.',
    tr: "Meydan okumanız kabul edildi — maçı planlamak için Rally'yi açın.",
    de: 'Deine Forderung wurde angenommen — öffne Rally, um das Match zu planen.',
  },
  notif_match_result_confirmed: {
    en: 'Your match result has been confirmed.',
    fa: 'نتیجه بازی شما تأیید شد.',
    ar: 'تم تأكيد نتيجة مباراتك.',
    tr: 'Maç sonucunuz onaylandı.',
    de: 'Dein Spielergebnis wurde bestätigt.',
  },
  notif_training_request: {
    en: 'You have a new training request on Rally.',
    fa: 'یک درخواست تمرین با مربی جدید در رالی دارید.',
    ar: 'لديك طلب تدريب جديد على رالي.',
    tr: "Rally'de yeni bir antrenman talebiniz var.",
    de: 'Du hast eine neue Trainingsanfrage bei Rally.',
  },
  notif_membership_approved: {
    en: 'Your community membership request was approved.',
    fa: 'درخواست عضویت شما در باشگاه تأیید شد.',
    ar: 'تمت الموافقة على طلب عضويتك في النادي.',
    tr: 'Kulüp üyelik talebiniz onaylandı.',
    de: 'Deine Vereins-Mitgliedschaftsanfrage wurde genehmigt.',
  },
};

const GENERIC_FALLBACK: Record<SupportedLocale, string> = {
  en: 'You have a new update on Rally — open the app to see it.',
  fa: 'یک به‌روزرسانی جدید در رالی دارید — اپ را باز کنید.',
  ar: 'لديك تحديث جديد على رالي — افتح التطبيق لرؤيته.',
  tr: "Rally'de yeni bir güncelleme var — görmek için uygulamayı açın.",
  de: 'Du hast ein neues Update bei Rally — öffne die App, um es zu sehen.',
};

const TITLE: Record<SupportedLocale, string> = {
  en: 'Rally',
  fa: 'رالی',
  ar: 'رالي',
  tr: 'Rally',
  de: 'Rally',
};

function resolveLocale(locale: string): SupportedLocale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(locale)
    ? (locale as SupportedLocale)
    : 'en';
}

/** Renders a backend notification templateKey for push delivery. An
 *  unrecognized key falls back to a generic line rather than leaking the
 *  raw key to the user or losing the notification outright. */
export function renderPushNotification(
  templateKey: string,
  locale: string,
): { title: string; body: string } {
  const resolved = resolveLocale(locale);
  const template = TEMPLATES[templateKey];
  return {
    title: TITLE[resolved],
    body: template ? template[resolved] : GENERIC_FALLBACK[resolved],
  };
}
