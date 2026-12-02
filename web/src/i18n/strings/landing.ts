import type { StringTable } from './types';

/** Public landing page + the split sign-in / sign-up layout. */
export const landing: StringTable = {
  /* ---- auth split layout ---- */
  w_auth_hero_title: {
    fa: 'رقابتت را بساز.',
    en: 'Build your competition.',
    ar: 'ابنِ مسابقتك.',
    tr: 'Turnuvanı kur.',
    de: 'Baue deinen Wettbewerb.',
  },
  w_auth_hero_sub: {
    fa: 'حذفی، دوره‌ای، لدر یا سوئیسی — جدول‌هایی که خودشان به‌روز می‌شوند.',
    en: 'Knockout, round robin, ladder or Swiss — draws and tables that update themselves.',
    ar: 'خروج المغلوب أو دوري أو سلّم أو نظام سويسري — جداول تتحدّث تلقائيًا.',
    tr: 'Eleme, lig usulü, merdiven veya İsviçre sistemi — kendiliğinden güncellenen tablolar.',
    de: 'K.-o., Jeder gegen jeden, Rangleiter oder Schweizer System – Tabellen, die sich selbst aktualisieren.',
  },
  w_login_welcome: { fa: 'خوش برگشتی', en: 'Welcome back', ar: 'أهلًا بعودتك', tr: 'Tekrar hoş geldin', de: 'Willkommen zurück' },
  w_login_welcome_sub: {
    fa: 'برای ادامه وارد شو',
    en: 'Sign in to continue',
    ar: 'سجّل الدخول للمتابعة',
    tr: 'Devam etmek için giriş yap',
    de: 'Melde dich an, um fortzufahren',
  },

  /* ---- landing: header + hero ---- */
  w_lp_cta_login: { fa: 'ورود', en: 'Log in', ar: 'دخول', tr: 'Giriş yap', de: 'Anmelden' },
  w_lp_cta_signup: { fa: 'ساخت حساب', en: 'Create account', ar: 'إنشاء حساب', tr: 'Hesap oluştur', de: 'Konto erstellen' },
  w_lp_eyebrow: {
    fa: 'تنیس · پدل · پیکل‌بال',
    en: 'Tennis · Padel · Pickleball',
    ar: 'التنس · البادل · البيكلبول',
    tr: 'Tenis · Padel · Pickleball',
    de: 'Tennis · Padel · Pickleball',
  },
  w_lp_hero_title: {
    fa: 'پلتفرم ساخت رقابت‌های ورزش‌های راکتی',
    en: 'The platform for building racket-sport competitions',
    ar: 'منصّة لبناء مسابقات رياضات المضرب',
    tr: 'Raket sporları turnuvaları kurma platformu',
    de: 'Die Plattform für Racketsport-Wettbewerbe',
  },
  w_lp_hero_sub: {
    fa: 'در چند دقیقه یک مسابقه‌ی حذفی، دوره‌ای، لدر یا سوئیسی بساز. جدول‌ها و نتایج خودشان به‌روز می‌شوند — روی موبایل یا دسکتاپ.',
    en: 'Set up a knockout, round-robin, ladder or Swiss competition in minutes. Draws, tables and results update themselves — on your phone or your desktop.',
    ar: 'أنشئ مسابقة خروج المغلوب أو دوري أو سلّم أو نظام سويسري في دقائق. تتحدّث الجداول والنتائج تلقائيًا — على هاتفك أو حاسوبك.',
    tr: 'Dakikalar içinde eleme, lig usulü, merdiven veya İsviçre sistemi bir turnuva kur. Tablolar ve sonuçlar kendiliğinden güncellenir — telefonda ve masaüstünde.',
    de: 'Richte in Minuten ein K.-o.-Turnier, ein Rundenturnier, eine Rangleiter oder ein Schweizer System ein. Tabellen und Ergebnisse aktualisieren sich von selbst – auf Handy und Desktop.',
  },

  /* ---- landing: formats ---- */
  w_lp_formats_title: {
    fa: 'هر فرمتی، با جدول آماده',
    en: 'Every format, drawn for you',
    ar: 'كل نظام، بجدول جاهز',
    tr: 'Her format, senin için çizilmiş',
    de: 'Jedes Format, fertig ausgelost',
  },
  w_lp_formats_sub: {
    fa: 'فرمت را انتخاب کن؛ سرجدول، جدول امتیازات یا رده‌بندی خودکار ساخته می‌شود.',
    en: 'Pick a format and the draw, table or ranking is built automatically.',
    ar: 'اختر النظام وسيُبنى الجدول أو الترتيب تلقائيًا.',
    tr: 'Bir format seç; kura, tablo veya sıralama otomatik oluşturulur.',
    de: 'Wähle ein Format – Auslosung, Tabelle oder Rangliste entstehen automatisch.',
  },
  w_lp_f_knockout: { fa: 'حذفی', en: 'Knockout', ar: 'خروج المغلوب', tr: 'Eleme', de: 'K.-o.' },
  w_lp_f_roundrobin: { fa: 'دوره‌ای', en: 'Round robin', ar: 'دوري', tr: 'Lig usulü', de: 'Jeder gegen jeden' },
  w_lp_f_ladder: { fa: 'لدر', en: 'Ladder', ar: 'السلّم', tr: 'Merdiven', de: 'Rangleiter' },
  w_lp_f_swiss: { fa: 'سوئیسی', en: 'Swiss', ar: 'سويسري', tr: 'İsviçre', de: 'Schweizer System' },
  w_lp_f_knockout_body: {
    fa: 'باختی، حذف. سرجدول‌بندی، بای و مسیر تا فینال خودکار چیده می‌شود و برنده‌ها با ثبت نتیجه جلو می‌روند.',
    en: 'Lose and you are out. Seeding, byes and the path to the final are drawn for you, and winners advance as scores come in.',
    ar: 'من يخسر يخرج. يُرتَّب التصنيف والإعفاءات والطريق إلى النهائي تلقائيًا، ويتقدّم الفائزون مع تسجيل النتائج.',
    tr: 'Kaybeden elenir. Tohumlama, bay geçişleri ve finale giden yol senin için çizilir; skorlar girildikçe kazananlar yoluna devam eder.',
    de: 'Wer verliert, scheidet aus. Setzung, Freilose und der Weg ins Finale werden für dich ausgelost, Sieger rücken mit den Ergebnissen vor.',
  },
  w_lp_f_roundrobin_body: {
    fa: 'همه با همه بازی می‌کنند. یک لیگ ساده یا چند گروه؛ رده‌بندی بر اساس برد و امتیاز.',
    en: 'Everyone plays everyone. Run a single league or split players into groups, with standings ranked by wins and points.',
    ar: 'يلعب الجميع ضد الجميع. دوري واحد أو عدّة مجموعات، والترتيب حسب الفوز والنقاط.',
    tr: 'Herkes herkesle oynar. Tek bir lig ya da gruplar; sıralama galibiyet ve puana göre yapılır.',
    de: 'Jeder spielt gegen jeden. Eine Liga oder mehrere Gruppen – die Tabelle richtet sich nach Siegen und Punkten.',
  },
  w_lp_f_ladder_body: {
    fa: 'یک رده‌بندی همیشه‌فعال. بالاتری‌ها را به چالش بکش، با برد بالا برو؛ لدر بعد از هر نتیجه خودش جابه‌جا می‌شود.',
    en: 'An always-on ranking. Challenge players above you, win to climb, and the ladder reorders itself after every result.',
    ar: 'ترتيب دائم. تحدَّ اللاعبين الأعلى منك، وافُز لتصعد، ويُعاد ترتيب السلّم تلقائيًا بعد كل نتيجة.',
    tr: 'Sürekli açık bir sıralama. Üstündekilere meydan oku, kazanarak yüksel; merdiven her sonuçtan sonra kendini yeniden sıralar.',
    de: 'Eine dauerhafte Rangliste. Fordere Spieler über dir heraus, gewinne und steige auf – die Leiter ordnet sich nach jedem Ergebnis neu.',
  },
  w_lp_f_swiss_body: {
    fa: 'تعداد دور مشخص، بدون حذف. در هر دور بازیکن‌هایی با نتایج مشابه رو‌به‌روی هم قرار می‌گیرند و همه تا آخر بازی می‌کنند.',
    en: 'A fixed number of rounds with no eliminations. Each round pairs players with similar records, so everyone keeps playing.',
    ar: 'عدد ثابت من الجولات دون إقصاء. تجمع كل جولة لاعبين بسجلّات متقاربة، فيستمر الجميع في اللعب.',
    tr: 'Eleme olmadan sabit sayıda tur. Her tur benzer sonuçlara sahip oyuncuları eşleştirir; herkes oynamaya devam eder.',
    de: 'Eine feste Rundenzahl ohne Ausscheiden. Jede Runde paart Spieler mit ähnlicher Bilanz, so spielen alle weiter.',
  },
  w_lp_f_knockout_for: {
    fa: 'مناسب تورنمنت‌های یک‌روزه و آخر هفته',
    en: 'Best for one-day and weekend events',
    ar: 'الأنسب للبطولات ليوم واحد أو نهاية الأسبوع',
    tr: 'Tek günlük ve hafta sonu turnuvaları için ideal',
    de: 'Ideal für Eintages- und Wochenendturniere',
  },
  w_lp_f_roundrobin_for: {
    fa: 'مناسب لیگ‌ها و شب‌های باشگاهی',
    en: 'Best for leagues and club nights',
    ar: 'الأنسب للدوريات وأمسيات النوادي',
    tr: 'Ligler ve kulüp geceleri için ideal',
    de: 'Ideal für Ligen und Clubabende',
  },
  w_lp_f_ladder_for: {
    fa: 'مناسب رده‌بندی همیشگی باشگاه',
    en: 'Best for an ongoing club ranking',
    ar: 'الأنسب لترتيب النادي المستمر',
    tr: 'Süregiden kulüp sıralaması için ideal',
    de: 'Ideal für eine laufende Clubrangliste',
  },
  w_lp_f_swiss_for: {
    fa: 'مناسب جمع بزرگ در چند دور کوتاه',
    en: 'Best for big fields in just a few rounds',
    ar: 'الأنسب للأعداد الكبيرة في جولات قليلة',
    tr: 'Kalabalık katılım ve az tur için ideal',
    de: 'Ideal für große Felder in wenigen Runden',
  },
  w_lp_board: { fa: 'زمین {n}', en: 'Court {n}', ar: 'الملعب {n}', tr: 'Kort {n}', de: 'Platz {n}' },

  /* ---- landing: how it works ---- */
  w_lp_how_title: {
    fa: 'از ایده تا جدول زنده در سه قدم',
    en: 'From idea to live draw in three steps',
    ar: 'من الفكرة إلى الجدول المباشر في ثلاث خطوات',
    tr: 'Fikirden canlı kuraya üç adımda',
    de: 'Von der Idee zur Live-Auslosung in drei Schritten',
  },
  w_lp_how_1_title: { fa: 'فرمت را انتخاب کن', en: 'Choose a format', ar: 'اختر النظام', tr: 'Bir format seç', de: 'Format wählen' },
  w_lp_how_1_body: {
    fa: 'حذفی، دوره‌ای، لدر یا سوئیسی را انتخاب کن و با قوانین پیش‌فرض آماده شروع کن.',
    en: 'Pick knockout, round robin, ladder or Swiss and start from sensible default rules.',
    ar: 'اختر خروج المغلوب أو الدوري أو السلّم أو السويسري وابدأ بقواعد افتراضية جاهزة.',
    tr: 'Eleme, lig usulü, merdiven veya İsviçre sistemini seç ve hazır varsayılan kurallarla başla.',
    de: 'Wähle K.-o., Jeder gegen jeden, Rangleiter oder Schweizer System und starte mit sinnvollen Standardregeln.',
  },
  w_lp_how_2_title: { fa: 'بازیکن‌ها را اضافه کن', en: 'Add players', ar: 'أضف اللاعبين', tr: 'Oyuncuları ekle', de: 'Spieler hinzufügen' },
  w_lp_how_2_body: {
    fa: 'بازیکن‌ها را دعوت کن یا دستی اضافه کن و قرعه‌کشی را به ما بسپار — حتی بدون حساب کاربری.',
    en: 'Invite players or add them by hand and let us draw the bracket — even if they have no account.',
    ar: 'ادعُ اللاعبين أو أضفهم يدويًا ودع القرعة علينا — حتى دون حساب.',
    tr: 'Oyuncuları davet et ya da elle ekle, kurayı bize bırak — hesabı olmasa bile.',
    de: 'Lade Spieler ein oder füge sie manuell hinzu und überlasse uns die Auslosung – auch ohne Konto.',
  },
  w_lp_how_3_title: { fa: 'بازی کن و نتیجه ثبت کن', en: 'Play and report', ar: 'العب وسجّل النتيجة', tr: 'Oyna ve skoru gir', de: 'Spielen und melden' },
  w_lp_how_3_body: {
    fa: 'با پایان هر بازی نتیجه را وارد کن؛ سرجدول، جدول و رده‌بندی خودشان به‌روز می‌شوند.',
    en: 'Enter scores as matches finish. Brackets, tables and rankings update on their own.',
    ar: 'أدخل النتائج فور انتهاء المباريات. تتحدّث الجداول والترتيب تلقائيًا.',
    tr: 'Maçlar bittikçe skorları gir. Kura, tablolar ve sıralamalar kendiliğinden güncellenir.',
    de: 'Trage Ergebnisse nach jedem Spiel ein. Turnierbaum, Tabellen und Ranglisten aktualisieren sich von selbst.',
  },

  /* ---- landing: devices ---- */
  w_lp_devices_title: {
    fa: 'برای موبایل و دسکتاپ ساخته شده',
    en: 'Made for your phone and your desktop',
    ar: 'مصمَّم للهاتف وسطح المكتب',
    tr: 'Telefon ve masaüstü için tasarlandı',
    de: 'Für Handy und Desktop gemacht',
  },
  w_lp_devices_sub: {
    fa: 'همان مسابقه، با چیدمانی مناسب هر صفحه. می‌توانی آن را روی صفحه‌ی اصلی گوشی نصب کنی — بدون نیاز به فروشگاه اپلیکیشن.',
    en: 'The same competition, laid out for each screen. Add it to your home screen — no app store needed.',
    ar: 'المسابقة نفسها بتخطيط يناسب كل شاشة. أضفها إلى الشاشة الرئيسية — دون الحاجة إلى متجر تطبيقات.',
    tr: 'Aynı turnuva, her ekrana uygun düzenle. Ana ekranına ekle — uygulama mağazası gerekmez.',
    de: 'Derselbe Wettbewerb, für jeden Bildschirm angeordnet. Füge ihn zum Startbildschirm hinzu – ganz ohne App-Store.',
  },
  w_lp_phone: { fa: 'روی موبایل', en: 'On your phone', ar: 'على الهاتف', tr: 'Telefonda', de: 'Auf dem Handy' },
  w_lp_desktop: { fa: 'روی دسکتاپ', en: 'On your desktop', ar: 'على سطح المكتب', tr: 'Masaüstünde', de: 'Auf dem Desktop' },

  /* ---- landing: closing ---- */
  w_lp_cta_title: {
    fa: 'آماده‌ای رقابت بعدی‌ات را بسازی؟',
    en: 'Ready to run your next competition?',
    ar: 'جاهز لتنظيم مسابقتك القادمة؟',
    tr: 'Bir sonraki turnuvanı kurmaya hazır mısın?',
    de: 'Bereit für deinen nächsten Wettbewerb?',
  },
  w_lp_cta_sub: {
    fa: 'حساب بساز و در چند دقیقه اولین جدولت را راه بینداز.',
    en: 'Create an account and set up your first draw in minutes.',
    ar: 'أنشئ حسابًا وجهّز أول جدول لك في دقائق.',
    tr: 'Bir hesap oluştur ve ilk kuranı dakikalar içinde hazırla.',
    de: 'Erstelle ein Konto und richte deine erste Auslosung in wenigen Minuten ein.',
  },
};
