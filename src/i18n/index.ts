/**
 * Rally i18n layer. One file by design (per project workflow):
 * locale configs + resources + engine live together and get APPENDED to.
 * Mirrors rally-i18n-architecture.md. When strings outgrow this file,
 * split into JSON per locale WITHOUT changing keys.
 */
import i18n from 'i18next';
import ICU from 'i18next-icu';
import { initReactI18next } from 'react-i18next';
import { I18nManager } from 'react-native';
import * as Localization from 'expo-localization';
import type { Script } from '@/theme/tokens';

export type LocaleId = 'en' | 'fa' | 'ar' | 'tr' | 'de';

export interface LocaleConfig {
  id: LocaleId;
  label: string;      // endonym, shown in its own script
  code: string;       // short badge
  tag: string;        // BCP-47 — drives Intl (calendar, digits, collation)
  dir: 'ltr' | 'rtl';
  script: Script;
  currency: string;
}

export const LOCALES: Record<LocaleId, LocaleConfig> = {
  en: { id: 'en', label: 'English', code: 'EN', tag: 'en-US', dir: 'ltr', script: 'latin', currency: 'USD' },
  fa: { id: 'fa', label: 'فارسی', code: 'FA', tag: 'fa-IR', dir: 'rtl', script: 'arabic', currency: 'IRR' },
  ar: { id: 'ar', label: 'العربية', code: 'AR', tag: 'ar-EG', dir: 'rtl', script: 'arabic', currency: 'AED' },
  tr: { id: 'tr', label: 'Türkçe', code: 'TR', tag: 'tr-TR', dir: 'ltr', script: 'latin', currency: 'TRY' },
  de: { id: 'de', label: 'Deutsch', code: 'DE', tag: 'de-DE', dir: 'ltr', script: 'latin', currency: 'EUR' },
};

