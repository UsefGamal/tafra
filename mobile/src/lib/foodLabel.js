// Reads a nutrition table out of the words a text reader found in a photo
// (store/labelScan.js). Pure: words with their places in, numbers out. It
// guesses as little as it can: a number it isn't sure of is left out, and
// the sheet asks the person to check everything against the pack.
//
// A word is { t, x0, y0, x1, y1, h }: its text, the middle of its left and
// right edge, and its height, all in photo pixels.

export const LABEL_KEYS = ['kcal', 'protein', 'carbs', 'fat'];
const KJ = 4.184;

const LABELS = {
  kcal: ['energy', 'calories', 'calorie', 'energie', 'kalorien'],
  protein: ['protein', 'proteins', 'proteines'],
  carbs: ['carbohydrate', 'carbohydrates', 'carbs', 'carb', 'glucides'],
  fat: ['fat', 'fats', 'lipides', 'grasses'],
};
// In front of a label these make it another row ("Saturated fat 3 g") or
// plain words on the pack ("low fat").
const NOT_BEFORE = ['saturated', 'sat', 'trans', 'polyunsaturated', 'monounsaturated', 'unsaturated', 'from', 'low', 'reduced', 'milk', 'whey', 'soy', 'vegetable', 'high', 'net'];
// Between the label and its number: "Calories from fat 90", "Fat free 0".
const NOT_AFTER = ['from', 'free', 'saturated', 'saturates', 'sugars', 'sugar', 'diet', 'day', 'daily'];
// The next row or panel of the table: the numbers after it are not ours.
const OTHERS = ['saturated', 'saturates', 'trans', 'sugar', 'sugars', 'fibre', 'fiber', 'sodium', 'salt', 'cholesterol', 'calcium', 'iron', 'potassium', 'vitamin', 'fibres', 'sucres', 'sel'];
// "Servings per pack: 8" is a count, not a heading.
const HEADINGS = ['serving', 'portion'];
const UNITS = { g: 'g', gm: 'g', gr: 'g', gram: 'g', grams: 'g', ml: 'ml', mg: 'mg', mcg: 'mg', kj: 'kj', kcal: 'kcal', kcals: 'kcal', cal: 'kcal', cals: 'kcal' };

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Letters that differ between two words, up to `max` (more returns max + 1). */
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return Math.min(row[b.length], max + 1);
}

/** The same word, give or take a letter the reader got wrong in a long one. */
const like = (word, target) => {
  const slack = target.length >= 10 ? 2 : target.length >= 6 ? 1 : 0;
  return word === target || (slack > 0 && distance(word, target, slack) <= slack);
};
const oneOf = (word, list) => list.some((x) => like(word, x));
const labelOf = (word) => LABEL_KEYS.find((k) => oneOf(word, LABELS[k])) || null;

/** "8,0" and "8.0" are 8; "1,046" is 1046. */
function toNumber(s) {
  const n = /^[1-9]\d{0,2}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  return /^\d+(\.\d+)?$/.test(n) ? Number(n) : null;
}

/** A photo taken at an angle leaves the rows at the top and the bottom
 * leaning differently, and on a can they bend. Fits a word's lean as
 * a + b*y + c*x (least squares, long words weigh most) and gives back a
 * function that moves a point to where it stands on a flat, square label. */
