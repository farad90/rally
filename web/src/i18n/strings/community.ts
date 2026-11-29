import type { StringTable } from './types';

/** Feed, alerts, communities, ladder creation. */
export const community: StringTable = {
  /* ---- feed ---- */
  w_feed_title: { fa: 'فید', en: 'Feed', ar: 'الموجز', tr: 'Akış', de: 'Feed' },
  w_feed_load_error: { fa: 'خطا در بارگذاری فید', en: 'Could not load the feed', ar: 'تعذّر تحميل الموجز', tr: 'Akış yüklenemedi', de: 'Feed konnte nicht geladen werden' },
  w_feed_empty: { fa: 'هنوز چیزی نیست', en: 'Nothing here yet', ar: 'لا يوجد شيء بعد', tr: 'Henüz bir şey yok', de: 'Noch nichts da' },
  w_feed_empty_hint: { fa: 'با ساخت یا پیوستن به یک لیگ شروع کن', en: 'Start by creating or joining a league', ar: 'ابدأ بإنشاء دوري أو الانضمام إلى دوري', tr: 'Bir lig kurarak veya bir lige katılarak başla', de: 'Starte, indem du eine Liga erstellst oder beitrittst' },

  /* ---- alerts ---- */
  w_alerts_title: { fa: 'هشدارها', en: 'Alerts', ar: 'التنبيهات', tr: 'Bildirimler', de: 'Hinweise' },
  w_alerts_load_error: { fa: 'خطا در بارگذاری هشدارها', en: 'Could not load alerts', ar: 'تعذّر تحميل التنبيهات', tr: 'Bildirimler yüklenemedi', de: 'Hinweise konnten nicht geladen werden' },
  w_alerts_empty: { fa: 'هشداری نداری', en: 'No alerts', ar: 'لا توجد تنبيهات', tr: 'Bildirim yok', de: 'Keine Hinweise' },

  /* ---- communities ---- */
  w_communities_title: { fa: 'جامعه‌ها', en: 'Communities', ar: 'المجتمعات', tr: 'Topluluklar', de: 'Communitys' },
  w_new: { fa: '+ جدید', en: '+ New', ar: '+ جديد', tr: '+ Yeni', de: '+ Neu' },
  w_role_founder: { fa: 'مؤسس', en: 'Founder', ar: 'المؤسس', tr: 'Kurucu', de: 'Gründer' },
  w_role_admin: { fa: 'ادمین', en: 'Admin', ar: 'مشرف', tr: 'Yönetici', de: 'Admin' },
  w_role_member: { fa: 'عضو', en: 'Member', ar: 'عضو', tr: 'Üye', de: 'Mitglied' },
  w_community_need_name_sport: { fa: 'نام و حداقل یک ورزش لازمه', en: 'A name and at least one sport are required', ar: 'الاسم ورياضة واحدة على الأقل مطلوبان', tr: 'Ad ve en az bir spor gerekli', de: 'Name und mindestens eine Sportart erforderlich' },
  w_community_create_failed: { fa: 'خطا در ساخت جامعه', en: 'Could not create the community', ar: 'تعذّر إنشاء المجتمع', tr: 'Topluluk oluşturulamadı', de: 'Community konnte nicht erstellt werden' },
  w_community_name_label: { fa: 'نام جامعه', en: 'Community name', ar: 'اسم المجتمع', tr: 'Topluluk adı', de: 'Name der Community' },
  w_community_name_ph: { fa: 'باشگاه تنیس ولیعصر', en: 'e.g. Riverside Tennis Club', ar: 'مثلاً: نادي التنس', tr: 'örn. Nehir Tenis Kulübü', de: 'z. B. Tennisclub Rheinufer' },
  w_sports_label: { fa: 'ورزش‌ها', en: 'Sports', ar: 'الرياضات', tr: 'Sporlar', de: 'Sportarten' },
  w_community_create_btn: { fa: 'ساخت جامعه', en: 'Create community', ar: 'إنشاء المجتمع', tr: 'Topluluk oluştur', de: 'Community erstellen' },
  w_community_search_ph: { fa: 'جستجوی جامعه...', en: 'Search communities…', ar: 'ابحث في المجتمعات…', tr: 'Topluluk ara…', de: 'Communitys suchen…' },
  w_community_none: { fa: 'جامعه‌ای پیدا نشد', en: 'No communities found', ar: 'لم يتم العثور على مجتمعات', tr: 'Topluluk bulunamadı', de: 'Keine Communitys gefunden' },

  /* ---- community detail ---- */
  w_community_join_failed: { fa: 'خطا در پیوستن', en: 'Could not join', ar: 'تعذّر الانضمام', tr: 'Katılınamadı', de: 'Beitritt fehlgeschlagen' },
  w_community_not_found: { fa: 'جامعه پیدا نشد', en: 'Community not found', ar: 'المجتمع غير موجود', tr: 'Topluluk bulunamadı', de: 'Community nicht gefunden' },
  w_members_count: { fa: '{n} عضو', en: '{n, plural, one {# member} other {# members}}', ar: '{n} عضو', tr: '{n} üye', de: '{n, plural, one {# Mitglied} other {# Mitglieder}}' },
  w_join: { fa: 'پیوستن', en: 'Join', ar: 'انضمام', tr: 'Katıl', de: 'Beitreten' },
  w_leagues: { fa: 'لیگ‌ها', en: 'Leagues', ar: 'الدوريات', tr: 'Ligler', de: 'Ligen' },
  w_new_ladder_btn: { fa: '+ لیگ رده‌بندی جدید', en: '+ New ladder league', ar: '+ دوري ترتيبي جديد', tr: '+ Yeni sıralama ligi', de: '+ Neue Ranglistenliga' },
  w_leagues_none: { fa: 'هنوز لیگی ساخته نشده', en: 'No leagues yet', ar: 'لا توجد دوريات بعد', tr: 'Henüz lig yok', de: 'Noch keine Ligen' },

  /* ---- new ladder ---- */
  w_ladder_need_name_sport: { fa: 'نام و ورزش رو مشخص کن', en: 'Enter a name and pick a sport', ar: 'أدخل الاسم واختر رياضة', tr: 'Bir ad gir ve spor seç', de: 'Gib einen Namen ein und wähle eine Sportart' },
  w_ladder_create_failed: { fa: 'خطا در ساخت لیگ', en: 'Could not create the league', ar: 'تعذّر إنشاء الدوري', tr: 'Lig oluşturulamadı', de: 'Liga konnte nicht erstellt werden' },
  w_ladder_new_title: { fa: 'لیگ رده‌بندی جدید', en: 'New ladder league', ar: 'دوري ترتيبي جديد', tr: 'Yeni sıralama ligi', de: 'Neue Ranglistenliga' },
  w_ladder_inside: { fa: 'داخل {name}', en: 'Inside {name}', ar: 'داخل {name}', tr: '{name} içinde', de: 'In {name}' },
  w_ladder_name_label: { fa: 'نام لیگ', en: 'League name', ar: 'اسم الدوري', tr: 'Lig adı', de: 'Name der Liga' },
  w_ladder_name_ph: { fa: 'لیگ تابستانه', en: 'e.g. Summer ladder', ar: 'مثلاً: دوري الصيف', tr: 'örn. Yaz ligi', de: 'z. B. Sommerliga' },
  w_sport_label: { fa: 'ورزش', en: 'Sport', ar: 'الرياضة', tr: 'Spor', de: 'Sportart' },
  w_choose: { fa: 'انتخاب کن', en: 'Choose…', ar: 'اختر…', tr: 'Seç…', de: 'Auswählen…' },
  w_entry_format_label: { fa: 'نوع بازی', en: 'Match type', ar: 'نوع المباراة', tr: 'Maç türü', de: 'Spielart' },
  w_entry_format_hint: { fa: 'مثلا پدل معمولاً کاملاً دبله', en: 'e.g. padel is usually doubles', ar: 'مثلاً: البادل يُلعب عادةً زوجيًا', tr: 'örn. padel genelde çiftler oynanır', de: 'z. B. Padel wird meist im Doppel gespielt' },
  w_singles: { fa: 'تک‌نفره', en: 'Singles', ar: 'فردي', tr: 'Tekler', de: 'Einzel' },
  w_doubles: { fa: 'دونفره (دبل)', en: 'Doubles', ar: 'زوجي', tr: 'Çiftler', de: 'Doppel' },
  w_ladder_create_btn: { fa: 'ساخت لیگ', en: 'Create league', ar: 'إنشاء الدوري', tr: 'Lig oluştur', de: 'Liga erstellen' },
};
