// FIT-1: the meal plan fits each person's calorie target.
//
// The plan is written for one person (about 1,920 kcal on a normal day).
// Everyone gets ONE factor: their kcal target divided by the plan's average
// day. Inside 0.95 to 1.05 nothing changes (that person, and anyone without a
// profile, see the plan exactly as written). From 0.7 to 1.4 portions are
// scaled; outside that the plan is shown unscaled with a calm line.
//
// An option is a list of food keys, one entry per unit (two eggs is
// `boiled_egg` twice), so scaling changes how many units of each food,
// in kitchen steps: halves of anything counted, half portions of weighed
// foods, whole pieces and slices. Carbs and fat move first; protein foods
// keep their units (or grow, when scaling up) and an option's protein is
// never lower than before, except under the protein_cap safety gate. No
// food is ever removed. Going up, protein is capped too (T-20, the
// owner's rule): a fitted day's protein stays at or under max(the plan
// day's, the person's target) x 1.15, so a big kcal target is met with
// carbs and fat, not 250 g of protein for someone whose target is 98 g.
// A tighter cap (target x 1.15 alone) left most gainer days unscaled:
// carb foods carry protein too, so kcal could not grow. Worked out when shown; nothing is stored.
import { locale, t } from './i18n.js';
import { mealDayFor, mealStart } from './meals.js';
import { macroTargets } from './macros.js';
import { parseShoppingUnit } from './shopping.js';

export const CLAMP = [0.7, 1.4];
export const DEAD_BAND = 0.05;
export const OPTION_TOLERANCE = 0.08;
export const DAY_TOLERANCE = 0.05;
export const PROTEIN_SHARE = 0.35;
// The least a capped plan day keeps of its protein foods (audit F2): low
// enough that a 60 kg reference day lands near its cap, not 1.5x over it.
const CAP_RATIO_MIN = 0.3;
/** Scaling up, protein may reach max(plan, target) times this (T-20). */
export const PROTEIN_UP_LIMIT = 1.15;
const MACROS = ['kcal', 'protein', 'carbs', 'fat', 'fiber'];

const optionA = (meal) => meal.options[0];

/** kcal of a day eating option A of every meal. */
export function dayKcal(day) {
  return day.meals.reduce((n, m) => n + (optionA(m)?.kcal || 0), 0);
}

/** The plan's normal day: the average of option A over the non-refeed days. */
export function planKcal(nutrition) {
  const days = nutrition.days.filter((d) => !d.is_refeed);
  const list = days.length ? days : nutrition.days;
  return Math.round(list.reduce((n, d) => n + dayKcal(d), 0) / list.length);
}

/** The plan's normal day's protein: option A over the non-refeed days. */
export function planProtein(nutrition) {
  const days = nutrition.days.filter((d) => !d.is_refeed);
  const list = days.length ? days : nutrition.days;
  return Math.round(list.reduce((n, d) => n + d.meals.reduce((m, x) => m + (optionA(x)?.protein || 0), 0), 0) / list.length);
}

/** { factor, raw, state }: state 'same' (inside the dead band, or no
 * target), 'scaled', or 'far' (outside the clamp: rule 7). */
export function scaleFactor(target, plan) {
  const raw = target > 0 && plan > 0 ? target / plan : 1;
  if (Math.abs(raw - 1) <= DEAD_BAND + 1e-9) return { factor: 1, raw, state: 'same' };
  if (raw < CLAMP[0] || raw > CLAMP[1]) return { factor: 1, raw, state: 'far' };
  return { factor: raw, raw, state: 'scaled' };
}

// Eggs give 34% of their kcal as protein, a hair under the line, but
// nobody eats them for the carbs: they count as a protein food and are
// only ever whole.
const WHOLE_PROTEIN = new Set(['boiled_egg']);

// A side salad is mostly water and fibre: it stays one salad.
const KEEP_SIDE = new Set(['salad_tomato_cucumber']);

/** A food is a protein food when protein gives 35% or more of its kcal. */
export function isProteinFood(macros, key = '') {
  if (WHOLE_PROTEIN.has(key)) return true;
  return Boolean(macros) && macros[0] > 0 && (macros[1] * 4) / macros[0] >= PROTEIN_SHARE;
}

