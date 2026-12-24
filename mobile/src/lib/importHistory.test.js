// Adding another app's history, and taking it out again.
import assert from 'node:assert/strict';
import test from 'node:test';

import { newBadges } from './achievements.js';
import { guessGroup, readWorkoutCsv, toCsv } from './csv.js';
import * as D from './data.js';
import { parseDataFile, toDataFile } from './dataFile.js';
import { healthWorkouts } from './health.js';
import { applyImport, lastImport, MAX_DATA_CHARS, previewImport, removeImport, withImportNames } from './importHistory.js';
import * as M from './myRoutine.js';
import { content } from './testContent.js';

const RUN = { importId: 'strong-1766563200000', today: '2026-12-24' };
const base = () => ({
  body_logs: [], meal_logs: [], settings: {},
  exercises: [{ id: 1, name: 'Bench Press', muscle_group: 'Chest' }],
  workouts: [{ id: 1, log_date: '2026-11-01', workout_type: 'gym', notes: 'Push, "heavy"', sets: [{ id: 1, exercise_id: 1, set_number: 1, weight_kg: 60, reps: 8, rpe: null }] }],
});
const set = (exercise, weightKg = 50, reps = 5) => ({ exercise, weightKg, reps, rpe: null });
const day = (date, ...sets) => ({ date, label: 'Push', sets });
const add = (data, workouts, run = RUN) => applyImport(data, previewImport(data, { workouts }), run);

test('preview skips duplicates; import adds workouts and new exercises only', () => {
  const data = base();
  const parsed = { workouts: [
    { date: '2026-11-01', label: 'push, "heavy"', sets: [{ exercise: 'Bench Press', weightKg: 60, reps: 8, rpe: null }] },
    { date: '2026-11-03', label: 'Legs', sets: [{ exercise: 'Squat (Barbell)', weightKg: 100, reps: 5, rpe: null }, { exercise: 'Squat (Barbell)', weightKg: 100, reps: 5, rpe: null }] },
  ] };
  const p = previewImport(data, parsed);
  assert.equal(p.duplicates, 1);
  assert.deepEqual(p.newExercises, ['Squat (Barbell)']);
  const out = applyImport(data, p, RUN);
  assert.equal(out.workouts.length, 2);
  assert.deepEqual(out.workouts[0], data.workouts[0]);
  const added = out.workouts[1];
  assert.equal(added.imported, true);
  assert.deepEqual(added.sets.map((s) => [s.id, s.set_number]), [[2, 1], [3, 2]]);
  assert.equal(out.exercises.find((e) => e.name === 'Squat (Barbell)').muscle_group, 'Legs');
  assert.equal(guessGroup('Lat Pulldown'), 'Back');
});

test('T-35: our own export imported back adds nothing, notes or not', () => {
  const d = base();
  d.workouts.push({ id: 2, log_date: '2026-11-03', workout_type: 'strength', notes: null, sets: [{ id: 2, exercise_id: 1, set_number: 1, weight_kg: 62.5, reps: 6, rpe: 8 }] });
  d.workouts.push({ id: 3, log_date: '2026-11-04', workout_type: 'gym', notes: `  ${'Long notes '.repeat(15)}  `, sets: [{ id: 3, exercise_id: 1, set_number: 1, weight_kg: 60, reps: 8, rpe: null }] });
  const p = previewImport(d, readWorkoutCsv(toCsv(d)));
  assert.equal(p.workouts.length, 0);
  assert.equal(p.duplicates, 3);
});

test('each side: written on export and read back on import', () => {
  const data = { exercises: [{ id: 1, name: 'Walking lunge', muscle_group: 'Legs' }], workouts: [{ id: 1, log_date: '2026-12-01', workout_type: 'gym', notes: 'Legs', sets: [{ id: 1, exercise_id: 1, set_number: 1, reps: 10, weight_kg: 20, rpe: null, per_side: true }, { id: 2, exercise_id: 1, set_number: 2, reps: 10, weight_kg: 20, rpe: null }] }] };
  const empty = { ...base(), exercises: data.exercises, workouts: [] };
  const back = readWorkoutCsv(toCsv(data));
  assert.equal(back.workouts[0].sets[0].perSide, true);
  assert.equal('perSide' in back.workouts[0].sets[1], false);
  const out = applyImport(empty, previewImport(empty, back), RUN);
  assert.deepEqual(out.workouts[0].sets.map((s) => s.per_side), [true, undefined]);
});

