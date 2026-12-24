import assert from 'node:assert/strict';
import test from 'node:test';

import { entryFor, filterCatalogue, groupOf, groupsOf, isStretch } from './catalogue.js';
import { moveName } from './followAlong.js';
import { content } from './testContent.js';
import { playLine } from './guidedSessions.js';

const E = (id, name, primary, equipment = 'barbell', secondary = []) => ({ id, name, primary, secondary, equipment, instructions: [], photos: [] });
const entries = [
  E('Barbell_Squat', 'Barbell Squat', ['quadriceps'], 'barbell', ['glutes']),
  E('Pushups', 'Pushups', ['chest'], 'body only', ['triceps']),
  E('Wide-Grip_Lat_Pulldown', 'Wide-Grip Lat Pulldown', ['lats'], 'cable'),
  E('Plank', 'Plank', ['abdominals'], 'body only'),
];
const byId = new Map(entries.map((e) => [e.id, e]));

test('dataset muscles fold into the six groups', () => {
  assert.equal(groupOf(entries[0]), 'Legs');
  assert.equal(groupOf(entries[2]), 'Back');
  assert.deepEqual([...groupsOf(entries[1])].sort(), ['Arms', 'Chest']);
});

test('search needs every word, and filters by group and equipment', () => {
  assert.deepEqual(filterCatalogue(entries, { q: 'lat pull' }).map((e) => e.id), ['Wide-Grip_Lat_Pulldown']);
  assert.deepEqual(filterCatalogue(entries, { q: 'quadriceps' }).map((e) => e.id), ['Barbell_Squat']);
  assert.deepEqual(filterCatalogue(entries, { equipment: 'body only' }).map((e) => e.id), ['Pushups', 'Plank']);
  assert.deepEqual(filterCatalogue(entries, { group: 'Core' }).map((e) => e.id), ['Plank']);
});

test('our exercises find their photos through the curated mapping, then by name', () => {
  assert.equal(entryFor('Lat Pulldown', content.training, byId).id, 'Wide-Grip_Lat_Pulldown');
  assert.equal(entryFor('Back Squat', content.training, byId).id, 'Barbell_Squat');
  assert.equal(entryFor('plank', content.training, byId).id, 'Plank');
  assert.equal(entryFor('back squat', content.training, byId).id, 'Barbell_Squat');
  assert.equal(entryFor('Tibia Wall', content.training, byId), null);
});

test('every plan exercise with a mapping points at a real name in our content', () => {
  const ours = new Set(content.training.exercise_library.map((x) => x[1]));
  JSON.stringify(content.training, (k, v) => { if (k === 'name' && typeof v === 'string') ours.add(v); return v; });
  for (const m of content.training.intervals.moves) ours.add(m); // interval moves
  // Plan lines name moves too ("Glute bridges x15", "Calf stretch, 30s/side"),
  // and home swaps carry a note in brackets.
  const lines = [];
  JSON.stringify(content.training, (k, v) => { if ((k === 'warmup' || k === 'cooldown') && Array.isArray(v)) lines.push(...v.filter((x) => typeof x === 'string')); return v; });
  Object.entries(content.training.home_alternates).forEach(([k, v]) => lines.push(k, ...v));
  // Recovery lines ("Easy walk, {n} min"), as Follow along names them.
  Object.values(content.training.recovery.lines).forEach((l) => lines.push(l.replace('{n}', '5')));
  for (const l of lines) { ours.add(l); ours.add(moveName(l)); }
  // Guided sessions' moves, as the follow-along names them, both versions.
  for (const g of Object.values(content.training.guided)) {
    for (const d of g.drills) for (const l of [...g.warmup, ...d.lines, ...g.cooldown]) for (const low of [false, true]) ours.add(moveName(playLine(l, low)));
  }
  const stray = Object.keys(content.training.exercise_photos).filter((n) => !ours.has(n));
  assert.deepEqual(stray, []);
});

test('filters by a finer muscle and an angle, and search finds them', () => {
  const more = [...entries, E('Incline_DB', 'Incline Dumbbell Press', ['chest'], 'dumbbell'), E('Side_Lateral_Raise', 'Side Lateral Raise', ['shoulders'], 'dumbbell'), E('Face_Pull', 'Face Pull', ['shoulders'], 'cable')];
  assert.deepEqual(filterCatalogue(more, { muscle: 'rear delts' }).map((e) => e.id), ['Face_Pull']);
  assert.deepEqual(filterCatalogue(more, { group: 'Chest', angle: 'upper_chest' }).map((e) => e.id), ['Incline_DB']);
  assert.deepEqual(filterCatalogue(more, { q: 'side delts' }).map((e) => e.id), ['Side_Lateral_Raise']);
  assert.deepEqual(filterCatalogue(more, { q: 'upper chest' }).map((e) => e.id), ['Incline_DB']);
});

test('stretches are their own kind', () => {
  const list = [
    { id: 'a', name: 'Quad Stretch', category: 'stretching', primary: ['quadriceps'], secondary: [] },
    { id: 'b', name: 'Squat', category: 'strength', primary: ['quadriceps'], secondary: [] },
    { id: 'c', name: 'Box Jump', category: 'plyometrics', primary: ['quadriceps'], secondary: [] },
  ];
  assert.ok(isStretch(list[0]));
  assert.ok(!isStretch(list[1]));
  assert.deepEqual(filterCatalogue(list, { kind: 'stretch' }).map((e) => e.id), ['a']);
  assert.deepEqual(filterCatalogue(list, { kind: 'train' }).map((e) => e.id), ['b', 'c']);
  assert.equal(filterCatalogue(list).length, 3);
});
