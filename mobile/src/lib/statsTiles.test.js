import { test } from 'node:test';
import assert from 'node:assert/strict';

import { customTiles, moveTile, resetTiles, STATS_TILES, tileHidden, tileOrder, toggleTile, wideTile } from './statsTiles.js';

const base = { settings: {} };

test('no choice yet: every tile in the usual order', () => {
  assert.deepEqual(tileOrder(base), STATS_TILES);
  assert.equal(customTiles(base), false);
  assert.deepEqual(tileOrder({}), STATS_TILES);
});

test('move, hide and reset', () => {
  let d = moveTile(base, 'weight', -1);
  assert.deepEqual(tileOrder(d), ['streak', 'weight', 'week', 'sleep', 'best']);
  assert.equal(moveTile(d, 'streak', -1), d);
  d = toggleTile(d, 'sleep');
  assert.equal(tileHidden(d, 'sleep'), true);
  assert.equal(customTiles(d), true);
  assert.equal(toggleTile(d, 'week'), d);
  assert.equal(tileHidden(toggleTile(d, 'sleep'), 'sleep'), false);
  assert.deepEqual(resetTiles(d), { settings: {} });
});

test('junk in storage is ignored', () => {
  const d = { settings: { stats_tiles: { order: ['x', 'best', 'best'], hidden: 'sleep' } } };
  assert.deepEqual(tileOrder(d), ['best', 'streak', 'week', 'weight', 'sleep']);
  assert.equal(tileHidden(d, 'sleep'), false);
});

test('an odd number tile is wide, the week card is not counted', () => {
  assert.equal(wideTile(STATS_TILES), null);
  assert.equal(wideTile(['streak', 'week', 'weight', 'best']), 'best');
  assert.equal(wideTile(['streak']), null);
});
