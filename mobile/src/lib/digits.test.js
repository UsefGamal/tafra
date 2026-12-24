import assert from 'node:assert/strict';
import test from 'node:test';

import { parseStack } from './gyms.js';
import { cleanNumber, westernDigits } from './digits.js';
import { readNumber } from './liveStats.js';
import { cleanBarcode } from './myFoods.js';

test('Arabic and Persian digits become 0-9, the rest stays', () => {
  assert.equal(westernDigits('٠١٢٣٤٥٦٧٨٩'), '0123456789');
  assert.equal(westernDigits('۰۱۲۳۴۵۶۷۸۹'), '0123456789');
  assert.equal(westernDigits('٦٢٫٥ كجم'), '62.5 كجم');
  assert.equal(westernDigits('١٬٥٠٠'), '1500');
  assert.equal(westernDigits(null), '');
});

test('a number field hands on a plain number, or nothing yet', () => {
  for (const [typed, out] of [['٦٢٫٥', '62.5'], ['٦٢،٥', '62.5'], ['62,5', '62.5'], ['62.', '62'], ['.5', '0.5'], ['.', ''], ['-', ''], ['', ''], ['abc', ''], ['1.2.3', '1.2'], [' 80 kg', '80'], ['0', '0']]) {
    assert.equal(cleanNumber(typed), out, typed);
  }
  assert.equal(cleanNumber('1,500', { whole: true }), '1500');
  assert.equal(cleanNumber('١٬٥٠٠', { whole: true }), '1500');
});

test('the other places numbers are typed take them too', () => {
  assert.equal(readNumber('٢٢٫٥'), 22.5);
  assert.equal(readNumber('٢٢،٥'), 22.5);
  assert.equal(cleanBarcode('٥٤٤٩٠٠٠٠٠٠٩٩٦'), cleanBarcode('5449000000996'));
  assert.ok(cleanBarcode('5449000000996'));
  assert.deepEqual(parseStack('٥، ١٠، ١٢٫٥'), parseStack('5, 10, 12.5'));
  assert.ok(parseStack('5, 10, 12.5'));
});
