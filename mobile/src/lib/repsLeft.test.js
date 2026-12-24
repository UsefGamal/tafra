import assert from 'node:assert/strict';
import test from 'node:test';

import en from '../i18n/en.js';
import { repsLeft } from './repsLeft.js';

test('reps left in plain words, one rep and none said properly', () => {
  assert.equal(repsLeft('2-3'), '2-3 reps left');
  assert.equal(repsLeft(2), '2 reps left');
  assert.equal(repsLeft('1'), '1 rep left');
  assert.equal(repsLeft(0), 'no reps left');
  for (const x of [null, undefined, '']) assert.equal(repsLeft(x), '');
});

// One word per thing (24 Dec 2026): the terms and old names stay out of the
// app's text, and a path names pages that exist.
test('no RIR, RPE, "in the tank" or Quests in the text, outside Help', () => {
  const bad = Object.entries(en).filter(([k, v]) => k !== 'help.rir.a' && k !== 'terms.repsLeft' && typeof v === 'string' && /\b(RIR|RPE|Quests?)\b|in the tank|\bmph\b/.test(v));
  assert.deepEqual(bad, []);
});

test('settings paths use ">" and today\'s page names', () => {
  const pages = [en['settings.training'], en['settings.times'], en['settings.data'], en['settings.prefs'], en['settings.about'], en['settings.profile']];
  for (const [k, v] of Object.entries(en)) {
    if (typeof v !== 'string' || /^(remind\.guide|install\.step|live\.)/.test(k)) continue;
    assert.doesNotMatch(v, /Settings (→|, )|Settings, [A-Z]/, k);
    for (const [, page] of v.matchAll(/Settings > ([^>.,]+)/g)) assert.ok(pages.some((p) => page.trim().startsWith(p)), `${k}: "${page}"`);
  }
});
