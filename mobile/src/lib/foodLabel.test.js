import assert from 'node:assert/strict';
import test from 'node:test';

import { eatenFrom, labelAddsUp, parseLabel } from './foodLabel.js';

/** Words as the reader gives them: rows of [x, text], 40 px apart, 24 px
 * high, 12 px a letter; optionally tilted by `deg`. */
function photo(rows, deg = 0) {
  const r = (deg * Math.PI) / 180;
  const turn = (x, y) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
  return rows.flatMap((row, i) => row.flatMap(([x, text]) => {
    let at = x;
    return text.split(' ').map((t) => {
      const [x0, y0] = turn(at, i * 40);
      const [x1, y1] = turn(at + t.length * 12, i * 40);
      at += (t.length + 1) * 12;
      return { t, x0, y0, x1, y1, h: 24 };
    });
  }));
}

const EU = [
  [[0, 'Nutrition facts'], [400, 'Per 100g'], [600, 'Per serving (30 g)']],
  [[0, 'Energy'], [400, '1586 kJ /'], [600, '476 kJ /']],
  [[400, '378 kcal'], [600, '113 kcal']],
  [[0, 'Fat'], [400, '5.0 g'], [600, '1.5 g']],
  [[0, 'of which saturates'], [400, '1.0 g'], [600, '0.3 g']],
  [[0, 'Carbohydrate'], [400, '69 g'], [600, '21 g']],
  [[0, 'of which sugars'], [400, '25 g'], [600, '7.5 g']],
  [[0, 'Protein'], [400, '12,0 g'], [600, '3,6 g']],
  [[0, 'Salt'], [400, '1.1 g'], [600, '0.3 g']],
];

test('a two-column table: per 100 g and per serving', () => {
  assert.deepEqual(parseLabel(photo(EU)), {
    per100: { kcal: 378, protein: 12, carbs: 69, fat: 5 },
    serving: { kcal: 113, protein: 3.6, carbs: 21, fat: 1.5 },
    unsure: null,
    servingSize: 30,
    unit: 'g',
    odd: false,
  });
});

test('a tilted, sideways or upside-down photo reads the same', () => {
  for (const deg of [8, -12, 90, 180]) assert.deepEqual(parseLabel(photo(EU, deg)), parseLabel(photo(EU)), `${deg} degrees`);
});

test('the serving column can come first', () => {
  const got = parseLabel(photo([
    [[300, 'Per serving'], [600, 'Per 100 ml']],
    [[0, 'Energy (kcal)'], [300, '120'], [600, '60']],
    [[0, 'Protein'], [300, '6.4 g'], [600, '3.2 g']],
    [[0, 'Total fat'], [300, '6 g'], [600, '3 g']],
    [[0, 'Carbohydrates'], [300, '9.6 g'], [600, '4.8 g']],
  ]));
  assert.deepEqual(got.per100, { kcal: 60, protein: 3.2, carbs: 4.8, fat: 3 });
  assert.deepEqual(got.serving, { kcal: 120, protein: 6.4, carbs: 9.6, fat: 6 });
  assert.equal(got.unit, 'ml');
});

test('an American label: one serving, daily percentages, calories from fat', () => {
  const got = parseLabel(photo([
    [[0, 'Serving Size 2 biscuits (25g)']],
    [[0, 'Servings Per Container 8']],
    [[0, 'Calories 120'], [300, 'Calories from Fat 45']],
    [[0, 'Total Fat 5g'], [500, '8%']],
    [[0, 'Saturated Fat 2g'], [500, '10%']],
    [[0, 'Trans Fat 0g']],
    [[0, 'Sodium 80mg'], [500, '3%']],
    [[0, 'Total Carbohydrate 17g'], [500, '6%']],
    [[0, 'Protein 2g']],
    [[0, 'Percent Daily Values are based on a 2,000 calorie diet']],
  ]));
  assert.deepEqual(got, { per100: null, serving: { kcal: 120, protein: 2, carbs: 17, fat: 5 }, unsure: null, servingSize: 25, unit: 'g', odd: false });
});