test('the same sets on the same day are already here, whatever the workout is called', () => {
  const p = previewImport(base(), { workouts: [{ date: '2026-11-01', label: 'Chest day', sets: [set('bench press', 60, 8)] }] });
  assert.deepEqual([p.workouts.length, p.duplicates], [0, 1]);
});

test('names that differ only in case are one exercise; ids stay above deleted ones', () => {
  const d = { ...base(), settings: { ids: { workout: 40 } } };
  const out = add(d, [day('2026-11-03', set('Zzz Lift'), set('zzz lift'), set('BENCH PRESS'))]);
  assert.deepEqual(out.exercises.map((e) => e.name), ['Bench Press', 'Zzz Lift']);
  assert.deepEqual(out.workouts[1].sets.map((s) => [s.exercise_id, s.set_number]), [[2, 1], [2, 2], [1, 1]]);
  assert.equal(out.workouts[1].id, 41);
});

test('badges come in quietly, and nothing goes to Health Connect', () => {
  const many = Array.from({ length: 60 }, (_, i) => day(`2025-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 5) * 5 + 1).padStart(2, '0')}`, set('Bench Press', 40 + i, 5)));
  const out = add(D.emptyData(content), many);
  assert.ok(Object.keys(out.achievements).length > 0);
  assert.deepEqual(newBadges(out, RUN.today), []);
  const health = { ...out, settings: { ...out.settings, health: { enabled: true } } };
  assert.equal(JSON.stringify(healthWorkouts(health, RUN.today) || []).includes('Push'), false);
});

test('taking an import out leaves the data as it was', () => {
  const d = D.emptyData(content);
  const out = removeImport(add(d, [day('2025-11-03', set('Zzz Lift')), day('2025-11-05', set('Bench Press'))]), RUN.importId);
  assert.deepEqual(out.workouts, d.workouts);
  assert.deepEqual(out.exercises, d.exercises);
  assert.ok(D.nextWorkoutId(out) > 2, 'its ids are not used again');
  assert.equal(removeImport(d, null), d);
});

test('what the person did since stays: edited workouts, and exercises in use', () => {
  const lifts = ['Logged', 'Planned', 'Noted', 'Rested', 'Pictured', 'Unused'];
  let d = add(D.startWorkout(D.emptyData(content), { date: '2026-12-24', sessionKey: 'x', label: 'Mine' }).data, [
    day('2025-11-03', ...lifts.map((n) => set(n))), day('2025-11-05', set('Edited'))]);
  const id = (n) => d.exercises.find((e) => e.name === n).id;
  const mine = d.workouts.find((w) => w.notes === 'Mine');
  const edited = d.workouts.find((w) => w.log_date === '2025-11-05');
  d = D.updateSet(d, edited.id, edited.sets[0].id, { reps: 9 });
  d = { ...d, workouts: d.workouts.map((w) => (w.id === mine.id ? { ...w, sets: [{ id: 9999, exercise_id: id('Logged'), reps: 5, weight_kg: 50 }] } : w)) };
  const made = M.createSession(d, 'Own');
  d = M.addExercise(made.data, made.key, { name: 'Planned' });
  d = { ...d, exercise_notes: { Noted: 'slow' }, settings: { ...d.settings, rest_by_exercise: { rested: 90 } }, exercises: d.exercises.map((e) => (e.name === 'Pictured' ? { ...e, media: { kind: 'photo' } } : e)) };
  const out = removeImport(d, RUN.importId);
  assert.deepEqual(out.workouts.map((w) => w.log_date).sort(), ['2025-11-05', '2026-12-24']);
  assert.equal(out.workouts.find((w) => w.id === edited.id).imported, true, 'still known as brought in');
  const left = out.exercises.filter((e) => e.import_id).map((e) => e.name).sort();
  assert.deepEqual(left, ['Edited', 'Logged', 'Noted', 'Pictured', 'Planned', 'Rested']);
});

