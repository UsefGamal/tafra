import { dateLocale, locale as appLocale } from './i18n.js';

export { dateLocale };

// Dates are plain local 'YYYY-MM-DD' strings everywhere in the app, the
// same shape the server used (date.isoformat()). Never UTC: a 7:00 session
// in Cairo must land on the local day.

export function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12); // noon: immune to DST edges
}

export function todayISO(now = new Date()) {
  return toISO(now);
}

/** Milliseconds from `now` until just after the next local midnight (1 s
 * past, so todayISO() has surely moved on). DST-safe: built from the local
 * calendar date, not by adding 24 h. */
export function msUntilMidnight(now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  return Math.max(1000, next.getTime() - now.getTime());
}

export function addDays(iso, n) {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function daysBetween(fromIso, toIso) {
  return Math.round((fromISO(toIso).getTime() - fromISO(fromIso).getTime()) / 86400000);
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** 'sunday' .. 'saturday' */
export function weekdayName(iso) {
  return WEEKDAYS[fromISO(iso).getDay()];
}

export function shortWeekday(iso) {
  // Arabic has no short names; without "ال" seven of them fit a phone's width.
  if (appLocale() !== 'en') return fromISO(iso).toLocaleDateString(dateLocale(), { weekday: 'short' }).replace(/^ال(?=...)/, '');
  const n = weekdayName(iso);
  return n[0].toUpperCase() + n.slice(1, 3);
}

/** One letter for the day, for the narrowest rows. Arabic day names all
 * start the same way ("الأحد"), so its own one-letter forms are used. */
export function weekdayLetter(iso) {
  if (appLocale() !== 'en') return fromISO(iso).toLocaleDateString(dateLocale(), { weekday: 'narrow' });
  return shortWeekday(iso)[0];
}

export function longWeekday(iso) {
  if (appLocale() !== 'en') return fromISO(iso).toLocaleDateString(dateLocale(), { weekday: 'long' });
  const n = weekdayName(iso);
  return n[0].toUpperCase() + n.slice(1);
}

/** Does this person's week start on Monday? (Settings, WEEK-1; Sunday
 * by default.) `data` may be left out, or be 'mon' / 'sun'. */
export function startsMonday(data) {
  return data === 'mon' || data?.profile?.week_start === 'mon';
}

/** The first day of the week holding `iso`: the Sunday on or before it,
 * or the Monday when the person's week starts on Monday. */
export function weekStart(iso, data) {
  const dow = fromISO(iso).getDay();
  return addDays(iso, -(startsMonday(data) ? (dow + 6) % 7 : dow));
}

export function formatDate(iso, locale = dateLocale()) {
  return fromISO(iso).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "12 Nov". */
export function dayMonth(iso, locale = dateLocale()) {
  return fromISO(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

/** "12 Nov 2026". */
export function longDate(iso, locale = dateLocale()) {
  return fromISO(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "Nov 2026" for a day. */
export function monthYear(iso, locale = dateLocale()) {
  return fromISO(iso).toLocaleDateString(locale, { month: 'short', year: 'numeric' });
}

/** "November 2026" for a "YYYY-MM" key. */
export function monthLabel(key, locale = dateLocale()) {
  return new Date(`${key}-15T12:00`).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
}

/** "Thu 12 Nov, 08:14" for a time in ms. */
export function dateTime(at, locale = dateLocale()) {
  return new Date(at).toLocaleString(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', ...(locale.startsWith('ar') ? { hour12: false } : {}) });
}

/** Whether the phone writes times on a 12-hour clock ("7:00 AM"): its
 * locale's hour cycle, the same setting a time field follows. Pass a
 * locale to test one. */
export function phoneHour12(locale = undefined) {
  try {
    const hc = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle;
    return hc === 'h12' || hc === 'h11';
  } catch { return false; }
}

/** A clock time for a person to read, the way their time fields show it:
 * '19:05' -> '7:05 PM' on a 12-hour phone, '19:05' on a 24-hour one, and
 * '07:00' -> '7:00'. `am` and `pm` are the words (t('time.am')). null for
 * anything that isn't HH:MM. */
export function clockTime(hhmm, { hour12 = phoneHour12(), am = 'AM', pm = 'PM' } = {}) {
  const m = typeof hhmm === 'string' ? /^(\d{1,2}):(\d{2})$/.exec(hhmm) : null;
  if (!m) return null;
  const h = Number(m[1]);
  if (!hour12) return `${h}:${m[2]}`;
  // A no-break space, so '7:00' and 'AM' never land on two lines.
  return `${h % 12 || 12}:${m[2]}\u00a0${h < 12 ? am : pm}`;
}

/** 12345 as "12,345". */
export function formatNumber(n, locale = dateLocale()) {
  return Number(n).toLocaleString(locale);
}
