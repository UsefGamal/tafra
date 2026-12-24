// Reads Apple Health's export: body weight, waist, and cardio, yoga and sport
// sessions. Steps, calories, sleep and heart rate are left out (two devices
// count them twice, and nothing here reads old ones), and so is strength
// training, which has no exercises in it.
//
// Not an XML parser on purpose: a small scanner that only knows three tags.
// It never follows a DOCTYPE or an entity, and goes on past iOS 16's broken
// attributes. Pure; appleHealth.test.js.
import { CsvError, num, okDate } from './csv.js';
import { BODY_LIMITS } from './dataFile.js';
import { cleanCardio } from './setPlan.js';
import { isZip, readBlob, readEntry, zipEntries } from './zipRead.js';

const MAX_TAG = 64 * 1024;
const MAX_ROWS = 20000;
const [MIN_MINUTES, MAX_MINUTES] = [10, 600];
const HEALTH = '<HealthData';
const BODY = {
  HKQuantityTypeIdentifierBodyMass: { field: 'weight_kg', digits: 1, units: { __proto__: null, kg: 1, g: 0.001, lb: 0.45359237, st: 6.35029318 } },
  HKQuantityTypeIdentifierWaistCircumference: { field: 'waist_cm', digits: 1, units: { __proto__: null, cm: 1, m: 100, mm: 0.1, in: 2.54, ft: 30.48 } },
};
const KM = { __proto__: null, km: 1, m: 0.001, mi: 1.609344, yd: 0.0009144, ft: 0.0003048 };
const MINUTES = { __proto__: null, min: 1, s: 1 / 60, sec: 1 / 60, hr: 60, h: 60 };

/** Apple's activity, as the app logs it: [type, name]. */
const ACTIVITY = {
  __proto__: null,
  Walking: ['cardio', 'Walk'],
  Running: ['cardio', 'Run'],
  Hiking: ['cardio', 'Hiking'],
  Cycling: ['cardio', 'Cycling'],
  HandCycling: ['cardio', 'Hand cycling'],
  Swimming: ['cardio', 'Swimming'],
  Rowing: ['cardio', 'Rowing'],
  Elliptical: ['cardio', 'Elliptical'],
  Stairs: ['cardio', 'Stairs'],
  StairClimbing: ['cardio', 'Stair climber'],
  StepTraining: ['cardio', 'Step training'],
  JumpRope: ['cardio', 'Jump rope'],
  MixedCardio: ['cardio', 'Cardio'],
  MixedMetabolicCardioTraining: ['cardio', 'Cardio'],
  HighIntensityIntervalTraining: ['cardio', 'Intervals'],
  CardioDance: ['cardio', 'Dance'],
  Yoga: ['yoga', 'Yoga'],
  Soccer: ['sport', 'Football'],
  AmericanFootball: ['sport', 'American football'],
  AustralianFootball: ['sport', 'Australian football'],
  Rugby: ['sport', 'Rugby'],
  Basketball: ['sport', 'Basketball'],
  Volleyball: ['sport', 'Volleyball'],
  Handball: ['sport', 'Handball'],
  Hockey: ['sport', 'Hockey'],
  Tennis: ['sport', 'Tennis or squash'],
  Squash: ['sport', 'Tennis or squash'],
  Racquetball: ['sport', 'Racquetball'],
  Pickleball: ['sport', 'Pickleball'],
  Badminton: ['sport', 'Badminton'],
  TableTennis: ['sport', 'Table tennis'],
  Boxing: ['sport', 'Boxing'],
  Kickboxing: ['sport', 'Kickboxing'],
  MartialArts: ['sport', 'Martial arts class'],
  Wrestling: ['sport', 'Wrestling'],
  Cricket: ['sport', 'Cricket'],
  Baseball: ['sport', 'Baseball'],
};

/** Where the tag that starts at `from` ends: its '>', not one inside a
 * quoted value (a device's name can hold one). -1 when it isn't all here. */
