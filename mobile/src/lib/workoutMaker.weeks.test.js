// Eight weeks of "Build a workout for me", one after the other, each logged
// as done: what someone's weeks look like when they follow it. Every rule of
// the engine has to keep these (Dec 2026 review).
import assert from 'node:assert/strict';
import test from 'node:test';

import { addCustomExercise, emptyData, exerciseByName } from './data.js';
import { addDays, daysBetween } from './dates.js';
import { activePlan } from './plan.js';
import { content } from './testContent.js';
import { BIG, CAPS, makerContext, makeWorkout } from './workoutMaker.js';

const START = '2026-11-01'; // a Sunday
const WEEKS = 8;
const DAYS = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4] };
const KITS = { gym: null, dumbbells: ['Dumbbell'], none: [] };
const MAIN = ['chest', 'back', 'quads', 'hamstrings'];
const SMALL = ['shoulders', 'biceps', 'triceps', 'calves', 'abs'];

function person(level) {
  const d = emptyData(content);
  return { ...d, safety: { ...d.safety, screen_version: 1, gates: {}, injury_areas: [] }, settings: { ...d.settings, training: { ...(d.settings?.training || {}), level } } };
}

function logged(data, day, date, id) {
  let d = data;
  for (const x of day.exercises) if (!exerciseByName(d, x.name)) d = addCustomExercise(d, { name: x.name, muscle_group: x.group });
  const sets = day.exercises.flatMap((x) => Array.from({ length: x.sets }, () => ({ exercise_id: exerciseByName(d, x.name).id, weight_kg: 20, reps: 10 })));
  return { ...d, workouts: [...d.workouts, { id, log_date: date, workout_type: 'gym', finished_at: `${date}T08:00:00Z`, sets }] };
}

/** Every workout of the eight weeks: [{ date, r, ctx }]. */
function weeks({ level, kit, perWeek, minutes, start = START }) {
  let data = person(level);
  const out = [];
  for (let w = 0; w < WEEKS; w += 1) for (const x of DAYS[perWeek]) {
    const date = addDays(start, w * 7 + x);
    const training = activePlan(data, content, date);
    const ctx = makerContext({ data, training, today: date });
    const r = makeWorkout(ctx, { minutes, kit });
    out.push({ date, r, ctx });
    if (r.day) data = logged(data, r.day, date, out.length);
  }
  return out;
}

const ROWS = [];
for (const level of ['beginner', 'intermediate']) for (const [name, kit] of Object.entries(KITS)) for (const perWeek of [2, 3, 4]) for (const minutes of [30, 45]) {
  ROWS.push({ say: `${level}, ${name}, ${perWeek} days, ${minutes} min`, level, name, perWeek, minutes, list: weeks({ level, kit, perWeek, minutes }) });
}
const mainOf = (ctx, name) => ctx.moves.find((m) => m.name === name);

test('no main muscle under 4 sets a week, where time and equipment allow it', () => {
  for (const { say, name, perWeek, minutes, list } of ROWS) {
    // 30 minutes twice a week is an hour in all, and without equipment
    // nothing trains the hamstrings well.
    if (perWeek * minutes < 90 || (perWeek === 4 && minutes === 30)) continue;
    const sum = {};
    for (const { r, ctx, date } of list) {
      if (!r.day || daysBetween(START, date) < 14) continue;
      for (const x of r.day.exercises) {
        const m = mainOf(ctx, x.name);
        for (const g of m.main) sum[g] = (sum[g] || 0) + x.sets;
        for (const g of m.helpers) if (!m.main.includes(g)) sum[g] = (sum[g] || 0) + x.sets / 2;
      }
    }
    for (const g of MAIN) if (name !== 'none' || g !== 'hamstrings') assert.ok(sum[g] / (WEEKS - 2) >= 4, `${g} ${(sum[g] / 6).toFixed(1)} sets a week: ${say}`);
  }
});

test('at 45 minutes in a gym no muscle is left out for weeks', () => {
  for (const { say, name, minutes, list } of ROWS) {
    if (minutes !== 45 || name !== 'gym') continue;
    for (const g of [...MAIN, ...SMALL]) {
      const on = list.filter(({ r, ctx }) => r.day?.exercises.some((x) => mainOf(ctx, x.name).main.includes(g))).map((x) => x.date);
      const gaps = [START, ...on, addDays(START, WEEKS * 7)].map((d, i, all) => (i ? daysBetween(all[i - 1], d) : 0));
      assert.ok(Math.max(...gaps) <= 25, `${g}: ${Math.max(...gaps)} days without a set, ${say}`);
    }
  }
});

test('a small exercise never gets more sets than a big lift that had room', () => {
  for (const { say, level, list } of ROWS) for (const { r, ctx } of list) {
    if (!r.day) continue;
    const cap = CAPS[level === 'beginner' ? 'beginner' : 'other'];
    const rows = r.day.exercises.map((x) => ({ ...x, m: mainOf(ctx, x.name) }));
    const day = (g) => rows.reduce((n, x) => n + (x.m.main.includes(g) ? x.sets : 0), 0);
    const room = (x) => x.m.main.every((g) => day(g) < cap.session && ctx.stats[g].sets + day(g) < cap.week);
    const small = Math.max(0, ...rows.filter((x) => !BIG.has(x.m.pattern)).map((x) => x.sets));
    for (const x of rows) if (BIG.has(x.m.pattern) && room(x)) assert.ok(x.sets >= small, `${x.name} ${x.sets}, small ones ${small}: ${say}`);
  }
});

test('trained twice or three times a week, every workout is full body', () => {
  for (const { say, name, perWeek, list } of ROWS) {
    if (perWeek > 3 || name === 'none') continue;
    for (const { r, date } of list) assert.equal(r.focus, 'full', `${date}, ${say}`);
  }
});

test('the big lifts change from one workout to the next, and come back', () => {
  for (const { say, name, perWeek, list } of ROWS) {
    if (perWeek !== 3 || name !== 'gym') continue;
    const legs = list.map(({ r }) => r.picks.find((p) => ['squat', 'hinge', 'lunge'].includes(p.pattern)).name);
    legs.forEach((n, i) => assert.notEqual(n, legs[i + 1], say));
    // Few enough different ones to add weight on.
    assert.ok(new Set(legs).size <= 4, `${[...new Set(legs)].join()}: ${say}`);
  }
});

test('the same weeks started a week later are the same workouts', () => {
  const at = (start) => weeks({ level: 'intermediate', kit: null, perWeek: 3, minutes: 45, start }).map(({ r }) => r.day);
  assert.deepEqual(at(addDays(START, 7)), at(START));
});