function leveller(words) {
  const flat = (x, y) => y;
  if (words.length < 8) return flat;
  const n = words.length;
  const x0 = words.reduce((t, a) => t + (a.x0 + a.x1) / 2, 0) / n;
  const y0 = words.reduce((t, a) => t + a.y, 0) / n;
  const size = Math.max(...words.map((a) => Math.max(Math.abs(a.x1 - x0), Math.abs(a.y - y0)))) || 1;
  const m = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  for (const a of words) {
    const wide = a.x1 - a.x0;
    if (wide < a.h) continue;
    const v = [1, (a.y - y0) / size, ((a.x0 + a.x1) / 2 - x0) / size, (a.y1 - a.y0) / wide];
    for (let r = 0; r < 3; r += 1) for (let k = 0; k < 4; k += 1) m[r][k] += wide * wide * v[r] * v[k];
  }
  const total = m[0][0];
  if (!(total > 0)) return flat;
  // Elimination with pivoting; words too alike to tell leave the photo as it is.
  for (let r = 0; r < 3; r += 1) {
    let best = r;
    for (let k = r + 1; k < 3; k += 1) if (Math.abs(m[k][r]) > Math.abs(m[best][r])) best = k;
    [m[r], m[best]] = [m[best], m[r]];
    if (Math.abs(m[r][r]) < total * 1e-3) return flat;
    for (let k = 0; k < 3; k += 1) {
      if (k === r) continue;
      const part = m[k][r] / m[r][r];
      for (let q = r; q < 4; q += 1) m[k][q] -= part * m[r][q];
    }
  }
  const [a, b, c] = m.map((row, r) => row[3] / row[r]);
  return (x, y) => {
    const [u, v] = [x - x0, (y - y0) / size];
    return y - (a + b * v) * u - (c * u * u) / (2 * size);
  };
}

/** Words turned level (a tilted photo) and cut into numbers, units and
 * words, each with its place. */
function atoms(words) {
  const ok = (Array.isArray(words) ? words : []).filter((w) => w && typeof w.t === 'string' && w.t.trim() && [w.x0, w.y0, w.x1, w.y1, w.h].every(Number.isFinite) && w.h > 0);
  // Long words weigh more: a short one's edges say little about the tilt.
  const dx = ok.reduce((s, w) => s + w.x1 - w.x0, 0);
  const dy = ok.reduce((s, w) => s + w.y1 - w.y0, 0);
  const len = Math.hypot(dx, dy) || 1;
  const [c, s] = [dx / len, dy / len];
  const turned = ok.map((w) => {
    const [y0, y1] = [w.y0 * c - w.x0 * s, w.y1 * c - w.x1 * s];
    return { t: w.t, h: w.h, x0: w.x0 * c + w.y0 * s, x1: w.x1 * c + w.y1 * s, y0, y1, y: (y0 + y1) / 2 };
  });
  const level = leveller(turned);
  const out = [];
  for (const w of turned) {
    const { x0, x1 } = w;
    const y = level((x0 + x1) / 2, w.y);
    // A zero is often read as the letter O ("Og", "1O.5g").
    let text = w.t.trim();
    if (/^[(<~]*[\dOo][\dOo.,]*(m?g|ml|%|kcal|kj)?[),;]*$/i.test(text)) text = text.replace(/[Oo]/g, '0');
    const per = (x1 - x0) / text.length;
    let seen = 0;
    for (const m of text.matchAll(/\d+(?:[.,]\d+)*|%|\p{L}+/gu)) {
      // What stands between this part and the one before it: "(", "/", "x".
      const pre = text.slice(seen, m.index);
      seen = m.index + m[0].length;
      const post = /[\d%\p{L}]/u.test(text.slice(seen)) ? '' : text.slice(seen);
      const at = { pre, post, x0: x0 + m.index * per, x1: x0 + (m.index + m[0].length) * per, y, h: w.h };
      const word = plain(m[0]);
      if (m[0] === '%') out.push({ ...at, kind: 'unit', unit: '%' });
      else if (/^\d/.test(word)) {
        const n = toNumber(m[0]);
        if (n !== null) out.push({ ...at, kind: 'num', n, raw: m[0] });
      } else if (Object.hasOwn(UNITS, word)) out.push({ ...at, kind: 'unit', unit: UNITS[word] });
      else out.push({ ...at, kind: 'word', word });
    }
  }
  return out;
}

/** What stands to the right of an atom on its row (dir -1: to the left),
 * nearest first. Follows a gentle curve, as on a can or a bag. */
