import assert from 'node:assert/strict';
import test from 'node:test';

import content from '../content.json' with { type: 'json' };
import { followSteps } from './followAlong.js';
import { GUIDED_KEYS, guidedPlan, isRest } from './guidedSessions.js';
import { exercisePicture, moveClipSrc, movePhotoSrc, pictureFor } from './movePicture.js';

const T = content.training;
// A stand-in catalogue: every id the photo table names, with two photos.
// Plus the catalogue entries some lines find by their own name.
const BY_NAME = ['Quad_Stretch', 'Hamstring_Stretch', 'Elbow_Circles', 'Wrist_Circles', 'Box_Squat', 'Crunches', 'Flutter_Kicks'];
const byId = new Map([...Object.values(T.exercise_photos), ...T.timed_photos.map(([, id]) => id), ...BY_NAME].map((id) => [id, { id, name: id.replace(/_/g, ' '), photos: [`img/${id}/0.webp`, `img/${id}/1.webp`], thumb: `img/${id}/thumb.webp` }]));

test('a photo comes first, with its start and end pose', () => {
  const p = pictureFor('Cat-Cow 8 reps', T, byId);
  assert.equal(p.kind, 'photo');
  assert.deepEqual(p.srcs, ['exercise-db/img/Cat_Stretch/0.webp', 'exercise-db/img/Cat_Stretch/1.webp']);
  assert.equal(p.thumb, 'exercise-db/img/Cat_Stretch/thumb.webp');
});

test('line spellings find the same photo', () => {
  assert.equal(pictureFor('Glute bridges x15', T, byId).next.entry.id, 'Butt_Lift_Bridge'); // behind its clip
  assert.equal(pictureFor('Arm circles x10 each direction', T, byId).entry.id, 'Arm_Circles');
  assert.equal(pictureFor('Decline Push-up (harder)', T, byId).entry.id, 'Decline_Push-Up');
});

test('a move with its own clip plays it, even before the catalogue loads', () => {
  const p = pictureFor('Jab', T, null);
  assert.equal(p.kind, 'clip');
  assert.equal(p.src, 'move-clips/straight.webm');
  assert.equal(p.still, 'move-clips/straight-s.webp');
  assert.equal(p.thumb, 'move-clips/straight-t.webp');
  assert.equal(p.next.kind, 'photo'); // shown when the clip can't play
  assert.equal(pictureFor('Seated forward fold', T, byId).src, moveClipSrc('seated-fold'));
});

test('a move with its own photo shows it, even before the catalogue loads', () => {
  const p = pictureFor('Half moon', T, null);
  assert.deepEqual(p, { kind: 'photo', srcs: [movePhotoSrc(4534609)], thumb: 'move-photos/4534609-t.webp' });
  assert.equal(pictureFor('Leg swings x10/leg', T, null), null);
});

test('a move photo wins over a catalogue photo, so a session keeps one look', () => {
  assert.equal(pictureFor('Half pigeon', T, byId).srcs[0], movePhotoSrc(4534653));
  assert.equal(pictureFor('Leg swings x10/leg', T, byId).entry.id, 'Front_Leg_Raises');
});

test('timed lines get a photo of the activity', () => {
  assert.equal(pictureFor('5 min easy walk or bike', T, byId).entry.id, 'Trail_Running_Walking');
  assert.equal(pictureFor('15 min cycling. Brisk walk or easy bike after the workout.', T, byId).entry.id, 'Bicycling_Stationary');
  assert.equal(pictureFor('5 min easy walk on the treadmill', T, byId).entry.id, 'Walking_Treadmill');
  assert.equal(pictureFor('3 min jog in place', T, byId).entry.id, 'Jogging_Treadmill');
  // Recovery lines lose their minutes in Follow along, so they match by name.
  assert.equal(pictureFor('Slow breathing', T, byId).src, moveClipSrc('easy-seat'));
  assert.equal(pictureFor('Foam roll quads and calves', T, byId).entry.id, 'Quadriceps-SMR');
  assert.equal(pictureFor('Easy walk', T, byId).entry.id, 'Trail_Running_Walking');
});

test('nothing for an empty line or an unknown move', () => {
  assert.equal(pictureFor('', T, byId), null);
  assert.equal(pictureFor('Juggling', T, byId), null);
});

