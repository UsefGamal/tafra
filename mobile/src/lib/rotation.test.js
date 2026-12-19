import assert from 'node:assert/strict';
import test from 'node:test';

import { activePlan, planRule, setPlanRule } from './plan.js';
import { planMode, rotationFor, rotationKeyOn, rotationOrder, setPlanMode } from './rotation.js';
import { programDayFor, sessionKeyOn, weekView } from './schedule.js';
import { ulPplContent as content } from './testContent.js';

const T = content.training;
const rot = (workouts = [], extra = {}) => ({ settings: { training: { plan_mode: 'rotation' } }, workouts, ...extra });
const w = (id, date, key, done = true) => ({ id, log_date: date, session_key: key, finished_at: done ? `${date}T08:00:00Z` : null, sets: [] });

test('weekday mode is the default and changes nothing', () => {
  assert.equal(planMode({}), 'weekdays');
  assert.equal(activePlan({}, content, '2026-11-03').rotation, undefined);
  assert.equal(sessionKeyOn('2026-11-03', activePlan({}, content, '2026-11-03')), 'rest');
});

test('plan order follows the week from its start, rest days left out', () => {
  assert.deepEqual(rotationOrder(T.trainer_plan.schedule, T.program), ['upper', 'lower', 'push', 'pull', 'leg']);
  // A Monday start moves Sunday's session to the end.
  assert.deepEqual(rotationOrder(T.trainer_plan.schedule, T.program, true), ['lower', 'push', 'pull', 'leg', 'upper']);
});

test('nothing done yet: today is the first session, then one a day', () => {
  const plan = activePlan(rot(), content, '2026-11-03'); // a Tuesday rest day in weekday mode
  assert.equal(sessionKeyOn('2026-11-03', plan), 'upper');
  assert.equal(sessionKeyOn('2026-11-04', plan), 'lower');
  assert.equal(sessionKeyOn('2026-11-02', plan), 'rest', 'past days with nothing logged are rest');
});

test('today is the one after the last done, however many days ago', () => {
  const data = rot([w(1, '2026-11-01', 'upper'), w(2, '2026-11-02', 'lower')]);
  const plan = activePlan(data, content, '2026-11-06');
  assert.equal(sessionKeyOn('2026-11-06', plan), 'push');
  assert.equal(sessionKeyOn('2026-11-07', plan), 'pull');
  assert.equal(sessionKeyOn('2026-11-02', plan), 'lower', 'a past day shows what was done');
  assert.equal(sessionKeyOn('2026-11-04', plan), 'rest');
  assert.equal(programDayFor('2026-11-06', plan).key, 'push');
});

test('done today: today shows it and tomorrow is the next', () => {
  const data = rot([w(1, '2026-11-01', 'upper'), w(2, '2026-11-02', 'lower')]);
  const plan = activePlan(data, content, '2026-11-02');
  assert.equal(sessionKeyOn('2026-11-02', plan), 'lower');
  assert.equal(sessionKeyOn('2026-11-03', plan), 'push');
});

test('a session started today with a set logged counts; an empty unfinished one does not', () => {
  const started = { ...w(2, '2026-11-02', 'lower', false), sets: [{ id: 1 }] };
  assert.equal(sessionKeyOn('2026-11-03', activePlan(rot([w(1, '2026-11-01', 'upper'), started]), content, '2026-11-02')), 'push');
  const empty = w(2, '2026-11-02', 'lower', false);
  assert.equal(sessionKeyOn('2026-11-02', activePlan(rot([w(1, '2026-11-01', 'upper'), empty]), content, '2026-11-02')), 'lower');
  assert.equal(sessionKeyOn('2026-11-03', activePlan(rot([w(1, '2026-11-01', 'upper'), empty]), content, '2026-11-02')), 'push');
});

test('wraps round after the last session', () => {
  const data = rot([w(1, '2026-11-01', 'leg')]);
  assert.equal(sessionKeyOn('2026-11-05', activePlan(data, content, '2026-11-05')), 'upper');
});