/** The kitchen step for a food key, in units of that key: half of
 * anything counted (half a pita, half a bowl), half a weighed portion
 * (100 g of a 200 g chicken), one tablespoon, one piece, one slice. */
export function stepOf(key) {
  if (WHOLE_PROTEIN.has(key)) return 1;
  const [, qty, unit] = parseShoppingUnit(key);
  if (unit === 'unit') return qty < 1 ? 1 : 0.5;
  if (unit === 'g') return 0.5;
  return 1 / qty; // tbsp, pc, slice: one of them
}

/** [[key, units]] in the order foods first appear. A scaled option
 * carries its own `portions`; a plan option is counted from `items`. */
export function portionsOf(option) {
  if (option?.portions) return option.portions.map((p) => [p.key, p.units]);
  const counts = new Map();
  for (const key of option?.items || []) counts.set(key, (counts.get(key) || 0) + 1);
  return [...counts];
}

const round1 = (x) => Math.round(x * 10) / 10;
const fix = (x) => Number(x.toFixed(9));

function totalsOf(parts, units) {
  const out = Object.fromEntries(MACROS.map((k) => [k, 0]));
  parts.forEach((p, i) => MACROS.forEach((k, j) => { out[k] += (p.macros?.[j] || 0) * units[i]; }));
  return out;
}

/** The candidate unit counts for one food. */
function candidates(p, factor, scaleProtein, proteinFactor = 1, capRatio = 1) {
  const { count, step } = p;
  const fixed = !p.macros || p.macros[0] <= 0;
  if (fixed) return [count];
  const lo = (x) => Math.max(step, fix(Math.floor(x / step) * step));
  const hi = (x) => Math.max(step, fix(Math.ceil(x / step) * step));
  let from;
  let to;
  if (KEEP_SIDE.has(p.key)) return [count];
  if (capRatio < 1) {
    // Protein capped (audit NUT-3): protein foods shrink toward the cap,
    // and the rest may grow to keep the kcal.
    if (p.protein) {
      // A weighed protein food may go down in quarters here (40 g of a
      // 160 g chicken breast), so a small cap is not held up by halves.
      const s = step === 0.5 && parseShoppingUnit(p.key)[2] === 'g' ? 0.25 : step;
      const lo4 = (x) => Math.max(s, fix(Math.floor(x / s) * s));
      const hi4 = (x) => Math.max(s, fix(Math.ceil(x / s) * s));
      from = lo4(count * factor * capRatio * 0.85);
      const top = Math.max(from, hi4(count * factor * capRatio));
      const out = [];
      for (let i = 0; from + i * s <= top + 1e-6; i += 1) out.push(fix(from + i * s));
      return out;
    } else {
      from = lo(count * factor);
      to = hi(count * factor * 1.6);
    }
  } else if (p.protein && !scaleProtein) {
    // Protein foods keep their units going down, unless the person needs
    // less protein than the plan holds (proteinFactor < 1): then they may
    // shrink as far as that. Going up they may grow.
    from = factor < 1 && proteinFactor < 1 ? Math.min(count, lo(count * proteinFactor)) : count;
    to = factor > 1 ? hi(count * factor) + step : count;
  } else if (factor < 1) {
    // Going down nothing grows.
    from = lo(count * factor * 0.4);
    to = Math.min(count, hi(count * factor) + step);
  } else {
    from = lo(count);
    to = hi(count * Math.min(factor * 1.5, 2.2)) + step;
  }
  const out = [];
  for (let i = 0; from + i * step <= to + 1e-6; i += 1) out.push(fix(from + i * step));
  return out.length ? out : [count];
}

function build(option, parts, units, sum, err, score) {
  const portions = parts.map((p, i) => ({ key: p.key, units: units[i] }));
  const changed = portions.some((p, i) => p.units !== parts[i].count);
  if (!changed) return { ...option, changed: false, fits: err <= OPTION_TOLERANCE, score };
  const out = { ...option, portions, changed: true, fits: err <= OPTION_TOLERANCE, score };
  MACROS.forEach((k) => { out[k] = k === 'kcal' ? Math.round(sum.kcal) : round1(sum[k]); });
  return out;
}

