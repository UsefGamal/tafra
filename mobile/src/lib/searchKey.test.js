import assert from 'node:assert/strict';
import test from 'node:test';

import { matchesSearch, searchWords } from './searchKey.js';

test('red-team F3: the spellings people type find the move', () => {
  const cases = [
    ['push up', 'Push-up'], ['pushup', 'Push-up'], ['pushups', 'Push-Ups'], ['pull ups', 'Pull-up'],
    ['squats', 'Back Squat'], ['curls', 'Dumbbell Bicep Curl'], ['rdl', 'Romanian Deadlift'],
    ['RDL', 'Single-leg Romanian Deadlift'], ['ohp', 'Overhead Press'], ['dumbell', 'Dumbbell Row'],
    ['neutral grip', 'NG Lat Pulldown'], ['db press', 'DB Chest Press'], ['transverse', 'TVA Hold'],
    ['crunches', 'Cable Crunch'], ['bench', 'Bench Press'], ['', 'Anything'],
  ];
  for (const [q, name] of cases) assert.ok(matchesSearch(q, name), `${q} -> ${name}`);
});

test('Arabic is searched by its own letters, not matched to everything', () => {
  assert.equal(matchesSearch('سكوات', 'Bench Press'), false);
  assert.equal(matchesSearch('سكوات', 'سكوات خلفي'), true);
  assert.equal(matchesSearch('سكوات', 'ضغط صدر'), false);
  assert.equal(matchesSearch('آلات', 'اتزان'), false, 'not every ال is "the"');
  for (const [q, name] of [
    ['ارجل', 'تمرين أرجُل'], ['علوى', 'ضغط علوي'], ['عقله', 'عقلة'], ['ضغط', 'الضغط'], ['الضغط', 'ضغط'], ['الض', 'الضغط'],
    ['دمبل', 'ضغط بالدمبل'], ['بار', 'سكوات بالبار'], ['صدر', 'تمرين للصدر'],
    ['٢', 'تمرين 2'], ['2', 'تمرين ٢'], ['رجلـــين', 'رجلين'], ['کتف', 'كتف'], ['developpe', 'Développé couché'], ['присед', 'Приседания'],
  ]) assert.ok(matchesSearch(q, name), `${q} -> ${name}`);
});

test('two different Arabic names never share their words, and a text with no words matches nothing', () => {
  assert.notDeepEqual(searchWords('سكوات'), searchWords('ضغط'));
  assert.deepEqual(searchWords('!!'), []);
  assert.equal(matchesSearch('!!', 'Bench Press'), false);
  assert.equal(matchesSearch('💪', 'Bench Press'), false);
  assert.equal(matchesSearch('  ', 'Bench Press'), true, 'nothing typed yet: the whole list');
});

test('and still says no to what it is not', () => {
  for (const [q, name] of [['squat', 'Bench Press'], ['rdl', 'Leg Press'], ['press', 'Pull-up'], ['curl', 'Lat Pulldown'], ['row', 'Narrow Grip Bench Press'], ['row', 'Medicine Ball Throw'], ['arm', 'Warm-up Walk'], ['abs', 'Cable Crunch']]) {
    assert.equal(matchesSearch(q, name), false, `${q} !-> ${name}`);
  }
  assert.deepEqual(searchWords('Press'), ['press'], 'press keeps its ss');
});

test('words JavaScript knows are only words', () => {
  assert.equal(matchesSearch('constructor', 'Bench Press'), false);
});
