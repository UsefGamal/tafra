// The translation layer (E9-S1). t(key, vars) looks a string up in the
// current locale, falls back to English, and fills {placeholders}. A
// missing key returns the key itself so it shows up in testing instead of
// crashing. dirOf() gives the text direction for a locale; App.jsx puts
// lang and dir on <html>.
//
// Arabic (docs/ARABIC.md): the text files are loaded before the first
// screen by loadLocale(). A value may hold the plural forms Arabic needs,
// { one, two, few, many, other }, picked by the count in vars.n (or the
// variable named in `by`). tc() translates plan content (exercise names,
// meals) while drawing. Nothing t() or tc() returns may be saved as data:
// history, safety limits and shared files work on the English names.
//
// New screens use t() from the start; scripts/i18n-lint.mjs stops the
// number of hard-coded strings in views/ and components/ from growing.
import en from '../i18n/en.js';
import { flagOn } from './flags.js';
import { APP } from './version.js';

const CATALOGUES = { __proto__: null, en };
/** English plan text -> its translation, per locale. */
const CONTENT = { __proto__: null };
const seen = new Map(); // tc() answers, for the long lists
const RTL = new Set(['ar', 'fa', 'he', 'ur']);
/** The languages a person can pick, in their own words. */
export const LANGUAGES = [['en', 'English'], ['ar', 'العربية']];
/** How dates and numbers are written. Arabic keeps the digits 0-9. */
const DATE_LOCALES = { __proto__: null, en: 'en-GB', ar: 'ar-EG-u-nu-latn' };
let current = 'en';

export function setLocale(locale) {
  current = CATALOGUES[locale] ? locale : 'en';
  return current;
}

export function locale() {
  return current;
}

export function addCatalogue(locale, strings) {
  CATALOGUES[locale] = { __proto__: null, ...(CATALOGUES[locale] || {}), ...strings };
  delete byEnglish[locale];
  seen.clear();
}

/** Translations of plan content, as { 'Bench Press': 'بنش برس' }. */
export function addContent(locale, pairs) {
  seen.clear();
  CONTENT[locale] = { __proto__: null, ...(CONTENT[locale] || {}), ...pairs };
}

/** Load a language's text (nothing to do for English). Never throws: a
 * file that can't be read leaves the app in English. */
export async function loadLocale(loc) {
  if (loc !== 'ar' || CATALOGUES.ar) return;
  try {
    const [ui, content] = await Promise.all([import('../i18n/ar.js'), import('../content.ar.json', { with: { type: 'json' } })]);
    addContent('ar', content.default);
    addCatalogue('ar', ui.default);
    // Safety, health and backup lines nobody has approved yet stay English.
    if (flagOn('arabic_drafts', APP)) {
      const drafts = await import('../i18n/ar.review.js');
      addCatalogue('ar', drafts.default);
      addContent('ar', drafts.content);
    }
    PATTERNS.ar = ui.pattern;
  } catch { /* English */ }
}

/** Content made of parts ("Cat-cow, 45s", "8-12 per leg"): a language file
 * can hold a function (text, lookup) => translation or null. */
const PATTERNS = { __proto__: null };

/** Names the app makes itself and saves in English ("Made for you, 3
 * days", "Push A"), by their key and the parts to fill in again. */
/** @type {[string, RegExp][]} */
const SAVED_NAMES = [
  ['build.name', /^Made for you, (?<n>\d+) days$/],
  ['build.dayLetter', /^(?<name>.+) (?<letter>[A-G])$/],
  ['gym.newName', /^Gym (?<n>\d+)$/],
];
function savedName(text) {
  for (const [key, re] of SAVED_NAMES) {
    const parts = re.exec(text)?.groups;
    if (parts && CATALOGUES[current]?.[key] && (!parts.name || tc(parts.name) !== parts.name)) return t(key, parts);
  }
  return null;
}