/** The best few ways to scale one option, best first (different kcal
 * each), so a day can pick the mix that lands closest. */
export function optionChoices(option, factor, foods, { proteinCap = false, proteinFactor = 1, capRatio = 1, proteinUp = 0 } = {}, keep = 6) {
  if ((factor === 1 && capRatio >= 1) || !option?.items?.length) return [{ ...option, changed: false, fits: true, score: 0 }];
  const parts = portionsOf(option).map(([key, count]) => {
    const macros = foods[key] || null;
    return { key, count, step: stepOf(key), macros, protein: isProteinFood(macros, key) };
  });
  const goal = option.kcal * factor;
  // Going up, protein never drops; going down, only the protein foods' units are kept.
  // With a smaller protein target (proteinFactor < 1), never below that share.
  const floor = proteinCap ? -Infinity : factor >= 1 ? option.protein - 1e-6 : proteinFactor < 1 ? option.protein * proteinFactor - 1e-6 : -Infinity;
  const lists = parts.map((p) => candidates(p, factor, proteinCap, proteinFactor, capRatio));
  const ceil = capRatio < 1 ? option.protein * factor * capRatio : Infinity;
  // Going up (T-20): never past the option's protein times proteinUp.
  const upTo = factor > 1 && proteinUp > 0 ? option.protein * proteinUp + 1e-6 : Infinity;
  // Small search: an option has at most five foods and a handful of
  // candidates each. The best fit wins; ties go to the most even scaling.
  const byKcal = new Map();
  const units = new Array(parts.length);
  const visit = (i) => {
    if (i === parts.length) {
      const sum = totalsOf(parts, units);
      if (sum.protein < floor || sum.protein > upTo) return;
      const err = Math.abs(sum.kcal - goal) / goal;
      const keepTo = (p0) => (capRatio < 1 && p0.protein ? factor * capRatio : p0.protein && !proteinCap && factor < 1 ? Math.max(factor, proteinFactor) : p0.protein && upTo < Infinity ? Math.min(factor, proteinUp) : factor);
      const shape = parts.reduce((n, p, j) => n + Math.abs(units[j] / p.count - keepTo(p)), 0) / parts.length;
      const over = ceil < Infinity && ceil > 0 ? Math.max(0, sum.protein / ceil - 1) : 0;
      const score = Math.max(err, 0.02) + 0.02 * shape + 0.5 * over;
      const k = Math.round(sum.kcal);
      const had = byKcal.get(k);
      if (!had || score < had.score - 1e-9) byKcal.set(k, { score, err, units: [...units], sum });
      return;
    }
    for (const u of lists[i]) { units[i] = u; visit(i + 1); }
  };
  visit(0);
  if (!byKcal.size) return [{ ...option, changed: false, fits: false, score: 1 }];
  return [...byKcal.values()]
    .sort((a, b) => a.score - b.score)
    .slice(0, keep)
    .map((c) => build(option, parts, c.units, c.sum, c.err, c.score));
}

/** Scale one option. `proteinCap` (the protein_cap gate) lets protein
 * foods shrink. Returns the option with scaled numbers, `portions:
 * [{ key, units }]`, `changed` and `fits` (kcal within 8% of
 * option.kcal * factor). */
export function scaleOption(option, factor, foods, opts = {}) {
  const { score, ...best } = optionChoices(option, factor, foods, opts, 1)[0];
  return best;
}

const VOWEL = /^[aeiou]/i;
const SAME_PLURAL = new Set(['manakish', 'hawawshi', 'koshari', 'fattah', 'molokhia', 'shakshuka', 'fattoush', 'tabbouleh', 'mahshi']);
const plural = (word) => (SAME_PLURAL.has(word) ? word : /(s|sh|ch|x)$/.test(word) ? `${word}es` : `${word}s`);

