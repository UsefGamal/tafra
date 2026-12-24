// Saved plans (friend feedback, Dec 2026). When someone switches plans,
// the plan they leave is kept in data.program.saved if they made it their
// own (built workouts, edited exercises or moved days), so nothing they
// built is lost and they can switch back to it from Routines. Saving is
// automatic; there is no save button. Pure; savedRoutines.test.js.

import { hiddenMade } from './madeWorkout.js';
import { activeBlock, templateSchedule, WEEKDAYS } from './plan.js';

const PREFIX = 'saved_';

export const isSavedId = (id) => String(id || '').startsWith(PREFIX);

export function savedRoutines(data) {
  const list = data?.program?.saved;
  return Array.isArray(list) ? list : [];
}

/** The next saved plan's id. Never a number an older block still points at. */
export function nextSavedId(data) {
  const ids = [...savedRoutines(data).map((s) => s.id), ...(data?.program?.blocks || []).map((b) => b.template_id).filter(isSavedId)];
  return `${PREFIX}${ids.reduce((m, id) => Math.max(m, Number(String(id).replace(/\D/g, '')) || 0), 0) + 1}`;
}

/** The block's sessions with its exercise edits folded in. */
export function foldedSessions(block) {
  const overrides = block?.overrides || {};
  return (block?.sessions || []).map((s) => (overrides[s.key] ? { ...s, exercises: overrides[s.key] } : s));
}

function sameWeek(a, b) {
  return WEEKDAYS.every((d) => (a.find((e) => e.day === d)?.session ?? 'rest') === (b.find((e) => e.day === d)?.session ?? 'rest'));
}

/** True when the person changed the block away from where it started: a
 * built workout on a day of the week, an edited workout or a moved day. A
 * built workout on no day doesn't count: it comes along to the next plan
 * anyway (ownToCarry), so a plan isn't saved only for carrying it. */
export function madeOwn(block, content) {
  if (!block) return false;
  const custom = new Set((block.sessions || []).filter((s) => s.custom).map((s) => s.key));
  if ((block.schedule || []).some((e) => custom.has(e.session))) return true;
  if (Object.keys(block.overrides || {}).length) return true;
  return Boolean(block.schedule) && !sameWeek(block.schedule, templateSchedule(block, content));
}

function snapshot(block) {
  return {
    schedule: (block.schedule || []).map((d) => ({ ...d })),
    // A workout made for one day and not saved is not part of the plan.
    sessions: structuredClone(foldedSessions(block).filter((s) => !hiddenMade(s))),
  };
}

function nameOf(block, content) {
  const T = content.training;
  const r = (T.routines || []).find((x) => x.id === block.template_id);
  const name = r?.name || (block.template_id === T.trainer_plan.id ? T.trainer_plan.name : null) || 'My plan';
  // Its week may no longer have the template's day count ("Full body, 3 days").
  return name.replace(/,\s*\d+\s*days?$/i, '');
}

/** What a plan trains, for telling two versions apart: its own workouts and
 * the ones the person put on a day. A built workout on no day only came
 * along, so it doesn't make another version (madeOwn has the same rule),
 * and neither do a built workout's key and uid. */
function shapeOf(plan) {
  const text = (s) => (s.custom ? JSON.stringify({ ...s, key: null, uid: null }) : JSON.stringify(s));
  const byKey = new Map(plan.sessions.map((s) => [s.key, s]));
  const on = (d) => plan.schedule.find((e) => e.day === d)?.session ?? 'rest';
  const week = WEEKDAYS.map((d) => (byKey.has(on(d)) ? text(byKey.get(on(d))) : on(d)));
  return JSON.stringify([week, plan.sessions.filter((s) => !s.custom).map(text).sort()]);
}

const sameShape = (a, b) => shapeOf(a) === shapeOf(b);

/** Keep the running plan in the saved list before leaving it. A plan that
 * came from a saved one updates that entry; an unchanged ready-made plan
 * is not saved (it is still in the list); the same version saved twice is
 * kept once. */
export function saveOnLeave(data, content, today) {
  const block = activeBlock(data);
  if (!block) return data;
  const saved = savedRoutines(data);
  const fromSaved = isSavedId(block.template_id);
  if (!fromSaved && !madeOwn(block, content)) return data;
  const snap = snapshot(block);
  if (!snap.schedule.length) snap.schedule = templateSchedule(block, content).map((d) => ({ ...d }));
  let next;
  const at = fromSaved ? saved.findIndex((s) => s.id === block.template_id) : saved.findIndex((s) => s.from === block.template_id && sameShape(s, snap));
  if (at >= 0) {
    next = saved.map((s, i) => (i === at ? { ...s, ...snap, sessions: fromSaved ? snap.sessions : withKept(snap.sessions, s.sessions), saved_on: today } : s));
  } else {
    next = [...saved, { id: nextSavedId(data), name: (block.name || '').replace(/,\s*\d+\s*days?$/i, '') || nameOf(block, content), from: fromSaved ? null : block.template_id, saved_on: today, ...snap }];
  }
  return { ...data, program: { ...data.program, saved: next } };
}

