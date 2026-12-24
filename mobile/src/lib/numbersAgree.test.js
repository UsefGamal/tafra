// One number, one value: every pair of screens that shows the same thing
// must get it from maths that agrees. Each test names the two screens.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { hm, watchTrends, weekAverage } from './activity.js';
import { bento } from './bento.js';
import { bodySummary } from './bodyStats.js';
import { bodyScores } from './bodyScores.js';
import { oneRm, personalBests } from './data.js';
import { weeksOnPlan } from './checkIn.js';
import { trainingHabit } from './habits.js';
import { e1rmSeries, strengthMove } from './insights.js';
import { liftsForSize } from './liftBalance.js';
import { currentGoal } from './macros.js';
import { canStartMaintenance } from './maintenance.js';
import { milestones } from './milestones.js';
import { strengthMovers } from './movers.js';
import { GROUPS16 } from './muscleGroups.js';
import { MUSCLES } from './muscles.js';
import { atGoal, goalLeftKey, goalProgress } from './progress.js';
import { dailyCount, questList } from './quests.js';
import { records } from './records.js';
import { strengthLevel } from './strengthLevel.js';
import { workoutSummary } from './summary.js';
import { weekGlance } from './weekGlance.js';
import { weekTrend } from './widget.js';

const content = JSON.parse(readFileSync(new URL('../content.json', import.meta.url), 'utf8'));
const TODAY = '2026-11-12'; // a Thursday
const SQUAT = { id: 1, name: 'Back Squat', equipment: 'Barbell' };
const day = (id, date, kg, extra = {}) => ({ id, log_date: date, workout_type: 'gym', finished_at: id, sets: kg ? [{ id: id * 10, exercise_id: 1, weight_kg: kg, reps: 5 }] : [], ...extra });

/** Losing from 94 to 78-80, first weigh-in 93.1, trend above the last weigh-in. */
const person = (goal = {}, last = 87.2) => ({
  profile: { gender: 'male' },
  settings: { health: { enabled: true } },
  goals: [{ id: 'g1', set_on: '2026-09-01', direction: 'lose', start_weight_kg: 94, target_low_kg: 78, target_high_kg: 80, ...goal }],
  body_logs: [['2026-09-02', 93.1], ['2026-10-01', 91], ['2026-10-20', 89.6], ['2026-11-05', 88.4], ['2026-11-12', last]].map(([log_date, weight_kg], i) => ({ id: i + 1, log_date, weight_kg })),
  exercises: [SQUAT],
  workouts: [day(1, '2026-09-20', 77.5), day(2, '2026-09-27', 80), day(3, '2026-10-22', 85), day(4, '2026-10-29', 87.5), day(5, '2026-11-08', 90),
    day(6, '2026-11-10', 0, { workout_type: 'padel' }), day(7, '2026-11-12', 90)],
  health_daily: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [new Date(Date.UTC(2026, 10, 12 - i)).toISOString().slice(0, 10), { steps: 6000 + i * 300, sleep_min: 380 + i * 7 }])),
  bonus_logs: [], session_moves: [], program: { active_id: 'b1', blocks: [{ id: 'b1', started_on: '2026-09-03' }] },
});
const home = (d) => goalProgress(d.body_logs, currentGoal(d), TODAY);

test('weight to go: Home = Stats > Body, from the last weigh-in to the range', () => {
  for (const [goal, last, kg, key] of [
    [{}, 87.2, 7.2, 'body.toGo'], [{}, 79.5, 0, 'body.inGoal'], [{}, 77, 0, 'body.pastGoal'], [{}, 80, 0, 'body.inGoal'],
    [{ direction: 'gain', start_weight_kg: 60, target_low_kg: 90, target_high_kg: 92 }, 87.2, 2.8, 'body.toGo'],
    [{ direction: 'gain', start_weight_kg: 60, target_low_kg: 80, target_high_kg: 82 }, 87.2, 0, 'body.pastGoal'],
    [{ direction: 'recomp' }, 87.2, 7.2, 'body.toGo'], [{ direction: 'maintain' }, 77, 1, 'body.toGo'],
  ]) {
    const d = person(goal, last);
    const h = home(d);
    const s = bodySummary(d);
    assert.equal(h.left_kg, kg, `${JSON.stringify(goal)} ${last}`);
    assert.equal(s.toGoal, kg);
    assert.equal(goalLeftKey(h), key);
    assert.equal(goalLeftKey({ left_kg: s.toGoal, past: s.past }), key);
  }
});

