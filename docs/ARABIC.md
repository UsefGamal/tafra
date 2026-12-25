# Arabic

The app has two languages: English and Arabic. This page is for whoever changes text or adds a screen.

## How it works

- **English is what is saved.** Exercise names, sessions, notes, history, exports and shared files keep the English names. Arabic is only what the screen shows. Safety limits, search and suggestions read the English names, so both languages get the same answers (`arabicMoves.test.js`).
- **Interface text** is a key in `mobile/src/i18n/en.js` and `mobile/src/i18n/ar.js`, shown with `t('key', { n })`. A key without Arabic shows its English, left to right.
- **Plan text** (exercises, routines, meals, tips, labels kept in code) is looked up by its English text with `tc('Bench Press')`. The pairs are in `content/i18n/ar.json`. Lines made of parts ("Cat-Cow, 45s") are put together by `mobile/src/i18n/arPattern.js`. Where one English word needs two translations, give a context: `tc('Back', 'photo')` reads `photo|Back`.
- **A name that is saved** ("Upper body" on a new workout) is made with `tEn()`, so it is saved in English.
- **Counts.** Arabic has five plural forms. Write `{n:set}` in `ar.js`; the noun's forms are in `unit.set`. `{n:setG}` is the form after "of" or "from".
- **Direction.** `t()` puts direction marks around mixed parts and signed numbers. `plainText()` takes them out where text leaves the app: files, share, speech. Charts are drawn left to right in both languages.
- **Exercise names** show with the small English name under them on the exercise page, in the Library, in swap lists and in the workout (`MoveName.jsx`). Plan days, chips and widgets show the Arabic name only.
- **Widgets and notifications** get their words from the app (`widgetWords`, `shadeTexts`). The phone's own menus use `res/values`.
- **Changing the language** (Settings > App preferences, or the first setup screen) starts the page again.

## Two switches (`mobile/src/lib/flags.js`)

- `arabic`: the language choice. While it is off, everyone gets English.
- `arabic_drafts`: the Arabic safety, health, backup and privacy lines in `mobile/src/i18n/ar.review.js`. They are on in debug builds only. In a release those lines stay English until a native Arabic reader has approved them. An approved line moves from `ar.review.js` to `ar.js`. Never turn this switch on for a release.

## Adding or changing text

1. Whole sentences in `t()`, counts passed as `n`, no logic on visible text, no fixed text widths.
2. Add the Arabic in the same change. A line about safety, health, backups or privacy goes in `ar.review.js`.
3. `npm run check` fails on a missing key, a missing `{gap}` or plural form. `npm run e2e` opens every screen in Arabic at 360 px and counts text that has no Arabic.

## Style

Simple Modern Standard Arabic with the words Egyptian gyms use. Digits 0-9. Speak to one person, neutral where possible; pregnancy and nursing lines are feminine. Never "فشل" alone and never "تكرارات". Breakfast is "الفطور".

| English | Arabic | English | Arabic |
|---|---|---|---|
| Workout | جلسة تمرين | Quads | الفخذ الأمامية |
| Set / rep | مجموعة / عدة | Hamstrings | الفخذ الخلفية |
| 2-3 reps left | باقي 2-3 عدات | Traps | الترابيس |
| Row | تجديف | Lats | المجانص |
| Seated Cable Row | سحب أرضي | Inner thighs | الفخذ الداخلية |
| One-Arm Dumbbell Row | منشار بالدمبل | Glutes | الأرداف |
| Curl | بايسبس | Calves | السمانة |
| Lunge | لانجز | Core | الجذع |
| Resistance band | أستك مقاومة | Swap / Skip | تبديل / تخطّي |
| Warm-up | إحماء | Safety check | أسئلة السلامة |
| Streak | أسابيع متتالية | Backup | نسخة احتياطية |