function along(all, from, dir = 1) {
  const row = [];
  let at = from;
  let y = from.y;
  const rest = all.filter((a) => a !== from && Math.abs(a.y - from.y) < from.h * 4);
  for (;;) {
    let next = null;
    for (const a of rest) {
      const gap = dir > 0 ? a.x0 - at.x1 : at.x0 - a.x1;
      if (gap < -0.3 * at.h || row.includes(a) || Math.abs(a.y - y) > 0.5 * Math.max(a.h, at.h)) continue;
      if (dir > 0 ? a.x0 <= at.x0 : a.x0 >= at.x0) continue;
      if (!next || (dir > 0 ? a.x0 < next.x0 : a.x0 > next.x0)) next = a;
    }
    if (!next) return row;
    row.push(next);
    y = (y + next.y) / 2;
    at = next;
  }
}

/** The numbers of a row with their units. `lead` holds the units written
 * before the first number ("Energy (kcal) 250"). */
function numbers(row, key) {
  const out = [];
  const lead = [];
  let depth = 0;
  const brackets = (s) => { for (const ch of s) depth = Math.max(0, depth + (ch === '(' || ch === '[' ? 1 : ch === ')' || ch === ']' ? -1 : 0)); };
  for (let i = 0; i < row.length; i += 1) {
    const a = row[i];
    brackets(a.pre);
    const inside = depth > 0;
    brackets(a.post);
    // Part of the name, not a value: "(N x 6.25)", "g/100g", "per 100 g".
    if (a.kind === 'num' && !out.length && (inside || a.pre.includes('/') || ['x', 'per'].includes(row[i - 1]?.word) || a.pre.includes('×'))) {
      if (row[i + 1]?.kind === 'unit') { i += 1; brackets(row[i].pre + row[i].post); }
      continue;
    }
    if (a.kind === 'word') {
      if (!out.length && oneOf(a.word, NOT_AFTER)) return { out: [], lead };
      const other = labelOf(a.word);
      if (oneOf(a.word, OTHERS) || (other && (other !== key || out.length))) break;
      continue;
    }
    if (a.kind === 'unit') { if (!out.length) lead.push(a.unit); continue; }
    const unit = row[i + 1]?.kind === 'unit' ? row[i + 1].unit : null;
    const before = row[i - 1]?.kind === 'unit' ? row[i - 1].unit : null;
    out.push({ at: a, n: a.n, raw: a.raw, unit, before, x: (a.x0 + a.x1) / 2 });
  }
  return { out, lead };
}

const near = (a, b, part) => Math.abs(a - b) <= part * Math.max(a, b);

/** The kcal values of an energy row, one per column. Only kJ on the pack
 * is turned into kcal. `unsure` marks a number with no unit at all. */
function energy({ out, lead }, word) {
  if (!out.length) return [];
  const vals = out.filter((v) => v.unit !== '%' && v.unit !== 'g' && v.unit !== 'mg' && v.unit !== 'ml');
  if (lead.includes('kj') && lead.includes('kcal')) {
    // "Energy (kJ/kcal) 1046/250": pairs, the smaller one is kcal.
    const pairs = [];
    for (let i = 0; i + 1 < vals.length; i += 2) {
      const [a, b] = [vals[i], vals[i + 1]];
      if (!near(Math.max(a.n, b.n), Math.min(a.n, b.n) * KJ, 0.08)) return [];
      pairs.push(a.n < b.n ? a : b);
    }
    return pairs;
  }
  // "1586 378" with no units: kJ and kcal side by side.
  if (vals.length % 2 === 0 && vals.length && vals.every((v, i) => v.unit === null && (i % 2 || near(v.n, vals[i + 1].n * KJ, 0.03)))) return vals.filter((v, i) => i % 2);
  // "kJ 1046 kcal 250": each unit stands in front of its number.
  const front = lead.length > 0 && vals[vals.length - 1]?.unit === null;
  let last = lead[lead.length - 1] || null;
  const read = vals.map((v) => {
    if (front) { last = v.before || last; return { ...v, unit: last }; }
    return v;
  });
  const kcal = read.filter((v) => v.unit === 'kcal');
  if (kcal.length) return kcal;
  const kj = read.filter((v) => v.unit === 'kj');
  if (kj.length) return kj.map((v) => ({ ...v, n: Math.round(v.n / KJ) }));
  return read.map((v) => ({ ...v, unsure: !like(word, 'calories') && !like(word, 'calorie') }));
}