/** "bowl of ful medames" -> "bowls of ful medames"; "boiled egg" -> "boiled eggs". */
export function pluralName(name) {
  const m = /^(.*?)(\S+)( (?:of|with) .*)$/.exec(name);
  if (m) return `${m[1]}${plural(m[2])}${m[3]}`;
  const words = name.split(' ');
  words[words.length - 1] = plural(words[words.length - 1]);
  return words.join(' ');
}

const num = (x) => String(Number(x.toFixed(2)));

/** One line of an option's food list: "1.5 wholewheat pitas", "3 boiled
 * eggs", "half a bowl of lentil soup", "white rice 225 g". */
export function portionText(key, units, names = {}) {
  const [base, qty, unit] = parseShoppingUnit(key);
  const name = names[key] || names[base] || base.replace(/_/g, ' ');
  const amount = fix(units * qty);
  // Other languages: "rice 225 g", "egg × 3", with no article or plural to bend.
  if (locale() !== 'en') return t(`portion.${['g', 'tbsp', 'slice'].includes(unit) ? unit : 'each'}`, { name, n: num(amount) });
  if (unit === 'g') return `${name} ${num(amount)} g`;
  if (unit === 'tbsp') return `${name} ${num(amount)} tbsp`;
  if (unit === 'slice') return amount === 1 ? `a slice of ${name}` : `${num(amount)} slices of ${name}`;
  if (amount === 0.5) return `half ${VOWEL.test(name) ? 'an' : 'a'} ${name}`;
  if (amount === 1) return `${VOWEL.test(name) ? 'an' : 'a'} ${name}`;
  return `${num(amount)} ${pluralName(name)}`;
}

const withText = (o, names) => {
  const { score, ...rest } = o;
  return rest.changed ? { ...rest, ingredients: rest.portions.map((p) => portionText(p.key, p.units, names)) } : rest;
};

/** Scale every option of a day. Option B of each meal takes its own best
 * fit; option A's are picked together so the day (eating option A all
 * day) lands within 5% of its kcal times the factor. `fits` is false when
 * no mix gets there (rule 7). */
export function scaleDay(day, factor, nutrition, opts = {}) {
  if (factor === 1 && !((opts.capRatio ?? 1) < 1)) return { day, fits: true };
  const names = nutrition.food_names || {};
  const goal = dayKcal(day) * factor;
  // T-20: going up, the day's protein stays at or under max(the plan
  // day's, the person's target) x PROTEIN_UP_LIMIT.
  const planP = day.meals.reduce((n, m) => n + (optionA(m)?.protein || 0), 0);
  const maxP = factor > 1 && opts.proteinTarget > 0 ? Math.max(planP, opts.proteinTarget) * PROTEIN_UP_LIMIT + 1e-6 : Infinity;
  const choices = day.meals.map((m) => (m.options[0] ? optionChoices(m.options[0], factor, nutrition.foods, opts) : [null]));
  const best = { total: Infinity, err: Infinity, pick: /** @type {any[]} */ ([]) };
  const pick = new Array(choices.length);
  const visit = (i, kcal, score, protein) => {
    if (i === choices.length) {
      const err = Math.abs(kcal - goal) / goal;
      // Too much protein never fits: the day then shows as written.
      const total = protein > maxP ? 1000 + err : err <= DAY_TOLERANCE ? score : 100 + err;
      if (total < best.total - 1e-9) Object.assign(best, { total, err, pick: [...pick] });
      return;
    }
    for (const c of choices[i]) { pick[i] = c; visit(i + 1, kcal + (c?.kcal || 0), score + (c?.score || 0), protein + (c?.protein || 0)); }
  };
  visit(0, 0, 0, 0);
  const meals = day.meals.map((meal, i) => ({
    ...meal,
    options: meal.options.map((o, j) => withText(j === 0 ? best.pick[i] : optionChoices(o, factor, nutrition.foods, opts, 1)[0], names)),
  }));
  return { day: { ...day, meals }, fits: best.total < 100, overProtein: best.total >= 1000 };
}