function tagEnd(text, from) {
  for (let i = from; ;) {
    const gt = text.indexOf('>', i);
    if (gt < 0) return -1;
    const open = text.indexOf('"', i);
    if (open < 0 || open > gt) return gt;
    const close = text.indexOf('"', open + 1);
    if (close < 0) return -1;
    i = close + 1;
  }
}

/** A tag's attributes; the first of a repeated one counts. */
function attributes(tag) {
  const out = Object.create(null);
  for (const [, k, v] of tag.matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)) if (!(k in out)) out[k] = v;
  return out;
}

const dayOf = (s) => /^(\d{4}-\d{2}-\d{2})[ T]/.exec(s || '')?.[1] || null;
/** A "2025-02-21 12:54:09 +0100" as milliseconds, for which came later. */
const timeOf = (s) => Date.parse(String(s || '').replace(/^(\S+) (\S+) ([+-]\d{2}):?(\d{2})$/, '$1T$2$3:$4')) || 0;

/** Takes the file's text in pieces of any size: push(text), then finish().
 * @param {{ today?: string | null }} [opts] */
export function healthScanner({ today = null } = {}) {
  let rest = '';
  let seen = false;
  let closed = false;
  let skipped = 0;
  let sessions = [];
  let open = null; // the <Workout> we are inside of
  const days = new Map(); // date -> { weight_kg, waist_cm, and when each was read }

  const body = (a) => {
    const kind = BODY[a.type];
    const date = dayOf(a.startDate);
    const value = (num(a.value) ?? NaN) * (kind.units[a.unit] ?? NaN);
    const [lo, hi] = BODY_LIMITS[kind.field];
    if (!okDate(date, today) || !(value >= lo && value <= hi)) { skipped += 1; return; }
    if (!days.has(date)) days.set(date, { at: {} });
    const day = days.get(date);
    const at = timeOf(a.startDate);
    if (at < (day.at[kind.field] ?? -Infinity)) return;
    day.at[kind.field] = at;
    day[kind.field] = Math.round(value * 10 ** kind.digits) / 10 ** kind.digits;
    if (days.size > MAX_ROWS) throw new CsvError('rows');
  };
  const start = (a) => {
    const what = ACTIVITY[String(a.workoutActivityType || '').replace(/^HKWorkoutActivityType/, '')];
    const minutes = Math.round((num(a.duration) ?? NaN) * (MINUTES[a.durationUnit] ?? NaN));
    open = { date: dayOf(a.startDate), at: timeOf(a.startDate), what, minutes, km: (num(a.totalDistance) || 0) * (KM[a.totalDistanceUnit] ?? 0) };
  };
  const done = () => {
    const w = open;
    open = null;
    if (!w) return;
    if (!w.what || !okDate(w.date, today) || !(w.minutes >= MIN_MINUTES && w.minutes <= MAX_MINUTES)) { skipped += 1; return; }
    sessions.push(w);
    if (sessions.length > MAX_ROWS) throw new CsvError('rows');
  };

  return {
    push(piece) {
      const text = rest + piece;
      let i = 0;
      for (;;) {
        const lt = text.indexOf('<', i);
        if (lt < 0) { i = text.length; break; }
        i = lt;
        if (text.length - lt < 20 && text.indexOf('>', lt) < 0) break; // not enough to know the tag
        if (text.startsWith('<!--', lt)) {
          const end = text.indexOf('-->', lt + 4);
          if (end < 0) break;
          i = end + 3;
          continue;
        }
        const gt = tagEnd(text, lt);
        if (gt < 0) break;
        i = gt + 1;
        if (!seen) { if (text.startsWith(HEALTH, lt)) seen = true; continue; }
        if (text.startsWith('<Record ', lt)) {
          const tag = text.slice(lt, i);
          if (tag.includes('IdentifierBodyMass"') || tag.includes('IdentifierWaistCircumference"')) {
            const a = attributes(tag);
            if (Object.hasOwn(BODY, a.type || '')) body(a);
          }
        } else if (text.startsWith('<Workout ', lt)) {
          done(); // one that was never closed
          start(attributes(text.slice(lt, i)));
          if (text[gt - 1] === '/') done();
        } else if (open && text.startsWith('<WorkoutStatistics ', lt)) {
          const a = attributes(text.slice(lt, i));
          if (/^HKQuantityTypeIdentifierDistance/.test(a.type || '')) open.km = Math.max(open.km, (num(a.sum) || 0) * (KM[a.unit] ?? 0));
        } else if (text.startsWith('</Workout>', lt)) done();
        else if (text.startsWith('</HealthData>', lt)) closed = true;
      }
      rest = text.slice(i);
      if (rest.length > MAX_TAG) throw new CsvError(seen ? 'broken' : 'unknown');
    },
    finish() {
      if (!seen) throw new CsvError('unknown');
      if (!closed) throw new CsvError('broken'); // cut short: half a history looks whole
      const kept = withoutOverlaps(sessions);
      skipped += sessions.length - kept.length;
      sessions = kept;
      return {
        key: 'apple',
        source: 'Apple Health',
        asksUnit: false,
        skipped,
        workouts: sessions.map((w) => ({ date: w.date, label: w.what[1], type: w.what[0], minutes: w.minutes, cardio: w.what[0] === 'cardio' ? cleanCardio({ distance_km: w.km }, w.minutes) : null, sets: [] })),
        body: [...days].map(([date, { at: _at, ...values }]) => ({ date, ...values })).sort((a, b) => (a.date < b.date ? -1 : 1)),
      };
    },
  };
}