test('the goal bar is full exactly when nothing is left to go', () => {
  assert.equal(home(person()).share_done, (94 - 87.2) / (94 - 80));
  for (const last of [80, 79, 77]) assert.equal(home(person({}, last)).share_done, 1);
  assert.equal(home(person({ start_weight_kg: 80 }, 81)).share_done, null, 'no road to show from inside the range');
});

test('at the goal, no next stop or pace pushes on, even while the trend lags', () => {
  const h = home(person({}, 79.5));
  assert.ok(h.trend > 80);
  assert.equal(atGoal(h), true);
  assert.equal(atGoal(home(person())), false);
  assert.equal(atGoal(home(person({ direction: 'maintain' }, 79))), false);
});

test('"goal reached" never shows beside "kg to go"', () => {
  const d = person({ target_high_kg: 95 }, 95.4);
  assert.equal(canStartMaintenance(d, home(d)), false);
});

test('starting maintenance keeps the total change', () => {
  const d = person({}, 79.8);
  const next = { ...d, goals: [{ ...d.goals[0], ended_on: TODAY }, { id: 'g2', direction: 'maintain', set_on: TODAY, start_weight_kg: 79.8, target_low_kg: 78.8, target_high_kg: 80.8 }] };
  assert.equal(bodySummary(next).change, -14.2);
  assert.equal(bento(next, TODAY).sinceStart, -14.2);
});

test('next stop on Home counts from the same weigh-in as "to go"', () => {
  const d = person();
  const ms = milestones(home(d), TODAY, { since: '2026-09-01' });
  assert.equal(ms.left, Math.max(0, Math.round((87.2 - ms.next.kg) * 10) / 10));
});

test('start weight: Home bar = Stats > Body = Overview tile', () => {
  const d = person();
  assert.equal(home(d).start, 94);
  assert.equal(bodySummary(d).start, 94);
  assert.equal(bodySummary(d).change, bento(d, TODAY).sinceStart);
  const none = person({ start_weight_kg: null });
  assert.equal(home(none).start, 93.1);
  assert.equal(bodySummary(none).change, bento(none, TODAY).sinceStart);
});

test('body weight: widget = Home', () => {
  const d = person();
  assert.ok(weekTrend(d.body_logs, TODAY).startsWith(`${home(d).latest.toFixed(1)} kg`));
});

test('lift × body weight: exercise page = Stats > Strength = scores', () => {
  const d = person();
  const size = liftsForSize(d, TODAY).rows.find((r) => r.key === 'squat').times;
  assert.equal(strengthLevel(d, SQUAT, TODAY).ratio, size);
  assert.equal(JSON.stringify(bodyScores(d, TODAY, content.training)).match(/"key":"squat"[^}]*"ratio":([\d.]+)/)?.[1], String(size));
});

test('one-rep max: Strength chart = movers = records = exercise page = Home', () => {
  const d = person();
  const kg = oneRm(90 * (1 + 5 / 30));
  assert.equal(kg, 105);
  assert.equal(e1rmSeries(d, 1).at(-1).value, kg);
  assert.equal(strengthMovers(d, TODAY).rows[0].now, kg);
  assert.equal(oneRm([...personalBests(d).values()][0].score), kg);
  assert.equal(oneRm(records(d, 1).e1rm.kg), kg);
  assert.equal(strengthMove(d, TODAY).now, kg);
  const m = strengthMovers(d, TODAY).rows[0];
  assert.equal(m.kg, m.now - m.before, 'the change is the gap between the two numbers shown');
});

