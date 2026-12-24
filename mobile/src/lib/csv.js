// Workout CSV: export every set as one row, and read a Strong or Hevy
// export (or our own; FitNotes is fitnotes.js). What an import adds, and taking it out again, is in
// importHistory.js. Pure helpers, tested in csv.test.js.
import { allExtras } from './foodExtras.js';
import { SET_LIMITS } from './dataFile.js';
import { cleanCardio } from './setPlan.js';

export const CSV_HEADER = ['date', 'workout', 'exercise', 'muscle_group', 'set', 'weight_kg', 'reps', 'rpe', 'each_side'];
const LB = 0.45359237;

// A cell a spreadsheet would run as a formula (=, +, -, @, or a tab/CR
// first) gets a leading ' so Sheets and Excel show it as text (SEC-12). A
// plain negative number stays a number.
const FORMULA = /^[=+\-@\t\r]/;

function cell(v) {
  let s = v == null ? '' : String(v);
  if (FORMULA.test(s) && !/^-\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One row per logged set, oldest first. */
export function toCsv(data) {
  const ex = new Map(data.exercises.map((e) => [e.id, e]));
  const rows = [CSV_HEADER];
  const workouts = [...data.workouts].sort((a, b) => (a.log_date === b.log_date ? a.id - b.id : a.log_date < b.log_date ? -1 : 1));
  for (const w of workouts) {
    for (const s of w.sets) {
      const e = ex.get(s.exercise_id);
      rows.push([w.log_date, w.notes || w.workout_type, e?.name || 'Exercise', e?.muscle_group || '', s.set_number, s.weight_kg ?? '', s.reps ?? '', s.rpe ?? '', s.per_side === true ? 'yes' : '']);
    }
  }
  return rowsToCsv(rows);
}

const rowsToCsv = (rows) => rows.map((r) => r.map(cell).join(',')).join('\n') + '\n';

/** Cardio sessions, one row each: minutes, speed, incline and distance
 * (distance is speed x time when it wasn't typed). */
export function cardioCsv(data) {
  const rows = [...data.workouts].filter((w) => w.workout_type === 'cardio').sort((a, b) => (a.log_date === b.log_date ? a.id - b.id : a.log_date < b.log_date ? -1 : 1));
  return rowsToCsv([['date', 'session', 'minutes', 'speed_kmh', 'incline_pct', 'distance_km', 'effort'], ...rows.map((w) => {
    /** @type {{ speed_kmh?: number, incline_pct?: number, distance_km?: number }} */
    const c = cleanCardio(w.cardio, w.duration_min) || {};
    return [w.log_date, w.notes || 'Cardio', w.duration_min ?? '', c.speed_kmh ?? '', c.incline_pct ?? '', c.distance_km ?? '', w.session_rpe ?? ''];
  })]);
}

/** Weigh-ins and measurements, one row per day. */
export function bodyCsv(data) {
  const cols = ['date', 'weight_kg', 'waist_cm', 'chest_cm', 'arm_cm', 'hips_cm', 'thigh_cm', 'sleep_hours'];
  return rowsToCsv([cols, ...data.body_logs.map((b) => [b.log_date, ...cols.slice(1).map((c) => b[c] ?? '')])]);
}

/** Meal ticks, one row per meal slot logged. */
export function mealsCsv(data) {
  const rows = [...(data.meal_logs || [])].sort((a, b) => (a.log_date < b.log_date ? -1 : 1));
  const lines = rows.map((m) => [m.log_date, m.meal_slot, m.completed ? 'yes' : 'no', m.option_key ?? '', m.drink_key ?? '', m.custom ? m.custom.name || 'something else' : '', m.custom?.kcal ?? '', m.custom?.protein ?? '']);
  // Foods added on top of a meal or in the Extra slot (UX-13): option "extra".
  for (const e of allExtras(data)) lines.push([e.log_date, e.meal_slot, 'yes', 'extra', '', e.name || 'something else', e.kcal ?? '', e.protein ?? '']);
  lines.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return rowsToCsv([['date', 'meal', 'eaten', 'option', 'drink', 'ate_instead', 'kcal', 'protein_g'], ...lines]);
}

/** RFC 4180 parsing with a guessed delimiter (Strong uses ";" in some locales). */
export function parseCsv(text) {
  const src = text.replace(/^\uFEFF/, '');
  const firstLine = src.split(/\r?\n/, 1)[0];
  const delim = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i += 1; } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delim) { row.push(field); field = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some((f) => f !== '')) rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f !== '')) rows.push(row);
  return rows;
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/** 'YYYY-MM-DD' from '2024-03-05 07:10:00', '2024-03-05T07:10' or Hevy's
 * '5 Mar 2024, 07:10'. Null when unreadable. */