/** A saved plan in the shape startRoutine() takes, or null. */
export function savedAsRoutine(data, id) {
  const s = savedRoutines(data).find((r) => r.id === id);
  if (!s) return null;
  return {
    id: s.id,
    name: s.name,
    about: null,
    level: null,
    place: 'gym',
    days: s.schedule.filter((d) => d.session !== 'rest').length,
    schedule: s.schedule,
    program: s.sessions,
    saved: true,
    saved_on: s.saved_on,
    from: s.from || null,
  };
}

/** Delete a saved plan. The running block keeps its own copy. */
export function deleteSaved(data, id) {
  const saved = savedRoutines(data);
  if (!saved.some((s) => s.id === id)) return data;
  return { ...data, program: { ...data.program, saved: saved.filter((s) => s.id !== id) } };
}

/** The running plan with a lasting id (`uid`) on each built workout that has
 * none, so its copies in saved plans can be told from another workout that
 * later gets the same name or key. */
export function withUids(data) {
  const block = activeBlock(data);
  if (!block?.sessions?.some((s) => s.custom && !s.uid)) return data;
  const sessions = block.sessions.map((s) => (s.custom && !s.uid ? { ...s, uid: crypto.randomUUID() } : s));
  return { ...data, program: { ...data.program, blocks: data.program.blocks.map((b) => (b === block ? { ...b, sessions } : b)) } };
}

/** Which of `sessions` each workout in `own` is a version of: a list of
 * indexes, -1 for none. Each session is matched at most once, best match
 * first: the same uid, then the same name and exercises (nothing to lose).
 * Plans saved before uids fall back to name and key, then to a name only
 * one workout on each side has. An unsure match is none: an extra copy can
 * be deleted, a replaced workout is gone. */
function twinsOf(sessions, own) {
  const taken = new Set();
  const out = own.map(() => -1);
  const count = (list, label) => list.filter((p) => p.custom && p.label === label).length;
  const named = (s, p) => p.label === s.label;
  const same = (s, p) => named(s, p) && JSON.stringify(p.exercises) === JSON.stringify(s.exercises);
  const old = (s, p) => named(s, p) && !(s.uid && p.uid);
  const rules = [
    (s, p) => Boolean(s.uid) && p.uid === s.uid,
    (s, p) => same(s, p) && p.key === s.key,
    same,
    (s, p) => old(s, p) && p.key === s.key,
    (s, p) => old(s, p) && count(sessions, s.label) === 1 && count(own, s.label) === 1,
  ];
  for (const rule of rules) {
    own.forEach((s, i) => {
      if (out[i] >= 0) return;
      const at = sessions.findIndex((p, j) => p.custom && !taken.has(j) && rule(s, p));
      if (at < 0) return;
      out[i] = at;
      taken.add(at);
    });
  }
  return out;
}

/** Add a built workout, under a new key where its own is taken. Returns the key. */
function pushOwn(sessions, s) {
  const used = new Set(sessions.map((p) => p.key));
  let key = s.key;
  for (let n = 1; used.has(key); n += 1) key = `my_${n}`;
  sessions.push({ ...structuredClone(s), key });
  return key;
}

/** The newer version of a saved plan, plus any built workout only the older
 * one still holds. */
function withKept(sessions, older) {
  const out = structuredClone(sessions);
  const own = older.filter((s) => s.custom);
  const twins = twinsOf(sessions, own);
  own.forEach((s, i) => { if (twins[i] < 0) pushOwn(out, s); });
  return out;
}

/** The new plan's sessions with the workouts the person built on the
 * running block brought along. They come without days (the new plan's week
 * stays as it is). A built workout the new plan already has (twinsOf) is
 * replaced by the one being carried (the newer version), keeping its key
 * and days; a key the new plan already uses gets a new one. `keys` maps
 * each carried workout's old key to its key in the new plan. */
export function withOwn(data, program) {
  const sessions = structuredClone(program);
  const own = foldedSessions(activeBlock(data)).filter((x) => x.custom);
  const twins = twinsOf(program, own);
  const keys = {};
  own.forEach((s, i) => {
    if (twins[i] >= 0) {
      keys[s.key] = sessions[twins[i]].key;
      sessions[twins[i]] = { ...structuredClone(s), key: keys[s.key] };
    } else keys[s.key] = pushOwn(sessions, s);
  });
  return { sessions, keys };
}
