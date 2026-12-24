import assert from 'node:assert/strict';
import test from 'node:test';

import { e1rmSeries, exerciseSeries, inRange, lastTrained, monthLabels, recoveryState, setsByGroup, plannedPerWeek, strengthMove, totalVolume, weightVs, trackedExercises, volumeLevel, weekNeed, weekStreaks, yearGrid } from './insights.js';

const exercises = [{ id: 1, name: 'Bench', muscle_group: 'Chest' }, { id: 2, name: 'Squat', muscle_group: 'Legs' }];
const w = (id, log_date, sets) => ({ id, log_date, workout_type: 'gym', sets: sets.map(([exercise_id, weight_kg, reps], i) => ({ id: id * 10 + i, exercise_id, weight_kg, reps })) });

test('sets per group count only the last 7 days', () => {
  const data = { exercises, workouts: [w(1, '2026-10-20', [[1, 60, 8]]), w(2, '2026-11-01', [[1, 60, 8], [1, 60, 8], [2, 100, 5]])] };
  const s = setsByGroup(data, '2026-11-04');
  assert.equal(s.Chest, 2);
  assert.equal(s.Legs, 1);
  assert.equal(s.Back, 0);
  assert.deepEqual([0, 3, 8, 15].map(volumeLevel), [0, 1, 2, 3]);
});

test('recovery: under 48 h recovering, a week or more untrained', () => {
  const data = { exercises, workouts: [w(1, '2026-11-03', [[1, 60, 8]]), w(2, '2026-10-25', [[2, 100, 5]])] };
  assert.equal(lastTrained(data, '2026-11-04').Chest, '2026-11-03');
  const r = recoveryState(data, '2026-11-04');
  assert.equal(r.Chest, 'recovering');
  assert.equal(r.Legs, 'untrained');
  assert.equal(r.Back, 'untrained');
  assert.equal(recoveryState(data, '2026-11-06').Chest, 'ready');
});

test('year grid is Sunday-start weeks ending this week', () => {
  const data = { exercises, workouts: [w(1, '2026-11-02', [])] };
  const g = yearGrid(data, '2026-11-04', 3);
  assert.equal(g.length, 3);
  assert.equal(g[2][0].date, '2026-11-01'); // Sunday
  assert.equal(g[2][1].count, 1);
  assert.equal(g[2][6].future, true);
  assert.ok(monthLabels(g).length >= 1);
});

test('week streaks: current run and the longest', () => {
  const data = { exercises, workouts: ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-27', '2026-09-01'].map((d, i) => w(i + 1, d, [])) };
  assert.deepEqual(weekStreaks(data, '2026-11-04'), { current: 4, longest: 4, week: { done: 0, need: 1, planned: 0 } });
  assert.deepEqual(weekStreaks(data, '2026-11-12'), { current: 0, longest: 4, week: { done: 0, need: 1, planned: 0 } });
  assert.deepEqual(weekStreaks({ workouts: [] }, '2026-11-04'), { current: 0, longest: 0, week: { done: 0, need: 1, planned: 0 } });
});

test('e1RM series keeps the best set per day', () => {
  const data = { exercises, workouts: [w(1, '2026-11-01', [[1, 60, 10], [1, 70, 1]]), w(2, '2026-10-01', [[1, 50, 5]])] };
  assert.deepEqual(e1rmSeries(data, 1), [{ date: '2026-10-01', value: 58.5 }, { date: '2026-11-01', value: 80 }]);
  assert.deepEqual(trackedExercises(data).map((e) => [e.name, e.sessions]), [['Bench', 2]]);
  assert.equal(totalVolume(data), 600 + 70 + 250);
});

test('a planned day lights the groups of its exercises', async () => {
  const { dayGroups } = await import('./insights.js');
  assert.deepEqual([...dayGroups({ exercises }, [{ name: 'Bench' }, { name: 'Unknown' }])], ['Chest']);
});

test('warm-ups stay out of group sets, recovery, volume and the e1RM chart (F-00)', () => {
  const d = { exercises: [{ id: 1, name: 'Bench Press', muscle_group: 'Chest' }], body_logs: [], workouts: [
    { id: 1, log_date: '2026-11-08', workout_type: 'gym', sets: [{ id: 1, exercise_id: 1, reps: 5, weight_kg: 40, is_warmup: true }] },
  ] };
  assert.equal(setsByGroup(d, '2026-11-09').Chest, 0);
  assert.equal(lastTrained(d, '2026-11-09').Chest, null);
  assert.equal(totalVolume(d), 0);
  assert.deepEqual(e1rmSeries(d, 1), []);
});

test('strengthMove picks the lift that rose most in four weeks', () => {
  const ex = [...exercises, { id: 90, name: 'Row', muscle_group: 'Back' }];
  const data = { exercises: ex, workouts: [
    w(1, '2026-09-01', [[1, 40, 5]]), // outside the window
    w(2, '2026-10-20', [[1, 60, 5], [90, 50, 5]]),
    w(3, '2026-11-03', [[1, 62.5, 5], [90, 60, 5]]),
    w(4, '2026-11-10', [[1, 65, 5]]),
  ] };
  assert.deepEqual(strengthMove(data, '2026-11-12'), { id: 90, name: 'Row', kg: 11.5, days: 14, now: 70 });
  // A lift that did not rise is "holding": kg 0.
  const flat = { exercises: ex, workouts: [w(1, '2026-11-01', [[1, 60, 5]]), w(2, '2026-11-10', [[1, 55, 5]])] };
  assert.deepEqual(strengthMove(flat, '2026-11-12'), { id: 1, name: 'Bench', kg: 0, days: 9, now: 64 });
  // Two sessions under a week apart, one session, or none: nothing to say.
  assert.equal(strengthMove({ exercises: ex, workouts: [w(1, '2026-11-08', [[1, 60, 5]]), w(2, '2026-11-10', [[1, 70, 5]])] }, '2026-11-12'), null);
  assert.equal(strengthMove({ exercises: ex, workouts: [w(1, '2026-11-10', [[1, 60, 5]])] }, '2026-11-12'), null);
  assert.equal(strengthMove({ exercises: ex, workouts: [] }, '2026-11-12'), null);
  // Sessions after "today" are ignored.
  assert.equal(strengthMove(data, '2026-10-25'), null);
});

test('the streak: a week is kept with one planned session missed, by the plan of that week', () => {
  const sched = (n) => ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].map((day, i) => ({ day, session: i < n ? `s${i}` : 'rest' }));
  const program = { blocks: [{ id: 'b1', started_on: '2026-10-04', schedule: sched(3) }, { id: 'b2', started_on: '2026-10-25', schedule: sched(5) }] };
  assert.equal(plannedPerWeek(program.blocks[1]), 5);
  assert.equal(plannedPerWeek(null), 0);
  const need = weekNeed({ program });
  assert.equal(need('2026-10-04'), 2, '3 planned: 2 keep the week');
  assert.equal(need('2026-10-25'), 4, '5 planned: 4 keep the week');
  assert.equal(need('2026-09-06'), 2, 'before any block: the first plan');
  assert.equal(weekNeed({})('2026-10-04'), 1);
  assert.equal(weekNeed({ program: { blocks: [{ started_on: '2026-10-04', schedule: sched(1) }] } })('2026-10-04'), 1, 'never zero');
  // Weeks start on Sunday. 4 Oct: 2 of 3 (kept). 11 Oct: 3 of 3. 18 Oct: 1 of 3 (broken).
  // 25 Oct (5 planned): 4 (kept). 1 Nov: 3 so far.
  const dates = ['2026-10-04', '2026-10-06', '2026-10-11', '2026-10-13', '2026-10-15', '2026-10-19', '2026-10-25', '2026-10-26', '2026-10-27', '2026-10-28', '2026-11-01', '2026-11-02', '2026-11-03'];
  const data = { exercises, program, workouts: dates.map((d, i) => w(i + 1, d, [])) };
  assert.deepEqual(weekStreaks(data, '2026-11-03'), { current: 1, longest: 2, week: { done: 3, need: 4, planned: 5 } });
  // One more session this week and it is kept: two in a row.
  const more = { ...data, workouts: [...data.workouts, w(99, '2026-11-04', [])] };
  assert.deepEqual(weekStreaks(more, '2026-11-04'), { current: 2, longest: 2, week: { done: 4, need: 4, planned: 5 } });
  // Two workouts on one day are one training day.
  const twice = { exercises, program, workouts: [w(1, '2026-10-04', []), w(2, '2026-10-04', [])] };
  assert.equal(weekStreaks(twice, '2026-10-05').current, 0);
  // A number still asks for that many every week.
  assert.equal(weekStreaks(data, '2026-11-03', 1).current, 5);
});