test('a set of 15 reps gives one estimate everywhere, and a tiny rise is "held"', () => {
  const d = person();
  d.workouts = [day(1, '2026-09-20', 8), day(2, '2026-09-27', 8), day(3, '2026-10-29', 8), { ...day(4, '2026-11-08', 8), sets: [{ id: 1, exercise_id: 1, weight_kg: 8, reps: 6 }] }];
  assert.equal(strengthMovers(d, TODAY).rows[0].outcome, 'held');
  d.workouts.push({ ...day(5, '2026-11-10'), sets: [{ id: 2, exercise_id: 1, weight_kg: 100, reps: 15 }] });
  assert.equal(oneRm(records(d, 1).e1rm.kg), 140);
  assert.equal(e1rmSeries(d, 1).at(-1).value, 140);
  assert.equal(strengthLevel(d, SQUAT, TODAY).ratio, liftsForSize(d, TODAY).rows[0].times);
});

test('a session only opened is not a day trained, on any screen', () => {
  const d = person();
  d.workouts.push({ id: 9, log_date: '2026-11-11', workout_type: 'gym', started_at: 1, finished_at: null, sets: [] });
  assert.equal(weekGlance(d, TODAY).days, 3);
  assert.equal(trainingHabit(d, TODAY, content.training).done, 3);
  assert.equal(workoutSummary(d, 7).weekDays, 3);
});

test('days trained this week: Home strip = Habits = the finish card', () => {
  const d = person();
  assert.equal(weekGlance(d, TODAY).days, 3);
  assert.equal(trainingHabit(d, TODAY, content.training).done, 3);
  assert.equal(workoutSummary(d, 7).weekDays, 3);
});

test('sleep and steps: Overview = Stats > Body, the last 7 days', () => {
  const d = person();
  const tr = watchTrends(d.health_daily, TODAY);
  assert.equal(bento(d, TODAY).sleepH, Math.round(tr.sleep.avg * 10) / 10);
  assert.equal(tr.steps.avg, weekAverage(d.health_daily, TODAY, 'steps'));
  assert.equal(hm(weekAverage(d.health_daily, TODAY, 'sleep_min')), '6h 41m');
  assert.equal(weekAverage({ [TODAY]: { sleep_min: 400 } }, TODAY, 'sleep_min'), null, 'one night is no average');
});

test('quests: the Home count is the list on the Quests page', () => {
  const d = person();
  const list = questList(d, content.quests, TODAY).filter((q) => q.frequency === 'daily');
  assert.deepEqual(dailyCount(d, content.quests, TODAY), { done: 0, of: list.length });
  assert.ok(!list.some((q) => q.key === 'extra_cardio'));
});

test('weeks on the plan are counted, not always "8 weeks"', () => {
  assert.equal(weeksOnPlan(person(), TODAY), 10);
  assert.equal(weeksOnPlan({}, TODAY), 0);
});

test('a muscle has one name: Stats map and Library = the exercise tags', () => {
  const label = Object.fromEntries(MUSCLES.map((m) => [m.key, m.label]));
  for (const [group, muscle] of [['traps', 'traps'], ['adductors', 'adductors'], ['abductors', 'abductors'], ['lower_back', 'lower back'], ['abs', 'abdominals'], ['quads', 'quadriceps']]) {
    assert.equal(GROUPS16.find((g) => g.key === group).label, label[muscle]);
  }
  const six = new Set(MUSCLES.map((m) => m.group));
  for (const g of GROUPS16) {
    if (six.has(g.label)) assert.deepEqual(new Set(g.muscles), new Set(MUSCLES.filter((m) => m.group === g.label && m.key !== 'neck').map((m) => m.key)), `${g.label} means the same muscles in both lists`);
  }
});
