import assert from 'node:assert/strict';
import test from 'node:test';

import en from '../i18n/en.js';
import { emptyState, FOCUSES, kitChoices, madeName, moveLine, sessionLine, timesFor } from './makeLines.js';

const t = (k) => { assert.ok(en[k], `no text for ${k}`); return en[k]; };

test('names: the body part, or the muscles picked', () => {
  for (const focus of FOCUSES) assert.ok(madeName({ focus }, t));
  assert.equal(madeName({ focus: 'pick', muscles: ['Chest', 'Back'] }, t), 'Chest and Back');
});

test('one line per workout, the honest one first', () => {
  const of = (why, more = {}) => sessionLine({ day: {}, picks: [1, 2, 3], status: 'ok', why, ...more });
  assert.equal(sessionLine({ day: null }), null);
  assert.equal(of(null), null);
  assert.deepEqual(of({ key: 'balanced' }, { status: 'short', fewByLimits: true }), { key: 'make.fewMoves', vars: { n: 3 } });
  assert.equal(of({ key: 'balanced' }, { status: 'short' }).key, 'make.short');
  assert.deepEqual(of({ key: 'light', groups: ['chest', 'back'] }).vars, { list: 'Chest, Upper back' });
  assert.deepEqual(of({ key: 'low', group: 'chest', done: 3, aim: 6 }), { key: 'make.behind', vars: { group: 'Chest', done: 3, aim: 6 } });
  assert.equal(of({ key: 'low', group: 'biceps', done: 0, aim: 4, own: true }).key, 'make.behindOwn');
  assert.equal(of({ key: 'tomorrow', label: 'Lower' }).vars.label, 'Lower');
  for (const key of ['yesterday', 'recent']) for (const worked of ['lower', 'upper']) t(of({ key, worked }).key);
  for (const why of [{ key: 'balanced' }, { key: 'light', groups: [] }, { key: 'low', group: 'back' }, { key: 'tomorrow', label: 'x' }, { key: 'easy', label: 'x' }]) t(of(why).key);
});

test('every reason for an exercise has words', () => {
  for (const limit of ['shoulder', 'elbow_wrist', 'lower_back', 'hip', 'knee', 'ankle', 'impact', 'pregnancy']) t(moveLine({ key: 'limit', limit }).key);
  t(moveLine({ key: 'plan' }).key);
  assert.equal(moveLine({ key: 'recent', date: '2026-12-20' }, '20 Dec').vars.date, '20 Dec');
  assert.deepEqual(moveLine({ key: 'works', groups: ['quads'] }), { key: 'make.move.works', vars: { list: 'Quads' } });
});

test('no workout: always a reason, and something to do that is not what failed', () => {
  for (const status of ['rest_today', 'recovering', 'enough_week', 'few_minutes', 'few_kit', 'few_limits']) {
    for (const [focus, best] of [['full', false], ['upper', false], ['full', true]]) {
      const r = emptyState({ status, focus, canForce: false }, { best });
      t(r.key);
      assert.ok(r.actions.length, status);
      if (best) assert.ok(!r.actions.includes('best') && !r.actions.includes('full'));
      if (focus === 'full') assert.ok(!r.actions.includes('full'));
    }
  }
  assert.deepEqual(emptyState({ status: 'recovering', focus: 'best', canForce: true }, { best: true }).actions, ['recovery', 'anyway']);
  assert.deepEqual(emptyState({ status: 'needs_check' }).actions, []);
});

test('no hour-long workout on easier training', () => {
  assert.deepEqual(timesFor(false), [20, 30, 45, 60]);
  assert.deepEqual(timesFor(true), [20, 30, 45]);
});

test('equipment: mine first, or each gym with the one in use first', () => {
  const one = kitChoices({ equipment: ['Dumbbell'] }, t);
  assert.deepEqual(one.map((k) => k.label), ['My equipment', 'Dumbbells and bands', 'No equipment']);
  assert.deepEqual(one[0].kinds, ['Dumbbell']);
  const two = kitChoices({ equipment: null, gym_name: 'Big gym', gym_id: 'g2', gyms: [{ id: 'g2', name: 'Home', equipment: ['Kettlebell & bands'] }] }, t);
  assert.deepEqual(two.slice(0, 2).map((k) => [k.label, k.kinds]), [['Home', ['Kettlebell & bands']], ['Big gym', null]]);
});
