import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { howToLines } from './howTo.js';
import { loadLocale, setLocale } from './i18n.js';

const SHARED = 'Repeat for the recommended amount of repetitions.';

before(async () => { await loadLocale('ar'); });
after(() => setLocale('en'));

test('numbers are stripped, and English needs no note', () => {
  setLocale('en');
  assert.deepEqual(howToLines(['1. Sit down.', 'Push.']), { lines: ['Sit down.', 'Push.'], english: false });
  assert.deepEqual(howToLines(null), { lines: [], english: false });
});

test('in Arabic a move is all Arabic or all English', () => {
  setLocale('ar');
  assert.equal(howToLines([SHARED]).english, false);
  assert.equal(howToLines([SHARED, 'A step nobody translated.']).english, true);
});
