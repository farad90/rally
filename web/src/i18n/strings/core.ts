import type { StringTable } from './types';

/** Shell: brand, navigation, shared controls, auth, onboarding. */
export const core: StringTable = {
  /* ---- common ---- */
  w_brand: { fa: 'مای کورت', en: 'My Court', ar: 'ماي كورت', tr: 'My Court', de: 'My Court' },
  w_not_found: { fa: 'صفحه پیدا نشد', en: 'Page not found', ar: 'الصفحة غير موجودة', tr: 'Sayfa bulunamadı', de: 'Seite nicht gefunden' },
  w_continue: { fa: 'ادامه', en: 'Continue', ar: 'متابعة', tr: 'Devam', de: 'Weiter' },
  w_back: { fa: 'بازگشت', en: 'Back', ar: 'رجوع', tr: 'Geri', de: 'Zurück' },
  w_skip_now: { fa: 'فعلاً رد کن', en: 'Skip for now', ar: 'تخطَّ الآن', tr: 'Şimdilik geç', de: 'Vorerst überspringen' },
  w_close: { fa: 'بستن', en: 'Close', ar: 'إغلاق', tr: 'Kapat', de: 'Schließen' },
  w_language: { fa: 'زبان', en: 'Language', ar: 'اللغة', tr: 'Dil', de: 'Sprache' },
  w_logout: { fa: 'خروج', en: 'Log out', ar: 'تسجيل الخروج', tr: 'Çıkış yap', de: 'Abmelden' },
  w_create: { fa: 'ایجاد', en: 'Create', ar: 'إنشاء', tr: 'Oluştur', de: 'Erstellen' },
  w_like: { fa: 'لایک', en: 'Like', ar: 'إعجاب', tr: 'Beğen', de: 'Gefällt mir' },
  w_comments: { fa: 'نظرات', en: 'Comments', ar: 'التعليقات', tr: 'Yorumlar', de: 'Kommentare' },
  w_share: { fa: 'اشتراک', en: 'Share', ar: 'مشاركة', tr: 'Paylaş', de: 'Teilen' },
  w_share_aria: { fa: 'اشتراک‌گذاری', en: 'Share', ar: 'مشاركة', tr: 'Paylaş', de: 'Teilen' },
  w_just_now: { fa: 'همین الان', en: 'Just now', ar: 'الآن', tr: 'Az önce', de: 'Gerade eben' },

  /* ---- navigation ---- */
  w_nav_feed: { fa: 'فید', en: 'Feed', ar: 'الموجز', tr: 'Akış', de: 'Feed' },
  w_nav_communities: { fa: 'جامعه‌ها', en: 'Communities', ar: 'المجتمعات', tr: 'Topluluklar', de: 'Communitys' },
  w_nav_challenges: { fa: 'چالش‌های من', en: 'My challenges', ar: 'تحدياتي', tr: 'Meydan okumalarım', de: 'Meine Forderungen' },
  w_nav_partner_finder: { fa: 'پیدا کردن هم‌بازی', en: 'Find a partner', ar: 'ابحث عن شريك', tr: 'Partner bul', de: 'Partner finden' },
  w_nav_alerts: { fa: 'هشدارها', en: 'Alerts', ar: 'التنبيهات', tr: 'Bildirimler', de: 'Hinweise' },
  w_nav_me: { fa: 'من', en: 'Me', ar: 'أنا', tr: 'Ben', de: 'Ich' },

  /* ---- login ---- */
  w_login_failed: { fa: 'ورود ناموفق بود', en: 'Login failed', ar: 'فشل تسجيل الدخول', tr: 'Giriş başarısız', de: 'Anmeldung fehlgeschlagen' },
  w_login_identifier: { fa: 'ایمیل یا نام کاربری', en: 'Email or username', ar: 'البريد الإلكتروني أو اسم المستخدم', tr: 'E-posta veya kullanıcı adı', de: 'E-Mail oder Benutzername' },
  w_login_identifier_ph: { fa: 'you@example.com یا username', en: 'you@example.com or username', ar: 'you@example.com أو username', tr: 'you@example.com veya username', de: 'you@example.com oder username' },
  w_password: { fa: 'رمز عبور', en: 'Password', ar: 'كلمة المرور', tr: 'Şifre', de: 'Passwort' },
  w_login_submit: { fa: 'ورود', en: 'Log in', ar: 'دخول', tr: 'Giriş yap', de: 'Anmelden' },
  w_login_no_account: { fa: 'حساب نداری؟', en: 'No account yet?', ar: 'ليس لديك حساب؟', tr: 'Hesabın yok mu?', de: 'Noch kein Konto?' },
  w_login_create_link: { fa: 'بساز', en: 'Create one', ar: 'أنشئ حسابًا', tr: 'Oluştur', de: 'Erstellen' },

  /* ---- signup ---- */
  w_signup_title: { fa: 'ساخت حساب مای کورت', en: 'Create your My Court account', ar: 'أنشئ حسابك في ماي كورت', tr: 'My Court hesabını oluştur', de: 'My Court-Konto erstellen' },
  w_signup_send_failed: { fa: 'خطا در ارسال کد', en: 'Could not send the code', ar: 'تعذّر إرسال الرمز', tr: 'Kod gönderilemedi', de: 'Code konnte nicht gesendet werden' },
  w_signup_code_wrong: { fa: 'کد وارد شده نادرست است', en: 'That code is incorrect', ar: 'الرمز المُدخل غير صحيح', tr: 'Girilen kod yanlış', de: 'Der Code ist falsch' },
  w_signup_username_rule: {
    fa: 'نام کاربری فقط می‌تونه حروف انگلیسی کوچک، عدد و _ باشه (۳ تا ۳۰ کاراکتر)',
    en: 'Username can only contain lowercase English letters, numbers and _ (3–30 characters)',
    ar: 'يمكن أن يحتوي اسم المستخدم على أحرف إنجليزية صغيرة وأرقام و _ فقط (من 3 إلى 30 حرفًا)',
    tr: 'Kullanıcı adı yalnızca küçük İngilizce harf, rakam ve _ içerebilir (3–30 karakter)',
    de: 'Der Benutzername darf nur kleine englische Buchstaben, Zahlen und _ enthalten (3–30 Zeichen)',
  },
  w_signup_username_taken: { fa: 'این نام کاربری قبلاً گرفته شده', en: 'That username is already taken', ar: 'اسم المستخدم هذا مستخدم بالفعل', tr: 'Bu kullanıcı adı zaten alınmış', de: 'Dieser Benutzername ist bereits vergeben' },
  w_signup_email_taken: { fa: 'این ایمیل قبلاً ثبت شده — وارد شو', en: 'That email is already registered — log in instead', ar: 'هذا البريد مسجّل بالفعل — سجّل الدخول', tr: 'Bu e-posta zaten kayıtlı — giriş yap', de: 'Diese E-Mail ist bereits registriert — melde dich an' },
  w_signup_failed: { fa: 'خطا در ثبت‌نام', en: 'Sign-up failed', ar: 'فشل إنشاء الحساب', tr: 'Kayıt başarısız', de: 'Registrierung fehlgeschlagen' },
  w_email: { fa: 'ایمیل', en: 'Email', ar: 'البريد الإلكتروني', tr: 'E-posta', de: 'E-Mail' },
  w_signup_code_sent: { fa: 'کد ۶ رقمی ارسال‌شده به {email} را وارد کنید', en: 'Enter the 6-digit code sent to {email}', ar: 'أدخل الرمز المكوّن من 6 أرقام المرسل إلى {email}', tr: '{email} adresine gönderilen 6 haneli kodu gir', de: 'Gib den 6-stelligen Code ein, der an {email} gesendet wurde' },
  w_signup_code_label: { fa: 'کد تأیید', en: 'Verification code', ar: 'رمز التحقق', tr: 'Doğrulama kodu', de: 'Bestätigungscode' },
  w_signup_confirm_code: { fa: 'تأیید کد', en: 'Verify code', ar: 'تحقق من الرمز', tr: 'Kodu doğrula', de: 'Code bestätigen' },
  w_first_name: { fa: 'نام', en: 'First name', ar: 'الاسم الأول', tr: 'Ad', de: 'Vorname' },
  w_last_name: { fa: 'نام خانوادگی', en: 'Last name', ar: 'اسم العائلة', tr: 'Soyad', de: 'Nachname' },
  w_username: { fa: 'نام کاربری', en: 'Username', ar: 'اسم المستخدم', tr: 'Kullanıcı adı', de: 'Benutzername' },
  w_username_hint: { fa: 'فقط حروف انگلیسی کوچک، عدد و _', en: 'Lowercase English letters, numbers and _ only', ar: 'أحرف إنجليزية صغيرة وأرقام و _ فقط', tr: 'Yalnızca küçük İngilizce harf, rakam ve _', de: 'Nur kleine englische Buchstaben, Zahlen und _' },
  w_password_hint: { fa: 'حداقل ۸ کاراکتر، شامل حرف بزرگ، کوچک، عدد و نماد', en: 'At least 8 characters with upper- and lowercase letters, a number and a symbol', ar: '8 أحرف على الأقل مع أحرف كبيرة وصغيرة ورقم ورمز', tr: 'En az 8 karakter; büyük ve küçük harf, rakam ve sembol içermeli', de: 'Mindestens 8 Zeichen mit Groß- und Kleinbuchstaben, Zahl und Sonderzeichen' },
  w_signup_submit: { fa: 'ساخت حساب', en: 'Create account', ar: 'إنشاء الحساب', tr: 'Hesap oluştur', de: 'Konto erstellen' },
  w_signup_have_account: { fa: 'حساب داری؟', en: 'Already have an account?', ar: 'لديك حساب بالفعل؟', tr: 'Zaten hesabın var mı?', de: 'Schon ein Konto?' },
  w_signup_login_link: { fa: 'وارد شو', en: 'Log in', ar: 'سجّل الدخول', tr: 'Giriş yap', de: 'Anmelden' },

  /* ---- onboarding ---- */
  w_onb_title: { fa: 'مای کورت را برای شما شخصی‌سازی کنیم', en: 'Let’s personalize My Court for you', ar: 'لنخصّص ماي كورت لك', tr: 'My Court’u senin için kişiselleştirelim', de: 'My Court für dich personalisieren' },
  w_onb_sub: {
    fa: 'این اطلاعات برای پیدا کردن حریف و ساخت لیگ استفاده می‌شه — هر وقت خواستی می‌تونی این کار رو انجام بدی',
    en: 'This is used to find opponents and build leagues — you can do it any time later',
    ar: 'تُستخدم هذه المعلومات للعثور على خصوم وإنشاء الدوريات — يمكنك فعل ذلك في أي وقت لاحقًا',
    tr: 'Bu bilgiler rakip bulmak ve lig kurmak için kullanılır — istediğin zaman sonradan yapabilirsin',
    de: 'Diese Angaben helfen beim Finden von Gegnern und beim Aufbau von Ligen — du kannst sie jederzeit später ergänzen',
  },
  w_onb_age_error: { fa: 'سن باید عددی بین ۱۳ تا ۱۲۰ باشه', en: 'Age must be a number between 13 and 120', ar: 'يجب أن يكون العمر رقمًا بين 13 و120', tr: 'Yaş 13 ile 120 arasında bir sayı olmalı', de: 'Das Alter muss eine Zahl zwischen 13 und 120 sein' },
  w_onb_save_failed: { fa: 'خطا در ذخیره پروفایل', en: 'Could not save your profile', ar: 'تعذّر حفظ ملفك الشخصي', tr: 'Profil kaydedilemedi', de: 'Profil konnte nicht gespeichert werden' },
  w_try_again: { fa: 'خطا — دوباره امتحان کن', en: 'Something went wrong — try again', ar: 'حدث خطأ — حاول مرة أخرى', tr: 'Bir hata oluştu — tekrar dene', de: 'Fehler — bitte erneut versuchen' },
  w_onb_sports_label: { fa: 'ورزش مورد علاقه', en: 'Favorite sports', ar: 'الرياضات المفضلة', tr: 'Favori sporlar', de: 'Lieblingssportarten' },
  w_onb_level_in: { fa: 'سطح در {sport}', en: 'Level in {sport}', ar: 'المستوى في {sport}', tr: '{sport} seviyesi', de: 'Niveau in {sport}' },
  w_city: { fa: 'شهر', en: 'City', ar: 'المدينة', tr: 'Şehir', de: 'Stadt' },
  w_city_ph: { fa: 'تهران', en: 'e.g. London', ar: 'مثلاً: القاهرة', tr: 'örn. İstanbul', de: 'z. B. Berlin' },
  w_age: { fa: 'سن', en: 'Age', ar: 'العمر', tr: 'Yaş', de: 'Alter' },
  w_age_ph: { fa: 'مثلاً {n}', en: 'e.g. {n}', ar: 'مثلاً {n}', tr: 'örn. {n}', de: 'z. B. {n}' },
};
