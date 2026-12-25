// What's planned on a given day. Mirrors content/gym_program.py
// (session_key_on, program_day_for, week_view); schedule.test.js keeps the
// same cases as tests/test_gym_program.py, so change both together.
import { addDays, shortWeekday, weekStart, weekdayName } from './dates.js';
import { locale, tc } from './i18n.js';
import { rotationKeyOn } from './rotation.js';

/** The session on `iso`. `moves` ([{ from, to, key }], data.session_moves)
 * shift a session to another day without touching the weekly plan. */
export function sessionKeyOn(iso, training, moves = []) {
  // A key the running plan doesn't have (a one-off change kept from the plan
  // before a routine switch, or a deleted session) reads as rest, never as a
  // crash (QA-01).
  const known = (key) => (key && key !== 'rest' && programDay(key, training) ? key : 'rest');
  if (training.rotation) {
    // Rotation mode (lib/rotation.js): weekday moves mean nothing here, but a
    // session or rest picked for one day still wins.
    const pick = moves.find((m) => m.to === iso && m.from == null && (m.key === 'rest' || known(m.key) !== 'rest'));
    return pick ? known(pick.key) : known(rotationKeyOn(iso, training.rotation));
  }
  const moved = moves.find((m) => m.to === iso);
  if (moved) return known(moved.key);
  if (moves.some((m) => m.from === iso)) return 'rest';
  const entry = training.trainer_plan.schedule.find((d) => d.day === weekdayName(iso));
  return entry ? known(entry.session) : 'rest';
}

export function programDay(key, training) {
  return training.program.find((d) => d.key === key) || null;
}

/** The session on `iso`. On a rest day, the next session in the coming
 * week with isRestToday and the date it falls on. null when the next 7 days
 * are all rest (a sick week or a holiday set to Rest, QA-02). */
export function programDayFor(iso, training, moves = []) {
  const key = sessionKeyOn(iso, training, moves);
  if (key !== 'rest') return { ...programDay(key, training), isRestToday: false, onDate: iso };
  for (let i = 1; i < 8; i += 1) {
    const later = addDays(iso, i);
    const laterKey = sessionKeyOn(later, training, moves);
    if (laterKey !== 'rest') return { ...programDay(laterKey, training), isRestToday: true, onDate: later };
  }
  return null;
}

/** The first session after `iso` (LF-9: the finish screen says what's next). */
export function nextSessionAfter(iso, training, moves = []) {
  return programDayFor(addDays(iso, 1), training, moves);
}

/** The 7 days of the week holding `iso`; `data` sets the week start. */
export function weekView(iso, training, moves = [], data = null) {
  const start = weekStart(iso, data);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const key = sessionKeyOn(date, training, moves);
    return {
      date,
      short: shortWeekday(date),
      key,
      label: key === 'rest' ? 'Rest' : programDay(key, training).label,
      tile: key === 'rest' ? 'Rest' : tileLabel(programDay(key, training).label),
      isToday: date === iso,
    };
  });
}

/** A session name short enough for a week-strip tile (about 37px wide on
 * a 360px phone), so variants stay apart: 'Full body A' -> 'FB A',
 * 'Upper B' -> 'Up B', 'Lower A (Home)' -> 'Lo A', 'Push' -> 'Push'. Never
 * ends in an ellipsis; the full name is in the tile's label and the sheet. */
