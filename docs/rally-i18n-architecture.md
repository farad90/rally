# Rally — Internationalization & Globalization Architecture v1.0

Companion to *Rally UX/UI System v1.0*. Defines how Rally ships in English, Persian, Arabic, Turkish, and German at launch — and adds any future language (fr, es, pt, it, ja, ko, zh, ru…) without touching application structure.

---

## 1. Principles

1. **Zero hardcoded strings.** Every user-visible text — labels, buttons, notifications, errors, empty states, toasts, accessibility labels, content templates — resolves through a translation key. CI fails the build if a bare string literal appears in a UI component (enforced by an ESLint rule + a pseudo-locale smoke test).
2. **Locale is data, not code.** Adding a language = adding one locale config + one set of string files. No screens change, no components change.
3. **Formatting belongs to `Intl`, never to string concatenation.** Dates, calendars, numerals, currency, percentages, relative times, and list joining all go through the platform's ICU-backed `Intl` APIs. Rally never writes `day + "/" + month`.
4. **Layout is logical, not physical.** All spacing/positioning uses start/end logical properties and flex order. RTL is a direction flip, not a second layout.
5. **One source of truth per string.** The same key drives app UI, push notifications, and emails — rendered per recipient language.

---

## 2. Technology stack (React Native)

| Concern | Choice |
|---|---|
| Runtime i18n | **i18next + react-i18next**, with **i18next-icu** for full ICU MessageFormat (plurals, gender, select) |
| Device locale detection | react-native-localize (first-launch default) |
| Formatting | Native `Intl` (Hermes with full ICU data enabled): `NumberFormat`, `DateTimeFormat`, `RelativeTimeFormat`, `ListFormat`, `PluralRules` |
| RTL | `I18nManager` + logical styles; per-screen `direction` so switching language never requires an app restart |
| String management | TMS (Crowdin or Lokalise): translator UI, screenshots-in-context, glossary enforcement, translation memory, review workflow |
| Server rendering | The same locale bundles are consumed by the NestJS notification service (see §8) |

### 2.1 File & key structure

```
locales/
  en/  common.json  feed.json  ladder.json  challenge.json
       notifications.json  errors.json  marketplace.json  onboarding.json
  fa/  … same files …
  ar/  … tr/ … de/ …
```

Key convention: `namespace.component.semantic` — e.g. `challenge.card.accept`, `feed.matchResult.rankMove`, `errors.network.retry`. Keys describe *meaning*, never the English wording, so a copy change in English doesn't orphan translations.

Fallback chain: `requested locale → en → key`. Missing keys log to telemetry; the pseudo-locale build turns them bright red.

### 2.2 ICU examples (real Rally strings)

```json
"feed.matchResult.rankMove":
  "{name} moved {direction, select, up {up} down {down}} {n, plural, one {# position} other {# positions}} · now #{rank}",
"notifications.likes":
  "{count, plural, one {{name} liked your match result} other {{name} and # others liked your match result}}"
```

Arabic exercises all six CLDR plural categories (zero/one/two/few/many/other) — ICU handles this; string concatenation cannot. This is the single strongest reason the ICU layer is non-negotiable.

---

## 3. Language experience

- **First launch:** default to device locale if supported, else English; the very first screen shows a language confirmation (one tap to keep, one to change) — before any account exists.
- **Registration:** language picker present, pre-filled from the above.
- **Settings → Language:** change anytime; applies immediately in-app (no restart), updates the server-side profile field `user.locale` so pushes/emails follow instantly.
- Language is stored **per user, server-side** — it must be, because notifications are rendered server-side (§8) and a user may sign in on a new device.
- Independent user overrides (advanced settings): calendar system (e.g., Persian UI with Gregorian calendar for a diaspora user), first day of week, 12/24h, measurement units. Defaults derive from locale; overrides win.

---

## 4. RTL

Persian and Arabic flip the app. Rules:

- **Automatic:** navigation direction, tab order, card layouts, forms, text alignment (`start`, never `left`), chip rows, avatar stacks, progress fills, slide animations (enter from the start edge), back-swipe gesture direction.
- **Icons that flip:** back/forward arrows, send, reply, ordered-list, "movement" arrows in prose contexts.
- **Icons that never flip:** clocks, checkmarks, media playback, logos, the Rally wordmark.
- **Deliberate LTR islands inside RTL** (scoreboard convention, proven in the playground): set-score boxes, times like `18:00 – 19:30`, phone numbers, URLs, ladder codes. These wrap in `direction:ltr` with isolation (`<bdi>`/`unicode-bidi: isolate`) so surrounding RTL text doesn't reorder them.
- Mixed-direction strings (a Latin name inside a Persian sentence) rely on Unicode bidi isolation, not manual character hacks.
- **Fonts:** the locale config swaps the type stack — Latin locales: Archivo / Inter; Arabic-script locales: **Vazirmatn** for both display and body (designed for Persian, full Arabic support, weights 400–800 matching our scale). IBM Plex Mono remains the data face everywhere. Line-height tokens increase ~8% for Arabic script.

---

## 5. Dates, times, calendars

- **Storage:** always UTC + venue IANA timezone. Rendering is the only localized step.
- **Rendering:** `Intl.DateTimeFormat(userLocale)` — `fa-IR` automatically renders the **Persian (Jalali) calendar** (۶ بهمن instead of 26 January), `ar-SA` can render Umm al-Qura Hijri, everyone else Gregorian, with zero conversion code in the app. Calendar override from §3 maps to the `-u-ca-` locale extension.
- Relative times ("2h ago", «۲ ساعت پیش») via `Intl.RelativeTimeFormat`.
- Week start day and weekend definition come from locale data (critical: an Iranian club's "weekend tournament" is Thu–Fri, a German Verein's is Sat–Sun — the smart calendar highlights accordingly).
- Match times always show with the venue timezone label when it differs from the viewer's.

## 6. Numbers, numerals, currency

- `Intl.NumberFormat(userLocale)` end-to-end: `1,234,567.89` (en) · `۱٬۲۳۴٬۵۶۷٫۸۹` (fa, arabext digits) · `١٬٢٣٤٬٥٦٧٫٨٩` (ar, arab digits) · `1.234.567,89` (tr/de).
- Every numeric UI slot (like counts, ranks, scores, countdowns, percentages) formats through the same helper — the playground demonstrates scores, badges, countdown, and stats all switching numeral systems together.
- **Currency (Marketplace):** amounts stored as integer minor units + ISO code; rendered with `Intl.NumberFormat(style:'currency')`. Listing currency = seller's market; buyer sees original currency (converted estimate is a later feature, tied to the same FX-rate-source question you have open in the PTA ERP — worth solving once, consistently).

---

## 7. Sports terminology glossary (locked, native-review required)

The glossary is *locked* in the TMS: translators cannot improvise around these terms, and every string using them links here. Professional register beats literal translation — the German column is the proof.

| EN | FA (فارسی) | AR (العربية) | TR | DE | Notes |
|---|---|---|---|---|---|
| Challenge | چالش | تحدٍّ | meydan okuma | **Forderung** | DE club ladders use *Forderung/Forderungsspiel*, never the literal *Herausforderung* |
| Match | مسابقه / بازی | مباراة | maç | Match / Spiel | FA: «بازی» casual contexts, «مسابقه» formal |
| Tournament | تورنمنت | بطولة | turnuva | Turnier | FA: «تورنمنت» is the established community term |
| Ladder | نردبان (لیگ نردبانی) | سُلّم الترتيب | sıralama merdiveni | **Forderungsrangliste** | The DE compound is long — a layout stress case by design |
| Ranking | رتبه‌بندی | التصنيف | sıralama | Rangliste | |
| Club | باشگاه | نادٍ | kulüp | **Verein** | *Verein*, not *Klub* — the culturally correct register |
| Court | زمین | ملعب | kort | Platz | |
| Partner | هم‌بازی / یار | شريك | partner | Partner | FA: «یار» for a doubles partner, «هم‌بازی» for a hitting partner |
| Coach | مربی | مدرب | antrenör | Trainer | |
| Organizer | برگزارکننده | مُنظِّم | organizatör | Veranstalter | |

