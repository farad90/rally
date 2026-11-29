import type { StringTable } from './types';

/** Chat + partner finder. (Purpose / format / system-line copy is reused from the
 *  shared catalog: purpose_*, format_*, partner_*.) */
export const social: StringTable = {
  /* ---- notification template keys the inherited catalog lacks (names match the backend) ---- */
  notif_comment_mention: { fa: 'در یک نظر از شما نام برده شد', en: 'You were mentioned in a comment', ar: 'تمت الإشارة إليك في تعليق', tr: 'Bir yorumda senden bahsedildi', de: 'Du wurdest in einem Kommentar erwähnt' },
  notif_comment_reply_new: { fa: 'به نظر شما پاسخ داده شد', en: 'Someone replied to your comment', ar: 'تم الرد على تعليقك', tr: 'Yorumuna yanıt verildi', de: 'Jemand hat auf deinen Kommentar geantwortet' },
  notif_comment_like_new: { fa: 'نظر شما پسندیده شد', en: 'Someone liked your comment', ar: 'أُعجب أحدهم بتعليقك', tr: 'Yorumun beğenildi', de: 'Dein Kommentar gefällt jemandem' },

  /* ---- chat ---- */
  w_invite_respond_failed: { fa: 'خطا در پاسخ به دعوت', en: 'Could not respond to the invite', ar: 'تعذّر الرد على الدعوة', tr: 'Davete yanıt verilemedi', de: 'Antwort auf die Einladung fehlgeschlagen' },
  w_chat_not_found: { fa: 'گفتگو پیدا نشد', en: 'Conversation not found', ar: 'المحادثة غير موجودة', tr: 'Sohbet bulunamadı', de: 'Unterhaltung nicht gefunden' },
  w_fm_card_title: { fa: 'چالش دوستانه · {format}', en: 'Friendly challenge · {format}', ar: 'تحدٍّ ودي · {format}', tr: 'Dostluk maçı daveti · {format}', de: 'Freundschaftsspiel · {format}' },
  w_my_team: { fa: 'تیم تو: خودت{partner}', en: 'Your team: you{partner}', ar: 'فريقك: أنت{partner}', tr: 'Takımın: sen{partner}', de: 'Dein Team: du{partner}' },
  w_their_team: { fa: 'تیم حریف: {name}{partner}', en: 'Opponent team: {name}{partner}', ar: 'فريق الخصم: {name}{partner}', tr: 'Rakip takım: {name}{partner}', de: 'Gegnerteam: {name}{partner}' },
  w_waiting_opponent_reply: { fa: 'منتظر پاسخ حریف', en: 'Waiting for your opponent’s reply', ar: 'بانتظار رد الخصم', tr: 'Rakibin yanıtı bekleniyor', de: 'Warten auf die Antwort des Gegners' },
  w_result_final: { fa: 'نتیجه نهایی', en: 'Final result', ar: 'النتيجة النهائية', tr: 'Nihai sonuç', de: 'Endergebnis' },
  w_result_reported: { fa: 'نتیجه ثبت‌شده', en: 'Reported result', ar: 'النتيجة المسجّلة', tr: 'Girilen sonuç', de: 'Gemeldetes Ergebnis' },
  w_you_won: { fa: 'بردی', en: 'You won', ar: 'فزت', tr: 'Kazandın', de: 'Gewonnen' },
  w_you_lost: { fa: 'باختی', en: 'You lost', ar: 'خسرت', tr: 'Kaybettin', de: 'Verloren' },
  w_group_chat: { fa: 'گفتگوی گروهی', en: 'Group chat', ar: 'محادثة جماعية', tr: 'Grup sohbeti', de: 'Gruppenchat' },
  w_report_friendly_title: { fa: 'ثبت نتیجه بازی دوستانه', en: 'Report the friendly match result', ar: 'تسجيل نتيجة المباراة الودية', tr: 'Dostluk maçı sonucunu gir', de: 'Ergebnis des Freundschaftsspiels melden' },
  w_report_enter_each_teams: { fa: 'امتیاز هر {unit} رو وارد کن (تیم شما - تیم حریف)', en: 'Enter the score of each {unit} (your team – opponent team)', ar: 'أدخل نتيجة كل {unit} (فريقك - فريق الخصم)', tr: 'Her {unit} skorunu gir (takımın – rakip takım)', de: 'Gib die Ergebnisse pro {unit} ein (dein Team – Gegnerteam)' },

  /* ---- partner finder ---- */
  w_generic_error: { fa: 'خطا', en: 'Error', ar: 'خطأ', tr: 'Hata', de: 'Fehler' },
  w_pr_status_open: { fa: 'باز', en: 'Open', ar: 'مفتوح', tr: 'Açık', de: 'Offen' },
  w_pr_status_filled: { fa: 'تکمیل شده', en: 'Filled', ar: 'مكتمل', tr: 'Doldu', de: 'Voll' },
  w_pr_status_cancelled: { fa: 'لغو شده', en: 'Cancelled', ar: 'ملغى', tr: 'İptal edildi', de: 'Abgesagt' },
  w_pr_status_expired: { fa: 'منقضی شده', en: 'Expired', ar: 'منتهٍ', tr: 'Süresi doldu', de: 'Abgelaufen' },
  w_level_range: { fa: 'سطح {a}–{b}', en: 'Level {a}–{b}', ar: 'المستوى {a}–{b}', tr: 'Seviye {a}–{b}', de: 'Niveau {a}–{b}' },
  w_players_progress: { fa: '{a}/{b} نفر', en: '{a}/{b} players', ar: '{a}/{b} لاعبين', tr: '{a}/{b} oyuncu', de: '{a}/{b} Spieler' },
  w_city_is: { fa: 'شهر: {city}', en: 'City: {city}', ar: 'المدينة: {city}', tr: 'Şehir: {city}', de: 'Stadt: {city}' },
  w_accepted_list: { fa: 'پذیرفته‌شده‌ها', en: 'Accepted', ar: 'المقبولون', tr: 'Kabul edilenler', de: 'Angenommen' },
  w_remove: { fa: 'حذف', en: 'Remove', ar: 'إزالة', tr: 'Kaldır', de: 'Entfernen' },
  w_applicants: { fa: 'درخواست‌دهنده‌ها', en: 'Applicants', ar: 'المتقدمون', tr: 'Başvuranlar', de: 'Bewerber' },
  w_request_join: { fa: 'درخواست پیوستن', en: 'Request to join', ar: 'طلب الانضمام', tr: 'Katılma isteği', de: 'Beitritt anfragen' },
  w_withdraw: { fa: 'انصراف', en: 'Withdraw', ar: 'انسحاب', tr: 'Vazgeç', de: 'Zurückziehen' },
  w_withdraw_request: { fa: 'لغو درخواست', en: 'Cancel request', ar: 'إلغاء الطلب', tr: 'İsteği iptal et', de: 'Anfrage zurückziehen' },
  w_cancel_ad: { fa: 'لغو آگهی', en: 'Cancel listing', ar: 'إلغاء الإعلان', tr: 'İlanı iptal et', de: 'Anzeige absagen' },
  w_pick_venue: { fa: 'یک مکان انتخاب کن', en: 'Pick a venue', ar: 'اختر مكانًا', tr: 'Bir mekân seç', de: 'Wähle einen Ort' },
  w_enter_city: { fa: 'نام شهر رو وارد کن', en: 'Enter a city', ar: 'أدخل اسم المدينة', tr: 'Bir şehir gir', de: 'Gib eine Stadt ein' },
  w_ad_create_failed: { fa: 'خطا در ثبت آگهی', en: 'Could not post the listing', ar: 'تعذّر نشر الإعلان', tr: 'İlan yayınlanamadı', de: 'Anzeige konnte nicht erstellt werden' },
  w_new_ad: { fa: '+ آگهی جدید', en: '+ New listing', ar: '+ إعلان جديد', tr: '+ Yeni ilan', de: '+ Neue Anzeige' },
  w_min_level: { fa: 'حداقل سطح', en: 'Minimum level', ar: 'الحد الأدنى للمستوى', tr: 'En düşük seviye', de: 'Mindestniveau' },
  w_max_level: { fa: 'حداکثر سطح', en: 'Maximum level', ar: 'الحد الأقصى للمستوى', tr: 'En yüksek seviye', de: 'Höchstniveau' },
  w_players_needed: { fa: 'تعداد نفرات مورد نیاز', en: 'Players needed', ar: 'عدد اللاعبين المطلوبين', tr: 'Gereken oyuncu sayısı', de: 'Benötigte Spieler' },
  w_time: { fa: 'زمان', en: 'Time', ar: 'الوقت', tr: 'Zaman', de: 'Zeit' },
  w_court_booked: { fa: 'زمین از قبل رزرو شده؟', en: 'Is the court already booked?', ar: 'هل الملعب محجوز مسبقًا؟', tr: 'Kort önceden ayrıldı mı?', de: 'Ist der Platz schon gebucht?' },
  w_yes: { fa: 'بله', en: 'Yes', ar: 'نعم', tr: 'Evet', de: 'Ja' },
  w_no_city_only: { fa: 'نه، فقط شهر', en: 'No, just the city', ar: 'لا، المدينة فقط', tr: 'Hayır, sadece şehir', de: 'Nein, nur die Stadt' },
  w_venue: { fa: 'مکان', en: 'Venue', ar: 'المكان', tr: 'Mekân', de: 'Ort' },
  w_post_ad: { fa: 'ثبت آگهی', en: 'Post listing', ar: 'نشر الإعلان', tr: 'İlanı yayınla', de: 'Anzeige erstellen' },
  w_all: { fa: 'همه', en: 'All', ar: 'الكل', tr: 'Tümü', de: 'Alle' },
  w_ads_load_error: { fa: 'خطا در بارگذاری آگهی‌ها', en: 'Could not load listings', ar: 'تعذّر تحميل الإعلانات', tr: 'İlanlar yüklenemedi', de: 'Anzeigen konnten nicht geladen werden' },
  w_ads_none: { fa: 'آگهی‌ای پیدا نشد', en: 'No listings found', ar: 'لم يتم العثور على إعلانات', tr: 'İlan bulunamadı', de: 'Keine Anzeigen gefunden' },
  w_ads_none_hint: { fa: 'اولین نفری باش که آگهی می‌ذاره', en: 'Be the first to post one', ar: 'كن أول من ينشر إعلانًا', tr: 'İlk ilanı sen ver', de: 'Sei der Erste, der eine Anzeige erstellt' },
};