export function csvDate(s) {
  const t = (s || '').trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})/);
  if (m && MONTHS[m[2].toLowerCase()]) return `${m[3]}-${String(MONTHS[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}

/** A cell's number: "102.5", "102,5", "1,102.5". Null when it isn't one
 * through and through: half a number is worse than none. */
export const num = (s) => {
  let t = String(s ?? '').trim();
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  else if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(',', '.');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null;
};

/** Minutes into the day of a "2024-03-05 07:10:00" or "5 Mar 2024, 7:10 PM". */
function csvMinutes(s) {
  const m = /[ T,](\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)?/i.exec(s || '');
  if (!m) return 0;
  const h = m[3] ? (Number(m[1]) % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0) : Number(m[1]);
  return h * 60 + Number(m[2]);
}

// Column names per source app; the first that matches the header wins. The
// weight column is found by weightColumn(): apps name it with its unit.
const SOURCES = [
  { key: 'fitness-os', label: 'Tafra', needs: ['date', 'exercise', 'weight_kg', 'reps'], date: 'date', workout: 'workout', exercise: 'exercise', reps: 'reps', rpe: 'rpe' },
  { key: 'hevy', label: 'Hevy', needs: ['start_time', 'exercise_title', 'reps'], date: 'start_time', workout: 'title', exercise: 'exercise_title', reps: 'reps', rpe: 'rpe', type: 'set_type' },
  { key: 'strong', label: 'Strong', needs: ['Date', 'Exercise Name', 'Reps'], date: 'Date', workout: 'Workout Name', exercise: 'Exercise Name', reps: 'Reps', rpe: 'RPE', order: 'Set Order' },
];

export const unitOf = (s) => {
  const u = String(s ?? '').trim().toLowerCase();
  return /^kgs?$/.test(u) ? 'kg' : /^lbs?$/.test(u) ? 'lb' : u ? 'other' : null;
};

/** The weight columns of a header: [{ at, unit }], the unit null when the
 * name doesn't say it. Kg first, for a file with both. A weight column in a
 * unit we don't know is an error, never a silent 0 kg. */
export function weightColumns(head) {
  const cols = head.flatMap((h, at) => {
    const m = /^weight(?:[ _]?\(?([a-z]+)\)?)?$/i.exec(h);
    if (!m || /^weight[ _]unit$/i.test(h)) return [];
    return [{ at, unit: m[1] ? unitOf(m[1]) : null }];
  });
  if (!cols.length || cols.some((c) => c.unit === 'other')) throw new CsvError('unit');
  return cols.sort((a, b) => (a.unit === 'kg' ? 0 : 1) - (b.unit === 'kg' ? 0 : 1));
}

/** Limits on a workout CSV, so a huge or crafted file can't freeze the app
 * or fill its storage: the file size (checked before reading too), rows, and
 * the length of a name. */
export const CSV_MAX_BYTES = 10 * 1024 * 1024;
export const CSV_MAX_ROWS = 50000;
export const CSV_MAX_NAME = 120;

/** Why a file can't be read; the sheet has the words (import.err.<code>). */
export class CsvError extends Error {
  /** @param {string} code big, rows, empty, unknown, unit; for Apple Health
   * (zipRead.js, appleHealth.js) also bigZip, broken, read */
  constructor(code) {
    super(code);
    this.code = code;
  }
}

/** A real calendar day from 1970 to today. */
export function okDate(iso, today) {
  if (!iso || iso < '1970-01-01' || (today && iso > today)) return false;
  const d = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

/** Read a workout CSV into { key, source, asksUnit, workouts: [{ date,
 * label, sets: [{ exercise, weightKg, reps, rpe }] }], skipped }. The unit is
 * the row's, else the header's; when neither says it, `asksUnit` is true and
 * `unit` ('kg' | 'lb') applies. Left out: warm-up sets, rest timers, rows
 * with no reps, days after `today`, and numbers a backup wouldn't take back.
 * @param {string} text
 * @param {{ unit?: 'kg' | 'lb' | null, today?: string | null }} [opts] */
export function readWorkoutCsv(text, { unit = null, today = null } = {}) {
  if (typeof text === 'string' && text.length > CSV_MAX_BYTES) throw new CsvError('big');
  const rows = parseCsv(text);
  if (!rows.length) throw new CsvError('empty');
  const head = rows[0].map((h) => h.trim());
  const src = SOURCES.find((s) => s.needs.every((n) => head.includes(n)));
  if (!src) throw new CsvError('unknown');
  if (rows.length < 2) throw new CsvError('empty');
  if (rows.length > CSV_MAX_ROWS + 1) throw new CsvError('rows');
  const at = (r, name) => (name && head.includes(name) ? r[head.indexOf(name)] : undefined);
  const weights = weightColumns(head);
  const unitAt = head.findIndex((h) => /^weight[ _]unit$/i.test(h));
  const groups = new Map();
  let skipped = 0;
  let asksUnit = false;
  for (const r of rows.slice(1)) {
    const date = csvDate(at(r, src.date));
    const exercise = (at(r, src.exercise) || '').trim().slice(0, CSV_MAX_NAME).trim();
    const reps = Math.round(num(at(r, src.reps)) ?? 0);
    const setType = (at(r, src.type) || '').toLowerCase();
    const order = (at(r, src.order) || '').trim().toUpperCase();
    const col = weights.find((c) => (r[c.at] || '').trim() !== '');
    const raw = col ? num(r[col.at]) ?? NaN : 0;
    // The row's unit, else the header's; with a column per unit, the column's own.
    const said = (weights.length < 2 && unitAt >= 0 ? unitOf(r[unitAt]) : null) || col?.unit || null;
    const kg = Math.round(raw * ((said || unit) === 'lb' ? LB : 1) * 100) / 100;
    if (!okDate(date, today) || !exercise || !(reps > 0) || reps > SET_LIMITS.reps[1] || setType === 'warmup' || order === 'W' || order === 'REST TIMER'
      || !(kg >= 0 && kg <= SET_LIMITS.weight_kg[1]) || (kg > 0 && said === 'other')) {
      skipped += 1;
      continue;
    }
    if (kg > 0 && !said) asksUnit = true;
    const label = (at(r, src.workout) || '').trim().slice(0, CSV_MAX_NAME).trim() || 'Imported workout';
    // Two workouts on one day stay two, in the order they were done.
    const at0 = csvMinutes(at(r, src.date));
    const key = `${date}|${at0}|${label}`;
    if (!groups.has(key)) groups.set(key, { date, at: at0, label, sets: [] });
    const rpe = num(at(r, src.rpe));
    // Our own export says which sets were reps each side.
    const side = src.key === 'fitness-os' && String(at(r, 'each_side') || '').trim().toLowerCase() === 'yes';
    groups.get(key).sets.push({ exercise, weightKg: kg, reps, rpe: rpe >= 1 && rpe <= 10 ? rpe : null, ...(side ? { perSide: true } : {}) });
  }
  const workouts = [...groups.values()].sort((a, b) => (a.date === b.date ? a.at - b.at : a.date < b.date ? -1 : 1)).map(({ at: _at, ...w }) => w);
  return { key: src.key, source: src.label, asksUnit, workouts, skipped };
}

// The first that matches wins, so the narrow ones come first.
/** @type {[string, RegExp][]} */
const GUESS = [
  ['Core', /\b(leg|knee) (raise|tuck)|plank|crunch|sit.?ups?\b|\babs?\b|\babdominal|oblique|\bcore\b|twist|hollow|roll.?out/i],
  ['Legs', /squat|\bleg\b.*(curl|extension|press)|\blegs?\b|lunge|\bcal(f|ves)\b|glute|\bhip\b|ab.?ductor|ad.?ductor|hamstring|nordic|\bquads?\b|step.?up/i],
  ['Arms', /tricep|bicep|skull|push.?down|\bcurls?\b/i],
  ['Shoulders', /shoulder|overhead|military|lateral raise|lateral.*raise|side raise|front raise|\bdelts?\b|deltoid|face pull|arnold|upright row|reverse fl(y|ye|ies)\b|push press/i],
  ['Chest', /bench|chest|\bfl(y|ye|yes|ies)\b|\bpecs?\b|push.?ups?\b|\bdips?\b|crossover|(incline|decline|floor).*press/i],
  ['Back', /\brow(s|ing)?\b|pull.?(ups?|downs?|over)\b|\blats?\b|chin.?ups?\b|deadlift|\bback\b|shrug|good.?morning/i],
  ['Arms', /extension/i],
  ['Shoulders', /press/i],
];

/** A best guess at the app group for a new exercise name. */
export function guessGroup(name) {
  for (const [g, re] of GUESS) if (re.test(name)) return g;
  return 'Core';
}