const holds = (r) => r.protein * 4 + r.carbs * 4 + r.fat * 9;
/** Do the grams roughly make the calories? Fibre, polyols and rounding
 * on the pack move it, so this is loose. */
const fits = (r) => Math.abs(holds(r) - r.kcal) <= Math.max(20, r.kcal * 0.2);

/** One column's numbers, with two known misreads put right when, and only
 * when, that makes the grams and the calories agree: "8g" read as "89",
 * and an energy number with no unit that was kJ. */
function settle(cells) {
  const col = {};
  for (const k of LABEL_KEYS) col[k] = cells[k] ? cells[k].n : null;
  if (LABEL_KEYS.some((k) => col[k] === null) || fits(col)) return col;
  let options = [col];
  for (const k of ['protein', 'carbs', 'fat']) {
    const { raw, unit } = cells[k];
    const cut = unit === null && /\d[.,]?\d*9$/.test(raw) ? toNumber(raw.slice(0, -1)) : null;
    if (cut !== null) options = options.flatMap((o) => [o, { ...o, [k]: cut }]);
  }
  if (cells.kcal.unsure) options = options.flatMap((o) => [o, { ...o, kcal: Math.round(o.kcal / KJ) }]);
  const good = options.filter(fits);
  return good.length === 1 ? good[0] : col;
}

/** The grams (or ml) in one serving, when the pack says so. */
function servingSize(all) {
  for (const a of all) {
    if (a.kind !== 'word') continue;
    if (oneOf(a.word, HEADINGS) && !/s$/.test(a.word)) {
      const row = along(all, a);
      const end = row.findIndex((r) => r.kind === 'word' && r.word === 'per');
      const part = end < 0 ? row : row.slice(0, end);
      const i = part.findIndex((r, j) => r.kind === 'num' && ['g', 'ml'].includes(part[j + 1]?.unit));
      if (i >= 0 && part[i].n > 0 && part[i].n <= 1000) return { n: part[i].n, unit: part[i + 1].unit };
    }
  }
  for (const a of all) {
    if (a.kind !== 'word' || a.word !== 'per') continue;
    const [num, unit] = along(all, a);
    if (num?.kind === 'num' && num.n !== 100 && num.n > 0 && num.n <= 1000 && ['g', 'ml'].includes(unit?.unit)) return { n: num.n, unit: unit.unit };
  }
  return null;
}

const PACK = ['size', 'net', 'weight', 'wt', 'oz', 'contains', 'contents', 'pack'];

/** Which column is per 100 g and which per serving, from the headings:
 * { hundred, serving } as places in `cols`, -1 where no heading says so. */