test('the last import is the newest one still here', () => {
  let d = add(base(), [day('2025-01-01', set('A'))], { ...RUN, importId: 'strong-100' });
  d = add(d, [day('2025-01-02', set('A')), day('2025-01-03', set('A'))], { ...RUN, importId: 'hevy-200' });
  assert.deepEqual(lastImport(d), { id: 'hevy-200', at: 200, workouts: 2, days: 0 });
  assert.equal(lastImport(removeImport(d, 'hevy-200')).id, 'strong-100');
  assert.equal(lastImport(base()), null);
});

test('a history too big to keep: the newest that fit, and its backup restores', () => {
  const d = D.emptyData(content);
  const start = Date.UTC(2010, 0, 1);
  const workouts = Array.from({ length: 3000 }, (_, i) => day(new Date(start + i * 86400000).toISOString().slice(0, 10), ...Array.from({ length: 20 }, (__, k) => set(`Lift ${k}`, 40 + k, 5 + (i % 6)))));
  const p = previewImport(d, { workouts });
  assert.ok(p.tooMany > 0 && p.workouts.length > 500);
  assert.equal(p.to, workouts.at(-1).date);
  const out = applyImport(d, p, RUN);
  const size = JSON.stringify(out).length;
  assert.ok(size <= MAX_DATA_CHARS && size > MAX_DATA_CHARS * 0.9, String(size));
  assert.deepEqual(parseDataFile(toDataFile(out), content).workouts, out.workouts);
});

test('two of one name on a day: both come in once; a cardio session of that name is not one of them', () => {
  const two = [day('2025-01-01', set('A', 60)), day('2025-01-01', set('A', 80))];
  const d = { ...base(), workouts: [...base().workouts, { id: 2, log_date: '2025-01-01', workout_type: 'cardio', notes: 'Push', sets: [] }] };
  const out = add(d, two);
  assert.equal(out.workouts.length, 4);
  assert.equal(previewImport(out, { workouts: two }).duplicates, 2);
  // Brought in as one workout by an older version.
  assert.equal(previewImport(add(d, [day('2025-01-01', set('A', 60), set('A', 80))]), { workouts: two }).duplicates, 2);
  // A set changed here since: still the same workout.
  const w = out.workouts.at(-1);
  assert.equal(previewImport(D.updateSet(out, w.id, w.sets[0].id, { reps: 9 }), { workouts: two }).duplicates, 2);
});

const FIT = { importId: 'fitnotes-1766563200000', today: '2026-12-24' };
const fit = (...workouts) => ({ daily: true, workouts });
const fitDay = (date, ...sets) => ({ date, label: 'FitNotes', sets });
const run = (date, label, minutes, km = null) => ({ date, label, type: 'cardio', minutes, cardio: km ? { distance_km: km } : null, sets: [] });

test('FitNotes twice adds nothing; a day that grew adds only its new sets', () => {
  const first = fit(fitDay('2024-03-05', set('Row'), set('Row')), run('2024-03-05', 'Treadmill', 20, 3));
  let d = applyImport(base(), previewImport(base(), first), FIT);
  assert.equal(previewImport(d, first).workouts.length, 0);
  assert.equal(previewImport(d, first).duplicates, 2);
  const grown = fit(fitDay('2024-03-05', set('Row'), set('Curl', 10), set('Row'), set('Row')), run('2024-03-05', 'Treadmill', 20, 3));
  const p = previewImport(d, grown);
  assert.deepEqual(p.workouts.map((w) => w.sets.map((s) => s.exercise)), [['Curl', 'Row']]);
  d = applyImport(d, p, { ...FIT, importId: 'fitnotes-1766563300000' });
  assert.equal(previewImport(d, grown).workouts.length, 0, 'the two parts are the whole day');
  // A set changed here since: the day is left as the person has it.
  const w = d.workouts.find((x) => x.notes === 'FitNotes');
  const edited = { ...d, workouts: d.workouts.map((x) => (x === w ? { ...x, sets: x.sets.map((s, i) => (i ? s : { ...s, reps: 99 })) } : x)) };
  assert.equal(previewImport(edited, grown).workouts.length, 0);
});