/* ------------------------------------------------------------------ */
/* Resources — namespace: common. Keys are semantic, never English-shaped. */
/* ------------------------------------------------------------------ */
const resources = {
  en: { common: {
    chip_all: 'All', chip_ladders: 'My ladders', chip_clubs: 'My clubs',
    chip_conn: 'Connections', chip_tours: 'Tournaments',
    tab_home: 'Home', tab_alerts: 'Alerts', tab_me: 'Me',
    tab_competitions: 'Competitions', tab_explore: 'Explore',
    coming_soon: 'Coming soon',
    stage_placeholder: 'This screen ships in the next build stage.',
    language: 'Language',
    restart_needed: 'Layout direction changed — Rally will reload.',
    me_settings: 'Settings',
    /* ---- feed (stage 2) ---- */
    role_player: 'Player', role_org: 'Organizer', role_club: 'Club manager',
    winner: 'Winner', defeated: 'Defeated', vs: 'VS', share: 'Share',
    rank_move: '{name} moved up {n} positions · now #{rank}',
    kicker_challenge: 'Challenge',
    challenge_line: '{a} challenged {b}',
    rank_no: 'Rank #{n}',
    remaining: '{t} remaining to respond',
    cd_tpl: '{h}h {m}m',
    accept: 'Accept challenge', decline: 'Decline',
    accepted_line: '{a} accepted {b}\u2019s challenge',
    waiting_schedule: 'Waiting for players to schedule time and location',
    challenge_accepted_strip: 'Challenge accepted — waiting for scheduling',
    kicker_scheduled: 'Match scheduled',
    weather: '{deg}° Clear',
    add_cal: 'Add to calendar', directions: 'Directions',
    posted_event: 'Posted an event',
    spots_filled: '{filled} of {total} spots filled',
    going: 'I\u2019m participating', not_going: 'Not this time',
    youre_in: 'You\u2019re in · spot {n} of {total}',
    marked_out: 'Marked as not participating',
    poll_meta: 'Poll · Anonymous voting',
    votes: '{n} votes', ends_in: 'Ends in {n} days',
    kicker_announcement: 'Announcement', to_members: 'All members',
    kicker_news: 'Tennis world',
    news_note: 'Shown because Tennis news is on · Turn off in Settings',
    /* ---- ladder (stage 3) ---- */
    seg_rankings: 'Rankings', seg_matches: 'Matches', seg_stats: 'Stats', seg_calendar: 'Calendar',
    sport_tennis: 'Tennis', sport_padel: 'Padel', sport_pickleball: 'Pickleball',
    season_summer: 'Summer {year}',
    players_count: '{n} players',
    your_rank: 'Your rank',
    moved_up: 'Up {n} this week', moved_down: 'Down {n} this week', no_move: 'No change this week',
    rank_trend: 'Rank trend',
    col_player: 'Player', col_form: 'Form', col_pts: 'Pts',
    you_tag: 'You',
    upcoming_matches: 'Upcoming matches',
    /* ---- alerts (stage 3) ---- */
    group_new: 'New', group_earlier: 'Earlier',
    accept_generic: 'Accept',
    alert_challenge: '{name} challenged you to a match',
    alert_friend_request: '{name} sent you a friend request',
    alert_like: '{name} liked your match result',
    alert_comment: '{name} commented on your post',
    alert_mention: '{name} mentioned you in a comment',
    alert_birthday: 'It’s {name}’s birthday today',
    alert_opponent_available: '{name} is available to play this week',
    alert_reminder: 'Reminder: your match starts at {time}',
    friend_accepted_strip: '{name} is now your connection',
    /* ---- profile (stage 3) ---- */
    stat_matches: 'Matches', stat_wins: 'Wins', stat_losses: 'Losses', stat_rank: 'Rank',
    achievements_title: 'Achievements',
    ach_streak: '5-win streak', ach_champion: 'Ladder champion', ach_century: '100 matches played',
    ach_early_bird: 'Early riser', ach_social: 'Social butterfly', ach_fairplay: 'Fair play',
    week_title: 'This week',
    /* ---- activity flows (stage 4) ---- */
    you_challenged_line: 'You challenged {name}',
    waiting_response: 'Waiting for {name} to respond',
    sim_accepts: 'Simulate: opponent accepts', sim_declines: 'Simulate: opponent declines',
    schedule_now: 'Schedule match', report_score_btn: 'Report score',
    opponent_accepted_your_challenge: '{name} accepted your challenge',
    waiting_confirm: 'Waiting for {name} to confirm the score',
    sim_confirm: 'Simulate: opponent confirms',
    create_title: 'Create',
    create_report_match: 'Report a match', create_report_match_sub: 'Log a score for a match you already played',
    create_challenge: 'Challenge someone', create_challenge_sub: 'Send a ladder challenge',
    create_event: 'Create an event', create_event_sub: 'Organize a social or club session',
    create_poll: 'Create a poll', create_poll_sub: 'Ask your ladder or club a question',
    pick_opponent_title: 'Choose an opponent',
    confirm_challenge_title: 'Confirm your challenge',
    send_challenge: 'Send challenge',
    schedule_title: 'Schedule vs {name}',
    pick_day: 'Day', pick_time: 'Time', pick_venue: 'Venue', pick_court: 'Court',
    schedule_conflict: 'This slot is already booked — pick another time or court',
    confirm_schedule: 'Confirm schedule',
    report_score_title: 'Report score vs {name}',
    set_no: 'Set {n}', add_set: 'Add set', submit_score: 'Submit score',
    /* ---- topbar v2 (account sheet / messages stubs) ---- */
    messages_title: 'Messages', account_title: 'Account',
    switch_role_label: 'Switch role',
    /* ---- competitions tab shell (v2) ---- */
    needs_you_title: 'Needs you', needs_you_empty: 'You’re all caught up',
    playing_title: 'Playing',
    organizing_title: 'Organizing', organizing_pulse: '{n} unscheduled fixtures',
    discover_title: 'Discover competitions',
    history_title: 'History', history_empty: 'No past competitions yet',
    fmt_all: 'All', fmt_ladders: 'Ladders', fmt_tournaments: 'Tournaments',
    fmt_leagues: 'Leagues', fmt_team: 'Team', fmt_box: 'Box',
  }},
  fa: { common: {
    chip_all: 'همه', chip_ladders: 'نردبان‌های من', chip_clubs: 'باشگاه‌های من',
    chip_conn: 'دوستان', chip_tours: 'تورنمنت‌ها',
    tab_home: 'خانه', tab_alerts: 'اعلان‌ها', tab_me: 'من',
    tab_competitions: 'مسابقات', tab_explore: 'کاوش',
    coming_soon: 'به‌زودی',
    stage_placeholder: 'این صفحه در مرحله بعدی ساخته می‌شود.',
    language: 'زبان',
    restart_needed: 'جهت چیدمان تغییر کرد — Rally دوباره بارگذاری می‌شود.',
    me_settings: 'تنظیمات',
    /* ---- feed (stage 2) ---- */
    role_player: 'بازیکن', role_org: 'برگزارکننده', role_club: 'مدیر باشگاه',
    winner: 'برنده', defeated: 'بازنده', vs: 'مقابل', share: 'اشتراک‌گذاری',
    rank_move: '{name}\u200F {n} پله صعود کرد · اکنون رتبه {rank}',
    kicker_challenge: 'چالش',
    challenge_line: '{a}\u200F {b} را به چالش دعوت کرد',
    rank_no: 'رتبه {n}',
    remaining: '{t} تا پایان مهلت پاسخ',
    cd_tpl: '{h} ساعت و {m} دقیقه',
    accept: 'پذیرفتن چالش', decline: 'رد کردن',
    accepted_line: '{a}\u200F چالش {b} را پذیرفت',
    waiting_schedule: 'در انتظار تعیین زمان و مکان توسط بازیکنان',
    challenge_accepted_strip: 'چالش پذیرفته شد — در انتظار زمان‌بندی',
    kicker_scheduled: 'بازی زمان‌بندی شد',
    weather: '{deg}° صاف',
    add_cal: 'افزودن به تقویم', directions: 'مسیریابی',
    posted_event: 'یک رویداد منتشر کرد',
    spots_filled: '{filled} از {total} جای خالی پر شده',
    going: 'شرکت می‌کنم', not_going: 'این بار نه',
    youre_in: 'ثبت شدی · جایگاه {n} از {total}',
    marked_out: 'به‌عنوان غایب ثبت شد',
    poll_meta: 'نظرسنجی · رأی‌گیری ناشناس',
    votes: '{n} رأی', ends_in: 'تا {n} روز دیگر پایان می‌یابد',
    kicker_announcement: 'اطلاعیه', to_members: 'همه اعضا',
    kicker_news: 'دنیای تنیس',
    news_note: 'چون «اخبار تنیس» فعال است نمایش داده می‌شود · در تنظیمات خاموشش کن',
    /* ---- ladder (stage 3) ---- */
    seg_rankings: 'رده‌بندی', seg_matches: 'بازی‌ها', seg_stats: 'آمار', seg_calendar: 'تقویم',
    sport_tennis: 'تنیس', sport_padel: 'پادل', sport_pickleball: 'پیکل‌بال',
    season_summer: 'تابستان {year}',
    players_count: '{n} بازیکن',
    your_rank: 'رتبه شما',
    moved_up: 'این هفته {n} پله صعود', moved_down: 'این هفته {n} پله سقوط', no_move: 'این هفته بدون تغییر',
    rank_trend: 'روند رتبه',
    col_player: 'بازیکن', col_form: 'فرم', col_pts: 'امتیاز',
    you_tag: 'شما',
    upcoming_matches: 'بازی‌های پیش رو',
    /* ---- alerts (stage 3) ---- */
    group_new: 'جدید', group_earlier: 'قبل‌تر',
    accept_generic: 'پذیرفتن',
    alert_challenge: '{name}‏ شما را به چالش دعوت کرد',
    alert_friend_request: '{name}‏ برای شما درخواست دوستی فرستاد',
    alert_like: '{name}‏ نتیجه بازی شما را پسندید',
    alert_comment: '{name}‏ روی پست شما نظر داد',
    alert_mention: '{name}‏ شما را در نظری منشن کرد',
    alert_birthday: 'امروز تولد {name}‏ است',
    alert_opponent_available: '{name}‏ این هفته برای بازی در دسترس است',
    alert_reminder: 'یادآوری: بازی شما ساعت {time} شروع می‌شود',
    friend_accepted_strip: '{name}‏ اکنون یکی از ارتباطات شماست',
    /* ---- profile (stage 3) ---- */
    stat_matches: 'بازی‌ها', stat_wins: 'برد', stat_losses: 'باخت', stat_rank: 'رتبه',
    achievements_title: 'دستاوردها',
    ach_streak: '۵ برد متوالی', ach_champion: 'قهرمان نردبان', ach_century: '۱۰۰ بازی انجام‌شده',
    ach_early_bird: 'زودهنگام', ach_social: 'اجتماعی', ach_fairplay: 'بازی جوانمردانه',
    week_title: 'این هفته',
    /* ---- activity flows (stage 4) ---- */
    you_challenged_line: 'شما {name}‏ را به چالش دعوت کردید',
    waiting_response: 'در انتظار پاسخ {name}‏',
    sim_accepts: 'شبیه‌سازی: حریف پذیرفت', sim_declines: 'شبیه‌سازی: حریف رد کرد',
    schedule_now: 'زمان‌بندی بازی', report_score_btn: 'ثبت نتیجه',
    opponent_accepted_your_challenge: '{name}‏ چالش شما را پذیرفت',
    waiting_confirm: 'در انتظار تأیید نتیجه توسط {name}‏',
    sim_confirm: 'شبیه‌سازی: حریف تأیید کرد',
    create_title: 'ایجاد',
    create_report_match: 'ثبت یک بازی', create_report_match_sub: 'نتیجه بازی‌ای که قبلاً انجام دادی را ثبت کن',
    create_challenge: 'به چالش دعوت کن', create_challenge_sub: 'یک چالش نردبانی بفرست',
    create_event: 'ایجاد رویداد', create_event_sub: 'یک نشست اجتماعی یا باشگاهی برگزار کن',
    create_poll: 'ایجاد نظرسنجی', create_poll_sub: 'از اعضای نردبان یا باشگاهت سؤال بپرس',
    pick_opponent_title: 'انتخاب حریف',
    confirm_challenge_title: 'تأیید چالش شما',
    send_challenge: 'ارسال چالش',
    schedule_title: 'زمان‌بندی مقابل {name}',
    pick_day: 'روز', pick_time: 'ساعت', pick_venue: 'مکان', pick_court: 'زمین',
    schedule_conflict: 'این زمان قبلاً رزرو شده — زمان یا زمین دیگری انتخاب کن',
    confirm_schedule: 'تأیید زمان‌بندی',
    report_score_title: 'ثبت نتیجه مقابل {name}',
    set_no: 'ست {n}', add_set: 'افزودن ست', submit_score: 'ثبت نتیجه',
    /* ---- topbar v2 (account sheet / messages stubs) ---- */
    messages_title: 'پیام‌ها', account_title: 'حساب کاربری',
    switch_role_label: 'تغییر نقش',
    /* ---- competitions tab shell (v2) ---- */
    needs_you_title: 'نیازمند اقدام شما', needs_you_empty: 'کاری برایت باقی نمانده',
    playing_title: 'در حال بازی',
    organizing_title: 'برگزاری', organizing_pulse: '{n} بازی زمان‌بندی‌نشده',
    discover_title: 'کشف مسابقات',
    history_title: 'تاریخچه', history_empty: 'هنوز مسابقه‌ای در تاریخچه نیست',
    fmt_all: 'همه', fmt_ladders: 'نردبان‌ها', fmt_tournaments: 'تورنمنت‌ها',
    fmt_leagues: 'لیگ‌ها', fmt_team: 'تیمی', fmt_box: 'باکس',
  }},
  ar: { common: {
    chip_all: 'الكل', chip_ladders: 'سلالمي', chip_clubs: 'أنديتي',
    chip_conn: 'الأصدقاء', chip_tours: 'البطولات',
    tab_home: 'الرئيسية', tab_alerts: 'الإشعارات', tab_me: 'أنا',
    tab_competitions: 'المسابقات', tab_explore: 'استكشاف',
    coming_soon: 'قريبًا',
    stage_placeholder: 'تُبنى هذه الشاشة في المرحلة التالية.',
    language: 'اللغة',
    restart_needed: 'تغيّر اتجاه التخطيط — سيُعاد تحميل Rally.',
    me_settings: 'الإعدادات',
    /* ---- feed (stage 2) ---- */
    role_player: 'لاعب', role_org: 'منظِّم', role_club: 'مدير النادي',
    winner: 'الفائز', defeated: 'الخاسر', vs: 'ضد', share: 'مشاركة',
    rank_move: 'صعد {name} {n} مراكز · الآن في المركز {rank}',
    kicker_challenge: 'تحدٍّ',
    challenge_line: 'قام {a} بتحدّي {b}',
    rank_no: 'المركز {n}',
    remaining: 'متبقٍّ {t} للرد',
    cd_tpl: '{h} س {m} د',
    accept: 'قبول التحدي', decline: 'رفض',
    accepted_line: 'قبل {a} تحدّي {b}',
    waiting_schedule: 'بانتظار تحديد الوقت والمكان من اللاعبين',
    challenge_accepted_strip: 'تم قبول التحدي — بانتظار الجدولة',
    kicker_scheduled: 'تمت جدولة المباراة',
    weather: '{deg}° صحو',
    add_cal: 'أضِف إلى التقويم', directions: 'الاتجاهات',
    posted_event: 'نشر فعالية',
    spots_filled: 'اكتمل {filled} من {total} أماكن',
    going: 'سأشارك', not_going: 'ليس هذه المرة',
    youre_in: 'تم تسجيلك · المكان {n} من {total}',
    marked_out: 'تم تسجيلك كغير مشارك',
    poll_meta: 'استطلاع · تصويت مجهول',
    votes: '{n} صوت', ends_in: 'ينتهي خلال {n} أيام',
    kicker_announcement: 'إعلان', to_members: 'جميع الأعضاء',
    kicker_news: 'عالم التنس',
    news_note: 'يظهر لأن أخبار التنس مفعّلة · أوقفها من الإعدادات',
    /* ---- ladder (stage 3) ---- */
    seg_rankings: 'الترتيب', seg_matches: 'المباريات', seg_stats: 'الإحصاءات', seg_calendar: 'التقويم',
    sport_tennis: 'التنس', sport_padel: 'البادل', sport_pickleball: 'البيكل بول',
    season_summer: 'صيف {year}',
    players_count: '{n} لاعب',
    your_rank: 'ترتيبك',
    moved_up: 'صعد {n} هذا الأسبوع', moved_down: 'تراجع {n} هذا الأسبوع', no_move: 'لا تغيير هذا الأسبوع',
    rank_trend: 'مسار الترتيب',
    col_player: 'اللاعب', col_form: 'الأداء', col_pts: 'النقاط',
    you_tag: 'أنت',
    upcoming_matches: 'المباريات القادمة',
    /* ---- alerts (stage 3) ---- */
    group_new: 'جديد', group_earlier: 'سابقًا',
    accept_generic: 'قبول',
    alert_challenge: 'تحداك {name}',
    alert_friend_request: 'أرسل لك {name} طلب صداقة',
    alert_like: 'أعجب {name} بنتيجة مباراتك',
    alert_comment: 'علّق {name} على منشورك',
    alert_mention: 'ذكرك {name} في تعليق',
    alert_birthday: 'اليوم عيد ميلاد {name}',
    alert_opponent_available: '{name} متاح للعب هذا الأسبوع',
    alert_reminder: 'تذكير: تبدأ مباراتك الساعة {time}',
    friend_accepted_strip: 'أصبح {name} الآن من اتصالاتك',
    /* ---- profile (stage 3) ---- */
    stat_matches: 'المباريات', stat_wins: 'الفوز', stat_losses: 'الخسارة', stat_rank: 'الترتيب',
    achievements_title: 'الإنجازات',
    ach_streak: '5 انتصارات متتالية', ach_champion: 'بطل السلم', ach_century: '100 مباراة ملعوبة',
    ach_early_bird: 'مستيقظ باكرًا', ach_social: 'اجتماعي', ach_fairplay: 'اللعب النظيف',
    week_title: 'هذا الأسبوع',
    /* ---- activity flows (stage 4) ---- */
    you_challenged_line: 'تحديت {name}',
    waiting_response: 'بانتظار رد {name}',
    sim_accepts: 'محاكاة: الخصم وافق', sim_declines: 'محاكاة: الخصم رفض',
    schedule_now: 'حدد موعد المباراة', report_score_btn: 'تسجيل النتيجة',
    opponent_accepted_your_challenge: 'قبل {name} تحديك',
    waiting_confirm: 'بانتظار تأكيد {name} للنتيجة',
    sim_confirm: 'محاكاة: الخصم أكّد',
    create_title: 'إنشاء',
    create_report_match: 'تسجيل مباراة', create_report_match_sub: 'سجّل نتيجة مباراة لعبتها بالفعل',
    create_challenge: 'تحدَّ لاعبًا', create_challenge_sub: 'أرسل تحديًا في السلم',
    create_event: 'إنشاء فعالية', create_event_sub: 'نظّم لقاءً اجتماعيًا أو ناديًا',
    create_poll: 'إنشاء استطلاع', create_poll_sub: 'اطرح سؤالًا على سلمك أو ناديك',
    pick_opponent_title: 'اختر الخصم',
    confirm_challenge_title: 'تأكيد التحدي',
    send_challenge: 'إرسال التحدي',
    schedule_title: 'جدولة مباراة ضد {name}',
    pick_day: 'اليوم', pick_time: 'الوقت', pick_venue: 'المكان', pick_court: 'الملعب',
    schedule_conflict: 'هذا الموعد محجوز مسبقًا — اختر وقتًا أو ملعبًا آخر',
    confirm_schedule: 'تأكيد الموعد',
    report_score_title: 'تسجيل النتيجة ضد {name}',
    set_no: 'المجموعة {n}', add_set: 'إضافة مجموعة', submit_score: 'إرسال النتيجة',
    /* ---- topbar v2 (account sheet / messages stubs) ---- */
    messages_title: 'الرسائل', account_title: 'الحساب',
    switch_role_label: 'تبديل الدور',
    /* ---- competitions tab shell (v2) ---- */
    needs_you_title: 'بانتظارك', needs_you_empty: 'لا يوجد ما ينتظرك الآن',
    playing_title: 'أشارك فيها',
    organizing_title: 'أنظّمها', organizing_pulse: '{n} مباريات غير مجدولة',
    discover_title: 'اكتشف مسابقات',
    history_title: 'السجل', history_empty: 'لا توجد مسابقات سابقة بعد',
    fmt_all: 'الكل', fmt_ladders: 'السلالم', fmt_tournaments: 'البطولات',
    fmt_leagues: 'الدوريات', fmt_team: 'الفرق', fmt_box: 'بوكس',
  }},
  tr: { common: {
    chip_all: 'Tümü', chip_ladders: 'Merdivenlerim', chip_clubs: 'Kulüplerim',
    chip_conn: 'Bağlantılar', chip_tours: 'Turnuvalar',
    tab_home: 'Ana sayfa', tab_alerts: 'Bildirimler', tab_me: 'Ben',
    tab_competitions: 'Yarışmalar', tab_explore: 'Keşfet',
    coming_soon: 'Çok yakında',
    stage_placeholder: 'Bu ekran bir sonraki aşamada geliyor.',
    language: 'Dil',
    restart_needed: 'Düzen yönü değişti — Rally yeniden yüklenecek.',
    me_settings: 'Ayarlar',
    /* ---- feed (stage 2) ---- */
    role_player: 'Oyuncu', role_org: 'Organizatör', role_club: 'Kulüp yöneticisi',
    winner: 'Kazanan', defeated: 'Kaybeden', vs: 'VS', share: 'Paylaş',
    rank_move: '{name} {n} sıra yükseldi · şimdi {rank}. sırada',
    kicker_challenge: 'Meydan okuma',
    challenge_line: '{a}, {b} oyuncusuna meydan okudu',
    rank_no: '{n}. sıra',
    remaining: 'Yanıt için {t} kaldı',
    cd_tpl: '{h} sa {m} dk',
    accept: 'Meydan okumayı kabul et', decline: 'Reddet',
    accepted_line: '{a}, {b} oyuncusunun meydan okumasını kabul etti',
    waiting_schedule: 'Oyuncuların zaman ve yer belirlemesi bekleniyor',
    challenge_accepted_strip: 'Meydan okuma kabul edildi — planlama bekleniyor',
    kicker_scheduled: 'Maç planlandı',
    weather: '{deg}° Açık',
    add_cal: 'Takvime ekle', directions: 'Yol tarifi',
    posted_event: 'Bir etkinlik paylaştı',
    spots_filled: '{total} yerden {filled} doldu',
    going: 'Katılıyorum', not_going: 'Bu sefer değil',
    youre_in: 'Kaydoldun · {total} yerden {n}.',
    marked_out: 'Katılmayacak olarak işaretlendi',
    poll_meta: 'Anket · Anonim oylama',
    votes: '{n} oy', ends_in: '{n} gün içinde bitiyor',
    kicker_announcement: 'Duyuru', to_members: 'Tüm üyeler',
    kicker_news: 'Tenis dünyası',
    news_note: 'Tenis haberleri açık olduğu için gösteriliyor · Ayarlardan kapat',
    /* ---- ladder (stage 3) ---- */
    seg_rankings: 'Sıralama', seg_matches: 'Maçlar', seg_stats: 'İstatistikler', seg_calendar: 'Takvim',
    sport_tennis: 'Tenis', sport_padel: 'Padel', sport_pickleball: 'Pickleball',
    season_summer: '{year} Yazı',
    players_count: '{n} oyuncu',
    your_rank: 'Sıralamanız',
    moved_up: 'Bu hafta {n} sıra yükseldi', moved_down: 'Bu hafta {n} sıra düştü', no_move: 'Bu hafta değişiklik yok',
    rank_trend: 'Sıralama eğilimi',
    col_player: 'Oyuncu', col_form: 'Form', col_pts: 'Puan',
    you_tag: 'Sen',
    upcoming_matches: 'Yaklaşan maçlar',
    /* ---- alerts (stage 3) ---- */
    group_new: 'Yeni', group_earlier: 'Daha önce',
    accept_generic: 'Kabul et',
    alert_challenge: '{name} sana meydan okudu',
    alert_friend_request: '{name} sana arkadaşlık isteği gönderdi',
    alert_like: '{name} maç sonucunu beğendi',
    alert_comment: '{name} gönderine yorum yaptı',
    alert_mention: '{name} bir yorumda senden bahsetti',
    alert_birthday: 'Bugün {name} doğum günü',
    alert_opponent_available: '{name} bu hafta oynamak için müsait',
    alert_reminder: 'Hatırlatma: maçın {time} saatinde başlıyor',
    friend_accepted_strip: '{name} artık bağlantın',
    /* ---- profile (stage 3) ---- */
    stat_matches: 'Maçlar', stat_wins: 'Galibiyet', stat_losses: 'Mağlubiyet', stat_rank: 'Sıralama',
    achievements_title: 'Başarılar',
    ach_streak: '5 maçlık galibiyet serisi', ach_champion: 'Merdiven şampiyonu', ach_century: '100 maç oynandı',
    ach_early_bird: 'Erken kalkan', ach_social: 'Sosyal kelebek', ach_fairplay: 'Fair play',
    week_title: 'Bu hafta',
    /* ---- activity flows (stage 4) ---- */
    you_challenged_line: '{name} oyuncusuna meydan okudun',
    waiting_response: '{name} oyuncusunun yanıtı bekleniyor',
    sim_accepts: 'Simülasyon: rakip kabul etti', sim_declines: 'Simülasyon: rakip reddetti',
    schedule_now: 'Maçı planla', report_score_btn: 'Skoru bildir',
    opponent_accepted_your_challenge: '{name} meydan okumanı kabul etti',
    waiting_confirm: '{name} oyuncusunun skoru onaylaması bekleniyor',
    sim_confirm: 'Simülasyon: rakip onayladı',
    create_title: 'Oluştur',
    create_report_match: 'Maç bildir', create_report_match_sub: 'Zaten oynadığın bir maçın skorunu gir',
    create_challenge: 'Birine meydan oku', create_challenge_sub: 'Bir merdiven meydan okuması gönder',
    create_event: 'Etkinlik oluştur', create_event_sub: 'Sosyal veya kulüp buluşması düzenle',
    create_poll: 'Anket oluştur', create_poll_sub: 'Merdivenine veya kulübüne bir soru sor',
    pick_opponent_title: 'Rakip seç',
    confirm_challenge_title: 'Meydan okumanı onayla',
    send_challenge: 'Meydan okumayı gönder',
    schedule_title: '{name} ile planla',
    pick_day: 'Gün', pick_time: 'Saat', pick_venue: 'Mekan', pick_court: 'Kort',
    schedule_conflict: 'Bu saat zaten dolu — başka bir saat veya kort seç',
    confirm_schedule: 'Planı onayla',
    report_score_title: '{name} maçının skorunu bildir',
    set_no: '{n}. set', add_set: 'Set ekle', submit_score: 'Skoru gönder',
    /* ---- topbar v2 (account sheet / messages stubs) ---- */
    messages_title: 'Mesajlar', account_title: 'Hesap',
    switch_role_label: 'Rolü değiştir',
    /* ---- competitions tab shell (v2) ---- */
    needs_you_title: 'Senden bekleyenler', needs_you_empty: 'Bekleyen bir şey yok',
    playing_title: 'Oynadıkların',
    organizing_title: 'Organize ettiklerin', organizing_pulse: '{n} planlanmamış maç',
    discover_title: 'Yarışmaları keşfet',
    history_title: 'Geçmiş', history_empty: 'Henüz geçmiş bir yarışma yok',
    fmt_all: 'Tümü', fmt_ladders: 'Merdivenler', fmt_tournaments: 'Turnuvalar',
    fmt_leagues: 'Ligler', fmt_team: 'Takım', fmt_box: 'Box',
  }},
  de: { common: {
    chip_all: 'Alle', chip_ladders: 'Meine Ranglisten', chip_clubs: 'Meine Vereine',
    chip_conn: 'Kontakte', chip_tours: 'Turniere',
    tab_home: 'Start', tab_alerts: 'Mitteilungen', tab_me: 'Ich',
    tab_competitions: 'Wettbewerbe', tab_explore: 'Entdecken',
    coming_soon: 'Bald verfügbar',
    stage_placeholder: 'Dieser Bildschirm kommt in der nächsten Stufe.',
    language: 'Sprache',
    restart_needed: 'Layoutrichtung geändert — Rally wird neu geladen.',
    me_settings: 'Einstellungen',
    /* ---- feed (stage 2) ---- */
    role_player: 'Spieler', role_org: 'Veranstalter', role_club: 'Vereinsleitung',
    winner: 'Sieger', defeated: 'Besiegt', vs: 'VS', share: 'Teilen',
    rank_move: '{name} ist {n} Plätze aufgestiegen · jetzt Platz {rank}',
    kicker_challenge: 'Forderung',
    challenge_line: '{a} hat {b} gefordert',
    rank_no: 'Platz {n}',
    remaining: 'Noch {t} zum Antworten',
    cd_tpl: '{h} Std. {m} Min.',
    accept: 'Forderung annehmen', decline: 'Ablehnen',
    accepted_line: '{a} hat die Forderung von {b} angenommen',
    waiting_schedule: 'Warten auf Termin- und Platzabsprache der Spieler',
    challenge_accepted_strip: 'Forderung angenommen — Terminierung ausstehend',
    kicker_scheduled: 'Match angesetzt',
    weather: '{deg}° Klar',
    add_cal: 'Zum Kalender hinzufügen', directions: 'Route',
    posted_event: 'Hat ein Event veröffentlicht',
    spots_filled: '{filled} von {total} Plätzen belegt',
    going: 'Ich bin dabei', not_going: 'Diesmal nicht',
    youre_in: 'Du bist dabei · Platz {n} von {total}',
    marked_out: 'Als nicht teilnehmend markiert',
    poll_meta: 'Umfrage · Anonyme Abstimmung',
    votes: '{n} Stimmen', ends_in: 'Endet in {n} Tagen',
    kicker_announcement: 'Ankündigung', to_members: 'Alle Mitglieder',
    kicker_news: 'Tenniswelt',
    news_note: 'Wird angezeigt, weil Tennis-News aktiviert sind · In den Einstellungen ausschaltbar',
    /* ---- ladder (stage 3) ---- */
    seg_rankings: 'Rangliste', seg_matches: 'Spiele', seg_stats: 'Statistiken', seg_calendar: 'Kalender',
    sport_tennis: 'Tennis', sport_padel: 'Padel', sport_pickleball: 'Pickleball',
    season_summer: 'Sommer {year}',
    players_count: '{n} Spieler',
    your_rank: 'Dein Rang',
    moved_up: 'Diese Woche {n} Plätze aufgestiegen', moved_down: 'Diese Woche {n} Plätze abgestiegen', no_move: 'Diese Woche keine Veränderung',
    rank_trend: 'Rangverlauf',
    col_player: 'Spieler', col_form: 'Form', col_pts: 'Pkt.',
    you_tag: 'Du',
    upcoming_matches: 'Anstehende Spiele',
    /* ---- alerts (stage 3) ---- */
    group_new: 'Neu', group_earlier: 'Früher',
    accept_generic: 'Annehmen',
    alert_challenge: '{name} hat dich gefordert',
    alert_friend_request: '{name} hat dir eine Kontaktanfrage gesendet',
    alert_like: '{name} gefällt dein Matchergebnis',
    alert_comment: '{name} hat deinen Beitrag kommentiert',
    alert_mention: '{name} hat dich in einem Kommentar erwähnt',
    alert_birthday: '{name} hat heute Geburtstag',
    alert_opponent_available: '{name} ist diese Woche zum Spielen verfügbar',
    alert_reminder: 'Erinnerung: Dein Match beginnt um {time}',
    friend_accepted_strip: '{name} ist jetzt dein Kontakt',
    /* ---- profile (stage 3) ---- */
    stat_matches: 'Spiele', stat_wins: 'Siege', stat_losses: 'Niederlagen', stat_rank: 'Rang',
    achievements_title: 'Erfolge',
    ach_streak: '5 Siege in Folge', ach_champion: 'Ranglisten-Champion', ach_century: '100 Spiele absolviert',
    ach_early_bird: 'Frühaufsteher', ach_social: 'Geselliger Typ', ach_fairplay: 'Fairplay',
    week_title: 'Diese Woche',
    /* ---- activity flows (stage 4) ---- */
    you_challenged_line: 'Du hast {name} gefordert',
    waiting_response: 'Warten auf Antwort von {name}',
    sim_accepts: 'Simulation: Gegner nimmt an', sim_declines: 'Simulation: Gegner lehnt ab',
    schedule_now: 'Match terminieren', report_score_btn: 'Ergebnis melden',
    opponent_accepted_your_challenge: '{name} hat deine Forderung angenommen',
    waiting_confirm: 'Warten auf Bestätigung des Ergebnisses von {name}',
    sim_confirm: 'Simulation: Gegner bestätigt',
    create_title: 'Erstellen',
    create_report_match: 'Match melden', create_report_match_sub: 'Ergebnis eines bereits gespielten Matches eintragen',
    create_challenge: 'Jemanden fordern', create_challenge_sub: 'Eine Ranglisten-Forderung senden',
    create_event: 'Event erstellen', create_event_sub: 'Ein soziales Treffen oder Vereinsevent organisieren',
    create_poll: 'Umfrage erstellen', create_poll_sub: 'Deiner Rangliste oder deinem Verein eine Frage stellen',
    pick_opponent_title: 'Gegner auswählen',
    confirm_challenge_title: 'Deine Forderung bestätigen',
    send_challenge: 'Forderung senden',
    schedule_title: 'Termin gegen {name}',
    pick_day: 'Tag', pick_time: 'Uhrzeit', pick_venue: 'Ort', pick_court: 'Platz',
    schedule_conflict: 'Dieser Termin ist bereits belegt — wähle eine andere Zeit oder einen anderen Platz',
    confirm_schedule: 'Termin bestätigen',
    report_score_title: 'Ergebnis gegen {name} melden',
    set_no: 'Satz {n}', add_set: 'Satz hinzufügen', submit_score: 'Ergebnis senden',
    /* ---- topbar v2 (account sheet / messages stubs) ---- */
    messages_title: 'Nachrichten', account_title: 'Konto',
    switch_role_label: 'Rolle wechseln',
    /* ---- competitions tab shell (v2) ---- */
    needs_you_title: 'Für dich', needs_you_empty: 'Alles erledigt',
    playing_title: 'Aktive Wettbewerbe',
    organizing_title: 'Organisiert von dir', organizing_pulse: '{n} unverplante Spiele',
    discover_title: 'Wettbewerbe entdecken',
    history_title: 'Verlauf', history_empty: 'Noch keine vergangenen Wettbewerbe',
    fmt_all: 'Alle', fmt_ladders: 'Ranglisten', fmt_tournaments: 'Turniere',
    fmt_leagues: 'Ligen', fmt_team: 'Team', fmt_box: 'Box',
  }},
} as const;

