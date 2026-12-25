// What the home-screen widget shows, one entry per date for the coming
// week, so it stays right after midnight without the app running.
//
// Each entry:
//   kicker/title/subtitle  the session ("Today · 07:00", "Push", its focus),
//                          or the next one on a rest day
//   streak                 "3" (training days in a row), or ""
//   tonight                "Tonight 20:00 · Zone 2 walk", or ""
//   fast                   { iftar, suhoor } on a Ramadan day, else null
//   meals                  [{ time, name, what, done }] in time order; the
//                          widget shows the first one not eaten and not past
//   stats                  "Protein 62/170 g · Water 1.5/3 L"
//   week                   [{ d: 'S', s: 'done'|'train'|'rest', today }]
//                          (a past day not trained shows as plain as a rest
//                          day: no orange 'missed', BACK-1)
//   route                  where tapping the session opens: 'workout' or 'plan'
import { t, tc } from './i18n.js';
import { comeback } from './comeback.js';
import { addDays, longWeekday, weekdayLetter } from './dates.js';
import * as D from './data.js';
import { eveningDone, eveningOn } from './evening.js';
import { weekStreaks } from './insights.js';
import { pauseHolds } from './streakPause.js';
import { extrasOn, extrasTotals } from './foodExtras.js';
import { macroTargets } from './macros.js';
import { activePlan } from './plan.js';
import { slotLabel } from './meals.js';
import { dayFor } from './mealLibrary.js';
import { planFit } from './portions.js';
import { programDayFor, weekView } from './schedule.js';
import { effectiveTimes, ramadanActive, ramadanOf } from './ramadan.js';
import { sessionAt } from './times.js';
import { trendSeries } from './progress.js';

export const WIDGET_DAYS = 7;

function optionFor(meal, log) {
  return meal.options.find((o) => o.key === log?.option_key) || meal.options[0];
}

/** "A bowl of ful medames, 2 boiled eggs, half a wholewheat pita". The
 * content already merges repeats (P14-19); any left are counted here. */
