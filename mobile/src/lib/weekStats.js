// The Sunday wrap-up (WRAP-1): a calm look back at the week that ended,
// effort only. Pure helpers, tested in weekStats.test.js.
//
// What never goes in here: weight, body measurements, calories, Ramadan
// state or safety answers. The wrap-up, its picture and the "send my week"
// text are built from this object only, so leaving them out here keeps
// them out everywhere.
import { extrasOn, extrasTotals } from './foodExtras.js';
import { isWorkSet, moduleOn, trained } from './data.js';
import { addDays, fromISO, dateLocale, weekStart } from './dates.js';
import { t as tr } from './i18n.js';
import { plannedPerWeek, weekNeed, weekStreaks } from './insights.js';
import { macroTargets } from './macros.js';
import { gateOn, kcalHidden } from './safety.js';

/** Days a watch average needs before it is shown. */
export const MIN_WORN_DAYS = 3;
/** Share of the protein target that counts as reaching it. */
export const PROTEIN_SHARE = 0.9;

const dayMonth = (iso) => fromISO(iso).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' });
const days = (start) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

/** The plan block running in the week starting `weekIso`, or null. */
function blockFor(data, weekIso) {
  const end = addDays(weekIso, 6);
  const blocks = (data?.program?.blocks || []).filter((b) => b && b.started_on).sort((a, b) => (a.started_on < b.started_on ? -1 : 1));
  let block = blocks[0] || null;
  for (const b of blocks) if (b.started_on <= end) block = b;
  return block;
}

/** Protein eaten on a date: ticked plan meals at the numbers copied when
 * ticked (DA-1), and meals logged as something else at their own. */
function proteinOn(data, date) {
  let sum = 0;
  for (const m of data.meal_logs || []) {
    if (m.log_date !== date || !m.completed) continue;
    sum += Number((m.custom || m.eaten)?.protein) || 0;
  }
  // Foods added on top of meals (UX-13).
  return sum + extrasTotals(extrasOn(data, date)).protein;
}

function average(values) {
  return values.length >= MIN_WORN_DAYS ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
}

/** The week holding `weekIso` (from its first day), in effort only. */
export function weekStats(data, content, weekIso) {
  const start = weekStart(weekIso, data);
  const dates = days(start);
  const inWeek = new Set(dates);
  const end = dates[6];
  const workouts = (data.workouts || []).filter((w) => inWeek.has(w.log_date));
  const trainedDays = new Set(workouts.filter(trained).map((w) => w.log_date));
  const workSets = workouts.reduce((n, w) => n + (w.sets || []).filter(isWorkSet).length, 0);
  const planned = plannedPerWeek(blockFor(data, start));

  const slots = content.nutrition.meal_slots.length;
  const ticked = new Map();
  for (const m of data.meal_logs || []) if (m.completed && inWeek.has(m.log_date)) ticked.set(m.log_date, (ticked.get(m.log_date) || 0) + 1);
  // Meals off (T-12): no meal or protein rows at all, not a "0".
  const mealsOn = moduleOn(data, 'meals');
  const mealDays = mealsOn ? dates.filter((d) => (ticked.get(d) || 0) >= slots).length : null;

  // Protein only when it is safe to talk about food numbers: not under the
  // protein limit, and not with calories hidden.
  const proteinOff = !mealsOn || gateOn(data, 'protein_cap', end) || kcalHidden(data);
  const proteinDays = proteinOff ? null : dates.filter((d) => {
    const target = macroTargets(data, content.nutrition, d).protein;
    return target > 0 && proteinOn(data, d) >= target * PROTEIN_SHARE;
  }).length;

  const health = data.health_daily || {};
  const steps = average(dates.map((d) => health[d]?.steps).filter((v) => v > 0));
  const sleepMin = average(dates.map((d) => health[d]?.sleep_min).filter((v) => v > 0));

  const kept = trainedDays.size >= weekNeed(data)(start);
  const streak = weekStreaks(data, end).current;
  // Trained on days nothing else got ticked: a busy week, shown up anyway.
  const busy = [...trainedDays].filter((d) => !ticked.get(d)).length;
  return {
    week: { start, end },
    sessions: { done: trainedDays.size, planned: planned || null },
    workSets,
    mealDays,
    proteinDays,
    steps,
    sleepMin,
    kept,
    streak,
    trainedDespite: trainedDays.size ? busy >= 2 : null,
  };
}

/** Was anything done that week at all? A quiet week gets no card. */
export function hasWeek(stats) {
  return stats.sessions.done > 0 || stats.mealDays > 0 || stats.workSets > 0;
}

/** The one line at the bottom of the wrap-up. Never about what wasn't
 * done: a streak, else a kept week, else the sessions there were. */
export function identityLine(stats, t = tr) {
  if (stats.streak >= 2) return t('wrap.idStreak', { n: stats.streak });
  if (stats.kept) return t('wrap.idKept');
  if (stats.sessions.done > 0) return t(stats.sessions.done === 1 ? 'wrap.idShowedOne' : 'wrap.idShowed', { n: stats.sessions.done });
  return '';
}