**Review process:** machine translation is never shipped. Pipeline: professional translator → native-speaker player/coach reviewer per market (the person must actually play) → in-context screenshot approval in the TMS → glossary conformance check → release. Persian review is the easiest to staff: it's your home court.

---

## 8. Notifications — server-side, per-recipient rendering

Notifications are **never** stored as text. They're stored as an event:

```json
{ "template": "notifications.challenge.received",
  "params": { "name": "Ali", "ladder": "Metro Singles Ladder" },
  "recipient": "user_812", "deepLink": "rally://challenge/6631" }
```

At delivery time, the notification service loads the recipient's `user.locale` and renders from the *same* locale bundles the app uses:

- en → "Ali challenged you to a match"
- fa → «علی شما را به یک مسابقه دعوت کرده است»
- ar → «قام علي بتحدّيك في مباراة»

Consequences handled by design: a user switching language re-renders even their *existing* notification inbox (since only events are stored); digest emails, badges, and in-app rows all localize from one template; params like names and ladder titles stay in their original language (see §9).

---

## 9. User-generated content

- UGC (comments, bios, ladder names, event descriptions, marketplace listings) is stored **exactly as written**, tagged with a detected language (`cld3`/fastText detection at write time, stored as `content.lang`).
- Original-first display, always — a Persian comment shows in Persian for everyone.
- **Translate affordance (v1.2):** when `content.lang ≠ user.locale`, a quiet "Translate" action appears under the content; tap → AI translation rendered *below* the original (never replacing it), labeled "Translated from Persian", with "Show original" toggle. Translations cached per (content, targetLang) pair.
- Translation provider sits behind an interface (`TranslationProvider`) — swappable between Claude, DeepL, or on-device models per market without app changes.
- Proper nouns (player names, club names, ladder names) are never machine-translated — the notification example in §8 shows "Metro Singles Ladder" untouched inside a Persian sentence, isolated with bidi marks.

---

## 10. AI features

Every AI surface (AI Coach, match analysis, smart recommendations, auto-captions, chat assistant, UGC translation) receives `user.locale` in its context and responds in the user's language by default, at native quality — not translated-from-English. The locked glossary (§7) is injected into AI prompts so the AI Coach says «فورهند» consistently, and *Forderung* rather than *Herausforderung* to a German player. Users can ask the assistant to answer in a different language ad hoc; that never changes their stored locale.

---

## 11. Length, robustness & QA

Rules that keep the UI unbreakable (all visible in the playground — German is the built-in stress test):

- **Expansion budget:** design at English +35% width (German compounds like *Forderungsrangliste*, *Zum Kalender hinzufügen*). Buttons: min-height 44px, text wraps to two lines rather than truncating actions; only metadata may ellipsize.
- No fixed-width text containers; chips and tabs size to content; tab labels have a 2-line budget on narrow devices.
- **Pseudo-localization build** (`en-XA` style: `[Ŵéļçöɱé ţö Ŕàļļý one two]`): +40% length, accented glyphs, bracket markers — run on every PR screenshot suite; anything clipped or concatenated fails review.
- Screenshot test matrix: 5 locales × {smallest supported device, largest} × {LTR, RTL} × {default, largest accessibility font}. Golden screens: feed (all 8 cards), challenge flow, ladder table, profile, checkout.
- Character-set checks: Persian/Arabic shaping and ligatures, Turkish dotted/dotless i (İ/ı — never use naive `toUpperCase`, always locale-aware casing), German ß, future CJK line-breaking.
- Sort orders via `Intl.Collator(userLocale)` — rankings sort by points, but player lists sort correctly per alphabet.

---

## 12. "Add a language" checklist (the whole point)

1. Add locale config: tag, direction, script, font stack, currency default, calendar default.
2. Export string files to TMS → translate → native player review → glossary check.
3. Add font subset if a new script (e.g., Noto Sans JP) — config only.
4. Run pseudo-locale + screenshot matrix for the new locale.
5. Ship. **No component, screen, or API changes.**

That checklist is the acceptance test of this architecture: if step 5 ever requires a code change beyond config + strings, the architecture has been violated.
