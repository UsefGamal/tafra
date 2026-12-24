// "Anything hurt?" leads somewhere (T-22). A pain note written at the end
// of a session used to only lower a score. Now:
// - the finish screen offers "Set a limit" (the injury areas the safety
//   check already uses, so swaps keep that area out of the plan);
// - the next run of the same session shows the note once, before it starts;
// - two finished sessions in a row with a note add "see a doctor or physio".
// Weights and reps never change because of a note. Pure; painNote.test.js.

import { daysBetween } from './dates.js';

const noted = (w) => typeof w?.pain_note === 'string' && w.pain_note.trim() !== '';

// finished_at is a time stamp (ms) or, in older data, an ISO string.
const ms = (x) => (typeof x === 'number' ? x : Date.parse(x) || 0);

/** Finished workouts, newest first (date, then finish time). */
function finished(data) {
  return (data?.workouts || [])
    .filter((w) => w.finished_at)
    .sort((a, b) => (a.log_date === b.log_date ? ms(b.finished_at) - ms(a.finished_at) : b.log_date.localeCompare(a.log_date)));
}

/** Did the last two finished sessions, up to and including `workoutId`
 * (or the newest), both carry a pain note? */
export function painTwice(data, workoutId = null) {
  const list = finished(data);
  const at = workoutId == null ? 0 : list.findIndex((w) => w.id === workoutId);
  if (at < 0) return false;
  return noted(list[at]) && noted(list[at + 1]);
}

/** Before the next run of `sessionKey`: the note from the last finished
 * run of that session, or null. Once that run is done (with or without a
 * note of its own) the older note is no longer the last, so it shows once.
 * @returns {{ note: string, date: string, twice: boolean } | null} */
export function painBefore(data, sessionKey) {
  if (!sessionKey) return null;
  const list = finished(data);
  const last = list.find((w) => w.session_key === sessionKey);
  if (!last || !noted(last)) return null;
  return { note: last.pain_note.trim(), date: last.log_date, twice: painTwice(data, list[0]?.id ?? null) };
}

/** For a workout that is not a repeat of an old one: the note on the last
 * finished session, whatever it was, for `days` days.
 * @returns {{ note: string, date: string, twice: boolean } | null} */
export function painRecent(data, today, days = 14) {
  const last = finished(data)[0];
  if (!last || !noted(last) || daysBetween(last.log_date, today) >= days) return null;
  return { note: last.pain_note.trim(), date: last.log_date, twice: painTwice(data) };
}
