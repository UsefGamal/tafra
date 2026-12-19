import assert from 'node:assert/strict';
import test from 'node:test';

import { backupFor } from './backup.js';
import { setBackup, setProgression, swapExercise, effectiveDay } from './planEdit.js';
import { applyTweaks, swapFor, emptyTweaks } from './tweaks.js';
import { ulPplContent as content } from './testContent.js';

const T = content.training;
const data = { program: { active_block: 'b1', blocks: [{ id: 'b1' }] } };

test('offers the backup only when it fits', () => {
  assert.equal(backupFor({ name: 'Leg Press', backup: 'Hack Squat' }), 'Hack Squat');
  assert.equal(backupFor({ name: 'Leg Press' }), null);
  assert.equal(backupFor({ name: 'Hack Squat', swapped_from: 'Leg Press', backup: 'Hack Squat' }), null, 'already in use');
  assert.equal(backupFor({ name: 'Hack Squat', swapped_from: 'Leg Press', backup: 'Leg Press' }), 'Leg Press', 'a slot swapped in the plan still offers its backup');
  assert.equal(backupFor({ name: 'Leg Press', backup: 'Hack Squat' }, { inDay: ['Hack Squat'] }), null, 'already in today');
  assert.equal(backupFor({ name: 'Leg Press', backup: 'Hack Squat' }, { unsafe: () => true }), null, 'outside safety limits');
});

test('setBackup and setProgression store on the slot and clear', () => {
  const key = T.program[0].key;
  const first = effectiveDay(key, T, data).exercises[0];
  let d = setBackup(data, key, T, 0, 'Some Backup');
  assert.equal(effectiveDay(key, T, d).exercises[0].backup, 'Some Backup');
  assert.equal(effectiveDay(key, T, d).exercises[0].sets, first.sets);
  d = setProgression(d, key, T, 0, 'linear');
  assert.equal(effectiveDay(key, T, d).exercises[0].progression, 'linear');
  d = setBackup(d, key, T, 0, null);
  assert.equal('backup' in effectiveDay(key, T, d).exercises[0], false);
  d = setProgression(d, key, T, 0, null);
  assert.equal('progression' in effectiveDay(key, T, d).exercises[0], false);
  assert.equal('backup' in effectiveDay(key, T, setBackup(data, key, T, 0, first.name)).exercises[0], false, 'a move is not its own backup');
});

test('a plan swap keeps the rule and the backup, unless the backup came in', () => {
  const key = T.program[0].key;
  let d = setProgression(setBackup(data, key, T, 0, 'B'), key, T, 0, 'triple');
  const kept = effectiveDay(key, T, swapExercise(d, key, T, 0, 'C')).exercises[0];
  assert.equal(kept.backup, 'B');
  assert.equal(kept.progression, 'triple');
  assert.equal('backup' in effectiveDay(key, T, swapExercise(d, key, T, 0, 'B')).exercises[0], false);
});

test('using the backup today keeps sets and reps and drops the offer', () => {
  const day = { exercises: [{ name: 'Leg Press', sets: 3, reps: '8-10', backup: 'Hack Squat' }] };
  const today = applyTweaks(day, swapFor(emptyTweaks(1), 1, 0, 'Hack Squat'));
  assert.equal(today.exercises[0].name, 'Hack Squat');
  assert.equal(today.exercises[0].sets, 3);
  assert.equal(today.exercises[0].reps, '8-10');
  assert.equal(backupFor(today.exercises[0]), null);
});