test('energy written in other ways', () => {
  const kcal = (...row) => parseLabel(photo([[[0, 'Per 100 g']], row, [[0, 'Protein'], [400, '10 g']]]))?.per100.kcal;
  assert.equal(kcal([0, 'Energy (kJ/kcal)'], [400, '1046/250']), 250);
  assert.equal(kcal([0, 'Energy kJ 1046 kcal 250']), 250);
  assert.equal(kcal([0, 'Energy'], [400, '1,046kJ/250kcal']), 250);
  assert.equal(kcal([0, 'Energy'], [400, '1046 kJ']), 250);
  assert.equal(kcal([0, 'Energy Value'], [400, '250 Kcal']), 250);
  assert.equal(kcal([0, 'Energy (kJ/kcal)'], [400, '1046/999']), undefined);
});

const one = (fat, carbs, protein, kcal = '250 kcal') => parseLabel(photo([
  [[400, 'Per 100 g']],
  [[0, 'Energy'], [400, kcal]],
  [[0, 'Fat'], [400, fat]],
  [[0, 'Carbohydrate'], [400, carbs]],
  [[0, 'Protein'], [400, protein]],
])).per100;

test('a letter or a zero read wrong', () => {
  assert.deepEqual(one('Og', '5O g', '12.5g'), { kcal: 250, protein: 12.5, carbs: 50, fat: 0 });
  const got = parseLabel(photo([[[0, 'Per 100 g']], [[0, 'Proteln'], [300, '8 g']], [[0, 'Carbohydrale'], [300, '9 g']]]));
  assert.deepEqual(got.per100, { kcal: null, protein: 8, carbs: 9, fat: null });
});

test('a g read as a 9 is put right only when the calories agree', () => {
  assert.deepEqual(one('109', '30 g', '10 g'), { kcal: 250, protein: 10, carbs: 30, fat: 10 });
  // 19 g really is 19 g here: 19x9 + 10x4 + 10x4 = 251.
  assert.deepEqual(one('19', '10 g', '10 g'), { kcal: 250, protein: 10, carbs: 10, fat: 19 });
});

test('energy with no unit that was kJ', () => {
  assert.equal(one('10 g', '30 g', '10 g', '1046').kcal, 250);
});

test('a number the label can’t mean is left for the person', () => {
  assert.equal(one('10 g', '30 g', '120 g').protein, null);
});

test('Arabic beside the English, or the English on the right', () => {
  const got = parseLabel(photo([
    [[300, '100 g']],
    [[0, 'Energy'], [300, '250 kcal'], [600, 'الطاقة']],
    [[0, 'Protein بروتين'], [300, '10 g']],
    [[300, '30 g'], [600, 'Carbohydrate']],
  ]));
  assert.deepEqual(got.per100, { kcal: 250, protein: 10, carbs: 30, fat: null });
});

/** A table with the given headings and columns, 24 px high rows. */
const table = (heads, xs, kcal, fat, carbs, protein, names = {}) => [
  [[0, 'Typical values'], ...heads.map((h, i) => [xs[i], h])],
  ...[[names.kcal || 'Energy', kcal], [names.fat || 'Fat', fat], [names.carbs || 'Carbohydrate', carbs], [names.protein || 'Protein', protein]].map(([n, v]) => [[0, n], ...v.map((q, i) => [xs[i], q])]),
];
const FULL = [['378 kcal'], ['5 g'], ['69 g'], ['12 g']];
const FULL100 = { kcal: 378, protein: 12, carbs: 69, fat: 5 };

test('three columns: each goes to its own heading', () => {
  const got = parseLabel(photo(table(['Per biscuit', 'Per serving (30g)', 'Per 100g'], [300, 500, 800], ['57 kcal', '113 kcal', '378 kcal'], ['0.8 g', '1.5 g', '5 g'], ['10.4 g', '20.7 g', '69 g'], ['1.8 g', '3.6 g', '12 g'])));
  assert.deepEqual(got.per100, FULL100);
  assert.deepEqual(got.serving, { kcal: 113, protein: 3.6, carbs: 20.7, fat: 1.5 });
});

