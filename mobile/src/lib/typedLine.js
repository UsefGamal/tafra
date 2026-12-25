// The typed welcome line (Arise Dec 2026, PR 6): once, on Home after the
// hold to commit, one plain line with the person's real plan types out:
// "Full body, 3 days: Sun, Tue, Thu at 7:00. Full body A is today."
// Pure parts here; components/TypedLine.jsx is the DOM side. setup.js
// finishSetup sets setup.welcome_due, Home clears it once the line shows,
// so it never comes back and older phones (no key) never see it.

import { dateLocale, clockTime, longWeekday, weekdayName } from './dates.js';
import { sessionDays } from './holdCommit.js';
import { t } from './i18n.js';
import { activePlan } from './plan.js';
import { effectiveTimes } from './ramadan.js';
import { programDayFor, weekdaysOnly, weekView } from './schedule.js';
import { sessionTimeOn } from './times.js';

/** Time per letter, in ms. */
export const TYPE_MS = 30;

/** The letters of `text` as a person sees them: an emoji, an accented
 * letter or a joined Arabic letter stays one piece. */
export function graphemes(text) {
  const s = String(text ?? '');
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    return [...new Intl.Segmenter(dateLocale(), { granularity: 'grapheme' }).segment(s)].map((x) => x.segment);
  }
  return Array.from(s);
}

/** The pieces the line types in: letters, or whole words (each with the
 * space after it) for right-to-left text, where Arabic letters would
 * otherwise change shape as the next one joins. Each piece costs its
 * letters, so both ways take the same time. */
function pieces(text, byWord) {
  if (!byWord) return graphemes(text).map((g) => ({ s: g, n: 1 }));
  return (String(text ?? '').match(/\s*\S+\s*/g) || []).map((w) => ({ s: w, n: graphemes(w.trim()).length || 1 }));
}

/** How long the whole line takes to type, in ms. */
export function typeDuration(text, per = TYPE_MS) {
  return graphemes(text).filter((g) => !/^\s$/.test(g)).length * per;
}

/** What shows `elapsed` ms in: the start of `text`, growing a letter (or a
 * word, `byWord`) at a time. `reduced` (reduced motion): all of it at once. */
export function typedAt(text, elapsed, { per = TYPE_MS, byWord = false, reduced = false } = {}) {
  const s = String(text ?? '');
  if (reduced || !(per > 0)) return s;
  if (!(elapsed > 0)) return '';
  let budget = Math.floor(elapsed / per);
  let out = '';
  for (const p of pieces(s, byWord)) {
    // Spaces between letters are free, so a word never waits on a gap.
    const cost = byWord ? p.n : (/^\s$/.test(p.s) ? 0 : 1);
    if (cost > budget) break;
    budget -= cost;
    out += p.s;
  }
  return out;
}

/** The welcome line from the plan as saved: its name, its training days,
 * the time, and the first session (today or the next one). null when
 * nothing is planned in the coming week. `hour12` follows the phone.
 * @param {any} data @param {any} content @param {string} today
 * @param {{ hour12?: boolean }} [opts] */
export function welcomeLine(data, content, today, { hour12 = undefined } = {}) {
  const T = activePlan(data, content);
  const next = programDayFor(today, T, data.session_moves || []);
  if (!next?.label) return null;
  const days = sessionDays(weekView(today, weekdaysOnly(T), [], data)).join(t('list.sep'));
  const at = sessionTimeOn(effectiveTimes(data, content, next.onDate), weekdayName(next.onDate));
  const time = at ? clockTime(at, { hour12, am: t('time.am'), pm: t('time.pm') }) : null;
  const vars = { plan: T.trainer_plan?.name || '', days, time, session: next.label, day: longWeekday(next.onDate) };
  const key = next.onDate === today ? 'home.welcome.today' : 'home.welcome.next';
  return t(time ? key : `${key}NoTime`, vars);
}

/** Setup just finished: Home shows the line once. */
export function welcomeDue(data) {
  return data?.setup?.welcome_due === true;
}

/** The line has shown (or can't): never again. */
export function welcomeSeen(data) {
  if (!data?.setup || !('welcome_due' in data.setup)) return data;
  const { welcome_due: _gone, ...setup } = data.setup;
  return { ...data, setup };
}