function headings(all, cols, top) {
  const mid = cols.map((c) => c.x);
  const apart = (x) => mid.map((c) => Math.abs(c - x));
  const pick = (list) => list.map((x) => ({ x, gap: Math.min(...apart(x)) })).sort((a, b) => a.gap - b.gap)[0];
  const hundreds = [];
  const servings = [];
  for (const a of all) {
    const right = along(all, a);
    const left = along(all, a, -1);
    const unit = right[0]?.kind === 'unit' ? right[0].unit : null;
    const grams = unit === 'g' || unit === 'ml';
    const per = ['per', 'pour'].includes(left[0]?.word);
    if (a.kind === 'num' && a.n === 100 && (grams || !unit)) {
      if (left.slice(0, 4).some((w) => w.kind === 'word' && oneOf(w.word, PACK)) || left[0]?.unit === 'oz') continue;
      const x = (a.x0 + (grams ? right[0].x1 : a.x1)) / 2;
      // Without "per" it must stand over a column of numbers.
      const over = a.y < top && top - a.y < 8 * a.h && Math.min(...apart(x)) < 4 * a.h;
      if (per || a.pre.includes('/') || over) hundreds.push({ x, unit: grams ? unit : null, named: per && grams });
    } else if (a.kind === 'word' && oneOf(a.word, HEADINGS) && !/s$/.test(a.word) && !oneOf(right[0]?.word || '', ['size'])) {
      servings.push((a.x0 + a.x1) / 2);
    } else if (a.kind === 'num' && a.n !== 100 && grams && per) servings.push((a.x0 + a.x1) / 2);
  }
  const best = hundreds.some((h) => h.named) ? hundreds.filter((h) => h.named) : hundreds;
  const at100 = best.length ? pick(best.map((h) => h.x)) : null;
  const hundred = at100 ? apart(at100.x).indexOf(at100.gap) : -1;
  const free = servings.map((x) => apart(x).map((g, i) => (i === hundred ? Infinity : g))).map((g) => ({ i: g.indexOf(Math.min(...g)), gap: Math.min(...g) })).filter((g) => g.gap < Infinity).sort((a, b) => a.gap - b.gap)[0];
  return { hundred, serving: free ? free.i : -1, unit: hundreds.find((h) => h.unit)?.unit ?? null };
}

/** Does the serving column follow from the per-100 one and the serving's
 * size? False means a number was taken from the wrong place. */
function agree(per100, serving, size) {
  if (!per100 || !serving || !size) return true;
  return LABEL_KEYS.every((k) => {
    if (per100[k] === null || serving[k] === null) return true;
    const want = (per100[k] * size) / 100;
    return Math.abs(want - serving[k]) <= Math.max(k === 'kcal' ? 10 : 1, want * 0.25);
  });
}

/** A number the label can't mean is dropped, so the person fills it in. */
function sane(col, per100) {
  const cap = (k) => (k === 'kcal' ? (per100 ? 910 : 3000) : per100 ? 100 : 300);
  return Object.fromEntries(LABEL_KEYS.map((k) => [k, col[k] !== null && col[k] <= cap(k) ? Math.round(col[k] * 10) / 10 : null]));
}

/** Every row that could be this key, then the one that belongs to the
 * table: a claim on the front of the pack ("20 g PROTEIN") stands apart. */
function pickRows(candidates) {
  const rows = {};
  for (const k of LABEL_KEYS) {
    let list = candidates.filter((c) => c.key === k);
    for (const good of [(c) => !c.back, (c) => c.cells[0].unit !== 'kj']) if (list.some(good)) list = list.filter(good);
    const others = LABEL_KEYS.filter((o) => o !== k).map((o) => candidates.filter((c) => c.key === o && !c.back)).filter((l) => l.length);
    const far = (c) => others.reduce((sum, l) => sum + Math.min(...l.map((o) => Math.abs(o.y - c.y))), 0);
    if (list.length) rows[k] = list.reduce((a, b) => (far(b) < far(a) ? b : a)).cells;
  }
  return rows;
}

/** The nutrition table in these words, or null when there is none:
 * { per100, serving, unsure, servingSize, unit, odd }. The first three each
 * hold { kcal, protein, carbs, fat } (null where not read), or are null;
 * `unsure` is a column with no heading, for the person to say what it is.
 * `odd` is true when the two columns contradict each other. */