/* ------------------------------------------------------------------ */

export function detectInitialLocale(): LocaleId {
  const device = Localization.getLocales()[0]?.languageCode ?? 'en';
  return (Object.keys(LOCALES) as LocaleId[]).includes(device as LocaleId)
    ? (device as LocaleId)
    : 'en';
}

export function currentLocale(): LocaleConfig {
  return LOCALES[(i18n.language as LocaleId) ?? 'en'] ?? LOCALES.en;
}

/** Intl helpers — ALWAYS go through these; never concatenate numbers/dates. */
export const fmtNum = (v: number, opts?: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat(currentLocale().tag, opts).format(v);
export const fmtDate = (d: Date, opts?: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(currentLocale().tag, opts).format(d);
export const fmtRel = (value: number, unit: Intl.RelativeTimeFormatUnit) =>
  new Intl.RelativeTimeFormat(currentLocale().tag, { numeric: 'auto', style: 'short' }).format(value, unit);

/**
 * Switch language. If writing direction changes, RN needs forceRTL + reload;
 * caller shows t('restart_needed') and triggers Updates.reloadAsync().
 * Returns true when a reload is required.
 */
export async function setLocale(id: LocaleId): Promise<boolean> {
  const next = LOCALES[id];
  await i18n.changeLanguage(id);
  const needsFlip = (next.dir === 'rtl') !== I18nManager.isRTL;
  if (needsFlip) {
    I18nManager.allowRTL(next.dir === 'rtl');
    I18nManager.forceRTL(next.dir === 'rtl');
  }
  return needsFlip;
}

i18n
  .use(ICU)
  .use(initReactI18next)
  .init({
    resources,
    lng: detectInitialLocale(),
    fallbackLng: 'en',
    defaultNS: 'common',
    interpolation: { escapeValue: false },
    returnNull: false,
  });

export default i18n;
