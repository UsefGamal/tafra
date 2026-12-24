import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { emptyData } from './data.js';
import { DATA_KEYS, ImportError, isPhotoFile, keepSafety, loosenedGates, MAX_FILE_BYTES, parseDataFile, SHARE_FORMAT, SHARE_OMITS, summarize, toDataFile, toShareCopy } from './dataFile.js';
import { content } from './testContent.js';

// The shape the old site's Settings > "Download my data" produces.
const SERVER_EXPORT = {
  format: 'fitness-os-export',
  version: 1,
  exported_at: '2026-11-04T11:51:51Z',
  profile: { id: 1, height_cm: 173, goal_weight_low_kg: 75 },
  exercises: [{ id: 7, name: 'Leg Press', muscle_group: 'Legs', equipment: 'Machine' }],
  body_logs: [{ id: 2, log_date: '2026-10-30', weight_kg: 82 }, { id: 1, log_date: '2026-10-01', weight_kg: 84 }],
  hydration_logs: [],
  workouts: [{ id: 3, log_date: '2026-10-29', workout_type: 'gym', notes: 'Pull', sets: [{ id: 9, workout_id: 3, exercise_id: 7, set_number: 1, reps: 10, weight_kg: 60, rpe: 8 }], checklist_items: [] }],
  meal_logs: [{ id: 1, log_date: '2026-10-29', meal_slot: 'breakfast', completed: true, option_key: 'option_a', drink_key: null }],
  bonus_logs: [],
};

test('imports the old site export, keeping its ids and adding missing exercises', () => {
  const data = parseDataFile(JSON.stringify(SERVER_EXPORT), content);
  assert.equal(data.exercises[0].id, 7);
  assert.ok(data.exercises.length > 1);
  assert.equal(new Set(data.exercises.map((e) => e.id)).size, data.exercises.length);
  assert.deepEqual(data.body_logs.map((b) => b.log_date), ['2026-10-01', '2026-10-30']);
  assert.equal(data.workouts[0].sets[0].exercise_id, 7);
  assert.deepEqual(summarize(data), { weighIns: 2, workouts: 1, sets: 1, meals: 1 });
});

test('a backup made by the app imports back to the same data', () => {
  const data = parseDataFile(JSON.stringify(SERVER_EXPORT), content);
  assert.deepEqual(parseDataFile(toDataFile(data), content), data);
  const empty = emptyData(content);
  assert.deepEqual(parseDataFile(toDataFile(empty), content), empty);
});

test('later fields (moved sessions, notes, badges) survive a backup', () => {
  const data = { ...parseDataFile(JSON.stringify(SERVER_EXPORT), content), session_moves: [{ from: '2026-11-03', to: '2026-11-04', key: 'push' }], exercise_notes: { 'Leg Press': 'Seat 5' }, achievements: { first: '2026-11-04' }, evening_plan: { monday: 'tabata' }, progress_photos: [{ id: 1, date: '2026-11-04', pose: 'front', file: 'progress-photos/1.jpg' }] };
  assert.deepEqual(parseDataFile(toDataFile(data), content), data);
});

test('rejects files that are not a Fitness OS export', () => {
  assert.throws(() => parseDataFile('not json', content), ImportError);
  assert.throws(() => parseDataFile('{"format":"other"}', content), ImportError);
  assert.throws(() => parseDataFile(JSON.stringify({ ...SERVER_EXPORT, version: 99 }), content), ImportError);
  assert.throws(() => parseDataFile(JSON.stringify({ ...SERVER_EXPORT, schemaVersion: 4 }), content), /newer version/);
  assert.throws(() => parseDataFile(JSON.stringify({ ...SERVER_EXPORT, workouts: null }), content), ImportError);
});

// ── P14-10: a hostile backup can't hurt ──────────────────────────────

const hostile = (extra) => JSON.stringify({ ...JSON.parse(toDataFile(emptyData(content))), ...extra });

test('a file over 20 MB is refused before it is parsed', () => {
  const big = `{"format":"fitness-os-export","pad":"${'x'.repeat(MAX_FILE_BYTES)}"}`;
  assert.throws(() => parseDataFile(big, content), (e) => e instanceof ImportError && /too big/.test(e.message));
});