/** The interface's own words by their English text, for a label that was
 * saved or built in English ("Upper body", "Recovery"). */
const byEnglish = { __proto__: null };
function interfaceWord(text) {
  const own = CATALOGUES[current];
  if (!own) return null;
  byEnglish[current] ??= Object.keys(en).reduce((map, k) => {
    if (typeof own[k] === 'string' && !en[k].includes('{')) map[en[k]] ??= own[k];
    return map;
  }, { __proto__: null });
  return byEnglish[current][text] ?? null;
}

const rules = { __proto__: null };
function pluralForm(loc, n) {
  rules[loc] ??= new Intl.PluralRules(loc);
  // A range ("8-12") takes the form of its last number.
  const last = typeof n === 'string' ? n.match(/[\d.]+(?=\D*$)/)?.[0] : n;
  return rules[loc].select(Math.abs(Number(last)) || 0);
}

/** The text of a value that may hold plural forms. */
function formOf(value, loc, vars) {
  if (typeof value === 'string') return value;
  const form = pluralForm(loc, vars[value.by || 'n']);
  return value[form] ?? value.other;
}

// Direction marks around a filled-in value, so "-2.5" and "8-12" keep
// their order inside Arabic text. Only in right-to-left languages.
const FSI = '\u2068';
const LRI = '\u2066';
const PDI = '\u2069';
const isolate = (s) => (/^[\p{Script=Arabic}\s]*$|^[\d\s،]+$/u.test(s) ? s : `${FSI}${s}${PDI}`);

/** "-3.8", "+20%", "3 × 8", "60 × 8-12": signs and × are written left to
 * right in Arabic too, but between numbers they would flip. A number may
 * already stand between direction marks, from a {gap}. */
const NUMBER = '[+\\-\u2212]?[\\u2066-\\u2068]*[+\\-\u2212]?\\d[\\d.,:/]*%?\\u2069*';
const SUM = new RegExp(`(?<![\\p{L}\\d.,:\u2212-])${NUMBER}(?:\\s?[×\u2013-]\\s?${NUMBER})*`, 'gu');
const UNIT = /(\d\u2069*) (?=(?:كجم|جم|سعرة|مل|لتر|سم|كم|د|ث)(?!\p{L}))/gu;
const MARKS = /[\u2066-\u2069]/g;
const keepNumbers = (text) => text.replace(SUM, (m) => {
  if (!/[+×\u2013\u2212]|^[\u2066-\u2068]*-/.test(m)) return m;
  const open = m.match(/[\u2066-\u2068]/g)?.length || 0;
  const closed = m.match(/\u2069/g)?.length || 0;
  // "2 × 8-12 per leg": the second gap ends after its words. Its number
  // joins the run; the end mark left over does nothing. The other way
  // round a start mark would stay open, so the text stays as it is.
  if (closed > open) return m;
  return `${LRI}${open > closed ? m.replace(MARKS, '') : m}${PDI}`;
}).replace(UNIT, '$1\u00A0');

/** Text without the direction marks, for a file, a share or speech. */
export function plainText(s) {
  return String(s ?? '').replace(/[\u2066-\u2069\u200e\u200f\u061c]/g, '').replace(/\u00A0(?=\p{Script=Arabic})/gu, ' ');
}

export function t(key, vars = {}) {
  const own = CATALOGUES[current]?.[key];
  const rtl = RTL.has(current);
  const raw = own == null ? CATALOGUES.en[key] ?? key : formOf(own, current, vars);
  const text = raw.replace(/\{(\w+)(?::(\w+))?\}/g, (m, name, unit) => {
    if (!(name in vars)) return m;
    // {n:set} is a count with its noun: unit.set in the language's file.
    if (unit) return t(`unit.${unit}`, { n: vars[name] });
    // {app} is another app's name: "Strong" stays "Strong".
    const v = typeof vars[name] === 'string' && name !== 'app' ? tc(vars[name]) : String(vars[name]);
    return rtl ? isolate(v) : v;
  });
  // An English line in an Arabic screen (not translated, or waiting for a
  // reader's approval) still reads left to right.
  if (!rtl) return text;
  return own == null && raw !== key ? `${LRI}${text}${PDI}` : keepNumbers(text);
}

