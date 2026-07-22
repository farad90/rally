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
  | 'start_error'
  | 'help_text'
  | 'comps_empty'
  | 'comps_pick_community'
  | 'comps_community_none'
  | 'comps_role_organizer'
  | 'comps_role_player'
  | 'comps_role_both'
  | 'comps_state_need_respond'
  | 'comps_state_waiting'
  | 'comps_state_need_schedule'
  | 'comps_state_need_report'
  | 'comps_state_free'
  | 'comps_state_free_none'
  | 'comps_leave_button'
  | 'comps_leave_active'
  | 'comps_leave_started'
  | 'comps_leave_error'
  | 'needs_empty'
  | 'needs_item'
  | 'action_challenge_accepted'
  | 'action_challenge_declined'
  | 'action_relationship_accepted'
  | 'action_relationship_declined'
  | 'action_error';

const STRINGS: Record<SupportedLocale, Record<StringKey, string>> = {
  en: {
    start_welcome: 'Welcome to Rally! Use the menu button to open the app, or send /help.',
    start_join_verified: "You're verified — your membership is now active.",
    start_join_not_verified:
      "We couldn't verify your membership in this community's linked group. Make sure you've joined the Telegram group and try again.",
    start_not_linked:
      'Your Telegram account isn’t linked to a Rally account yet. Link it from Settings → Account in the app, or sign up first, then try this link again.',
    start_error: 'Something went wrong verifying your membership. Please try again in a moment.',
    help_text:
      'Rally bot commands:\n/competitions — your competitions and what needs your attention\n/needs — everything waiting on a response from you, across every competition\n/help — this message\n\nEverything else (Explore, Settings, Messages, creating a competition) lives in the Mini App — use the menu button to open it.',
    comps_empty: "You're not in any competitions yet — open the Mini App to join or create one.",
    comps_pick_community: 'Which community?',
    comps_community_none: 'No community',
    comps_role_organizer: 'organizing',
    comps_role_player: 'playing',
    comps_role_both: 'playing & organizing',
    comps_state_need_respond: '⚡ {opponent} challenged you — respond in the app.',
    comps_state_waiting: '⏳ Waiting on {opponent} to respond to your challenge.',
    comps_state_need_schedule: '📅 Need to schedule your match vs {opponent}.',
    comps_state_need_report: '📝 Need to report your match vs {opponent}.',
    comps_state_free: '✅ Free to challenge: {names}.',
    comps_state_free_none: '✅ No one is challengeable right now.',
    comps_leave_button: '🏖 Take a {days}-day leave',
    comps_leave_active: '🏖 On leave until {date}.',
    comps_leave_started: 'Leave declared — see you back on {date}.',
    comps_leave_error: "Couldn't declare leave — you may be out of leave days for this cycle.",
    needs_empty: "You're all caught up — nothing needs a response from you.",
    needs_item: '⚡ {opponent} — {competition}',
    action_challenge_accepted: "Accepted — check the app to schedule your match.",
    action_challenge_declined: 'Declined.',
    action_relationship_accepted: 'Accepted.',
    action_relationship_declined: 'Declined.',
    action_error: 'Something went wrong. Please try again in the app.',
  },
  fa: {
    start_welcome: 'به رالی خوش آمدید! برای باز کردن اپ از دکمه منو استفاده کنید یا /help را ارسال کنید.',
    start_join_verified: 'عضویت شما تأیید شد — اکنون فعال است.',
    start_join_not_verified:
      'نتوانستیم عضویت شما در گروه تلگرام این باشگاه را تأیید کنیم. مطمئن شوید به گروه تلگرام پیوسته‌اید و دوباره تلاش کنید.',
    start_not_linked:
      'حساب تلگرام شما هنوز به حساب رالی متصل نشده است. از تنظیمات ← حساب کاربری در اپ آن را متصل کنید یا ابتدا ثبت‌نام کنید، سپس دوباره روی این لینک بزنید.',
    start_error: 'مشکلی در تأیید عضویت شما پیش آمد. لطفاً چند لحظه دیگر دوباره تلاش کنید.',
    help_text:
      'دستورات بات رالی:\n/competitions — مسابقات شما و مواردی که نیاز به توجه دارد\n/needs — همه‌ی مواردی که منتظر پاسخ شما هستند، در همه‌ی مسابقات\n/help — همین پیام\n\nهر چیز دیگری (اکسپلور، تنظیمات، پیام‌ها، ساخت مسابقه) در Mini App است — از دکمه منو آن را باز کنید.',
    comps_empty: 'شما هنوز در هیچ مسابقه‌ای نیستید — برای پیوستن یا ساخت مسابقه Mini App را باز کنید.',
    comps_pick_community: 'کدام باشگاه؟',
    comps_community_none: 'بدون باشگاه',
    comps_role_organizer: 'برگزارکننده',
    comps_role_player: 'بازیکن',
    comps_role_both: 'بازیکن و برگزارکننده',
    comps_state_need_respond: '⚡ {opponent} شما را به چالش کشیده — در اپ پاسخ دهید.',
    comps_state_waiting: '⏳ منتظر پاسخ {opponent} به چالش شما هستیم.',
    comps_state_need_schedule: '📅 باید زمان بازی خود مقابل {opponent} را تنظیم کنید.',
    comps_state_need_report: '📝 باید نتیجه بازی خود مقابل {opponent} را ثبت کنید.',
    comps_state_free: '✅ قابل چالش: {names}.',
    comps_state_free_none: '✅ در حال حاضر کسی قابل چالش نیست.',
    comps_leave_button: '🏖 گرفتن {days} روز مرخصی',
    comps_leave_active: '🏖 در مرخصی تا {date}.',
    comps_leave_started: 'مرخصی ثبت شد — تا {date} می‌بینمتان.',
    comps_leave_error: 'ثبت مرخصی ممکن نشد — ممکن است روزهای مرخصی این دوره تمام شده باشد.',
    needs_empty: 'همه چیز به‌روز است — هیچ موردی منتظر پاسخ شما نیست.',
    needs_item: '⚡ {opponent} — {competition}',
    action_challenge_accepted: 'پذیرفته شد — برای تنظیم زمان بازی اپ را ببینید.',
    action_challenge_declined: 'رد شد.',
    action_relationship_accepted: 'پذیرفته شد.',
    action_relationship_declined: 'رد شد.',
    action_error: 'مشکلی پیش آمد. لطفاً در اپ دوباره تلاش کنید.',
  },
  ar: {
    start_welcome: 'مرحبًا بك في رالي! استخدم زر القائمة لفتح التطبيق، أو أرسل /help.',
    start_join_verified: 'تم التحقق من عضويتك — أصبحت نشطة الآن.',
    start_join_not_verified:
      'تعذر التحقق من عضويتك في مجموعة تيليجرام الخاصة بهذا النادي. تأكد من انضمامك إلى المجموعة وحاول مرة أخرى.',
    start_not_linked:
      'حساب تيليجرام الخاص بك غير مرتبط بحساب رالي بعد. اربطه من الإعدادات ← الحساب داخل التطبيق، أو أنشئ حسابًا أولاً، ثم أعد المحاولة على هذا الرابط.',
    start_error: 'حدث خطأ أثناء التحقق من عضويتك. يرجى المحاولة مرة أخرى بعد قليل.',
    help_text:
      'أوامر بوت رالي:\n/competitions — مسابقاتك وما يحتاج إلى انتباهك\n/needs — كل ما ينتظر ردًا منك، عبر كل المسابقات\n/help — هذه الرسالة\n\nكل شيء آخر (استكشاف، الإعدادات، الرسائل، إنشاء مسابقة) موجود في تطبيق Mini App — استخدم زر القائمة لفتحه.',
    comps_empty: 'لست في أي مسابقة بعد — افتح Mini App للانضمام أو الإنشاء.',
    comps_pick_community: 'أي نادٍ؟',
    comps_community_none: 'بدون نادٍ',
    comps_role_organizer: 'منظّم',
    comps_role_player: 'لاعب',
    comps_role_both: 'لاعب ومنظّم',
    comps_state_need_respond: '⚡ {opponent} تحداك — رد عليه في التطبيق.',
    comps_state_waiting: '⏳ بانتظار رد {opponent} على تحديك.',
    comps_state_need_schedule: '📅 تحتاج لتحديد موعد مباراتك ضد {opponent}.',
    comps_state_need_report: '📝 تحتاج لإدخال نتيجة مباراتك ضد {opponent}.',
    comps_state_free: '✅ يمكنك تحدي: {names}.',
    comps_state_free_none: '✅ لا يوجد حاليًا من يمكن تحديه.',
    comps_leave_button: '🏖 أخذ إجازة {days} أيام',
    comps_leave_active: '🏖 في إجازة حتى {date}.',
    comps_leave_started: 'تم تسجيل الإجازة — نراك في {date}.',
    comps_leave_error: 'تعذر تسجيل الإجازة — ربما استنفدت أيام الإجازة لهذه الدورة.',
    needs_empty: 'لا شيء ينتظرك — كل شيء محدّث.',
    needs_item: '⚡ {opponent} — {competition}',
    action_challenge_accepted: 'تم القبول — راجع التطبيق لتحديد موعد المباراة.',
    action_challenge_declined: 'تم الرفض.',
    action_relationship_accepted: 'تم القبول.',
    action_relationship_declined: 'تم الرفض.',
    action_error: 'حدث خطأ ما. يرجى المحاولة مرة أخرى في التطبيق.',
  },
  tr: {
    start_welcome: "Rally'ye hoş geldiniz! Uygulamayı açmak için menü düğmesini kullanın veya /help gönderin.",
    start_join_verified: 'Üyeliğiniz doğrulandı — artık aktif.',
    start_join_not_verified:
      'Bu kulübün bağlı Telegram grubundaki üyeliğinizi doğrulayamadık. Gruba katıldığınızdan emin olup tekrar deneyin.',
    start_not_linked:
      'Telegram hesabınız henüz bir Rally hesabına bağlı değil. Uygulamada Ayarlar → Hesap üzerinden bağlayın veya önce kaydolun, ardından bu bağlantıyı tekrar deneyin.',
    start_error: 'Üyeliğiniz doğrulanırken bir sorun oluştu. Lütfen birazdan tekrar deneyin.',
    help_text:
      "Rally bot komutları:\n/competitions — yarışmalarınız ve dikkat gerektirenler\n/needs — tüm yarışmalarda sizden yanıt bekleyen her şey\n/help — bu mesaj\n\nDiğer her şey (Keşfet, Ayarlar, Mesajlar, yarışma oluşturma) Mini App'te — menü düğmesini kullanarak açın.",
    comps_empty: 'Henüz bir yarışmada değilsiniz — katılmak veya oluşturmak için Mini App\'i açın.',
    comps_pick_community: 'Hangi kulüp?',
    comps_community_none: 'Kulüpsüz',
    comps_role_organizer: 'organizatör',
    comps_role_player: 'oyuncu',
    comps_role_both: 'oyuncu ve organizatör',
    comps_state_need_respond: '⚡ {opponent} sizi meydan okudu — uygulamada yanıtlayın.',
    comps_state_waiting: '⏳ {opponent} meydan okumanıza yanıt vermesi bekleniyor.',
    comps_state_need_schedule: '📅 {opponent} ile maçınızı planlamanız gerekiyor.',
    comps_state_need_report: '📝 {opponent} ile maçınızın sonucunu bildirmeniz gerekiyor.',
    comps_state_free: '✅ Meydan okuyabilecekleriniz: {names}.',
    comps_state_free_none: '✅ Şu anda meydan okunabilecek kimse yok.',
    comps_leave_button: '🏖 {days} günlük izin al',
    comps_leave_active: '🏖 {date} tarihine kadar izinlisiniz.',
    comps_leave_started: 'İzin kaydedildi — {date} tarihinde görüşürüz.',
    comps_leave_error: 'İzin kaydedilemedi — bu dönem için izin gününüz kalmamış olabilir.',
    needs_empty: 'Her şey tamam — sizden yanıt bekleyen bir şey yok.',
    needs_item: '⚡ {opponent} — {competition}',
    action_challenge_accepted: 'Kabul edildi — maçı planlamak için uygulamaya bakın.',
    action_challenge_declined: 'Reddedildi.',
    action_relationship_accepted: 'Kabul edildi.',
    action_relationship_declined: 'Reddedildi.',
    action_error: 'Bir şeyler ters gitti. Lütfen uygulamada tekrar deneyin.',
  },
  de: {
    start_welcome: 'Willkommen bei Rally! Öffne die App über die Menütaste oder sende /help.',
    start_join_verified: 'Du bist verifiziert — deine Mitgliedschaft ist jetzt aktiv.',
    start_join_not_verified:
      'Wir konnten deine Mitgliedschaft in der verknüpften Telegram-Gruppe dieses Vereins nicht bestätigen. Stelle sicher, dass du der Gruppe beigetreten bist, und versuche es erneut.',
    start_not_linked:
      'Dein Telegram-Konto ist noch nicht mit einem Rally-Konto verknüpft. Verknüpfe es in der App unter Einstellungen → Konto oder registriere dich zuerst, und versuche diesen Link danach erneut.',
    start_error: 'Beim Überprüfen deiner Mitgliedschaft ist ein Fehler aufgetreten. Bitte versuche es gleich noch einmal.',
    help_text:
      'Rally-Bot-Befehle:\n/competitions — deine Wettbewerbe und was deine Aufmerksamkeit braucht\n/needs — alles, was auf deine Antwort wartet, über alle Wettbewerbe hinweg\n/help — diese Nachricht\n\nAlles andere (Entdecken, Einstellungen, Nachrichten, einen Wettbewerb erstellen) ist in der Mini App — öffne sie über die Menütaste.',
    comps_empty: 'Du bist noch in keinem Wettbewerb — öffne die Mini App, um einem beizutreten oder einen zu erstellen.',
    comps_pick_community: 'Welcher Verein?',
    comps_community_none: 'Kein Verein',
    comps_role_organizer: 'Organisator',
    comps_role_player: 'Spieler',
    comps_role_both: 'Spieler & Organisator',
    comps_state_need_respond: '⚡ {opponent} hat dich gefordert — antworte in der App.',
    comps_state_waiting: '⏳ Warte auf die Antwort von {opponent} auf deine Forderung.',
    comps_state_need_schedule: '📅 Match gegen {opponent} muss noch geplant werden.',
    comps_state_need_report: '📝 Ergebnis gegen {opponent} muss noch gemeldet werden.',
    comps_state_free: '✅ Forderbar: {names}.',
    comps_state_free_none: '✅ Aktuell niemand forderbar.',
    comps_leave_button: '🏖 {days}-tägige Auszeit nehmen',
    comps_leave_active: '🏖 In Auszeit bis {date}.',
    comps_leave_started: 'Auszeit eingetragen — bis {date}.',
    comps_leave_error: 'Auszeit konnte nicht eingetragen werden — deine Auszeit-Tage für diesen Zyklus könnten aufgebraucht sein.',
    needs_empty: 'Alles erledigt — nichts wartet auf deine Antwort.',
    needs_item: '⚡ {opponent} — {competition}',
    action_challenge_accepted: 'Angenommen — schau in die App, um das Match zu planen.',
    action_challenge_declined: 'Abgelehnt.',
    action_relationship_accepted: 'Angenommen.',
    action_relationship_declined: 'Abgelehnt.',
    action_error: 'Etwas ist schiefgelaufen. Bitte versuche es in der App erneut.',
  },
};

export function t(
  key: StringKey,
  locale: string,
  params?: Record<string, string | number>,
): string {
  const resolved = (SUPPORTED_LOCALES as readonly string[]).includes(locale)
    ? (locale as SupportedLocale)
    : 'en';
  const template = STRINGS[resolved][key];
  if (!params) return template;
  return Object.entries(params).reduce(
    (str, [name, value]) => str.replaceAll(`{${name}}`, String(value)),
    template,
  );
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
