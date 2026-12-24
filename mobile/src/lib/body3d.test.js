import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { dragAngle, isTap, nearestPart, PART_GROUP, parseModel, partColours, START_ANGLE, tooSlow, turnBy, viewAt, VIEWS } from './body3d.js';
import { GROUP16, GROUPS16 } from './muscleGroups.js';

const file = readFileSync(new URL('../../public/body3d/body-v1.bin', import.meta.url));
const buf = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);

test('the model file reads, and every muscle in it has a group', () => {
  const m = parseModel(buf);
  assert.ok(m);
  assert.equal(m.indices.length % 3, 0);
  const n = m.vertices.length / 12;
  assert.ok(m.indices.every((i) => i < n));
  const groups = new Set();
  for (let i = 0; i < n; i += 1) {
    const part = m.vertices[i * 12 + 6];
    assert.ok(part < PART_GROUP.length, `muscle ${part}`);
    if (part) groups.add(PART_GROUP[part]);
  }
  // All 16 can be seen and tapped.
  assert.deepEqual([...groups].sort(), GROUPS16.map((g) => g.key).sort());
});

test('the muscle numbers are the ones the model was built with', () => {
  assert.equal(PART_GROUP.length, 51);
  assert.equal(PART_GROUP[0], null);
  for (const key of PART_GROUP.slice(1)) assert.ok(GROUP16[key], String(key));
  assert.deepEqual([1, 3, 7, 11, 13, 16, 19, 22, 25, 29, 34, 38, 40, 41, 46, 50].map((i) => PART_GROUP[i]), GROUPS16.map((g) => g.key));
});

test('a broken or newer file is refused', () => {
  assert.equal(parseModel(new ArrayBuffer(4)), null);
  assert.equal(parseModel(buf.slice(0, buf.byteLength - 2)), null);
  const newer = buf.slice(0);
  new Uint32Array(newer, 4, 1)[0] = 2;
  assert.equal(parseModel(newer), null);
  const other = buf.slice(0);
  new Uint8Array(other)[0] = 0;
  assert.equal(parseModel(other), null);
});

test('angles: the short way round, the named views, and half a turn a drag', () => {
  assert.ok(Math.abs(turnBy(3, -3) - (2 * Math.PI - 6)) < 1e-9);
  assert.equal(viewAt(VIEWS.side), 'side');
  assert.equal(viewAt(-Math.PI), 'back');
  assert.equal(viewAt(2 * Math.PI), 'front');
  assert.equal(viewAt(START_ANGLE), null);
  assert.equal(dragAngle(1, 0, 300), 1);
  assert.equal(dragAngle(0, -300, 300), Math.PI);
});

test('a tap is short and still', () => {
  assert.ok(isTap(3, 120));
  assert.ok(!isTap(12, 120));
  assert.ok(!isTap(3, 700));
});

test('the nearest muscle in reach is picked', () => {
  const side = 5;
  const px = new Uint8Array(side * side * 4);
  assert.equal(nearestPart(px, side), 0);
  px[0] = 9; // the corner is out of the round reach
  assert.equal(nearestPart(px, side), 0);
  px[(2 * side + 4) * 4] = 7;
  px[(2 * side + 3) * 4] = 12;
  assert.equal(nearestPart(px, side), 12);
});

test('gives up only after ten slow turning frames', () => {
  assert.ok(!tooSlow(Array(9).fill(90)));
  assert.ok(tooSlow(Array(10).fill(90)));
  assert.ok(!tooSlow(Array(10).fill(17)));
  assert.ok(!tooSlow([200, 90, 80, 17, 17, 17, 17, 17, 17, 17]));
});

test('colours: own, plain without one, and the others fade when one is picked', () => {
  const chest = 4; const abs = 25 * 4;
  const plain = [0, 0, 0];
  const c = { chest: [1, 0.5, 0], abs: [1, 1, 1] };
  const all = partColours(c, plain);
  assert.deepEqual([...all.slice(chest, chest + 4)], [1, 0.5, 0, 0]);
  assert.deepEqual([...all.slice(0, 4)], [0, 0, 0, 0]);
  const one = partColours(c, plain, 'chest');
  assert.deepEqual([...one.slice(chest, chest + 4)], [1, 0.5, 0, 1]);
  assert.ok(Math.abs(one[abs] - 0.85) < 1e-6);
  assert.equal(one[abs + 3], 0);
});