// Every line Follow along can play, from every plan, routine and session.
function allLines() {
  const lines = new Set();
  const add = (xs) => (xs || []).forEach((x) => typeof x === 'string' && lines.add(x));
  const days = [...T.program, ...T.routines.flatMap((r) => r.program || []), ...T.home_program];
  for (const d of days) { add(d.warmup); add(d.cooldown); (d.warmup_items || []).forEach((w) => lines.add(w.name)); }
  for (const d of T.home_program) d.exercises.forEach((e) => lines.add(e.name));
  add(T.cardio_session.warmup); add(T.cardio_session.cooldown);
  T.warmup.drills.forEach((d) => lines.add(d.name));
  T.cooldown.stretches.forEach((s) => lines.add(s.name));
  T.progressions.forEach((p) => p.steps.forEach((s) => lines.add(s.name)));
  Object.entries(T.home_alternates).forEach(([k, v]) => { lines.add(k); add(v); });
  Object.values(T.recovery.lines).forEach((l) => lines.add(l.replace('{n}', '5')));
  for (const key of GUIDED_KEYS) {
    T.guided[key].drills.forEach((_, i) => {
      for (const low of [false, true]) guidedPlan(T.guided, key, i, { low }).lines.forEach((l) => lines.add(l));
    });
  }
  // Follow along shows each step by its name, with the amount taken off.
  for (const l of [...lines]) followSteps([l]).forEach((s) => lines.add(s.name));
  return [...lines];
}

test('every Follow along line and step, home move, ladder step and session move has a photo', () => {
  const missing = allLines().filter((l) => !isRest(l) && !/^rest\b/i.test(l) && !pictureFor(l, T, byId));
  assert.deepEqual(missing, []);
});

const kinds = (p) => (p ? [p.kind, ...kinds(p.next)] : []);
const entry = { id: 'Squat', name: 'Squat', photos: ['Squat/0.webp', 'Squat/1.webp'] };
const media = { kind: 'photo', file: 'exercise-media/1-1.jpg', thumb: 'exercise-media/1-1-t.jpg' };
const small = { move_clips: { 'Back Squat': 'squat' }, move_photos: { 'Back Squat': 7, 'Half moon': 8 } };

test('an exercise shows your own picture, then a clip, then the catalogue photos, then its own photo', () => {
  assert.deepEqual(kinds(exercisePicture({ name: 'Back Squat', entry, media, training: small })), ['own', 'clip', 'photo']);
  assert.deepEqual(kinds(exercisePicture({ name: 'Back Squat', entry, training: small })), ['clip', 'photo']);
  assert.deepEqual(exercisePicture({ name: 'Back Squat', entry, training: small }).next.srcs, ['exercise-db/Squat/0.webp', 'exercise-db/Squat/1.webp']);
  assert.deepEqual(kinds(exercisePicture({ name: 'Front Squat', entry, training: small })), ['photo']);
  assert.deepEqual(exercisePicture({ name: 'Half moon', training: small }).srcs, [movePhotoSrc(8)]);
  assert.equal(exercisePicture({ name: 'Juggling', training: small }), null);
  assert.deepEqual(kinds(exercisePicture({ name: 'Juggling', media, training: small })), ['own']);
});

test('a clip never stands in for a move with a similar name', () => {
  for (const name of ['Squat', 'Back Squat (pause)', 'Box Back Squat', 'Back Squats']) assert.equal(exercisePicture({ name, entry, training: small }).kind, 'photo', name);
});

test('gym clips show by plan name and on the catalogue page, and lists keep the catalogue photo', () => {
  for (const name of ['Bench Press', 'Barbell Bench Press - Medium Grip', 'Pull-up', 'Pullups', 'Romanian Deadlift', 'Leg Press']) assert.equal(exercisePicture({ name, training: T })?.kind, 'clip', name);
  // Another way of doing it is another picture.
  for (const name of ['NG Lat Pulldown', 'Pull-up Negative', 'Deadlift', 'Decline Push-up']) assert.notEqual(exercisePicture({ name, training: T })?.kind, 'clip', name);
  const ids = new Map([['Barbell_Bench_Press_-_Medium_Grip', { id: 'x', name: 'x', photos: ['b/0.webp', 'b/1.webp'] }]]);
  const row = pictureFor('Bench Press', T, ids);
  assert.equal(row.kind, 'clip');
  assert.match(row.thumb, /^exercise-db\//);
});
