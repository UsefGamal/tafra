import assert from 'node:assert/strict';
import test from 'node:test';

import { afterComeback, awayDays, comeback, comebackTarget, hideBack, missedYesterday, showBack, skipMissed, skipToday, stillTime } from './comeback.js';
import { addDays } from './dates.js';
import { withoutRecovery } from './recovery.js';

const TODAY = '2026-11-20';
const gym = (log_date, extra = {}) => ({ id: log_date.length + Math.random(), log_date, workout_type: 'gym', finished_at: `${log_date}T08:00:00`, sets: [], ...extra });
const ago = (n, extra) => ({ workouts: [gym(addDays(TODAY, -n), extra)], settings: {} });

test('levels at every edge of the table', () => {
  const at = (n) => comeback(ago(n), TODAY)?.level ?? null;
  assert.equal(at(0), null);
  assert.equal(at(3), null);
  // 4-6 days is a normal gap on a 2-day or 3-day plan (audit TRN-1).
  assert.equal(at(4), null);
  assert.equal(at(6), null);
  assert.equal(at(7), 'short');
  assert.equal(at(13), 'short');
  assert.equal(at(14), 'easy90');
  assert.equal(at(27), 'easy90');
  assert.equal(at(28), 'easy80');
  assert.equal(at(62), 'easy80');
  assert.equal(at(63), 'fresh');
  assert.deepEqual(comeback(ago(20), TODAY), { days: 20, level: 'easy90' });
});

test('never trained is not "back"; any workout type counts', () => {
  assert.equal(awayDays({ workouts: [] }, TODAY), null);
  assert.equal(comeback({ workouts: [] }, TODAY), null);
  const walk = { workouts: [gym(addDays(TODAY, -30)), { id: 9, log_date: addDays(TODAY, -2), workout_type: 'cardio', sets: [] }] };
  assert.equal(comeback(walk, TODAY), null);
});

test('it lasts until the first session back is finished', () => {
  const data = ago(20);
  const running = { ...data, workouts: [...data.workouts, gym(TODAY, { finished_at: null })] };
  assert.equal(comeback(running, TODAY).level, 'easy90');
  const done = { ...data, workouts: [...data.workouts, gym(TODAY, { easy: true })] };
  assert.equal(comeback(done, TODAY), null);
  assert.equal(comeback(done, addDays(TODAY, 2)), null);
});

test('the easy session is left out of progression, like recovery weeks', () => {
  const workouts = [{ id: 1, is_deload: true }, { id: 2, easy: true }, { id: 3 }];
  const history = [{ workoutId: 1 }, { workoutId: 2 }, { workoutId: 3 }];
  assert.deepEqual(withoutRecovery(history, workouts), [{ workoutId: 3 }]);
});

test('comebackTarget: lighter loads at the bottom of the range', () => {
  const sessions = [[{ weight_kg: 60, reps: 10 }, { weight_kg: 60, reps: 9 }]];
  const add = { weightKg: 62.5, reps: 8, kind: 'add', reason: 'add' };
  const e90 = comebackTarget(add, 'easy90', { planReps: '8-12', sessions, step: 2.5 });
  assert.deepEqual([e90.weightKg, e90.reps, e90.kind], [55, 8, 'easy']); // 54 rounds to 55
  assert.match(e90.reason, /^Welcome back: 55 kg today, a little lighter than last time\.$/);
  assert.equal(comebackTarget(add, 'easy80', { planReps: '8-12', sessions, step: 2.5 }).weightKg, 47.5);
  // A few days off: last time's weight, never "add".
  const short = comebackTarget(add, 'short', { planReps: '8-12', sessions });
  assert.deepEqual([short.weightKg, short.kind], [60, 'repeat']);
  const repeat = { weightKg: 60, reps: 10, kind: 'repeat', reason: 'r' };
  assert.equal(comebackTarget(repeat, 'short', { planReps: '8-12', sessions }), repeat);
  // 8+ weeks: no prefilled weight.
  const fresh = comebackTarget(add, 'fresh', { planReps: '8-12', sessions });
  assert.deepEqual([fresh.weightKg, fresh.reps, fresh.kind], [null, 8, 'fresh']);
  // No level, or a first time: unchanged.
  assert.equal(comebackTarget(add, null, { sessions }), add);
  const first = { weightKg: null, reps: 8, kind: 'start' };
  assert.equal(comebackTarget(first, 'easy90', { planReps: '8-12', sessions: [] }), first);
  assert.ok(!/missed|failed|behind|should/i.test([e90, short, fresh].map((t) => t.reason).join(' ')));
});