test('a day exported from Hevy too is skipped', () => {
  const d = add(base(), [{ date: '2024-03-05', label: 'Pull', sets: [set('Row'), set('Row')] }]);
  assert.equal(previewImport(d, fit(fitDay('2024-03-05', set('row'), set('Row')))).workouts.length, 0);
});

test('cardio is here by its name, or within two minutes; each only once', () => {
  const d = D.logSession(base(), { date: '2024-03-05', type: 'cardio', label: 'Run', durationMin: 31 });
  const left = (...w) => previewImport(d, fit(...w)).workouts.map((x) => x.label);
  assert.deepEqual(left(run('2024-03-05', 'Walk', 30), run('2024-03-05', 'Run', 31)), ['Walk']);
  assert.deepEqual(left(run('2024-03-05', 'Treadmill', 33)), []);
  assert.deepEqual(left(run('2024-03-05', 'Treadmill', 34)), ['Treadmill']);
  assert.deepEqual(left(run('2024-03-06', 'Run', 31)), ['Run']);
  assert.deepEqual(left(run('2024-03-05', 'Hike', null, 5)), ['Hike']);
  assert.deepEqual(left(run('2024-03-05', 'Run', 60)), ['Run'], 'a second, longer run');
});

test('holds and cardio are saved as the app logs them, and restore', () => {
  const parsed = fit(fitDay('2024-03-05', { ...set('Plank', 0, 90), timed: true }), run('2024-03-05', 'Treadmill', 20, 3.22));
  const before = base();
  const d = applyImport(before, { ...previewImport(before, parsed), details: { plank: { group: 'Core', equipment: 'Bodyweight' } } }, FIT);
  const [gym, cardio] = d.workouts.slice(1);
  assert.deepEqual([gym.sets[0].track, gym.sets[0].duration_s, gym.sets[0].reps], ['time', 90, 90]);
  assert.deepEqual([cardio.workout_type, cardio.notes, cardio.duration_min, cardio.cardio, cardio.sets], ['cardio', 'Treadmill', 20, { distance_km: 3.22 }, []]);
  assert.equal(d.exercises.at(-1).muscle_group, 'Core');
  const back = parseDataFile(toDataFile({ ...D.emptyData(content), ...d }), content);
  assert.deepEqual(back.workouts.at(-1).cardio, { distance_km: 3.22 });
  assert.equal(healthWorkouts(d).filter((w) => w.id !== 1).length, 0);
  const out = removeImport(d, FIT.importId);
  assert.deepEqual([out.workouts, out.exercises], [before.workouts, before.exercises]);
});

test('picked names are remembered, and keep no exercise alive', () => {
  const p = previewImport(base(), fit(fitDay('2024-03-05', set('Odd'))));
  const d = applyImport(base(), p, { ...FIT, picked: { odd: 'Odd' } });
  assert.deepEqual(d.settings.import_names, { odd: 'Odd' });
  assert.equal(removeImport(d, FIT.importId).exercises.length, 1);
});

