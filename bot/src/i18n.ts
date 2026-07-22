/**
 * Bot-native strings — CLAUDE.md's i18n hard rule extends here explicitly
 * ("Bot-native strings included"). The mobile app's `src/i18n/index.ts` is
 * a separate runtime this Node service can't import (different process,
 * different module graph), so this is its own small locale table, kept to
 * exactly the keys the bot actually renders. Locked terminology (i18n doc
 * §7 / Coach doc §8) carries over: de "Verein" for community/club, fa
 * "باشگاه" likewise.
 */
export const SUPPORTED_LOCALES = ['en', 'fa', 'ar', 'tr', 'de'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

type StringKey =
  | 'start_welcome'
  | 'start_join_verified'
  | 'start_join_not_verified'
  | 'start_not_linked'
  | 'start_error';

const STRINGS: Record<SupportedLocale, Record<StringKey, string>> = {
  en: {
    start_welcome: 'Welcome to Rally! Use the menu button to open the app, or send /help.',
    start_join_verified: "You're verified — your membership is now active.",
    start_join_not_verified:
      "We couldn't verify your membership in this community's linked group. Make sure you've joined the Telegram group and try again.",
    start_not_linked:
      'Your Telegram account isn’t linked to a Rally account yet. Link it from Settings → Account in the app, or sign up first, then try this link again.',
    start_error: 'Something went wrong verifying your membership. Please try again in a moment.',
  },
  fa: {
    start_welcome: 'به رالی خوش آمدید! برای باز کردن اپ از دکمه منو استفاده کنید یا /help را ارسال کنید.',
    start_join_verified: 'عضویت شما تأیید شد — اکنون فعال است.',
    start_join_not_verified:
      'نتوانستیم عضویت شما در گروه تلگرام این باشگاه را تأیید کنیم. مطمئن شوید به گروه تلگرام پیوسته‌اید و دوباره تلاش کنید.',
    start_not_linked:
      'حساب تلگرام شما هنوز به حساب رالی متصل نشده است. از تنظیمات ← حساب کاربری در اپ آن را متصل کنید یا ابتدا ثبت‌نام کنید، سپس دوباره روی این لینک بزنید.',
    start_error: 'مشکلی در تأیید عضویت شما پیش آمد. لطفاً چند لحظه دیگر دوباره تلاش کنید.',
  },
  ar: {
    start_welcome: 'مرحبًا بك في رالي! استخدم زر القائمة لفتح التطبيق، أو أرسل /help.',
    start_join_verified: 'تم التحقق من عضويتك — أصبحت نشطة الآن.',
    start_join_not_verified:
      'تعذر التحقق من عضويتك في مجموعة تيليجرام الخاصة بهذا النادي. تأكد من انضمامك إلى المجموعة وحاول مرة أخرى.',
    start_not_linked:
      'حساب تيليجرام الخاص بك غير مرتبط بحساب رالي بعد. اربطه من الإعدادات ← الحساب داخل التطبيق، أو أنشئ حسابًا أولاً، ثم أعد المحاولة على هذا الرابط.',
    start_error: 'حدث خطأ أثناء التحقق من عضويتك. يرجى المحاولة مرة أخرى بعد قليل.',
  },
  tr: {
    start_welcome: "Rally'ye hoş geldiniz! Uygulamayı açmak için menü düğmesini kullanın veya /help gönderin.",
    start_join_verified: 'Üyeliğiniz doğrulandı — artık aktif.',
    start_join_not_verified:
      'Bu kulübün bağlı Telegram grubundaki üyeliğinizi doğrulayamadık. Gruba katıldığınızdan emin olup tekrar deneyin.',
    start_not_linked:
      'Telegram hesabınız henüz bir Rally hesabına bağlı değil. Uygulamada Ayarlar → Hesap üzerinden bağlayın veya önce kaydolun, ardından bu bağlantıyı tekrar deneyin.',
    start_error: 'Üyeliğiniz doğrulanırken bir sorun oluştu. Lütfen birazdan tekrar deneyin.',
  },
  de: {
    start_welcome: 'Willkommen bei Rally! Öffne die App über die Menütaste oder sende /help.',
    start_join_verified: 'Du bist verifiziert — deine Mitgliedschaft ist jetzt aktiv.',
    start_join_not_verified:
      'Wir konnten deine Mitgliedschaft in der verknüpften Telegram-Gruppe dieses Vereins nicht bestätigen. Stelle sicher, dass du der Gruppe beigetreten bist, und versuche es erneut.',
    start_not_linked:
      'Dein Telegram-Konto ist noch nicht mit einem Rally-Konto verknüpft. Verknüpfe es in der App unter Einstellungen → Konto oder registriere dich zuerst, und versuche diesen Link danach erneut.',
    start_error: 'Beim Überprüfen deiner Mitgliedschaft ist ein Fehler aufgetreten. Bitte versuche es gleich noch einmal.',
  },
};

export function t(key: StringKey, locale: string): string {
  const resolved = (SUPPORTED_LOCALES as readonly string[]).includes(locale)
    ? (locale as SupportedLocale)
    : 'en';
  return STRINGS[resolved][key];
}

/** Best-effort locale guess from Telegram's client language — used ONLY
 *  before a Rally session exists (no linked account yet means no real
 *  `user.locale` to render from). Every other reply uses the real
 *  `user.locale`, never this. */
export function resolveLocaleFallback(telegramLanguageCode?: string): SupportedLocale {
  const code = telegramLanguageCode?.slice(0, 2).toLowerCase();
  return (SUPPORTED_LOCALES as readonly string[]).includes(code ?? '')
    ? (code as SupportedLocale)
    : 'en';
}

/**
 * Stage 8 deliverable 4 — notification-delivery templates. Keyed by the
 * exact `templateKey` strings the backend's `NotificationsService.notify()`
 * call sites already emit (grepped across `api/src`, not guessed): the
 * message stays generic rather than trying to interpolate the raw ids
 * those calls pass as `params` (`challengeId`, `fixtureId`, ...) — this
 * deliverable makes delivery real, not a redesign of the notification
 * payload shape. Deep-linking specific content into the reply is future
 * scope, same boundary the backend's own `notify()` already draws.
 */
const NOTIFICATION_TEMPLATES: Record<string, Record<SupportedLocale, string>> = {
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
  notif_connection_request: {
    en: 'You have a new connection request on Rally.',
    fa: 'یک درخواست ارتباط جدید در رالی دارید.',
    ar: 'لديك طلب اتصال جديد على رالي.',
    tr: "Rally'de yeni bir bağlantı isteğiniz var.",
    de: 'Du hast eine neue Kontaktanfrage bei Rally.',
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

/** Renders a backend notification templateKey for Telegram DM delivery.
 *  An unrecognized key (a future notify() call site this table hasn't
 *  caught up with yet) falls back to a generic line rather than leaking
 *  the raw key to the user or throwing and losing the notification. */
export function renderNotification(templateKey: string, locale: string): string {
  const resolvedLocale = (SUPPORTED_LOCALES as readonly string[]).includes(locale)
    ? (locale as SupportedLocale)
    : 'en';
  const template = NOTIFICATION_TEMPLATES[templateKey];
  return template ? template[resolvedLocale] : GENERIC_FALLBACK[resolvedLocale];
}
