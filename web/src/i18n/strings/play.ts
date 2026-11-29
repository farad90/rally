import type { StringTable } from './types';

/** Challenges, result reporting + score validation, profile editing, user picker. */
export const play: StringTable = {
  /* ---- shared small words ---- */
  w_comments_load_error: { fa: 'نظرها بارگذاری نشدند — دوباره امتحان کن', en: 'Could not load comments — try again', ar: 'تعذّر تحميل التعليقات — حاول مجددًا', tr: 'Yorumlar yüklenemedi — tekrar dene', de: 'Kommentare konnten nicht geladen werden — erneut versuchen' },
  w_action_failed: { fa: 'انجام نشد — دوباره امتحان کن', en: 'That didn’t work — try again', ar: 'لم تتم العملية — حاول مجددًا', tr: 'İşlem başarısız — tekrar dene', de: 'Das hat nicht geklappt — bitte erneut versuchen' },
  w_save: { fa: 'ذخیره', en: 'Save', ar: 'حفظ', tr: 'Kaydet', de: 'Speichern' },
  w_cancel: { fa: 'انصراف', en: 'Cancel', ar: 'إلغاء', tr: 'İptal', de: 'Abbrechen' },
  w_change: { fa: 'تغییر', en: 'Change', ar: 'تغيير', tr: 'Değiştir', de: 'Ändern' },
  w_unit_set: { fa: 'ست', en: 'set', ar: 'شوط', tr: 'set', de: 'Satz' },
  w_unit_game: { fa: 'گیم', en: 'game', ar: 'مباراة', tr: 'oyun', de: 'Spiel' },

  /* ---- user picker ---- */
  w_user_none_found: { fa: 'کسی پیدا نشد', en: 'No one found', ar: 'لم يتم العثور على أحد', tr: 'Kimse bulunamadı', de: 'Niemand gefunden' },

  /* ---- challenges ---- */
  w_challenges_title: { fa: 'چالش‌های من', en: 'My challenges', ar: 'تحدياتي', tr: 'Meydan okumalarım', de: 'Meine Forderungen' },
  w_challenges_empty: { fa: 'چالشی نداری', en: 'No challenges', ar: 'لا توجد تحديات', tr: 'Meydan okuma yok', de: 'Keine Forderungen' },
  w_challenges_empty_hint: { fa: 'از صفحه یک لیگ، به حریف چالش بده', en: 'Challenge an opponent from a league page', ar: 'تحدَّ خصمًا من صفحة دوري', tr: 'Bir lig sayfasından rakibe meydan oku', de: 'Fordere einen Gegner auf einer Ligaseite heraus' },
  w_challenge_status_pending: { fa: 'در انتظار پاسخ', en: 'Awaiting reply', ar: 'بانتظار الرد', tr: 'Yanıt bekliyor', de: 'Wartet auf Antwort' },
  w_challenge_status_accepted: { fa: 'پذیرفته‌شده', en: 'Accepted', ar: 'مقبول', tr: 'Kabul edildi', de: 'Angenommen' },
  w_challenge_status_declined: { fa: 'رد شده', en: 'Declined', ar: 'مرفوض', tr: 'Reddedildi', de: 'Abgelehnt' },
  w_challenge_status_expired: { fa: 'منقضی شده', en: 'Expired', ar: 'منتهي', tr: 'Süresi doldu', de: 'Abgelaufen' },
  w_challenge_status_cancelled: { fa: 'لغو شده', en: 'Cancelled', ar: 'ملغى', tr: 'İptal edildi', de: 'Abgebrochen' },
  w_challenge_respond_failed: { fa: 'خطا در پاسخ به چالش', en: 'Could not respond to the challenge', ar: 'تعذّر الرد على التحدي', tr: 'Meydan okumaya yanıt verilemedi', de: 'Antwort auf die Forderung fehlgeschlagen' },
  w_challenge_cancel_failed: { fa: 'خطا در لغو چالش', en: 'Could not cancel the challenge', ar: 'تعذّر إلغاء التحدي', tr: 'Meydan okuma iptal edilemedi', de: 'Forderung konnte nicht abgebrochen werden' },
  w_opponent: { fa: 'حریف', en: 'Opponent', ar: 'الخصم', tr: 'Rakip', de: 'Gegner' },
  w_challenge_incoming: { fa: 'چالش دریافتی', en: 'Incoming challenge', ar: 'تحدٍّ وارد', tr: 'Gelen meydan okuma', de: 'Eingehende Forderung' },
  w_challenge_outgoing: { fa: 'چالش ارسالی', en: 'Sent challenge', ar: 'تحدٍّ مرسل', tr: 'Gönderilen meydan okuma', de: 'Gesendete Forderung' },
  w_accept: { fa: 'پذیرفتن', en: 'Accept', ar: 'قبول', tr: 'Kabul et', de: 'Annehmen' },
  w_decline: { fa: 'رد کردن', en: 'Decline', ar: 'رفض', tr: 'Reddet', de: 'Ablehnen' },
  w_challenge_cancel_btn: { fa: 'لغو چالش', en: 'Cancel challenge', ar: 'إلغاء التحدي', tr: 'Meydan okumayı iptal et', de: 'Forderung zurückziehen' },
  w_report_or_view: { fa: 'ثبت / مشاهده نتیجه', en: 'Report / view result', ar: 'تسجيل / عرض النتيجة', tr: 'Sonucu gir / gör', de: 'Ergebnis melden / ansehen' },

  /* ---- edit profile ---- */
  w_edit_profile_title: { fa: 'ویرایش پروفایل', en: 'Edit profile', ar: 'تعديل الملف الشخصي', tr: 'Profili düzenle', de: 'Profil bearbeiten' },
  w_name_required: { fa: 'نام رو وارد کن', en: 'Enter your name', ar: 'أدخل اسمك', tr: 'Adını gir', de: 'Gib deinen Namen ein' },
  w_name: { fa: 'نام', en: 'Name', ar: 'الاسم', tr: 'Ad', de: 'Name' },
  w_bio: { fa: 'بیوگرافی', en: 'Bio', ar: 'نبذة', tr: 'Biyografi', de: 'Bio' },

  /* ---- report result ---- */
  w_preset_standard: { fa: 'دو ست از سه ست، ست سوم کامل', en: 'Best of 3 sets, full third set', ar: 'أفضل 3 أشواط، الشوط الثالث كامل', tr: '3 setin 2’si, tam üçüncü set', de: 'Best-of-3, vollständiger dritter Satz' },
  w_preset_match_tiebreak: { fa: 'دو ست از سه ست، ست سوم تای‌بریک تعیین‌کننده (تا {n} امتیاز)', en: 'Best of 3 sets, deciding match tiebreak (to {n} points)', ar: 'أفضل 3 أشواط، شوط حاسم بشوط فاصل (حتى {n} نقاط)', tr: '3 setin 2’si, belirleyici maç tie-break’i ({n} sayıya kadar)', de: 'Best-of-3, Match-Tiebreak als Entscheidung (bis {n} Punkte)' },
  w_preset_pro_set: { fa: 'پرو‌ست (یک ست تا {a} یا {b} گیم)', en: 'Pro set (one set to {a} or {b} games)', ar: 'شوط احترافي (شوط واحد حتى {a} أو {b} ألعاب)', tr: 'Pro set (tek set, {a} veya {b} oyuna kadar)', de: 'Pro-Satz (ein Satz bis {a} oder {b} Spiele)' },
  w_report_title: { fa: 'ثبت نتیجه', en: 'Report result', ar: 'تسجيل النتيجة', tr: 'Sonucu gir', de: 'Ergebnis melden' },
  w_report_one_set: { fa: 'حداقل یک ست وارد کن', en: 'Enter at least one set', ar: 'أدخل شوطًا واحدًا على الأقل', tr: 'En az bir set gir', de: 'Gib mindestens einen Satz ein' },
  w_report_integers: { fa: 'ست {i}: هر دو امتیاز باید عدد صحیح و غیرمنفی باشن', en: 'Set {i}: both scores must be non-negative whole numbers', ar: 'الشوط {i}: يجب أن تكون النتيجتان عددين صحيحين غير سالبين', tr: 'Set {i}: iki skor da negatif olmayan tam sayı olmalı', de: 'Satz {i}: Beide Ergebnisse müssen nicht-negative ganze Zahlen sein' },
  w_report_invalid: { fa: 'امتیاز واردشده معتبر نیست', en: 'That score isn’t valid', ar: 'النتيجة المُدخلة غير صالحة', tr: 'Girilen skor geçerli değil', de: 'Das Ergebnis ist ungültig' },
  w_report_failed: { fa: 'خطا در ثبت نتیجه', en: 'Could not save the result', ar: 'تعذّر حفظ النتيجة', tr: 'Sonuç kaydedilemedi', de: 'Ergebnis konnte nicht gespeichert werden' },
  w_confirm_failed: { fa: 'خطا در تأیید نتیجه', en: 'Could not confirm the result', ar: 'تعذّر تأكيد النتيجة', tr: 'Sonuç onaylanamadı', de: 'Ergebnis konnte nicht bestätigt werden' },
  w_dispute_failed: { fa: 'خطا در ثبت اعتراض', en: 'Could not file the dispute', ar: 'تعذّر تسجيل الاعتراض', tr: 'İtiraz kaydedilemedi', de: 'Einspruch konnte nicht eingereicht werden' },
  w_match_not_found: { fa: 'بازی پیدا نشد', en: 'Match not found', ar: 'المباراة غير موجودة', tr: 'Maç bulunamadı', de: 'Spiel nicht gefunden' },
  w_report_enter_each: { fa: 'امتیاز هر {unit} رو وارد کن (شما - حریف)', en: 'Enter the score of each {unit} (you – opponent)', ar: 'أدخل نتيجة كل {unit} (أنت - الخصم)', tr: 'Her {unit} skorunu gir (sen – rakip)', de: 'Gib die Ergebnisse pro {unit} ein (du – Gegner)' },
  w_report_format: { fa: 'فرمت: {hint}', en: 'Format: {hint}', ar: 'الصيغة: {hint}', tr: 'Format: {hint}', de: 'Format: {hint}' },
  w_you: { fa: 'شما', en: 'You', ar: 'أنت', tr: 'Sen', de: 'Du' },
  w_add_unit: { fa: '+ {unit}', en: '+ {unit}', ar: '+ {unit}', tr: '+ {unit}', de: '+ {unit}' },
  w_remove_last_unit: { fa: 'حذف آخرین {unit}', en: 'Remove last {unit}', ar: 'حذف آخر {unit}', tr: 'Son {unit} sil', de: 'Letzten {unit} entfernen' },
  w_not_your_match: { fa: 'این بازی مال تو نیست', en: 'This isn’t your match', ar: 'هذه ليست مباراتك', tr: 'Bu senin maçın değil', de: 'Das ist nicht dein Spiel' },
  w_reported_score: { fa: 'امتیاز ثبت‌شده:', en: 'Reported score:', ar: 'النتيجة المسجّلة:', tr: 'Girilen skor:', de: 'Gemeldetes Ergebnis:' },
  w_waiting_opponent_confirm: { fa: 'منتظر تأیید حریف هستیم', en: 'Waiting for your opponent to confirm', ar: 'بانتظار تأكيد الخصم', tr: 'Rakibin onayı bekleniyor', de: 'Warten auf die Bestätigung des Gegners' },
  w_confirm_result: { fa: 'تأیید نتیجه', en: 'Confirm result', ar: 'تأكيد النتيجة', tr: 'Sonucu onayla', de: 'Ergebnis bestätigen' },
  w_dispute: { fa: 'اعتراض', en: 'Dispute', ar: 'اعتراض', tr: 'İtiraz et', de: 'Einspruch' },
  w_final_score: { fa: 'نتیجه نهایی:', en: 'Final score:', ar: 'النتيجة النهائية:', tr: 'Nihai skor:', de: 'Endergebnis:' },
  w_view_standings: { fa: 'مشاهده رده‌بندی', en: 'View standings', ar: 'عرض الترتيب', tr: 'Sıralamayı gör', de: 'Rangliste ansehen' },
  w_list_sep: { fa: '، ', en: ', ', ar: '، ', tr: ', ', de: ', ' },

  /* ---- score validation messages ---- */
  w_sv_points_incomplete: { fa: 'این {unit} کامل نشده — برنده باید حداقل {n} امتیاز بگیره', en: 'This {unit} isn’t finished — the winner needs at least {n} points', ar: 'هذا الـ{unit} لم يكتمل — على الفائز أن يحرز {n} نقاط على الأقل', tr: 'Bu {unit} tamamlanmadı — kazanan en az {n} sayı almalı', de: 'Dieses {unit} ist nicht beendet — der Sieger braucht mindestens {n} Punkte' },
  w_sv_win_by_two: { fa: 'این {unit} با اختلاف حداقل {n} امتیاز باید تموم بشه', en: 'This {unit} must be won by at least {n} points', ar: 'يجب أن ينتهي هذا الـ{unit} بفارق {n} نقطتين على الأقل', tr: 'Bu {unit} en az {n} sayı farkla bitmeli', de: 'Dieses {unit} muss mit mindestens {n} Punkten Vorsprung enden' },
  w_sv_invalid_unit: { fa: 'امتیاز {unit} نامعتبره', en: 'Invalid {unit} score', ar: 'نتيجة {unit} غير صالحة', tr: 'Geçersiz {unit} skoru', de: 'Ungültiges Ergebnis für dieses {unit}' },
  w_sv_proset: { fa: 'امتیاز پروست باید {a}-X (با اختلاف حداقل {d}) یا در تای‌بریک {b}-X باشه', en: 'A pro set must finish {a}-X (by at least {d}) or {b}-X after a tiebreak', ar: 'يجب أن ينتهي الشوط الاحترافي {a}-X (بفارق {d} على الأقل) أو {b}-X بعد شوط فاصل', tr: 'Pro set {a}-X (en az {d} farkla) veya tie-break sonrası {b}-X bitmeli', de: 'Ein Pro-Satz muss {a}-X (mit mindestens {d} Vorsprung) oder {b}-X nach Tiebreak enden' },
  w_sv_set_incomplete: { fa: 'این {unit} کامل نشده — برنده باید حداقل {n} گیم ببره', en: 'This {unit} isn’t finished — the winner needs at least {n} games', ar: 'هذا الـ{unit} لم يكتمل — على الفائز أن يفوز بـ{n} ألعاب على الأقل', tr: 'Bu {unit} tamamlanmadı — kazanan en az {n} oyun almalı', de: 'Dieses {unit} ist nicht beendet — der Sieger braucht mindestens {n} Spiele' },
  w_sv_six_five: { fa: 'با نتیجه {s65} ست تموم نمی‌شه — یا {s75} می‌شه یا تای‌بریک ({s76})', en: 'A set can’t end {s65} — it’s either {s75} or a tiebreak ({s76})', ar: 'لا ينتهي الشوط بنتيجة {s65} — إما {s75} أو شوط فاصل ({s76})', tr: 'Set {s65} ile bitmez — ya {s75} ya da tie-break ({s76})', de: 'Ein Satz endet nicht {s65} — entweder {s75} oder Tiebreak ({s76})' },
  w_sv_seven_games: { fa: 'امتیاز {n} گیم فقط با {s75} یا {s76} (تای‌بریک) معتبره', en: 'A score of {n} games is only valid as {s75} or {s76} (tiebreak)', ar: 'نتيجة {n} ألعاب صالحة فقط بـ{s75} أو {s76} (شوط فاصل)', tr: '{n} oyun yalnızca {s75} veya {s76} (tie-break) ile geçerli', de: '{n} Spiele sind nur als {s75} oder {s76} (Tiebreak) gültig' },
  w_sv_not_valid_for_set: { fa: 'امتیاز {score} برای این ست معتبر نیست', en: '{score} isn’t a valid score for this set', ar: 'النتيجة {score} غير صالحة لهذا الشوط', tr: '{score} bu set için geçerli bir skor değil', de: '{score} ist für diesen Satz kein gültiges Ergebnis' },
  w_sv_after_tiebreak: { fa: 'بعد از {s76} فقط تای‌بریک تعیین‌کننده (حداقل تا {n} امتیاز) معتبره', en: 'After {s76} only a deciding tiebreak (to at least {n} points) is valid', ar: 'بعد {s76} لا يصح إلا شوط فاصل حاسم (حتى {n} نقاط على الأقل)', tr: '{s76} sonrası yalnızca belirleyici tie-break (en az {n} sayıya kadar) geçerli', de: 'Nach {s76} ist nur ein entscheidender Tiebreak (bis mindestens {n} Punkte) gültig' },
  w_sv_tiebreak_by_two: { fa: 'تای‌بریک تعیین‌کننده باید با اختلاف حداقل {n} امتیاز تموم بشه', en: 'The deciding tiebreak must be won by at least {n} points', ar: 'يجب أن ينتهي الشوط الفاصل الحاسم بفارق {n} نقطتين على الأقل', tr: 'Belirleyici tie-break en az {n} sayı farkla bitmeli', de: 'Der entscheidende Tiebreak muss mit mindestens {n} Punkten Vorsprung enden' },
  w_sv_unit_error: { fa: '{unit} {i} ({score}): {detail}', en: '{unit} {i} ({score}): {detail}', ar: '{unit} {i} ({score}): {detail}', tr: '{unit} {i} ({score}): {detail}', de: '{unit} {i} ({score}): {detail}' },
  w_sv_invalid_score: { fa: 'امتیاز نامعتبره', en: 'Invalid score', ar: 'نتيجة غير صالحة', tr: 'Geçersiz skor', de: 'Ungültiges Ergebnis' },
  w_sv_not_finished: { fa: 'بازی هنوز تموم نشده — برنده باید {n} {unit} ببره (فعلاً {score})', en: 'The match isn’t finished — the winner needs {n} {unit}s (currently {score})', ar: 'لم تنتهِ المباراة — على الفائز أن يفوز بـ{n} {unit} (حاليًا {score})', tr: 'Maç bitmedi — kazanan {n} {unit} almalı (şu an {score})', de: 'Das Spiel ist nicht beendet — der Sieger braucht {n} {unit} (aktuell {score})' },
};
