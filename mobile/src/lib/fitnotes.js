// Reads the workouts CSV of FitNotes (Android). The file doesn't name the
// app, so the header says what it is:
//   Date,Exercise,Category,Weight (kgs),Reps,Distance,Distance Unit,Time[,Comment]
// "Weight (lbs)", or "Weight" with a "Weight Unit" column, also occur. It has
// no workout names and no warm-up mark: a day is one workout. Comments are
// private notes no screen needs, so they are left behind. Pure;
// fitnotes.test.js.
import { CSV_MAX_BYTES, CSV_MAX_NAME, CSV_MAX_ROWS, CsvError, csvDate, num, okDate, parseCsv, unitOf, weightColumns } from './csv.js';
import { SET_LIMITS } from './dataFile.js';
import { cleanCardio } from './setPlan.js';

const LB = 0.45359237;
const KM = { __proto__: null, km: 1, kms: 1, kilometers: 1, kilometres: 1, m: 0.001, meters: 0.001, metres: 0.001, mi: 1.609344, mile: 1.609344, miles: 1.609344, ft: 0.0003048, feet: 0.0003048, yd: 0.0009144, yards: 0.0009144 };
const GROUPS = { __proto__: null, chest: 'Chest', back: 'Back', legs: 'Legs', shoulders: 'Shoulders', biceps: 'Arms', triceps: 'Arms', arms: 'Arms', forearms: 'Arms', abs: 'Core', core: 'Core' };
const NEEDS = ['Date', 'Exercise', 'Category', 'Reps'];
const MAX_MINUTES = 600;

/** The first bytes of a .fitnotes backup, which is a SQLite database. */
export const isFitnotesBackup = (text) => text.startsWith('SQLite format 3');

/** @param {string} text */
export function isFitnotesCsv(text) {
  const head = (parseCsv(text.slice(0, 2000).split(/\r?\n/, 1)[0])[0] || []).map((h) => h.trim());
  return NEEDS.every((n) => head.includes(n));
}

/** Seconds of "0:01:30" or "1:30"; 0 for an empty or unreadable cell. */
function seconds(s) {
  const m = /^(?:(\d{1,3}):)?(\d{1,3}):(\d{2})(?:\.\d+)?$/.exec(String(s ?? '').trim());
  return m && Number(m[3]) < 60 ? Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0;
}

/** Read into the shape of csv.js readWorkoutCsv, plus `daily` (one workout a
 * day, so a day can grow), `groups` (muscle group by lower-case name), and
 * cardio as { date, label, type: 'cardio', minutes, cardio, sets: [] }.
 * @param {string} text
 * @param {{ unit?: 'kg' | 'lb' | null, today?: string | null }} [opts] */
export function readFitnotes(text, { unit = null, today = null } = {}) {
  if (text.length > CSV_MAX_BYTES) throw new CsvError('big');
  const rows = parseCsv(text);
  if (rows.length < 2) throw new CsvError('empty');
  if (rows.length > CSV_MAX_ROWS + 1) throw new CsvError('rows');
  const head = rows[0].map((h) => h.trim());
  const at = (r, name) => (head.includes(name) ? (r[head.indexOf(name)] || '').trim() : '');
  const weights = weightColumns(head);
  const unitAt = head.findIndex((h) => /^weight[ _]unit$/i.test(h));
  const days = new Map();
  const cardio = new Map();
  /** @type {Record<string, string>} */
  const groups = {};
  let skipped = 0;
  let asksUnit = false;
  for (const r of rows.slice(1)) {
    const date = csvDate(at(r, 'Date'));
    const exercise = at(r, 'Exercise').slice(0, CSV_MAX_NAME).trim();
    const category = at(r, 'Category').toLowerCase();
    const reps = Math.round(num(at(r, 'Reps')) ?? 0);
    const secs = seconds(at(r, 'Time'));
    const km = (num(at(r, 'Distance')) ?? 0) * (KM[at(r, 'Distance Unit').toLowerCase()] ?? (at(r, 'Distance Unit') ? 0 : 1));
    const col = weights.find((c) => (r[c.at] || '').trim() !== '');
    const raw = col ? num(r[col.at]) ?? NaN : 0;
    const said = (weights.length < 2 && unitAt >= 0 ? unitOf(r[unitAt]) : null) || col?.unit || null;
    const kg = Math.round(raw * ((said || unit) === 'lb' ? LB : 1) * 100) / 100;
    if (!okDate(date, today) || !exercise) { skipped += 1; continue; }
    if (category === 'cardio' ? secs > 0 || km > 0 : km > 0 && !(reps > 0) && !(kg > 0)) {
      // Laps of one machine on one day are one session.
      const key = `${date}|${exercise.toLowerCase()}`;
      const c = cardio.get(key) || { date, label: exercise, secs: 0, km: 0, rows: 0 };
      cardio.set(key, { ...c, secs: c.secs + secs, km: c.km + km, rows: c.rows + 1 });
      continue;
    }
    // Some log a hold as 1 rep with a time.
    const timed = secs > 0 && (!(reps > 0) || (reps === 1 && !(kg > 0)));
    const amount = timed ? secs : reps;
    if (!(amount > 0) || amount > SET_LIMITS.reps[1] || !(kg >= 0 && kg <= SET_LIMITS.weight_kg[1]) || (kg > 0 && said === 'other')) {
      skipped += 1;
      continue;
    }
    if (kg > 0 && !said) asksUnit = true;
    if (GROUPS[category]) groups[exercise.toLowerCase()] = GROUPS[category];
    if (!days.has(date)) days.set(date, { date, label: 'FitNotes', sets: [] });
    days.get(date).sets.push({ exercise, weightKg: kg, reps: amount, rpe: null, ...(timed ? { timed: true } : {}) });
  }
  const sessions = [];
  for (const c of cardio.values()) {
    const minutes = c.secs ? Math.max(1, Math.round(c.secs / 60)) : null;
    const clean = cleanCardio({ distance_km: c.km }, minutes);
    if (minutes > MAX_MINUTES || (!minutes && !clean)) skipped += c.rows;
    else sessions.push({ date: c.date, label: c.label, type: 'cardio', minutes, cardio: clean, sets: [] });
  }
  const workouts = [...days.values(), ...sessions].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { key: 'fitnotes', source: 'FitNotes', daily: true, asksUnit, groups, workouts, skipped };
}
