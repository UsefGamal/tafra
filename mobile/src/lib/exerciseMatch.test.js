// Another app's exercise names, and ours.
import assert from 'node:assert/strict';
import test from 'node:test';

import { choicesOf, closeNames, libraryOf, matchNames, namesIn, withNames } from './exerciseMatch.js';
import { content } from './testContent.js';

const library = libraryOf(content.training);
const exercises = content.training.exercise_library.map(([muscle_group, name, equipment], i) => ({ id: i + 1, name, muscle_group, equipment }));
const goes = (from, opts = {}) => { const [r] = matchNames([from], { exercises, library, ...opts }); return r.how === 'new' ? null : r.to; };

test('the same move under another name goes to ours', () => {
  for (const [from, to] of [
    ['bench press', 'Bench Press'], ['Flat Barbell Bench Press', 'Bench Press'], ['Bench Press (Barbell)', 'Bench Press'],
    ['Barbell Squat', 'Back Squat'], ['Squat (Barbell)', 'Back Squat'], ['Lateral Dumbbell Raise', 'Lateral Raise'],
    ['Flat Dumbbell Bench Press', 'DB Chest Press'], ['Bench Press (Dumbbell)', 'DB Chest Press'], ['Incline Bench Press (Dumbbell)', 'Incline Dumbbell Press'],
    ['Bicep Curl (Dumbbell)', 'Dumbbell Curl'], ['Dumbbell Hammer Curl', 'Hammer Curl'], ['Seated Row (Cable)', 'Seated Cable Row'],
    ['Lat Pulldown (Cable)', 'Lat Pulldown'], ['Lat Pull Down', 'Lat Pulldown'], ['Leg Extension Machine', 'Leg Extension'], ['Seated Leg Curl (Machine)', 'Seated Leg Curl'],
    ['Pull Up', 'Pull-up'], ['Push Ups', 'Push-up'], ['Deadlift (Barbell)', 'Deadlift'], ['Bent Over Row (Barbell)', 'Bent-over Row'],
    ['Triceps Pushdown (Cable)', 'Triceps Pushdown'], ['Single Arm Lat Pulldown', '1-Arm Lat Pulldown'], ['Lat Pulldown (Single Arm)', '1-Arm Lat Pulldown'],
    ['Chin Up', 'Chin-up'], ['Romanian Deadlift (Dumbbell)', 'Dumbbell Romanian Deadlift'],
  ]) assert.equal(goes(from), to, from);
});

test('another equipment, side or kind of the move stays its own exercise', () => {
  for (const from of ['Bench Press (Smith Machine)', 'Smith Machine Squat', 'Deadlift (Trap Bar)', 'Curl', 'Lateral Raise (Machine)', 'Leg Press (Single Leg)', 'Single Leg Extension',
    'Incline Barbell Bench Press', 'Pull Up (Weighted)', 'Pull Up (Assisted)', 'Leg Curl (Dumbbell)', 'EZ Bar Curl', 'Decline Bench Press (Barbell)', 'Hip Thrust (Machine)']) assert.equal(goes(from), null, from);
  const noOneArm = { exercises: exercises.filter((e) => e.name !== '1-Arm Lat Pulldown'), library: [] };
  assert.equal(goes('Single Arm Lat Pulldown', noOneArm), null);
});

test("names our words can't read only match letter by letter", () => {
  const own = [{ id: 1, name: 'سكوات' }, { id: 2, name: 'Bench Press' }, { id: 3, name: 'بنش 2' }, { id: 4, name: 'Développé' }, { id: 5, name: '!!!' }];
  assert.equal(goes('سكوات', { exercises: own }), 'سكوات');
  for (const from of ['ضغط', 'سكوات 2', 'Developpe', '???', '']) assert.equal(goes(from, { exercises: own }), null, from);
  assert.deepEqual(closeNames('ضغط', own), []);
});

test('what they picked wins, and "keep as new" too', () => {
  assert.equal(goes('Barbell Squat', { picked: { 'barbell squat': 'Leg Press' } }), 'Leg Press');
  assert.equal(goes('Barbell Squat', { picked: { 'barbell squat': 'Barbell Squat' } }), null);
  assert.equal(goes('Barbell Squat', { picked: { 'barbell squat': 'Deleted Move' } }), 'Back Squat', 'a pick that is gone is no pick');
  assert.equal(goes('constructor'), null);
});

test('a new exercise gets its group and equipment', () => {
  const rows = matchNames(['Zercher Thing', 'Goblet Squats', 'Bench Press'], { exercises: exercises.slice(0, 3), library, groups: { 'zercher thing': 'Legs' } });
  assert.deepEqual(rows.map((r) => [r.to, r.how, r.group, r.equipment]), [
    ['Zercher Thing', 'new', 'Legs', null], ['Goblet Squat', 'match', 'Legs', null], ['Bench Press', 'same', 'Chest', 'Barbell'],
  ]);
});

test('suggestions share words and lead with the closest', () => {
  assert.equal(closeNames('Incline Barbell Bench Press', exercises)[0].name, 'Bench Press');
  assert.ok(closeNames('Smith Machine Squat', exercises).some((e) => e.name === 'Back Squat'));
  assert.deepEqual(closeNames('Zercher Thing', exercises), []);
  assert.ok(closeNames('Curl', exercises).length <= 4);
});

test('names once each, and the file put under ours', () => {
  const set = (exercise) => ({ exercise, weightKg: 50, reps: 5, rpe: null });
  const parsed = { daily: true, workouts: [{ date: '2024-03-05', label: 'A', sets: [set('Barbell Squat'), set('barbell squat'), set('Odd')] }, { date: '2024-03-05', label: 'Run', type: 'cardio', sets: [] }] };
  assert.deepEqual(namesIn(parsed), ['Barbell Squat', 'Odd']);
  const out = withNames(parsed, matchNames(namesIn(parsed), { exercises, library }));
  assert.deepEqual(out.workouts[0].sets.map((s) => s.exercise), ['Back Squat', 'Back Squat', 'Odd']);
  assert.equal(out.daily, true);
  assert.equal(out.details['back squat'].group, 'Legs');
  assert.equal(parsed.workouts[0].sets[0].exercise, 'Barbell Squat', 'the read file is unchanged');
});

test('our own moves can be picked before they are in the Library, and bodyweight ones need no weight', () => {
  assert.equal(goes('Dumbbell Row', { picked: { 'dumbbell row': 'One-Arm Dumbbell Row' } }), 'One-Arm Dumbbell Row');
  const all = choicesOf(exercises, library).map((e) => e.name);
  assert.ok(all.includes('One-Arm Dumbbell Row') && !all.includes('Lower Body Warm-up'));
  assert.equal(new Set(all).size, all.length);
  const kit = Object.fromEntries(library.map((e) => [e.name, e.equipment]));
  assert.deepEqual(['Chin-up', 'Inverted Row', 'Hanging Knee Raise', 'Band Pull-apart', 'Machine Chest Press'].map((n) => kit[n]), ['Bodyweight', 'Bodyweight', 'Bodyweight', null, 'Machine']);
});
