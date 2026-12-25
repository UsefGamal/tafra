// The Arabic version (docs/ARABIC.md): counts, directions, plan text made of
// parts, names that stay English in the data, and the text checks.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { parity } from '../../scripts/i18n-parity.mjs';
import { addCatalogue, loadLocale, nums, plainText, setLocale, t, tc, tEn, translated } from './i18n.js';
import { tileLabel } from './schedule.js';
import { content } from './testContent.js';
import { widgetWords } from './widget.js';
import { cardFor } from './workoutCard.js';

before(async () => { await loadLocale('ar'); setLocale('ar'); });
after(() => setLocale('en'));

test('counts take the Arabic plural of their number', () => {
  const said = (n) => plainText(t('count.sets', { n }));
  assert.deepEqual([1, 2, 3, 10, 11, 99, 100, 101, 102, 103].map(said), [
    'مجموعة واحدة', 'مجموعتان', '3 مجموعات', '10 مجموعات', '11 مجموعة', '99 مجموعة', '100 مجموعة', '101 مجموعة', '102 مجموعة', '103 مجموعات',
  ]);
  assert.equal(said(0), '0 مجموعة');
  assert.equal(said('1.5'), '1.5 مجموعة');
});

test('direction marks: around mixed parts and signed numbers, gone from plain text', () => {
  addCatalogue('ar', { 'test.a': 'الوزن {n} كجم', 'test.b': '{s} × {r} مع {name}' });
  assert.match(t('test.a', { n: '-3.8' }), /\u2066[\u2068]?-3\.8/);
  assert.equal(plainText(t('test.a', { n: '-3.8' })), 'الوزن -3.8 كجم');
  assert.match(t('test.b', { s: 3, r: '8-12', name: 'EZ bar' }), /^\u20663 × \S+/);
  assert.equal(plainText(t('test.b', { s: 3, r: '8-12', name: 'X9' })), '3 × 8-12 مع X9');
});

test('a hold in the notification is a time, not reps', () => {
  const line = (p) => plainText(cardFor({ workoutId: 1, title: 'Push', exercise: 'Plank', setNo: 1, setsPlanned: 3, ...p }).detail);
  assert.equal(line({ timed: true, reps: 45 }), `المجموعة 1 من 3 · ${plainText(tc('45s'))}`);
  assert.doesNotMatch(line({ timed: true, reps: 45 }), /عد/);
  assert.match(line({ targetReps: '8-12' }), /8-12 عدة$/);
});

test('sums with a slash stay one run, lists of numbers follow the text', () => {
  assert.match(nums('10 × 30/30'), /^\u206610 × 30\/30\u2069$/);
  addCatalogue('ar', { 'test.list': 'الجولات {n}' });
  assert.equal(t('test.list', { n: '2، 7' }), 'الجولات 2، 7');
});

test('plan text made of parts, and any capitals', () => {
  const says = (s) => plainText(tc(s));
  assert.equal(says('Bench Press'), says('bench press'));
  assert.equal(says('8-12 per leg'), '8-12 لكل رجل');
  assert.equal(says('Upper A'), 'علوي أ');
  assert.equal(says('Full body A warm-up'), 'إحماء الجسم كله أ');
  assert.equal(tc('Back'), 'الظهر');
  assert.equal(tc('Back', 'photo'), 'خلف');
  assert.equal(translated('Back'), true);
  assert.equal(translated('Cable Y raise'), false);
  // What the person typed is never changed.
  assert.equal(tc('Ahmed special'), 'Ahmed special');
  assert.equal(tc('constructor'), 'constructor');
});

test('names for the data are made in English, whatever the language', () => {
  const english = tEn('build.dayLetter', { name: 'Upper body', letter: 'B' });
  assert.doesNotMatch(english, /\p{Script=Arabic}/u);
  assert.match(tc(english), /\p{Script=Arabic}/u);
});

test('week tiles: the first word and the letter', () => {
  assert.equal(tileLabel('Full body A'), 'جسم أ');
  assert.equal(tileLabel('Upper B'), 'علوي ب');
});

test('every exercise, routine and meal name has an Arabic name', () => {
  const names = [
    ...content.training.exercise_library.map((e) => e[1]),
    ...content.training.routines.map((r) => r.name),
    ...content.nutrition.library.map((m) => m.name),
  ];
  assert.deepEqual(names.filter((n) => !/\p{Script=Arabic}/u.test(tc(n))), []);
});

test('the widgets get every word, with the clock left in', () => {
  const words = widgetWords();
  for (const [k, v] of Object.entries(words)) assert.match(v, /\p{Script=Arabic}/u, k);
  assert.match(words.iftar, /%s/);
  assert.match(words.nextMeal, /\{time\}.*\{name\}/);
});

test('the text check finds what is missing, changed or in the wrong place', () => {
  const en = { a: 'Save {n} sets', b: 'New', c: 'Old words' };
  const unit = { one: 'مجموعة', two: 'مجموعتان', few: '{n} مجموعات', many: '{n} مجموعة' };
  const found = parity(en, { a: 'حفظ {x}', c: 'كلام', d: 'زائد', 'unit.set': unit }, { c: 'كلام' }, {}).join('\n');
  for (const want of ['a: {x} is not', 'b: no Arabic', 'c: in ar.js and', 'c: the English changed', 'd: no English', 'unit.set: no plural other']) assert.ok(found.includes(want), want);
});