/** Numbers put together in the code ("55 × 10"), for the screen. */
export const nums = (text) => (RTL.has(current) ? keepNumbers(String(text)) : text);

/** The English text, whatever the app's language: for a name that is saved
 * in the data ("Upper body"). tc() shows it in the person's language. */
export function tEn(key, vars = {}) {
  const own = current;
  current = 'en';
  try { return t(key, vars); } finally { current = own; }
}

/** Plan content in the person's language: tc('Bench Press'). `context`
 * picks another translation where one English word has two ("Back"). The
 * text itself when there is none, so names a person typed stay as typed.
 * Only for drawing: never save, compare or search on what it returns. */
export function tc(text, context) {
  if (current === 'en' || typeof text !== 'string' || !text) return text;
  const id = `${current}|${context || ''}|${text}`;
  let out = seen.get(id);
  if (out === undefined) {
    if (seen.size > 5000) seen.clear();
    out = lookup(text, context) ?? text;
    seen.set(id, out);
  }
  return out;
}

/** "bench press", "Push-Up": the same words in other letters (a catalogue
 * name, a name saved in small letters, a food with its capital). */
const byLower = { __proto__: null };
function anyCase(text) {
  const map = CONTENT[current];
  if (!map || text.length > 80) return null;
  byLower[current] ??= new Map(Object.keys(map).reverse().map((k) => [k.toLowerCase(), map[k]]));
  return byLower[current].get(text.toLowerCase()) ?? null;
}

function lookup(text, context) {
  const map = CONTENT[current] || {};
  return (context && map[`${context}|${text}`]) || map[text] || interfaceWord(text) || anyCase(text)
    || (/[A-Za-z]/.test(text) && text.length < 200 ? savedName(text) || PATTERNS[current]?.(text, (x) => lookup(x)) : null) || null;
}

/** "onion" -> "Onion". Arabic has no capitals, so nothing changes there. */
export const upperFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Whether tc() has its own words for this text. */
export function translated(text) {
  return tc(text) !== text;
}

export function dirOf(loc) {
  return RTL.has(String(loc).split('-')[0]) ? 'rtl' : 'ltr';
}

/** The locale dates and numbers are written in: the app's language, not
 * the phone's. */
export function dateLocale() {
  return DATE_LOCALES[current] || DATE_LOCALES.en;
}

/** The locale a person's data asks for (profile.locale, v2), else English.
 * English too while the Arabic flag is off (lib/flags.js). */
export function localeOf(data, build = APP) {
  const loc = data?.profile ? data.profile.locale || data.settings?.locale || 'en' : data?.settings?.locale || 'en';
  return loc === 'ar' && !flagOn('arabic', build) ? 'en' : loc;
}

/** Is there a language to pick? Only once the Arabic version is on. */
export const canPickLanguage = (build = APP) => flagOn('arabic', build);

/** The data with the app's language set. Before setup is finished there is
 * no profile yet, so it waits in the settings: a profile made only for this
 * would look like a finished setup. */
export function withLanguage(data, loc) {
  const locale = LANGUAGES.some(([k]) => k === loc) ? loc : 'en';
  if (localeOf(data) === locale) return data;
  return data.profile
    ? { ...data, profile: { ...data.profile, locale } }
    : { ...data, settings: { ...data.settings, locale } };
}

/** The language a brand new phone starts in: the phone's own, if the app has
 * it. People who already use the app are never switched. */
export function firstLanguage(phone, build = APP) {
  const loc = String(phone || '').toLowerCase().split(/[-_]/)[0];
  return canPickLanguage(build) && LANGUAGES.some(([k]) => k === loc) ? loc : 'en';
}