test('the welcome-back card hides for the day only', () => {
  const data = ago(20);
  assert.equal(showBack(data, TODAY), true);
  const hidden = hideBack(data, TODAY);
  assert.equal(showBack(hidden, TODAY), false);
  assert.equal(comeback(hidden, TODAY).level, 'easy90'); // the lighter loads still apply
  assert.equal(showBack(hidden, addDays(TODAY, 1)), true);
});

test('still time today: two hours after the session time, around the edges', () => {
  const data = ago(1);
  const base = { data, today: TODAY, sessionTime: '07:00', scheduled: 'upper', moveTo: addDays(TODAY, 1) };
  assert.equal(stillTime({ ...base, nowMinutes: 9 * 60 }), null); // exactly 2 h
  assert.deepEqual(stillTime({ ...base, nowMinutes: 9 * 60 + 1 }), { moveTo: addDays(TODAY, 1) });
  assert.equal(stillTime({ ...base, scheduled: 'rest', nowMinutes: 20 * 60 }), null);
  assert.equal(stillTime({ ...base, recovery: true, nowMinutes: 20 * 60 }), null);
  // A late session: the 2 hours would pass midnight, so it never asks.
  assert.equal(stillTime({ ...base, sessionTime: '22:30', nowMinutes: 23 * 60 + 59 }), null);
  assert.equal(stillTime({ ...base, nowMinutes: 0 }), null);
  // Trained (or training) today, skipped today, or back after a gap: no question.
  assert.equal(stillTime({ ...base, data: { ...data, workouts: [...data.workouts, gym(TODAY, { finished_at: null })] }, nowMinutes: 20 * 60 }), null);
  assert.equal(stillTime({ ...base, data: skipToday(data, TODAY), nowMinutes: 20 * 60 }), null);
  assert.ok(stillTime({ ...base, data: skipToday(data, addDays(TODAY, -1)), nowMinutes: 20 * 60 }));
  assert.equal(stillTime({ ...base, data: ago(20), nowMinutes: 20 * 60 }), null);
});

test('a timed hold back after a gap: the bottom of its range, in seconds', () => {
  const t = comebackTarget({ weightKg: 0, reps: 40, kind: 'repeat', timed: true, reason: '' }, 'fresh', { planReps: '30-45s', sessions: [] });
  assert.deepEqual([t.reps, t.kind], [30, 'easy']);
  assert.doesNotMatch(t.reason, /weight/);
});

test('TRN-2: the lighter first session back is lighter even on a light dumbbell', () => {
  const t = comebackTarget({ weightKg: 10, reps: 8, kind: 'repeat' }, 'easy90', { planReps: '8-12', sessions: [[{ weight_kg: 10, reps: 10 }]], step: 2 });
  assert.equal(t.weightKg, 8);
});

test('TRN-4: the session after the easy one back holds the weight from before the break', () => {
  const before = [[{ weight_kg: 40, reps: 12 }, { weight_kg: 40, reps: 12 }, { weight_kg: 40, reps: 12 }]];
  const plain = { weightKg: 42.5, reps: 8, kind: 'add', reason: 'add' };
  const held = afterComeback(plain, before, true);
  assert.deepEqual([held.weightKg, held.kind], [40, 'repeat']);
  assert.equal(afterComeback(plain, before, false), plain);
  const repeat = { weightKg: 40, reps: 10, kind: 'repeat' };
  assert.equal(afterComeback(repeat, before, true), repeat);
});