test('photo entries that point outside the photos folder are dropped', () => {
  const good = { id: 1, date: '2026-11-01', pose: 'front', file: 'progress-photos/2026-11-01-front-1730000000000.jpg' };
  const bad = [
    { id: 2, date: '2026-11-01', pose: 'side', file: 'fitness-os-data.json' },
    { id: 3, date: '2026-11-01', pose: 'back', file: 'progress-photos/../fitness-os-data.json' },
    { id: 4, date: '2026-11-01', pose: 'back', file: 'snapshots/1-import.json' },
    { id: 5, date: '2026-11-01', pose: 'back', file: '/data/data/com.usefgamal.fitnessos/files/x.jpg' },
    { id: 6, date: '2026-11-01', pose: 'back', file: null },
    'not an object',
  ];
  const d = parseDataFile(hostile({ progress_photos: [good, ...bad] }), content);
  assert.deepEqual(d.progress_photos, [good]);
  assert.equal(isPhotoFile(good.file), true);
  for (const b of bad) assert.equal(isPhotoFile(b?.file), false);
});

test('fitness test rows are checked on import and restore losslessly', () => {
  const good = { date: '2026-11-01', results: { pushups: { value: 12, move: 'Knee Push-up' }, plank: { value: 45, move: 'Plank' } } };
  const bad = [{ date: 'yesterday', results: { plank: { value: 1 } } }, { date: '2026-11-02', results: { plank: { value: -5 } } }, 'x', null];
  const d = parseDataFile(hostile({ fitness_tests: [good, ...bad] }), content);
  assert.deepEqual(d.fitness_tests, [good]);
  assert.deepEqual(parseDataFile(toDataFile(d), content).fitness_tests, [good]);
  assert.equal('fitness_tests' in parseDataFile(hostile({}), content), false, 'older backups stay as they were');
  assert.deepEqual(parseDataFile(hostile({ fitness_tests: 'nope' }), content).fitness_tests, []);
});

test('unknown keys go into the _unknown bag, prototype keys are dropped', () => {
  const text = hostile({ a_key_from_the_future: { kept: true }, blob: 'x'.repeat(100) }).replace('{', '{"__proto__":{"polluted":true},"constructor":1,');
  const d = parseDataFile(text, content);
  assert.equal(d.a_key_from_the_future, undefined);
  assert.equal(d.blob, undefined);
  assert.deepEqual(d._unknown, { a_key_from_the_future: { kept: true }, blob: 'x'.repeat(100) });
  assert.equal(Object.hasOwn(d, '__proto__'), false);
  assert.equal(Object.hasOwn(d, 'constructor'), false);
  assert.equal({}.polluted, undefined);
  // Still lossless: the bag goes out with the next export and comes back.
  assert.deepEqual(parseDataFile(toDataFile(d), content)._unknown, d._unknown);
});

test('every top-level key the app writes is a known key', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const dirs = ['lib', 'store', 'views', 'components'].map((d) => new URL(`../${d}/`, import.meta.url));
  const written = new Set();
  for (const dir of dirs) {
    for (const f of readdirSync(dir)) {
      if (!/\.jsx?$/.test(f) || f.includes('.test.')) continue;
      const src = readFileSync(new URL(f, dir), 'utf8');
      for (const m of src.matchAll(/\.\.\.(?:data|d|next|prev|cur|base|raw), ([a-z_]+):/g)) written.add(m[1]);
      for (const m of src.matchAll(/\bout\.([a-z_]+) = /g)) if (f === 'migrate.js') written.add(m[1]);
    }
  }
  for (const k of Object.keys(emptyData(content))) written.add(k);
  const missing = [...written].filter((k) => !DATA_KEYS.has(k) && !['gender', 'kicker', 'status', 'format'].includes(k));
  assert.deepEqual(missing, [], 'add these to DATA_KEYS in dataFile.js');
});

test('an import that loosens a safety limit is flagged, and the phone answers can be kept', () => {
  const here = emptyData(content);
  here.safety = { ...here.safety, gates: { ...here.safety.gates, no_deficit: true }, hide_kcal: true };
  const file = emptyData(content);
  assert.deepEqual(loosenedGates(here, file), ['no_deficit', 'hide_kcal']);
  assert.deepEqual(loosenedGates(file, here), [], 'tightening asks nothing');
  assert.deepEqual(loosenedGates(here, here), []);
  assert.deepEqual(keepSafety(here, file).safety, here.safety);
  const noJumps = { ...here, safety: { ...here.safety, low_impact: true } };
  assert.ok(loosenedGates(noJumps, file).includes('low_impact'), 'a file without No jumping asks first');
  const knee = { ...here, safety: { ...here.safety, injury_areas: ['knee', 'shoulder'] } };
  assert.ok(loosenedGates(knee, file).includes('injury_areas'), 'a file without the injury areas asks first');
  assert.ok(loosenedGates(knee, { ...file, safety: { ...file.safety, injury_areas: ['knee'] } }).includes('injury_areas'), 'one area dropped asks too');
  assert.ok(!loosenedGates(knee, knee).includes('injury_areas'));
  assert.deepEqual(keepSafety(knee, file).safety.injury_areas, ['knee', 'shoulder']);
  assert.equal(keepSafety(here, file).workouts, file.workouts);
});