test('a session planned twice never comes round twice in a row', () => {
  const program = [{ key: 'a' }, { key: 'b' }];
  const schedule = [{ day: 'sunday', session: 'a' }, { day: 'tuesday', session: 'b' }, { day: 'thursday', session: 'a' }];
  assert.deepEqual(rotationOrder(schedule, program), ['a', 'b']);
  assert.deepEqual(rotationOrder(schedule, program, true), ['b', 'a']);
});

test('counts per week read the weekly plan, not a session every day', async () => {
  const { weekdaysOnly } = await import('./schedule.js');
  const plan = activePlan(rot(), content, '2026-11-03');
  const days = weekView('2026-11-03', weekdaysOnly(plan), [], rot()).filter((d) => d.key !== 'rest').length;
  assert.equal(days, 5);
  assert.equal(weekdaysOnly(T), T);
});

test('a session planned twice is told apart by the one before it', () => {
  const r = { order: ['a', 'b', 'a', 'c'], today: '2026-11-10', done: {}, anchor: 0 };
  assert.equal(rotationKeyOn('2026-11-11', { ...r, anchor: 2 }), 'c');
  const training = { program: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], trainer_plan: { schedule: [{ day: 'sunday', session: 'a' }, { day: 'monday', session: 'b' }, { day: 'tuesday', session: 'a' }, { day: 'wednesday', session: 'c' }] } };
  const after = rotationFor(rot([w(1, '2026-11-01', 'a'), w(2, '2026-11-02', 'b'), w(3, '2026-11-03', 'a')]), training, '2026-11-04');
  assert.equal(rotationKeyOn('2026-11-04', after), 'c');
  const early = rotationFor(rot([w(1, '2026-11-01', 'c'), w(2, '2026-11-02', 'a')]), training, '2026-11-04');
  assert.equal(rotationKeyOn('2026-11-04', early), 'b');
});

test('workouts from another session type or plan are ignored', () => {
  const data = rot([w(1, '2026-11-01', 'upper'), { ...w(2, '2026-11-02', null), workout_type: 'cardio' }, w(3, '2026-11-02', 'old-key')]);
  assert.equal(sessionKeyOn('2026-11-03', activePlan(data, content, '2026-11-03')), 'lower');
});

test('a one-day pick still wins in rotation; weekday moves and stale keys do not', () => {
  const plan = activePlan(rot(), content, '2026-11-03');
  assert.equal(sessionKeyOn('2026-11-03', plan, [{ from: null, to: '2026-11-03', key: 'rest' }]), 'rest');
  assert.equal(sessionKeyOn('2026-11-03', plan, [{ from: null, to: '2026-11-03', key: 'push' }]), 'push');
  assert.equal(sessionKeyOn('2026-11-03', plan, [{ from: '2026-11-02', to: '2026-11-03', key: 'lower' }]), 'upper');
  assert.equal(sessionKeyOn('2026-11-02', plan, [{ from: '2026-11-02', to: '2026-11-03', key: 'lower' }]), 'rest');
  assert.equal(sessionKeyOn('2026-11-03', plan, [{ from: null, to: '2026-11-03', key: 'gone' }]), 'upper');
});

test('the week strip shows past done days and the coming order', () => {
  const data = rot([w(1, '2026-11-01', 'upper')]);
  const week = weekView('2026-11-03', activePlan(data, content, '2026-11-03'), [], data).map((d) => d.key);
  assert.deepEqual(week, ['upper', 'rest', 'lower', 'push', 'pull', 'leg', 'upper']);
});

test('setPlanMode keeps the other training settings', () => {
  const d = setPlanMode({ settings: { training: { rest_compound: 90 } } }, 'rotation');
  assert.deepEqual(d.settings.training, { rest_compound: 90, plan_mode: 'rotation' });
  assert.equal(planMode(setPlanMode(d, 'weekdays')), 'weekdays');
});

test('plan progression rule lives on the running block', () => {
  const data = { program: { active_block: 'b1', blocks: [{ id: 'b1' }] } };
  assert.equal(planRule(data), 'double');
  const linear = setPlanRule(data, 'linear');
  assert.equal(planRule(linear), 'linear');
  assert.equal('progression' in setPlanRule(linear, 'double').program.blocks[0], false);
  assert.equal(setPlanRule({}, 'linear').program, undefined, 'no block: nothing changes');
});