/** "3 of 4 sessions · 46 sets", the card's one line. */
export function summaryLine(stats, t = tr) {
  const s = stats.sessions;
  const sessions = !s.planned ? t(s.done === 1 ? 'wrap.sessionsOne' : 'wrap.sessionsN', { n: s.done })
    : s.done > s.planned ? t('wrap.sessionsOver', { done: s.done, planned: s.planned })
      : t('wrap.sessionsOf', { done: s.done, planned: s.planned });
  return `${sessions} · ${t(stats.workSets === 1 ? 'wrap.setsOne' : 'wrap.setsN', { n: stats.workSets })}`;
}

/** Home's week line: "2 of 3 training days this week · kept · 14 work sets".
 * Always against the plan's own number, never the streak's need (the need
 * is planned - 1, so "3 of 2" read as a bug), and never "4 of 3": more days
 * than planned say both numbers plainly. "kept" once the streak rule is met. */
export function weekDaysLine({ days, planned, need, sets }, t = tr) {
  const head = !planned ? t(days === 1 ? 'home.weekDayOne' : 'home.weekDaysN', { days })
    : days > planned ? t('home.weekDaysOver', { days, planned })
      : t('home.weekDays', { days, planned });
  const parts = [head];
  if (planned && days >= need) parts.push(t('home.weekKept'));
  parts.push(t(sets === 1 ? 'home.weekSetOne' : 'home.weekSets', { n: sets }));
  return parts.join(' · ');
}

/** The short count beside Home's week strip (Home simplify): "2 of 3
 * workouts", "kept" once the week is kept; the work sets live on Stats. */
export function weekShortLine({ days, planned, need }, t = tr) {
  if (!planned) return t(days === 1 ? 'home.weekShortOne' : 'home.weekShortN', { days });
  // Never "4 of 3" (design laws plan #2).
  const head = t(days > planned ? 'home.weekShortOver' : 'home.weekShort', { days, planned });
  return days >= need ? `${head} · ${t('home.weekKept')}` : head;
}

/** The week a wrap-up on the first two days of a week (Sunday and Monday,
 * or Monday and Tuesday for a Monday week) is about, or null on other days. */
export function wrapWeek(today, data) {
  const thisWeek = weekStart(today, data);
  const day = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${thisWeek}T00:00:00Z`)) / 86400000);
  return day <= 1 ? addDays(thisWeek, -7) : null;
}

/** Should Home offer the wrap-up today? Sunday and Monday, for the week
 * that just ended, until dismissed; never in the first week after setup,
 * and never for a quiet week. */
export function wrapDue(data, content, today) {
  const week = wrapWeek(today, data);
  if (!week) return false;
  if (data?.settings?.wrapup_seen === week) return false;
  if (data?.setup?.done_on && data.setup.done_on > week) return false;
  return hasWeek(weekStats(data, content, week));
}

/** Dismiss this week's wrap-up. */
export function dismissWrap(data, today) {
  const week = wrapWeek(today, data);
  return week ? { ...data, settings: { ...data.settings, wrapup_seen: week } } : data;
}

/** The plain text for "Send my week": the person reads and edits it in
 * the share sheet and picks the chat. `check` is the About data check line. */
export function weekText(stats, { feel = '', check = '' } = {}, t = tr) {

  const s = stats.sessions;
  const lines = [
    t('wrap.textTitle', { from: dayMonth(stats.week.start), to: dayMonth(stats.week.end) }),
    `${t('wrap.rowSessions')}: ${s.planned ? t('wrap.ofN', { done: s.done, planned: s.planned }) : s.done}`,
    `${t('wrap.rowSets')}: ${stats.workSets}`,
  ];
  if (stats.mealDays != null) lines.push(`${t('wrap.rowMealDays')}: ${stats.mealDays}`);
  if (stats.proteinDays != null) lines.push(`${t('wrap.rowProteinShort')}: ${stats.proteinDays}`);
  const how = String(feel || '').trim();
  if (how) lines.push(`${t('wrap.rowFelt')}: ${how}`);
  if (check) lines.push(`${t('wrap.rowCheck')}: ${check}`);
  return lines.join('\n');
}

/** The lines on the shared picture: effort only (no meals, no protein). */
export function pictureLines(stats, t = tr) {
  const s = stats.sessions;
  const lines = [
    { label: t('wrap.rowSessions'), value: s.planned ? t('wrap.ofN', { done: s.done, planned: s.planned }) : String(s.done) },
    { label: t('wrap.rowSets'), value: String(stats.workSets) },
  ];
  if (stats.streak > 0) lines.push({ label: t('wrap.rowStreak'), value: t('wrap.weeksN', { n: stats.streak }) });
  return lines;
}

/** The streak, when this workout is the session that kept its week (design
 * laws plan #5): its day is the one that brought the week's training days up
 * to the need. 0 when it didn't, or when another session that day already
 * counted. Shown once, on the finish card. */
export function keptWeekBy(data, w) {
  if (!w) return 0;
  if (data.workouts.some((x) => x.log_date === w.log_date && x.id !== w.id)) return 0;
  const s = weekStreaks(data, w.log_date);
  return s.week.done === s.week.need ? s.current : 0;
}
