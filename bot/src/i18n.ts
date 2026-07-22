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
