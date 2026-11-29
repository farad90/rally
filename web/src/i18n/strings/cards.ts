import type { StringTable } from './types';

/** Feed activity cards. (Challenge / accepted / joined / rank / winner copy is reused
 *  from the shared catalog: kicker_challenge, challenge_line, accepted_line,
 *  registration_joined_line, rank_no, respond_by, add_cal, directions, winner, defeated, vs.) */
export const cards: StringTable = {
  w_type_matchResult: { fa: 'نتیجه بازی', en: 'Match result', ar: 'نتيجة المباراة', tr: 'Maç sonucu', de: 'Spielergebnis' },
  w_type_challengeIssued: { fa: 'چالش جدید', en: 'New challenge', ar: 'تحدٍّ جديد', tr: 'Yeni meydan okuma', de: 'Neue Forderung' },
  w_type_challengeAccepted: { fa: 'چالش پذیرفته شد', en: 'Challenge accepted', ar: 'تم قبول التحدي', tr: 'Meydan okuma kabul edildi', de: 'Forderung angenommen' },
  w_type_tournamentRegistration: { fa: 'ثبت‌نام مسابقه', en: 'Competition sign-up', ar: 'التسجيل في المسابقة', tr: 'Müsabaka kaydı', de: 'Wettbewerbsanmeldung' },
  w_type_fixtureScheduled: { fa: 'زمان‌بندی بازی', en: 'Match scheduled', ar: 'جدولة المباراة', tr: 'Maç zamanlandı', de: 'Spiel angesetzt' },
  w_type_rankingChanged: { fa: 'تغییر رتبه', en: 'Rank change', ar: 'تغيّر الترتيب', tr: 'Sıralama değişti', de: 'Rangänderung' },

  w_respond_by_when: { fa: 'مهلت پاسخ تا {date}', en: 'Respond by {date}', ar: 'مهلة الرد حتى {date}', tr: 'Yanıt süresi: {date}', de: 'Antwort bis {date}' },
  w_waiting_scheduling: { fa: 'در انتظار زمان‌بندی بازی', en: 'Waiting for a match time', ar: 'بانتظار تحديد موعد المباراة', tr: 'Maç zamanı bekleniyor', de: 'Warten auf einen Spieltermin' },
  w_fixture_vs: { fa: '{a} برابر {b}', en: '{a} vs {b}', ar: '{a} ضد {b}', tr: '{a} – {b}', de: '{a} gegen {b}' },
  w_fixture_kicker: { fa: 'زمان‌بندی بازی', en: 'Match scheduled', ar: 'جدولة المباراة', tr: 'Maç zamanlandı', de: 'Spiel angesetzt' },

  w_event_new_meta: { fa: '{when} · رویداد جدید', en: '{when} · New event', ar: '{when} · فعالية جديدة', tr: '{when} · Yeni etkinlik', de: '{when} · Neue Veranstaltung' },
  w_event_capacity: { fa: '{going} از {cap} ظرفیت پر شده', en: '{going} of {cap} spots taken', ar: '{going} من {cap} مقاعد محجوزة', tr: '{cap} kontenjanın {going} kadarı dolu', de: '{going} von {cap} Plätzen belegt' },
  w_event_going_count: { fa: '{going} نفر میان', en: '{going} going', ar: '{going} سيحضرون', tr: '{going} kişi katılıyor', de: '{going} Zusagen' },
  w_rsvp_going: { fa: 'میام', en: 'I’m going', ar: 'سأحضر', tr: 'Katılıyorum', de: 'Ich komme' },
  w_rsvp_not_going: { fa: 'نمیام', en: 'Can’t make it', ar: 'لن أحضر', tr: 'Katılamıyorum', de: 'Ich komme nicht' },
  w_rsvp_you_going: { fa: 'میای — برای تغییر بزن', en: 'You’re going — tap to change', ar: 'ستحضر — انقر للتغيير', tr: 'Katılıyorsun — değiştirmek için dokun', de: 'Du kommst — zum Ändern tippen' },
  w_rsvp_you_not_going: { fa: 'گفتی نمیای — برای تغییر بزن', en: 'You said no — tap to change', ar: 'قلت لن تحضر — انقر للتغيير', tr: 'Katılmıyorsun — değiştirmek için dokun', de: 'Du hast abgesagt — zum Ändern tippen' },

  w_poll_meta: { fa: '{when} · نظرسنجی', en: '{when} · Poll', ar: '{when} · استطلاع', tr: '{when} · Anket', de: '{when} · Umfrage' },
  w_votes_count: { fa: '{n} رأی', en: '{n, plural, one {# vote} other {# votes}}', ar: '{n} صوت', tr: '{n} oy', de: '{n, plural, one {# Stimme} other {# Stimmen}}' },
  w_poll_ends: { fa: 'پایان {when}', en: 'ends {when}', ar: 'ينتهي {when}', tr: 'bitiş {when}', de: 'endet {when}' },

  w_announcement: { fa: 'اطلاعیه', en: 'Announcement', ar: 'إعلان', tr: 'Duyuru', de: 'Ankündigung' },
  w_announcement_meta: { fa: '{when} · به اعضا', en: '{when} · To members', ar: '{when} · للأعضاء', tr: '{when} · Üyelere', de: '{when} · An Mitglieder' },
  w_news: { fa: 'اخبار', en: 'News', ar: 'الأخبار', tr: 'Haberler', de: 'Nachrichten' },
  w_news_note: { fa: 'این خبر توسط یکی از مدیران جامعه‌ها منتشر شده', en: 'Posted by a community manager', ar: 'نشره أحد مديري المجتمعات', tr: 'Bir topluluk yöneticisi tarafından yayınlandı', de: 'Von einem Community-Manager veröffentlicht' },
};