test('cardio from the same app that grew, or came later, is added', () => {
  const fn = (...w) => ({ key: 'fitnotes', ...fit(...w) });
  const d = applyImport(base(), previewImport(base(), fn(run('2024-03-05', 'Treadmill', 20, 3))), FIT);
  const next = previewImport(d, fn(run('2024-03-05', 'Treadmill', 50, 8), run('2024-03-05', 'Rowing', 20)));
  assert.deepEqual(next.workouts.map((w) => [w.label, w.minutes, w.cardio]), [['Treadmill', 30, { distance_km: 5 }], ['Rowing', 20, null]]);
  const all = applyImport(d, next, { ...FIT, importId: 'fitnotes-1766563300000' });
  assert.equal(previewImport(all, fn(run('2024-03-05', 'Treadmill', 50, 8), run('2024-03-05', 'Rowing', 20))).workouts.length, 0);
  const edited = { ...d, workouts: d.workouts.map(({ import_id: _i, ...w }) => (w.workout_type === 'cardio' ? { ...w, duration_min: 10 } : w)) };
  assert.equal(previewImport(edited, fn(run('2024-03-05', 'Treadmill', 50))).workouts.length, 0, 'changed here since');
});

test('a set deleted here does not come back', () => {
  const file = fit(fitDay('2024-03-05', set('Row'), set('Curl', 10), set('Dip', 0)));
  const d = applyImport(base(), previewImport(base(), file), FIT);
  const w = d.workouts.at(-1);
  assert.equal(previewImport(D.deleteSet(d, w.id, w.sets[1].id), file).workouts.length, 0);
});

test('one day from two apps under two names is one day; a day logged here is not guessed at', () => {
  const file = fit(fitDay('2024-03-05', set('Bench Press', 60, 8), set('Bench Press', 60, 7), set('Row', 40, 9)));
  const old = [day('2024-03-05', set('Bench Press (Barbell)', 60, 8), set('Bench Press (Barbell)', 60, 7), set('Rows', 40, 9))];
  const d = add(base(), old);
  assert.equal(previewImport(d, file).workouts.length, 0);
  const own = { ...d, workouts: d.workouts.map((w) => ({ ...w, imported: undefined, import_id: undefined })) };
  assert.equal(previewImport(own, file).workouts.length, 1);
});

test('undo puts the remembered names back', () => {
  const d = applyImport(base(), previewImport(base(), fit(fitDay('2024-03-05', set('Odd')))), { ...FIT, picked: { odd: 'Odd' } });
  assert.deepEqual(withImportNames(d, undefined).settings, {});
  assert.deepEqual(withImportNames(d, { a: 'B' }).settings.import_names, { a: 'B' });
});

const APPLE = { importId: 'apple-1766563200000', today: '2026-12-24' };
const apple = (workouts, body = []) => ({ key: 'apple', workouts, body });

test('weight and waist fill only empty days, and go again without what was typed', () => {
  const start = D.logBody(D.logBody(base(), { log_date: '2024-03-05', weight_kg: 80 }), { log_date: '2024-03-06', waist_cm: 90 });
  const parsed = apple([], [{ date: '2024-03-04', weight_kg: 81 }, { date: '2024-03-05', weight_kg: 79, waist_cm: 91 }, { date: '2024-03-06', weight_kg: 79.5 }, { date: '2024-03-07', waist_cm: 88 }]);
  const p = previewImport(start, parsed);
  assert.deepEqual(p.body, [{ date: '2024-03-04', weight_kg: 81 }, { date: '2024-03-05', waist_cm: 91 }, { date: '2024-03-06', weight_kg: 79.5 }]);
  assert.deepEqual([p.from, p.to], ['2024-03-04', '2024-03-06']);
  const d = applyImport(start, p, APPLE);
  assert.deepEqual(d.body_logs.map((b) => [b.log_date, b.weight_kg, b.waist_cm]), [['2024-03-04', 81, undefined], ['2024-03-05', 80, 91], ['2024-03-06', 79.5, 90]]);
  assert.equal(previewImport(d, parsed).body.length, 0, 'twice adds nothing');
  assert.deepEqual([lastImport(d).workouts, lastImport(d).days], [0, 3]);
  const back = parseDataFile(toDataFile({ ...D.emptyData(content), ...d }), content);
  const filled = (rows) => rows.map((b) => Object.fromEntries(Object.entries(b).filter(([, v]) => v != null)));
  assert.deepEqual(filled(removeImport(back, APPLE.importId).body_logs), filled(start.body_logs));
  const same = D.logBody(d, { log_date: '2024-03-04', weight_kg: 81, waist_cm: 95 });
  assert.deepEqual(removeImport(same, APPLE.importId).body_logs[0].weight_kg, 81, 'saved here too: theirs');
  const odd = { ...d, body_logs: d.body_logs.map((b) => ({ ...b, import_fields: { [APPLE.importId]: null } })) };
  assert.equal(removeImport(odd, APPLE.importId).body_logs.length, 3);
  const edited = D.logBody(D.logBody(d, { log_date: '2024-03-04', weight_kg: 82 }), { log_date: '2024-03-06', notes: 'mine' });
  assert.deepEqual(removeImport(edited, APPLE.importId).body_logs.map((b) => [b.log_date, b.weight_kg, b.waist_cm]), [['2024-03-04', 82, null], ['2024-03-05', 80, null], ['2024-03-06', null, 90]]);
});