/** Sessions in order; of two that overlap by more than half of the shorter
 * one (a watch and an app both saved it) only the longer. */
function withoutOverlaps(sessions) {
  const kept = [];
  for (const w of [...sessions].sort((a, b) => a.at - b.at || b.minutes - a.minutes)) {
    const end = w.at + w.minutes * 60000;
    let i = kept.length - 1;
    // Sessions are 10 hours at most, so nothing earlier can reach this one.
    while (i >= 0 && w.at - kept[i].at < MAX_MINUTES * 60000) {
      const k = kept[i];
      const both = Math.min(end, k.at + k.minutes * 60000) - Math.max(w.at, k.at);
      if (both > Math.min(w.minutes, k.minutes) * 30000) break;
      i -= 1;
    }
    if (i < 0 || w.at - kept[i].at >= MAX_MINUTES * 60000) kept.push(w);
    else if (w.minutes > kept[i].minutes) { kept.splice(i, 1); kept.push(w); }
  }
  return kept.sort((a, b) => a.at - b.at);
}

/** Is this the start of an export.zip or its export.xml?
 * @param {Uint8Array} head the first bytes */
export function isAppleFile(head) {
  return isZip(head) || /^\uFEFF?\s*(<\?xml|<!DOCTYPE HealthData|<HealthData)/.test(new TextDecoder().decode(head));
}

/** Read an export.zip, or the export.xml from inside one.
 * @param {Blob} file
 * @param {{ today?: string | null, onRead?: (part: number) => void }} [opts] */
export async function readAppleHealth(file, { today = null, onRead = () => {} } = {}) {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (!isZip(head)) return scan(readBlob(file, onRead), today);
  // The file's name can be in the phone's language, so it is known by what
  // it starts with; the biggest XML is tried first.
  const files = (await zipEntries(file)).filter((e) => /\.xml$/i.test(e.name) && !/_cda\.xml$/i.test(e.name)).sort((a, b) => b.size - a.size).slice(0, 5);
  for (const e of files) {
    try {
      return await scan(readEntry(file, e, onRead), today);
    } catch (err) {
      if (!(err instanceof CsvError) || err.code !== 'unknown') throw err;
    }
  }
  throw new CsvError('unknown');
}

async function scan(pieces, today) {
  const scanner = healthScanner({ today });
  const decoder = new TextDecoder();
  for await (const piece of pieces) scanner.push(decoder.decode(piece, { stream: true }));
  scanner.push(decoder.decode());
  return scanner.finish();
}