test('P14-14: a shared copy leaves out health data and can\'t be restored', () => {
  const data = { ...parseDataFile(JSON.stringify(SERVER_EXPORT), content), health_daily: { '2026-11-04': { steps: 9000 } }, progress_photos: [{ id: 1, date: '2026-11-04', pose: 'front', file: 'progress-photos/1.jpg' }], _unknown: { x: 1 } };
  const copy = JSON.parse(toShareCopy(data, new Date('2026-11-07T08:00:00Z')));
  assert.equal(copy.format, SHARE_FORMAT);
  assert.equal(copy.restorable, false);
  assert.match(copy.note, /can't be restored/);
  assert.equal(copy.exported_at, '2026-11-07T08:00:00Z');
  for (const k of [...SHARE_OMITS, '_unknown', 'saved_at', 'version']) assert.equal(k in copy, false, k);
  assert.ok(Array.isArray(copy.workouts) && copy.workouts.length === 1);
  assert.ok(Array.isArray(copy.meal_logs));
  assert.equal(JSON.stringify(copy).includes('9000'), false);
  assert.throws(() => parseDataFile(JSON.stringify(copy), content), (e) => e instanceof ImportError && /can't be restored/.test(e.message));
  // The full backup is untouched and lossless.
  assert.deepEqual(parseDataFile(toDataFile(data), content), data);
  assert.equal(data.health_daily['2026-11-04'].steps, 9000);
});

test('pentest JS-01: a shared copy keeps only the plan, workouts and meals', () => {
  const data = {
    ...parseDataFile(JSON.stringify(SERVER_EXPORT), content),
    profile: { birth_date: '1990-01-01', height_cm: 180 },
    goals: [{ start_weight_kg: 103 }],
    diet: { ramadan: { start: '2027-02-18' } },
    setup: { minor: true },
    checkins: [{ date: '2026-11-01' }],
    fitness_tests: [{ date: '2026-11-01', results: { plank: { value: 61, move: 'Plank' } } }],
  };
  data.workouts = data.workouts.map((w) => ({ ...w, pain_note: 'left knee', hr_avg: 131, hr_max: 177, hr_partial: true, hr_next: 5, sets: [{ id: 1, exercise_id: 1, reps: 5, weight_kg: 60, done_at: 1, hr_avg: 133, hr_max: 178 }] }));
  const copy = JSON.parse(toShareCopy(data));
  // Heart rate (lib/heartRate.js) is health data: left out, sets too.
  assert.equal(/"hr_(avg|max|partial|next)"/.test(JSON.stringify(copy)), false);
  assert.equal(copy.workouts[0].sets[0].reps, 5);
  for (const k of ['profile', 'goals', 'diet', 'setup', 'checkins', 'settings', 'safety', 'body_logs', 'hydration_logs', 'health_daily', 'progress_photos', 'fitness_tests']) {
    assert.equal(k in copy, false, k);
    assert.ok(SHARE_OMITS.includes(k), k);
  }
  assert.ok(copy.workouts.length > 0);
  assert.equal(JSON.stringify(copy).includes('left knee'), false);
  assert.equal(JSON.stringify(copy).includes('1990'), false);
  // Every key the app knows is either kept on purpose or left out.
  assert.equal(SHARE_OMITS.length + [...DATA_KEYS].filter((k) => !SHARE_OMITS.includes(k)).length, DATA_KEYS.size);
});

test('pentest JS-02: bad rows are dropped and a bad version is refused', () => {
  const file = structuredClone(SERVER_EXPORT);
  file.exercises = [...file.exercises, { id: 900, name: 123 }, { name: 'No id' }, 'x', { id: 901, name: 'N'.repeat(500) }];
  file.workouts = [...file.workouts, 1, ['x'], { sets: [] }];
  const d = parseDataFile(JSON.stringify(file), content);
  assert.equal(d.exercises.some((e) => typeof e.name !== 'string'), false);
  assert.equal(d.exercises.some((e) => e.name === 'No id'), false);
  assert.equal(d.exercises.find((e) => e.id === 901).name.length, 120);
  assert.equal(d.workouts.length, SERVER_EXPORT.workouts.length);
  assert.throws(() => parseDataFile(JSON.stringify({ ...SERVER_EXPORT, schemaVersion: -1 }), content), ImportError);
});

test('red-team 4: impossible reps, kg and weigh-ins are dropped on import', () => {
  const file = structuredClone(SERVER_EXPORT);
  const w = file.workouts[0];
  const ok = w.sets[0];
  w.sets = [
    ok,
    { ...ok, id: 9001, reps: 1e9 },
    { ...ok, id: 9002, weight_kg: -5 },
    { ...ok, id: 9003, weight_kg: 'lots' },
    { ...ok, id: 9004, reps: '8', weight_kg: '80', rpe: 50 },
    { ...ok, id: 9005, reps: 12, weight_kg: 0 },
    { ...ok, id: 9006, reps: 3600, weight_kg: null },
    { ...ok, id: 9007, reps: null },
  ];
  file.body_logs = [
    { id: 1, log_date: '2026-11-01', weight_kg: 90, waist_cm: 2 },
    { id: 2, log_date: '2026-11-02', weight_kg: 5000 },
    { id: 3, log_date: '2026-11-03', weight_kg: null },
    { id: 4, log_date: '2026-11-04', weight_kg: null, sleep_hours: 7 },
  ];
  const d = parseDataFile(JSON.stringify(file), content);
  const sets = d.workouts.find((x) => x.id === w.id).sets;
  assert.deepEqual(sets.map((s) => s.id), [ok.id, 9004, 9005, 9006, 9007], 'bodyweight 0 kg, a timed set and empty reps are kept');
  const fixed = sets.find((s) => s.id === 9004);
  assert.equal(fixed.reps, 8);
  assert.equal(fixed.weight_kg, 80);
  assert.equal(fixed.rpe, null);
  assert.deepEqual(d.body_logs.map((b) => [b.id, b.weight_kg, b.waist_cm]), [[1, 90, null], [4, null, undefined]], 'a bad weight is emptied and a row left empty goes; sleep alone stays');
});

test('red-team 4: import refuses a broken version but reads "3" as 3', () => {
  for (const bad of [2.5, 0, -1, null, 'x']) {
    assert.throws(() => parseDataFile(JSON.stringify({ ...SERVER_EXPORT, schemaVersion: bad }), content), ImportError, String(bad));
  }
  const d = parseDataFile(JSON.stringify(SERVER_EXPORT), content);
  const asText = parseDataFile(JSON.stringify({ ...JSON.parse(toDataFile(d)), schemaVersion: '3' }), content);
  assert.equal(asText.schemaVersion, 3);
  assert.deepEqual(asText.goals, d.goals);
});

test('own exercise pictures: the record is checked on import and left out of a shared copy', () => {
  const media = { kind: 'photo', file: 'exercise-media/7-1.jpg', thumb: 'exercise-media/7-1-t.jpg', w: 1080, h: 810, bytes: 9 };
  const base = JSON.parse(readFileSync(new URL('./fixtures/v1-sample.json', import.meta.url), 'utf8'));
  const file = { ...base, exercises: [...base.exercises, { id: 901, name: 'My move', muscle_group: 'Back', custom: true, media }, { id: 902, name: 'Bad move', muscle_group: 'Back', custom: true, media: { ...media, file: 'fitness-os-data.json' } }] };
  const data = parseDataFile(JSON.stringify({ format: 'fitness-os-export', ...file }), content);
  assert.deepEqual(data.exercises.find((e) => e.id === 901).media, media);
  assert.ok(!('media' in data.exercises.find((e) => e.id === 902)));
  assert.deepEqual(parseDataFile(toDataFile(data), content).exercises.find((e) => e.id === 901).media, media);
  assert.ok(!toShareCopy(data).includes('exercise-media'));
});

test('a 19 MB backup restores, and an export has no indenting', () => {
  const data = { ...emptyData(content), body_logs: [{ log_date: '2026-11-01', weight_kg: 80, notes: 'x'.repeat(19 * 1024 * 1024) }] };
  const text = toDataFile(data);
  assert.ok(!text.includes('\n'));
  assert.equal(summarize(parseDataFile(text, content)).weighIns, 1);
});

test('the backup folder reads files as big as restore accepts', () => {
  const java = readFileSync(new URL('../../android/app/src/main/java/com/usefgamal/fitnessos/backup/BackupFolderPlugin.java', import.meta.url), 'utf8');
  assert.equal(Number(java.match(/MAX_READ = (\d+) \* 1024 \* 1024/)[1]) * 1024 * 1024, MAX_FILE_BYTES);
});