export function mealWhat(option) {
  // Library meals (lib/mealLibrary.js) have a name; older options list foods.
  if (option.name) return tc(option.name);
  const counts = new Map();
  for (const i of (option.ingredients || []).map((x) => tc(x))) counts.set(i, (counts.get(i) || 0) + 1);
  const s = [...counts].map(([name, n]) => (n > 1 ? `${name} ×${n}` : name)).join(t('list.sep'));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "Hide numbers on the widget" (Settings > Modules). */
export function widgetPrivate(data) {
  return data?.settings?.widget_private === true;
}

/** The words the widgets and the water tile put together themselves, with
 * their {gaps} left in (Words.java). `%s` is the running clock. */
export const widgetWords = () => Object.fromEntries([
  'fillWeek', 'thisWeek', 'openPlan', 'iftar', 'suhoor', 'mealsDone', 'mealsLogged', 'nextMeal',
  'waterAdded', 'waterTap', 'waterOpen', 'waterTotal', 'add500', 'today', 'openOnce', 'waterToday', 'tileLabel', 'tileToday', 'tileAdd',
].map((k) => [k, t(`widgetSays.${k}`)]));

export function widgetDays(data, content, today) {
  const T = activePlan(data, content);
  const N = content.nutrition;
  const moves = data.session_moves || [];
  const times = effectiveTimes(data, content, today);
  // Weeks in a row, the same streak as Home and Stats (REW-1).
  // Back after a gap: no streak at all, so nothing says one ended (BACK-1).
  // A paused week holds the streak through the gap (UX-12).
  // Quests off hides every streak (red-team U-F4).
  const streak = !D.moduleOn(data, 'quests') || (comeback(data, today) && !pauseHolds(data, today)) ? 0 : weekStreaks(data, today).current;
  // SEC-11: the widget is on the home screen for anyone to see; this hides
  // protein, water and what the next meal is.
  const hide = widgetPrivate(data);
  const trained = new Set(data.workouts.filter((w) => w.finished_at || w.sets.length).map((w) => w.log_date));
  const showMeals = D.moduleOn(data, 'meals');
  const showWater = D.moduleOn(data, 'water');
  const protein = macroTargets(data, N, today).protein;
  const fit = planFit(data, N, today);
  // DV-29: the trend weight and its week's change, today only.
  const trendLine = D.moduleOn(data, 'weight') && !data.safety?.hide_weight ? weekTrend(data.body_logs, today) : '';

  const out = [];
  for (let i = 0; i < WIDGET_DAYS; i += 1) {
    const date = addDays(today, i);
    const next = programDayFor(date, T, moves);
    const done = D.workoutOn(data, date);
    const evening = eveningOn(data, date);

    const { day } = dayFor(date, data, N, today, fit);
    const meals = showMeals
      ? day.meals
        .map((m) => {
          const log = D.mealLog(data, date, m.slot);
          // Something else was eaten here (UX-20): show and count that.
          if (log?.custom) return { time: times.meal_times[m.slot] || '', name: slotLabel(m.slot), what: log.custom.name || t('widget.somethingElse'), done: Boolean(log.completed), protein: log.custom.protein || 0 };
          return { time: times.meal_times[m.slot] || '', name: slotLabel(m.slot), what: mealWhat(optionFor(m, log)), done: Boolean(log?.completed), protein: (log?.completed && log.eaten ? log.eaten.protein : optionFor(m, log).protein) || 0 };
        })
        .sort((a, b) => (a.time < b.time ? -1 : 1))
      : [];
    // Extra foods count too (UX-13).
    const eaten = Math.round(meals.filter((m) => m.done).reduce((n, m) => n + m.protein, 0) + (showMeals ? extrasTotals(extrasOn(data, date)).protein : 0));
    const stats = [];
    // The trend first: the line is one row and the end gets cut.
    if (i === 0 && trendLine) stats.push(trendLine);
    if (showMeals) stats.push(t('widget.protein', { eaten, protein }));
    if (showWater) stats.push(t('widget.water', { l: (D.waterOn(data, date) / 1000).toFixed(1), goal: D.waterGoal(data) / 1000 }));

    const week = weekView(date, T, moves, data).map((w) => ({
      d: weekdayLetter(w.date),
      s: trained.has(w.date) ? 'done' : w.key === 'rest' || w.date < date ? 'rest' : 'train',
      today: w.date === date,
    }));

    const base = {
      date,
      streak: i === 0 && streak > 0 ? t('widget.weeks', { n: streak }) : '',
      tonight: evening && !eveningDone(data, date, evening) ? t('widget.tonight', { time: times.evening_time, label: evening.label }) : '',
      meals: meals.map(({ protein: _p, ...m }) => (hide ? { ...m, what: '' } : m)),
      stats: hide ? '' : stats.join(' · '),
      week,
      // The week widget (UX-15): sessions this week against the streak's need, and the streak.
      weekLine: weekLine(data, date),
      weekStreak: weekStreakOn(data, date),
      // Ramadan (UX compare item 14): the widget counts down to iftar or suhoor itself.
      fast: ramadanActive(data, date) ? { iftar: ramadanOf(data).iftar, suhoor: ramadanOf(data).suhoor, last: date === ramadanOf(data).to } : null,
    };
    out.push(
      !next
        ? { ...base, kicker: t('widget.restDay'), title: t('widget.noSession'), subtitle: t('widget.restRecover'), route: 'plan' }
        : next.isRestToday
        ? { ...base, kicker: t('widget.restDay'), title: t('restTimer.next', { label: next.label }), subtitle: sessionAt(times) ? t('widget.dayAt', { day: longWeekday(next.onDate), time: times.session_time }) : longWeekday(next.onDate), route: 'plan' }
        : {
            ...base,
            kicker: done?.finished_at ? t('widget.doneToday') : sessionAt(times) ? t('widget.todayAt', { time: times.session_time }) : t('widget.today'),
            title: tc(next.label),
            subtitle: tc(next.focus),
            route: done?.finished_at ? 'plan' : 'workout',
          },
    );
  }
  return out;
}

/** "94.6 kg ▼0.4": the last weigh-in, as on Home, and how the trend moved
 * over 7 days (no arrow without a trend from a week ago). */
export function weekTrend(logs, today) {
  const s = trendSeries(logs || []).filter((p) => p.date <= today);
  if (!s.length) return '';
  const now = s[s.length - 1];
  const weekAgo = addDays(today, -7);
  const before = [...s].reverse().find((p) => p.date <= weekAgo);
  const kg = t('unit.kg', { n: now.weight.toFixed(1) });
  if (!before) return kg;
  const d = Math.round((now.trend - before.trend) * 10) / 10;
  return `${kg} ${d === 0 ? '=' : d > 0 ? '▲' : '▼'}${Math.abs(d).toFixed(1)}`;
}

/** The meal the widget shows at `hhmm`: the first not eaten whose time hasn't
 * passed by more than an hour; null when the day's eating is over. Mirrors
 * TodayWidget.nextMeal() in Java. */
export function nextMeal(meals, hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const now = h * 60 + m;
  return meals.find((x) => {
    if (x.done || !x.time) return false;
    const [mh, mm] = x.time.split(':').map(Number);
    return mh * 60 + mm + 60 >= now;
  }) || null;
}

/** "2 of 3 sessions this week", or "Week paused" (UX-12), for the week widget. */
export function weekLine(data, date) {
  const w = weekStreaks(data, date).week;
  if (w.paused && w.done < w.need) return t('widget.weekPaused');
  return t('widget.weekLine', { done: w.done, need: w.need });
}

/** The streak as it stands on `date` ("3 wk", or '' when none or back after a gap), for the week widget. */
export function weekStreakOn(data, date) {
  const n = !D.moduleOn(data, 'quests') || (comeback(data, date) && !pauseHolds(data, date)) ? 0 : weekStreaks(data, date).current;
  return n > 0 ? t('widget.weeks', { n }) : '';
}