export function tileLabel(label) {
  if (locale() !== 'en') return tileInLanguage(tc(String(label || '')));
  const clean = String(label || '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
  if (clean.length <= 5) return clean;
  const words = clean.split(/\s+/).filter((w) => !/^(&|and|\+|-)$/i.test(w));
  const last = words[words.length - 1];
  const variant = words.length > 1 && /^([A-Z]|\d{1,2})$/i.test(last) ? last.toUpperCase() : null;
  const base = variant ? words.slice(0, -1) : words;
  const short = base.length > 1
    ? base.slice(0, 3).map((w) => w[0].toUpperCase()).join('')
    : variant ? base[0].slice(0, 2) : base[0].slice(0, 5);
  return variant ? `${short} ${variant}` : short;
}

/** The same for a translated name, where first letters say nothing: its first
 * word without "ال", and the variant. 'الجسم كله أ' -> 'جسم أ'. */
function tileInLanguage(label) {
  const words = label.replace(/\s*\(.*?\)\s*/g, ' ').replace(/[\u2066-\u2069]/g, '').trim().split(/\s+/);
  const last = words.length > 1 && /^(\p{L}|هـ|\d{1,2})$/u.test(words[words.length - 1]) ? ` ${words[words.length - 1]}` : '';
  return `${words[0].replace(/^ال(?=...)/, '').slice(0, 6)}${last}`;
}

/** '2m' -> 120, '1.5-2m' -> 90, '45s per arm' -> 45. Same as rest_seconds(). */
export function restSeconds(rest) {
  if (!rest) return null;
  const m = /^\s*(\d+(?:\.\d+)?)(?:-\d+(?:\.\d+)?)?\s*([ms])/.exec(rest);
  if (!m) return null;
  const v = Number(m[1]);
  return m[2] === 'm' ? Math.round(v * 60) : Math.round(v);
}

// ── Moving a session ───────────────────────────────────────────────────

/** Move the session planned on `from` to `to` (a rest day). Moves older
 * than two weeks are dropped so the list stays short. */
export function moveSession(data, training, from, to) {
  const moves = data.session_moves || [];
  const key = sessionKeyOn(from, training, moves);
  if (key === 'rest' || from === to) return data;
  const keep = moves.filter((m) => m.to !== from && m.from !== from && m.to !== to && m.to >= addDays(from, -14));
  const original = moves.find((m) => m.to === from);
  // A session picked for one day (from: null) leaves that day empty when it moves on.
  if (original && original.from == null) {
    const planned = sessionKeyOn(from, training, []);
    const emptied = planned === 'rest' ? [] : [{ from: null, to: from, key: 'rest' }];
    return { ...data, session_moves: [...keep, ...emptied, { from: null, to, key }] };
  }
  const next = original ? { from: original.from, to, key } : { from, to, key };
  return { ...data, session_moves: next.from === next.to ? keep : [...keep, next] };
}

/** Do `key` (a session key or 'rest') on `iso` instead of what's on, for
 * that day only. A session moved onto `iso` from another day keeps that
 * day empty. Picking what the weekly plan has drops the change. */
export function setSessionOn(data, training, iso, key) {
  const moves = data.session_moves || [];
  if (sessionKeyOn(iso, training, moves) === key) return data;
  const existing = moves.find((m) => m.to === iso);
  const keep = moves.filter((m) => m.to !== iso && m.to >= addDays(iso, -14));
  const from = existing?.from ?? null;
  if (from == null && sessionKeyOn(iso, training, keep) === key) return { ...data, session_moves: keep };
  return { ...data, session_moves: [...keep, { from, to: iso, key }] };
}

/** The plan read by weekday even in rotation mode: for counts per week
 * (planned sets, training days), where rotation's 'a session every day
 * ahead' would overcount. The weekly plan has the same sessions. */
export function weekdaysOnly(training) {
  if (!training?.rotation) return training;
  const { rotation, ...rest } = training;
  return rest;
}

/** The moves that count: in rotation mode only one-day picks (weekday
 * moves mean nothing there), else all of them. */
export function activeMoves(moves = [], training = null) {
  return training?.rotation ? moves.filter((m) => m.from == null) : moves;
}

/** True when `iso` shows something other than the weekly plan. */
export function isChangedOn(iso, moves = []) {
  return moves.some((m) => m.to === iso);
}

/** Put a moved session back on its planned day. */
export function undoMove(data, to) {
  return { ...data, session_moves: (data.session_moves || []).filter((m) => m.to !== to) };
}

/** Days from `from` through the next 7 that have no session: where it can go. */
export function moveTargets(from, training, moves = []) {
  return Array.from({ length: 8 }, (_, i) => addDays(from, i)).filter((d) => d !== from && sessionKeyOn(d, training, moves) === 'rest');
}