test('two imports on one day of the body log come out one at a time', () => {
  const a = applyImport(base(), previewImport(base(), apple([], [{ date: '2024-03-05', weight_kg: 80 }])), APPLE);
  const b = applyImport(a, previewImport(a, apple([], [{ date: '2024-03-05', weight_kg: 80, waist_cm: 90 }])), { ...APPLE, importId: 'apple-1766563300000' });
  assert.equal(lastImport(b).id, 'apple-1766563300000');
  assert.deepEqual(removeImport(b, 'apple-1766563300000').body_logs[0].weight_kg, 80);
  assert.equal(removeImport(removeImport(b, 'apple-1766563300000'), APPLE.importId).body_logs.length, 0);
});

test('two walks a day stay two, and none comes twice; yoga and sport too', () => {
  const s = (label, minutes, type = 'cardio', date = '2024-03-05') => ({ ...run(date, label, minutes), type });
  const file = apple([s('Walk', 30), s('Walk', 20), s('Yoga', 45, 'yoga'), s('Football', 90, 'sport')]);
  const d = applyImport(base(), previewImport(base(), file), APPLE);
  assert.deepEqual(d.workouts.slice(1).map((w) => [w.workout_type, w.duration_min]), [['cardio', 30], ['cardio', 20], ['yoga', 45], ['sport', 90]]);
  assert.equal(previewImport(d, file).workouts.length, 0);
  assert.deepEqual(previewImport(d, apple([...file.workouts, s('Run', 21)])).workouts.map((w) => w.label), ['Run']);
  const edited = { ...d, workouts: d.workouts.map(({ import_id: _i, ...w }) => (w.notes === 'Yoga' ? { ...w, duration_min: 60 } : { ...w, import_id: _i })) };
  assert.equal(previewImport(edited, file).workouts.length, 0, 'one changed here stays as it is');
  const own = D.logSession(base(), { date: '2024-03-05', type: 'cardio', label: 'Treadmill', durationMin: 31 });
  assert.deepEqual(previewImport(own, file).workouts.map((w) => w.minutes), [20, 45, 90]);
  const ride = D.logSession(base(), { date: '2024-03-05', type: 'sport', label: 'Cycling', durationMin: 45 });
  assert.equal(previewImport(ride, apple([s('Cycling', 45)])).workouts.length, 0, 'logged here as a sport');
});

test('days of weight count towards the size limit, newest first', () => {
  const body = Array.from({ length: 300 }, (_, i) => ({ date: new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), weight_kg: 80.5, waist_cm: 90.5 }));
  const maxChars = JSON.stringify(base()).length + 5000 + 15000;
  const p = previewImport(base(), apple([], body), { maxChars });
  assert.deepEqual([p.body.length, p.tooMany, p.body.at(-1).date], [100, 200, body.at(-1).date]);
  assert.ok(JSON.stringify(applyImport(base(), p, APPLE)).length <= maxChars);
});