export function parseLabel(words) {
  const all = atoms(words);
  const byHeight = [...all].sort((a, b) => a.y - b.y);
  const candidates = [];
  // How many rows read each number: one taken by two rows (a bent photo)
  // belongs to neither until the person says so.
  const taken = new Map();
  const claim = (cells) => cells.forEach((v) => taken.set(v.at, (taken.get(v.at) || 0) + 1));
  for (const a of byHeight) {
    if (a.kind !== 'word') continue;
    const key = labelOf(a.word);
    if (!key) {
      if (oneOf(a.word, OTHERS)) claim(numbers(along(all, a), null).out);
      continue;
    }
    const left = along(all, a, -1)[0];
    if (left?.kind === 'word' && a.x0 - left.x1 < 1.5 * a.h && oneOf(left.word, NOT_BEFORE)) continue;
    let read = numbers(along(all, a), key);
    // A pack may have the English names on the right of the numbers.
    const back = !read.out.length && !left?.word;
    if (back) read = numbers(along(all, a, -1).reverse(), key);
    const cells = key === 'kcal' ? energy(read, a.word) : read.out.filter((v) => v.unit === 'g' || v.unit === null);
    if (!cells.length) continue;
    if (!back) claim(read.out);
    candidates.push({ key, y: a.y, back, cells });
  }
  const rows = pickRows(candidates);
  // "Energy 1046 kJ" with "250 kcal" on the line below.
  if (!rows.kcal || rows.kcal[0].unit === 'kj') {
    const label = byHeight.find((a) => a.kind === 'word' && labelOf(a.word) === 'kcal');
    const below = label ? all.filter((a) => a.kind === 'num' && a.x0 > label.x0 && a.y > label.y && a.y - label.y < 2.5 * label.h && along(all, a)[0]?.unit === 'kcal') : [];
    if (below.length) rows.kcal = below.sort((a, b) => a.x0 - b.x0).map((a) => ({ at: a, n: a.n, raw: a.raw, unit: 'kcal', x: (a.x0 + a.x1) / 2 }));
  }
  const found = LABEL_KEYS.filter((k) => rows[k]);
  // One stray word with a number near it is not a table.
  if (found.length < 2) return null;

  const wide = found.map((k) => rows[k]).sort((a, b) => b.length - a.length)[0];
  /** @type {any[]} */
  const cols = wide.map(() => ({}));
  for (const k of found) {
    for (const cell of rows[k]) {
      const gaps = wide.map((c) => Math.abs(c.x - cell.x));
      const i = gaps.indexOf(Math.min(...gaps));
      if (!cols[i][k] && !(taken.get(cell.at) > 1)) cols[i][k] = cell;
    }
  }
  const top = Math.min(...found.flatMap((k) => rows[k].map((c) => c.at.y))) - 0.5 * wide[0].at.h;
  const size = servingSize(all);
  const at = headings(all, wide, top);
  // One column on a pack that only talks of servings: an American label.
  const only = cols.length === 1 && at.hundred < 0 && Boolean(size);
  const column = (i, cap100) => (i < 0 ? null : sane(settle(cols[i]), cap100));
  const per100 = column(at.hundred, true);
  const serving = column(only ? 0 : at.serving, false);
  return {
    per100,
    serving,
    unsure: per100 || serving ? null : column(0, false),
    servingSize: size?.n ?? null,
    unit: at.unit ?? size?.unit ?? 'g',
    odd: !agree(per100, serving, size?.n),
  };
}

/** The label's numbers as typed or read ('' or null is missing), or null
 * for a number that isn't one. */
const amountOf = (v) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Number(v));

/** The label's numbers for what was eaten: `factor` 1.5 is 150 g of a
 * per-100 g column, or one and a half servings. Missing ones stay null. */
export function eatenFrom(values, factor) {
  return Object.fromEntries(LABEL_KEYS.map((k) => {
    const v = amountOf(values?.[k]);
    return [k, v === null || !(factor > 0) ? null : Math.round(v * factor)];
  }));
}

/** False when all four numbers are there and can't belong together: one
 * of them was probably misread. */
export function labelAddsUp(values) {
  const v = Object.fromEntries(LABEL_KEYS.map((k) => [k, amountOf(values?.[k])]));
  return LABEL_KEYS.some((k) => v[k] === null) || Math.abs(holds(v) - v.kcal) <= Math.max(25, v.kcal * 0.25);
}
