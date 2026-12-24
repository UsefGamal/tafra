// Reading a FitNotes workouts CSV.
import assert from 'node:assert/strict';
import test from 'node:test';

import { isFitnotesCsv, readFitnotes } from './fitnotes.js';

const HEAD = 'Date,Exercise,Category,Weight (kgs),Reps,Distance,Distance Unit,Time';
const read = (rows, head = HEAD, opts = { today: '2026-12-24' }) => readFitnotes([head, ...rows].join('\n'), opts);
const code = (fn) => { try { fn(); return null; } catch (err) { return err.code; } };

test('the header says it is FitNotes', () => {
  assert.equal(isFitnotesCsv(`\uFEFF${HEAD}\r\n`), true);
  assert.equal(isFitnotesCsv(`${HEAD},Comment`), true);
  assert.equal(isFitnotesCsv('Date,Workout Name,Exercise Name,Set Order,Weight,Reps'), false);
  assert.equal(isFitnotesCsv('date,workout,exercise,muscle_group,set,weight_kg,reps,rpe'), false);
  assert.equal(isFitnotesCsv(''), false);
});

test('one workout a day, sets in order, the group from the category', () => {
  const p = read(['2014-08-03,Flat Barbell Bench Press,Chest,45.0,12,,,', '2014-08-03,Hammer Curl,Biceps,12.5,10,,,', '2014-08-01,Pull Up,Back,0.0,8,,,']);
  assert.deepEqual([p.key, p.source, p.daily, p.asksUnit, p.skipped], ['fitnotes', 'FitNotes', true, false, 0]);
  assert.deepEqual(p.workouts.map((w) => [w.date, w.label, w.sets.length]), [['2014-08-01', 'FitNotes', 1], ['2014-08-03', 'FitNotes', 2]]);
  assert.deepEqual(p.workouts[1].sets[0], { exercise: 'Flat Barbell Bench Press', weightKg: 45, reps: 12, rpe: null });
  assert.deepEqual(p.groups, { 'flat barbell bench press': 'Chest', 'hammer curl': 'Arms', 'pull up': 'Back' });
});

test('pounds from the header, or row by row; asked when nothing says', () => {
  assert.equal(read(['2024-03-05,Row,Back,100,5,,,'], HEAD.replace('kgs', 'lbs')).workouts[0].sets[0].weightKg, 45.36);
  const mixed = read(['2024-03-05,Row,Back,100,lbs,5', '2024-03-05,Row,Back,50,kgs,5', '2024-03-05,Row,Back,50,stone,5'], 'Date,Exercise,Category,Weight,Weight Unit,Reps');
  assert.deepEqual(mixed.workouts[0].sets.map((s) => s.weightKg), [45.36, 50]);
  assert.equal(mixed.skipped, 1);
  const bare = 'Date,Exercise,Category,Weight,Reps';
  assert.equal(read(['2024-03-05,Row,Back,100,5'], bare).asksUnit, true);
  assert.equal(read(['2024-03-05,Row,Back,100,5'], bare, { unit: 'lb' }).workouts[0].sets[0].weightKg, 45.36);
  assert.equal(code(() => read(['2024-03-05,Row,Back,100,5'], 'Date,Exercise,Category,Weight (st),Reps')), 'unit');
});

test('time without reps is a hold, with its weight', () => {
  const [a, b] = read(['2024-03-05,Plank,Abs,0,,,,0:01:30', '2024-03-05,Farmer Hold,Forearms,30,0,,,0:45']).workouts[0].sets;
  assert.deepEqual([a.reps, a.timed, a.weightKg], [90, true, 0]);
  assert.deepEqual([b.reps, b.timed, b.weightKg], [45, true, 30]);
});

test('1 rep with a time and no weight is a hold', () => {
  const [a, b] = read(['2024-03-05,Plank,Abs,0,1,,,0:01:00', '2024-03-05,Squat,Legs,100,1,,,0:00:20']).workouts[0].sets;
  assert.deepEqual([a.reps, a.timed, b.reps, b.timed], [60, true, 1, undefined]);
});

test('cardio: laps of a day are one session, distance in km', () => {
  const p = read([
    '2024-03-05,Treadmill,Cardio,,,1.0,mi,0:10:00', '2024-03-05,Treadmill,Cardio,,,1.0,mi,0:10:00',
    '2024-03-05,Rowing Machine,Cardio,,,2000,m,0:08:20', '2024-03-05,Hike,Legs,,,5,km,', '2024-03-05,Squat,Legs,60,5,,,',
    '2024-03-06,Burpees,Cardio,,20,,,',
  ]);
  assert.deepEqual(p.workouts.map((w) => [w.date, w.label, w.type || 'gym', w.minutes, w.cardio?.distance_km, w.sets.length]), [
    ['2024-03-05', 'FitNotes', 'gym', undefined, undefined, 1],
    ['2024-03-05', 'Treadmill', 'cardio', 20, 3.22, 0],
    ['2024-03-05', 'Rowing Machine', 'cardio', 8, 2, 0],
    ['2024-03-05', 'Hike', 'cardio', null, 5, 0],
    ['2024-03-06', 'FitNotes', 'gym', undefined, undefined, 1],
  ]);
});

test('rows that say nothing usable are left out, and counted', () => {
  const p = read([
    '2027-01-01,Row,Back,50,5,,,', '2024-02-31,Row,Back,50,5,,,', '2024-03-05,,Back,50,5,,,', '2024-03-05,Row,Back,50,0,,,',
    '2024-03-05,Row,Back,5x,5,,,', '2024-03-05,Run,Cardio,,,,,', '2024-03-05,Run,Cardio,,,,,99:00:00', '2024-03-05,Farmer Walk,Legs,40,,20,m,',
    '2024-03-05,Row,Back,50,,,,0:99', '2024-03-05,Run,Cardio,,,3,parsecs,',
  ]);
  assert.equal(p.workouts.length, 0);
  assert.equal(p.skipped, 10);
});

test('an empty, long or huge file is refused', () => {
  assert.equal(code(() => read([])), 'empty');
  assert.equal(code(() => read(Array(50001).fill('2024-03-05,Row,Back,50,5,,,'))), 'rows');
  assert.equal(code(() => read(['x'.repeat(10 * 1024 * 1024)])), 'big');
});