test('a second column that is no serving is left out', () => {
  for (const head of ['Reference intake', '%RDA']) {
    const got = parseLabel(photo(table(['Per 100g', head], [300, 500], ['378 kcal', '2000 kcal'], ['5 g', '70 g'], ['69 g', '260 g'], ['12 g', '50 g'])));
    assert.deepEqual(got.per100, FULL100, head);
    assert.equal(got.serving, null, head);
  }
});

test('the pack weight is not the per 100 g heading', () => {
  const us = [[[0, 'Serving size 4 pieces (25g)']], [[0, 'Calories 120']], [[0, 'Total Fat 5g']], [[0, 'Total Carbohydrate 17g']], [[0, 'Protein 2g']], [[0, 'Net Wt. 3.5 oz (100g)']]];
  const got = parseLabel(photo(us));
  assert.equal(got.per100, null);
  assert.deepEqual(got.serving, { kcal: 120, protein: 2, carbs: 17, fat: 5 });
});

test('a heading only partly read, or not at all', () => {
  assert.deepEqual(parseLabel(photo(table(['100'], [300], ...FULL))).per100, FULL100);
  const none = parseLabel(photo(table([''], [300], ...FULL)));
  assert.deepEqual([none.per100, none.serving, none.unsure], [null, null, FULL100]);
});

test('a protein claim above the table does not win', () => {
  assert.equal(parseLabel(photo([[[0, '20g PROTEIN']], ...table(['Per 100g'], [300], ['360 kcal'], ['12 g'], ['35 g'], ['33 g'])])).per100.protein, 33);
});

test('numbers that are part of a name', () => {
  assert.deepEqual(parseLabel(photo(table(['Per 100g'], [400], ...FULL, { protein: 'Protein (N x 6.25)' }))).per100, FULL100);
  assert.deepEqual(parseLabel(photo(table([''], [400], ['378'], ['5'], ['69'], ['12'], { kcal: 'Energy (kcal/100g)', fat: 'Fat (g/100g)', carbs: 'Carbohydrate (g/100g)', protein: 'Protein (g/100g)' }))).per100, FULL100);
});

test('a photo from an angle, or of a can', () => {
  const flat = parseLabel(photo(EU));
  const bend = (move) => photo(EU).map((w) => ({ ...w, y0: move(w.x0, w.y0), y1: move(w.x1, w.y1) }));
  for (const k of [0.08, -0.08]) assert.deepEqual(parseLabel(bend((x, y) => y + k * x * (1 - y / 160))), flat, `angle ${k}`);
  for (const k of [0.0003, -0.0003]) assert.deepEqual(parseLabel(bend((x, y) => y + k * (x - 300) ** 2)), flat, `can ${k}`);
});

test('columns that contradict each other are flagged', () => {
  const got = parseLabel(photo(table(['Per 100g', 'Per serving (30g)'], [300, 500], ['378 kcal', '113 kcal'], ['5 g', '15 g'], ['69 g', '20.7 g'], ['12 g', '3.6 g'])));
  assert.equal(got.odd, true);
});

test('no table: words from the front of the pack, nothing, or rubbish', () => {
  assert.equal(parseLabel(photo([[[0, 'High Protein 20 g']], [[0, 'Low Fat Milk 1 L']]])), null);
  assert.equal(parseLabel([]), null);
  assert.equal(parseLabel(null), null);
  assert.equal(parseLabel([null, { t: 'Protein' }, { t: '8 g', x0: NaN, y0: 0, x1: 1, y1: 0, h: 1 }]), null);
});

test('what was eaten', () => {
  const per100 = { kcal: 378, protein: 12, carbs: '69', fat: '' };
  assert.deepEqual(eatenFrom(per100, 0.5), { kcal: 189, protein: 6, carbs: 35, fat: null });
  assert.deepEqual(eatenFrom(per100, 0), { kcal: null, protein: null, carbs: null, fat: null });
  assert.equal(eatenFrom({ kcal: -5 }, 1).kcal, null);
});

test('numbers that can’t belong together', () => {
  assert.equal(labelAddsUp({ kcal: 250, protein: 10, carbs: 30, fat: 10 }), true);
  assert.equal(labelAddsUp({ kcal: 250, protein: 89, carbs: 30, fat: 10 }), false);
  assert.equal(labelAddsUp({ kcal: 250, protein: 89, carbs: '', fat: 10 }), true);
});
