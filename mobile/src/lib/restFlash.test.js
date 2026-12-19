import assert from 'node:assert/strict';
import test from 'node:test';

import { flashesPerSecond, flashPlan } from './restFlash.js';

test('off unless turned on', () => {
  assert.equal(flashPlan({ on: false }), null);
  assert.equal(flashPlan({ on: undefined }), null);
});

test('blinks at most 3 times a second', () => {
  const plan = flashPlan({ on: true });
  assert.equal(plan.mode, 'blink');
  assert.ok(flashesPerSecond(plan) <= 3);
  assert.equal(plan.totalMs, plan.count * plan.periodMs);
});

test('reduced motion: one steady wash, no blinking', () => {
  const plan = flashPlan({ on: true, reducedMotion: true });
  assert.equal(plan.mode, 'steady');
  assert.equal(plan.count, 1);
  assert.equal(flashesPerSecond(plan), 0);
});