test('missed yesterday: offered on a free day after a skipped session', () => {
  // 20 Nov 2026 is a Friday: Thursday has a session, Friday is free.
  const T = { program: [{ key: 'upper', name: 'Upper' }, { key: 'lower', name: 'Lower' }], trainer_plan: { schedule: [{ day: 'thursday', session: 'upper' }, { day: 'saturday', session: 'lower' }] } };
  const data = ago(3); // trained Tuesday
  const base = { data, today: TODAY, training: T };
  assert.deepEqual(missedYesterday(base), { from: addDays(TODAY, -1), key: 'upper' });
  // Done yesterday, or something logged today: nothing to catch up.
  assert.equal(missedYesterday({ ...base, data: { ...data, workouts: [...data.workouts, gym(addDays(TODAY, -1))] } }), null);
  assert.equal(missedYesterday({ ...base, data: { ...data, workouts: [...data.workouts, gym(TODAY, { finished_at: null })] } }), null);
  // A run yesterday doesn't count as the gym session.
  assert.ok(missedYesterday({ ...base, data: { ...data, workouts: [...data.workouts, gym(addDays(TODAY, -1), { workout_type: 'run' })] } }));
  // Today has its own session: never two in a day.
  const busy = { ...T, trainer_plan: { schedule: [...T.trainer_plan.schedule, { day: 'friday', session: 'lower' }] } };
  assert.equal(missedYesterday({ ...base, training: busy }), null);
  // Yesterday (Sunday) was rest.
  assert.equal(missedYesterday({ ...base, data: ago(1), today: addDays(TODAY, 3) }), null);
  // Never trained before: a new person hasn't "missed" anything.
  assert.equal(missedYesterday({ ...base, data: { workouts: [], settings: {} } }), null);
  // A week or more away: the welcome-back card covers it.
  assert.equal(missedYesterday({ ...base, data: ago(9) }), null);
  // Recovery week, or dismissed for today.
  assert.equal(missedYesterday({ ...base, recovery: true }), null);
  assert.equal(missedYesterday({ ...base, data: skipMissed(data, TODAY) }), null);
  assert.ok(missedYesterday({ ...base, today: TODAY, data: skipMissed(data, addDays(TODAY, -7)) }));
  // A session moved onto yesterday counts; one moved away from it doesn't.
  assert.ok(missedYesterday({ ...base, moves: [{ from: '2026-11-17', to: addDays(TODAY, -1), key: 'lower' }] }));
  assert.equal(missedYesterday({ ...base, moves: [{ from: addDays(TODAY, -1), to: addDays(TODAY, 3), key: 'upper' }] }), null);
});

test('back after a gap on a 2 kg dumbbell: keep 2 kg, never 0 (3 Dec 2026)', () => {
  const sessions = [Array(3).fill({ weight_kg: 2, reps: 10 })];
  const t = comebackTarget({ weightKg: 2, reps: 10, kind: 'repeat' }, 'easy80', { planReps: '8-10', sessions, step: 2.5 });
  assert.equal(t.weightKg, 2);
  assert.equal(t.reps, 8);
});

test('red-team F7: the easy session back never goes under the empty bar', () => {
  const add = { weightKg: 22.5, reps: 8, kind: 'add', reason: 'add' };
  const at20 = [[{ weight_kg: 20, reps: 10 }]];
  const e = comebackTarget(add, 'easy80', { planReps: '8-12', sessions: at20, step: 2.5, barKg: 20 });
  assert.deepEqual([e.weightKg, e.reps], [20, 8]);
  const at25 = [[{ weight_kg: 25, reps: 10 }]];
  assert.equal(comebackTarget(add, 'easy80', { planReps: '8-12', sessions: at25, step: 2.5, barKg: 20 }).weightKg, 20);
});

test('calm day 0: set up after the session time, no "Still time today?" (T-08)', () => {
  const data = { ...ago(1), setup: { done_on: TODAY, done_min: 21 * 60 } };
  const base = { data, today: TODAY, sessionTime: '07:00', scheduled: 'upper', moveTo: addDays(TODAY, 1) };
  assert.equal(stillTime({ ...base, nowMinutes: 21 * 60 + 5 }), null);
  // Set up at 06:00 for a 07:00 session: the row still comes.
  const early = { ...base, data: { ...data, setup: { done_on: TODAY, done_min: 6 * 60 } } };
  assert.deepEqual(stillTime({ ...early, nowMinutes: 10 * 60 }), { moveTo: addDays(TODAY, 1) });
  // The next day is a normal day.
  assert.deepEqual(stillTime({ ...base, today: addDays(TODAY, 1), nowMinutes: 10 * 60 }), { moveTo: addDays(TODAY, 1) });
});

test('an imported gym workout counts as finished; an imported walk or yoga does not end the gap', () => {
  const old = { workouts: [gym(addDays(TODAY, -70), { finished_at: null, imported: true })], settings: {} };
  assert.deepEqual(comeback(old, TODAY), { days: 70, level: 'fresh' });
  const walked = { ...old, workouts: [...old.workouts, { id: 9, log_date: addDays(TODAY, -2), workout_type: 'cardio', imported: true, sets: [] }, { id: 10, log_date: addDays(TODAY, -1), workout_type: 'yoga', imported: true, sets: [] }] };
  assert.equal(awayDays(walked, TODAY), 70);
});