test('weightVs compares the latest weigh-in with one about four weeks back', () => {
  const b = (log_date, weight_kg) => ({ log_date, weight_kg });
  const data = { body_logs: [b('2026-10-10', 104), b('2026-10-20', 103.4), b('2026-11-05', 102.6), b('2026-11-18', 102)] };
  assert.deepEqual(weightVs(data, '2026-11-19'), { kg: -1.4, from: 103.4, now: 102, date: '2026-10-20' });
  assert.equal(weightVs({ body_logs: [b('2026-11-18', 102)] }, '2026-11-19'), null);
  assert.equal(weightVs({ body_logs: [b('2026-11-01', 103), b('2026-11-18', 102)] }, '2026-11-19'), null, 'nothing four weeks back');
  assert.equal(weightVs({ body_logs: [b('2026-09-01', 110), b('2026-11-18', 102)] }, '2026-11-19'), null, 'too old to compare');
});

test('exercise charts: heaviest set, volume and reps per day, and a date range', () => {
  const set = (exercise_id, weight_kg, reps, extra = {}) => ({ exercise_id, weight_kg, reps, ...extra });
  const data = { workouts: [
    { log_date: '2026-11-01', sets: [set(1, 60, 8), set(1, 70, 5), set(1, 40, 10, { is_warmup: true })] },
    { log_date: '2026-11-08', sets: [set(1, 72.5, 5), set(1, 0, 12), set(1, 0, 60, { track: 'time' }), set(2, 100, 5)] },
    { log_date: '2026-05-01', sets: [set(1, 50, 8)] },
  ] };
  assert.deepEqual(exerciseSeries(data, 1, 'top'), [{ date: '2026-05-01', value: 50 }, { date: '2026-11-01', value: 70 }, { date: '2026-11-08', value: 72.5 }]);
  assert.deepEqual(exerciseSeries(data, 1, 'volume').map((p) => p.value), [400, 830, 362.5]);
  assert.deepEqual(exerciseSeries(data, 1, 'reps').map((p) => p.value), [8, 8, 12]);
  assert.deepEqual(exerciseSeries(data, 1, 'e1rm'), e1rmSeries(data, 1));
  const all = exerciseSeries(data, 1, 'top');
  assert.equal(inRange(all, '2026-11-10', '3m').length, 2);
  assert.equal(inRange(all, '2026-11-10', '1y').length, 3);
  assert.equal(inRange(all, '2026-11-10', 'all'), all);
});
