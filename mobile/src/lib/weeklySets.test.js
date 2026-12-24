import assert from 'node:assert/strict';
import test from 'node:test';

import { band, GUIDE } from './weeklySets.js';

test('the 10-20 guide', () => {
  assert.equal(band(0), 'none');
  assert.equal(band(GUIDE.low - 0.5), 'low');
  assert.equal(band(GUIDE.low), 'good');
  assert.equal(band(GUIDE.high), 'good');
  assert.equal(band(GUIDE.high + 1), 'high');
});