/** How the plan fits this person: { state, factor, plan, cap }. */
export function planFit(data, nutrition, today) {
  const plan = planKcal(nutrition);
  const target = macroTargets(data, nutrition, today);
  // The plan's own band fits as written, unless protein is capped (audit F2).
  if (target.source === 'plan' && !target.gated?.includes('protein_cap')) return { state: 'same', factor: 1, plan, cap: false, proteinFactor: 1, capRatio: 1, proteinUp: 0, proteinTarget: 0 };
  const f = scaleFactor(target.kcal, plan);
  // A smaller person needs less protein than the plan holds: protein foods
  // may then shrink, never below their own target (and never below 60%).
  const planP = planProtein(nutrition);
  const proteinFactor = f.factor < 1 && target.protein > 0 && planP > 0 ? Math.max(0.6, Math.min(1, target.protein / planP)) : 1;
  const cap = Boolean(target.gated?.includes('protein_cap'));
  // Protein capped (the kidney answer, or a skipped check): the plan's
  // protein foods shrink toward the cap, even when the kcal already fit
  // (audit NUT-3). `kcalFar` keeps the "built for about N kcal" note.
  const capRatio = cap && planP > 0 && target.protein > 0 ? Math.max(CAP_RATIO_MIN, Math.min(1, target.protein / (planP * f.factor))) : 1;
  if (capRatio < 0.95 && f.state !== 'scaled') return { ...f, state: 'scaled', factor: 1, plan, cap, proteinFactor: 1, capRatio, proteinUp: 0, proteinTarget: 0, ...(f.state === 'far' ? { kcalFar: true } : {}) };
  // Going up (T-20): each option's protein may grow to max(plan, target)
  // x 1.15 of the plan's, no further; the day checks its own total.
  const up = f.factor > 1 && planP > 0 ? { proteinUp: Math.max(1, (target.protein || 0) / planP) * PROTEIN_UP_LIMIT, proteinTarget: target.protein || 0 } : { proteinUp: 0, proteinTarget: 0 };
  return { ...f, plan, cap, proteinFactor, capRatio: capRatio < 0.95 ? capRatio : 1, ...up };
}

const cache = new Map();

/** The meal day for a date, fitted to the person: { day, fit }. When the
 * plan already fits (state 'same') `day` is the content's own object, so
 * nothing about it changes. A scaled day that misses the 5% window is
 * shown unscaled with state 'far' (rule 7). */
export function planDayFor(iso, data, nutrition, today, fit = planFit(data, nutrition, today)) {
  const day = mealDayFor(iso, nutrition, mealStart(data, nutrition));
  if (fit.state !== 'scaled') return { day, fit };
  const key = `${day.day_index}|${fit.factor}|${fit.cap}|${fit.proteinFactor ?? 1}|${fit.capRatio ?? 1}|${fit.proteinUp ?? 0}|${fit.proteinTarget ?? 0}`;
  let hit = cache.get(key);
  if (!hit || hit.nutrition !== nutrition) {
    hit = { nutrition, ...scaleDay(day, fit.factor, nutrition, { proteinCap: fit.cap, proteinFactor: fit.proteinFactor ?? 1, capRatio: fit.capRatio ?? 1, proteinUp: fit.proteinUp ?? 0, proteinTarget: fit.proteinTarget ?? 0 }) };
    if (cache.size > 64) cache.clear();
    cache.set(key, hit);
  }
  // With protein capped, the lower-protein day is kept even when its kcal
  // miss the window: the cap matters more, and the drift note says so.
  // Never a day over the protein ceiling (T-20), capped or not.
  if (hit.overProtein) return { day, fit: { ...fit, state: 'far' } };
  return hit.fits || (fit.capRatio ?? 1) < 1 ? { day: hit.day, fit } : { day, fit: { ...fit, state: 'far' } };
}

/** One option (a plan meal or a library swap) fitted to the person, with
 * its ingredient lines rewritten when portions changed. Unchanged when
 * the plan isn't scaled. */
export function fitOption(option, fit, nutrition) {
  if (!option || fit?.state !== 'scaled' || !option.items?.length) return option;
  const best = optionChoices(option, fit.factor, nutrition.foods, { proteinCap: fit.cap, proteinFactor: fit.proteinFactor ?? 1, capRatio: fit.capRatio ?? 1, proteinUp: fit.proteinUp ?? 0 }, 1)[0];
  return withText(best, nutrition.food_names || {});
}
