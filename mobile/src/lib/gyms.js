// Several gyms and machine weight stacks (openGym gaps 6, Dec 2026). The
// training settings are the first gym ("main"); each extra gym in
// settings.training.gyms keeps its own bar, plates, equipment kinds,
// dumbbell step and machine stacks. settings.training.gym_id picks the gym
// in use (missing = main), so old data loads unchanged. No location is ever
// kept. Pure helpers, tested in gyms.test.js.
import { westernDigits } from './digits.js';

/** The settings each gym keeps for itself. */
export const GEAR_KEYS = ['bar', 'plates', 'equipment', 'db_step', 'stacks'];
export const MAX_GYMS = 6; // main + 5 more
export const MAX_STACK = 60; // weights on one machine
export const MAX_STACKS = 80; // machines per gym
export const DB_STEPS = [1, 2, 2.5, 5];
const NAME_MAX = 30;

const r2 = (n) => Math.round(n * 100) / 100;
const okKg = (n) => Number.isFinite(n) && n > 0 && n <= 400;

/** The extra gyms, cleaned: each { id, name, ...gear }. */
export function extraGyms(training) {
  const list = Array.isArray(training?.gyms) ? training.gyms : [];
  return list.filter((g) => g && typeof g === 'object' && typeof g.id === 'string' && g.id !== 'main').slice(0, MAX_GYMS - 1);
}

/** Every gym as { id, name, main }; the main gym's name may be ''. */
export function gymList(training) {
  return [
    { id: 'main', name: typeof training?.gym_name === 'string' ? training.gym_name : '', main: true },
    ...extraGyms(training).map((g) => ({ id: g.id, name: String(g.name || ''), main: false })),
  ];
}

/** The gym in use: an id that exists, else 'main'. */
export function currentGymId(training) {
  const id = training?.gym_id;
  return id && extraGyms(training).some((g) => g.id === id) ? id : 'main';
}

/** The training settings as the workout sees them: the gym in use lays its
 * gear over the main gym's. A gym missing a key keeps the main one's. */
export function withGym(training) {
  const id = currentGymId(training);
  if (id === 'main') return training;
  const gym = extraGyms(training).find((g) => g.id === id);
  // Only well-formed values: settings aren't checked on restore.
  const ok = { bar: (v) => typeof v === 'string', plates: Array.isArray, equipment: (v) => v === null || Array.isArray(v), db_step: (v) => v === null || typeof v === 'number', stacks: (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v) };
  const gear = Object.fromEntries(GEAR_KEYS.filter((k) => gym[k] !== undefined && ok[k](gym[k])).map((k) => [k, gym[k]]));
  return { ...training, ...gear };
}

/** Split a settings change: gear keys go to the gym in use when it isn't the
 * main one. Returns the new stored training settings. */
export function applyChange(training, changes) {
  const id = currentGymId(training);
  if (id === 'main') return { ...training, ...changes };
  const gear = {};
  const rest = {};
  for (const [k, v] of Object.entries(changes)) (GEAR_KEYS.includes(k) ? gear : rest)[k] = v;
  const gyms = (training.gyms || []).map((g) => (g?.id === id ? { ...g, ...gear } : g));
  return { ...training, ...rest, gyms };
}

/** Add a gym; it starts with the gear of the gym in use (no machine stacks)
 * and becomes the gym in use. Unchanged when the list is full. */
export function addGym(training, name, id) {
  if (gymList(training).length >= MAX_GYMS) return training;
  const now = withGym(training);
  const gym = { id, name: cleanName(name), bar: now.bar, plates: [...(now.plates || [])], equipment: now.equipment ?? null, db_step: now.db_step ?? null, stacks: {} };
  return { ...training, gyms: [...extraGyms(training), gym], gym_id: id };
}

export function renameGym(training, id, name) {
  if (id === 'main') return { ...training, gym_name: cleanName(name) };
  return { ...training, gyms: extraGyms(training).map((g) => (g.id === id ? { ...g, name: cleanName(name) } : g)) };
}

/** Remove an extra gym (the main one stays); back to main if it was in use. */
export function removeGym(training, id) {
  if (id === 'main') return training;
  const gyms = extraGyms(training).filter((g) => g.id !== id);
  return { ...training, gyms, gym_id: training.gym_id === id ? null : training.gym_id ?? null };
}

export function pickGym(training, id) {
  return { ...training, gym_id: id === 'main' ? null : id };
}

function cleanName(name) {
  return String(name || '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
}

// ---- Machine stacks ----

export const stackKey = (name) => String(name || '').toLowerCase().trim().slice(0, 80);

/** A machine's weights from typed text: "5-100 by 5", "5-100/5", a list
 * "4.5, 9, 13.5", or a mix. Sorted, no repeats; null when nothing usable. */
export function parseStack(text) {
  const out = new Set();
  const parts = westernDigits(text || '').toLowerCase().replace(/kg/g, ' ').split(/[,;\n\u060C]+/);
  for (const raw of parts) {
    const part = raw.trim();
    if (!part) continue;
    const range = part.match(/^(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)\s*(?:\/|by|step|x)?\s*(\d+(?:\.\d+)?)?$/);
    if (range) {
      const a = Number(range[1]);
      const b = Number(range[2]);
      const step = Number(range[3] || 5);
      if (!(step > 0) || !okKg(a) || !okKg(b)) continue;
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      for (let v = lo, i = 0; v <= hi + 1e-9 && i < MAX_STACK * 2; v = r2(v + step), i += 1) out.add(r2(v));
      continue;
    }
    for (const word of part.split(/\s+/)) {
      const n = Number(word);
      if (okKg(n)) out.add(r2(n));
    }
  }
  const list = [...out].sort((x, y) => x - y).slice(0, MAX_STACK);
  return list.length ? list : null;
}

/** "5-100 kg, 20 weights" style summary pieces: { from, to, n }. */
export function stackSummary(stack) {
  return { from: stack[0], to: stack[stack.length - 1], n: stack.length };
}

/** The stack for this exercise at the gym in use, or null. */
export function stackFor(settings, name) {
  const s = settings?.stacks?.[stackKey(name)];
  if (!Array.isArray(s)) return null;
  const list = s.filter(okKg).sort((a, b) => a - b);
  return list.length ? list : null;
}

/** The stacks map with this exercise's stack set (or removed with null). */
export function setStack(settings, name, stack) {
  const key = stackKey(name);
  const old = settings?.stacks && typeof settings.stacks === 'object' ? settings.stacks : {};
  const { [key]: _drop, ...rest } = old;
  if (!key || !stack) return rest;
  const kept = Object.fromEntries(Object.entries(rest).slice(-(MAX_STACKS - 1)));
  return { ...kept, [key]: stack };
}

/** The stack weight nearest `kg` (ties go down). */
export function snapToStack(kg, stack) {
  if (!stack?.length || !Number.isFinite(kg)) return kg;
  let best = stack[0];
  for (const w of stack) if (Math.abs(w - kg) < Math.abs(best - kg) - 1e-9) best = w;
  return best;
}

/** One weight up (dir 1) or down (-1) the stack from `kg`; stays at the ends. */
export function stackMove(kg, stack, dir) {
  if (!stack?.length) return kg;
  if (dir > 0) return stack.find((w) => w > kg + 1e-9) ?? stack[stack.length - 1];
  return [...stack].reverse().find((w) => w < kg - 1e-9) ?? stack[0];
}

/** The jump to the next weight above `kg`, for the weight advice; the last
 * gap at the top. */
export function stackStep(stack, kg) {
  if (!stack || stack.length < 2) return null;
  const up = stack.find((w) => w > kg + 1e-9);
  if (up == null) return r2(stack[stack.length - 1] - stack[stack.length - 2]);
  const below = [...stack].reverse().find((w) => w <= kg + 1e-9);
  return r2(up - (below ?? kg));
}

/** A few stack weights around `kg`, for quick picks (at most `n`). */
export function stackAround(stack, kg, n = 7) {
  if (!stack?.length) return [];
  const at = stack.indexOf(snapToStack(kg, stack));
  const start = Math.max(0, Math.min(at - Math.floor(n / 2), stack.length - n));
  return stack.slice(start, start + n);
}

/** Is this a machine or cable lift, where a stack makes sense? */
export function isMachine(name, entry) {
  if (entry?.equipment) return entry.equipment === 'machine' || entry.equipment === 'cable';
  return /\b(machine|cable|pulldown|leg press|leg extension|leg curl|pec deck|lever)\b/i.test(name || '');
}

/** The weight step for -/+ and the advice, from the gym's gear: dumbbells
 * and kettlebells follow the gym's dumbbell step when set. */
export function gearStep(entry, settings, fallback) {
  const db = Number(settings?.db_step);
  if (DB_STEPS.includes(db) && ['dumbbell', 'kettlebells'].includes(entry?.equipment)) return db;
  return fallback;
}

/** The heaviest stack weight at or under `kg`, else the lightest. */
export function stackFloor(kg, stack) {
  if (!stack?.length) return kg;
  return [...stack].reverse().find((w) => w <= kg + 1e-9) ?? stack[0];
}

/** The weight advice moved onto a machine's stack. `top` is last time's
 * heaviest work set. Add goes one weight up the stack; a deload goes to the
 * heaviest weight at or under 90% (else one down); a lighter comeback goes
 * to the stack weight at or under it. Other advice repeats what was lifted
 * and is left alone. */
export function snapTarget(target, stack, top = null) {
  if (!target || target.weightKg == null || !stack?.length) return target;
  const say = (from, to) => (typeof target.reason === 'string' ? target.reason.split(from).join(to) : target.reason);
  if (target.kind === 'add' && top) {
    const kg = stackMove(top, stack, 1);
    const addText = /add [\d.]+ kg\.$/;
    if (kg <= top) return { ...target, weightKg: top, kind: 'repeat', reason: typeof target.reason === 'string' ? target.reason.replace(addText, 'the top of this machine, so add a rep instead.') : target.reason };
    const add = r2(kg - top);
    return { ...target, weightKg: kg, reason: typeof target.reason === 'string' ? target.reason.replace(addText, `add ${add} kg.`) : target.reason };
  }
  if (target.kind === 'deload' && top) {
    const below = stackFloor(top * 0.9, stack);
    const kg = below < top ? below : stackMove(top, stack, -1);
    return { ...target, weightKg: kg, reason: say(`to ${target.weightKg} kg`, `to ${kg} kg`) };
  }
  if (target.kind === 'easy') {
    const kg = stackFloor(target.weightKg, stack);
    return kg === target.weightKg ? target : { ...target, weightKg: kg, reason: say(`${target.weightKg} kg`, `${kg} kg`) };
  }
  return target;
}
