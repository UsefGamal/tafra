// "I ate something else" (UX-20): a meal slot can hold what was really
// eaten instead of the plan's option, and named foods are remembered so
// the next time is one tap. Carbs and fat can be given too. Both are additive keys (`custom` on a meal log
// row, `my_foods` on the data), so older backups and older builds still
// read the data; no schema bump.
import { setMeal } from './data.js';
import { westernDigits } from './digits.js';

export const MAX_FOOD_NAME = 40;
export const MAX_KCAL = 3000;
export const MAX_PROTEIN = 300;
export const MAX_MY_FOODS = 30;
export const MAX_CARBS_FAT = 500;

/** The calories saved with a food while Hide calories is on (T-02): the
 * sheet shows no kcal, so the default is kept, raised to what the protein,
 * carbs and fat given hold so the row stays valid. */
export function quietKcal(kcal, protein, carbs, fat) {
  const g = (v) => (v == null || v === '' ? 0 : Math.max(0, Number(v) || 0));
  const energy = g(protein) * 4 + g(carbs) * 4 + g(fat) * 9;
  return Math.min(MAX_KCAL, Math.max(Math.round(Number(kcal) || 0), Math.ceil(energy / 10) * 10));
}

/** A safe food from form input, or null when the numbers make no sense. */
export function cleanFood(input) {
  const kcal = Math.round(Number(input?.kcal));
  const protein = Math.round(Number(input?.protein));
  if (!Number.isFinite(kcal) || !Number.isFinite(protein)) return null;
  if (kcal < 0 || kcal > MAX_KCAL || protein < 0 || protein > MAX_PROTEIN) return null;
  // Protein alone is 4 kcal a gram: more protein than the calories allow is a typo.
  if (protein * 4 > kcal + 20) return null;
  // Carbs and fat are optional (DA-1): left empty they are unknown, not 0.
  const extra = {};
  for (const k of ['carbs', 'fat']) {
    const raw = input?.[k];
    if (raw == null || raw === '') continue;
    const g = Math.round(Number(raw));
    if (!Number.isFinite(g) || g < 0 || g > MAX_CARBS_FAT) return null;
    extra[k] = g;
  }
  // All three together can't hold more energy than the calories given.
  if (protein * 4 + (extra.carbs || 0) * 4 + (extra.fat || 0) * 9 > kcal + 50) return null;
  const name = String(input?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_FOOD_NAME);
  const barcode = cleanBarcode(input?.barcode);
  // Saved while Hide calories was on: the kcal is a guess, not what was eaten.
  const guess = input?.kcal_guess === true ? { kcal_guess: true } : {};
  // T-30: sized against the planned meal, not counted ("about").
  const about = Object.hasOwn(SIZE_FACTORS, input?.about) ? { about: input.about } : {};
  return { name, kcal, protein, ...extra, ...(barcode ? { barcode } : {}), ...guess, ...about };
}

/** "Something else" without numbers (T-30): smaller, about the same or
 * bigger than the planned meal. The factors are a rough guess (owner's
 * call, 11 Dec 2026), so the food is saved as "about". */
export const SIZE_FACTORS = { smaller: 0.75, same: 1, bigger: 1.5 };

/** The planned meal times the size's factor, labelled "about" and kept
 * as a guess (kcal_guess). Never remembered in My foods. Null without a
 * planned meal to size against. Protein never grows past the planned
 * meal's: a bigger plate of pasta is more carbs, not more chicken. */
export function sizedFood(planned, size, name) {
  const f = SIZE_FACTORS[size];
  if (!f || !(planned?.kcal > 0)) return null;
  const g = (x) => (Number.isFinite(x) ? Math.round(x * f) : undefined);
  const kcal = Math.min(MAX_KCAL, g(planned.kcal));
  const food = { name, kcal, protein: Math.min(MAX_PROTEIN, Math.round((planned.protein || 0) * Math.min(f, 1))), kcal_guess: true, about: size };
  for (const k of ['carbs', 'fat']) if (Number.isFinite(planned[k])) food[k] = Math.min(MAX_CARBS_FAT, g(planned[k]));
  return cleanFood(food);
}

const gtinOk = (d) => {
  const sum = [...d.slice(0, -1)].reverse().reduce((s, c, i) => s + Number(c) * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === Number(d[d.length - 1]);
};

/** A UPC-E (8 digits, starting 0 or 1) checks against the UPC-A it
 * stands for. */
function upcEOk(d) {
  if (d[0] !== '0' && d[0] !== '1') return false;
  const [s, a, b, c, e, f, p] = d.slice(0, 7);
  const body = p <= '2' ? `${s}${a}${b}${p}0000${c}${e}${f}`
    : p === '3' ? `${s}${a}${b}${c}00000${e}${f}`
      : p === '4' ? `${s}${a}${b}${c}${e}00000${f}`
        : `${s}${a}${b}${c}${e}${f}0000${p}`;
  return gtinOk(`${body}${d[7]}`);
}

/** A product barcode as digits, or null. EAN-8 and UPC-E stay 8 digits;
 * UPC-A, EAN-13 and GTIN-14 become one 13-digit form (a scan may read the
 * same pack as 12 or 13 digits) and must pass the check digit, so a typo
 * isn't saved as a code that never matches. */
export function cleanBarcode(raw) {
  let d = westernDigits(raw).replace(/[\s-]/g, '');
  if (!/^(\d{8}|\d{12,14})$/.test(d)) return null;
  // 8 digits: an EAN-8 or a UPC-E, each with its own check digit (T-33).
  if (d.length === 8) return gtinOk(d) || upcEOk(d) ? d : null;
  if (d.length === 12) d = `0${d}`;
  if (d.length === 14 && d[0] === '0') d = d.slice(1);
  return gtinOk(d) ? d : null;
}

/** The saved food with this barcode (scanned once, found again), or null. */
export function foodByBarcode(data, raw) {
  const code = cleanBarcode(raw);
  return code ? myFoods(data).find((f) => f.barcode === code) || null : null;
}

/** The foods this person saved, newest first. */
export function myFoods(data) {
  return Array.isArray(data?.my_foods) ? data.my_foods.filter((f) => f && typeof f === 'object' && typeof f.name === 'string') : [];
}

/** Remember a named food, newest first, one entry per name. */
export function rememberFood(data, food) {
  const clean = cleanFood(food);
  if (!clean || !clean.name || clean.about) return data;
  const same = (f) => f.name.toLowerCase() === clean.name.toLowerCase();
  const old = myFoods(data).find(same);
  // A guess made while Hide calories was on never replaces real numbers.
  if (clean.kcal_guess && old && !old.kcal_guess) return data;
  // A barcode stays with its food, and with one food only.
  const kept = !clean.barcode && old?.barcode ? { ...clean, barcode: old.barcode } : clean;
  const rest = myFoods(data).filter((f) => !same(f)).map((f) => (kept.barcode && f.barcode === kept.barcode ? (({ barcode: _b, ...k }) => k)(f) : f));
  return { ...data, my_foods: [kept, ...rest].slice(0, MAX_MY_FOODS) };
}

/** A saved food with this name whose numbers differ from `food`: saving
 * would replace them (T-33), so the sheet says so first. Null otherwise. */
export function replacesFood(data, food) {
  const clean = cleanFood(food);
  if (!clean?.name) return null;
  const old = myFoods(data).find((f) => f.name.toLowerCase() === clean.name.toLowerCase());
  if (!old) return null;
  if (food?.kcal_guess === true && !old.kcal_guess) return null;
  return ['kcal', 'protein', 'carbs', 'fat'].some((k) => (old[k] ?? null) !== (clean[k] ?? null)) ? old : null;
}

export function forgetFood(data, name) {
  return { ...data, my_foods: myFoods(data).filter((f) => f.name.toLowerCase() !== String(name).toLowerCase()) };
}

/** Log something else for a slot: it counts as eaten, and a named food is remembered. */
export function logCustomMeal(data, date, slot, food) {
  const clean = cleanFood(food);
  if (!clean) return data;
  return rememberFood(setMeal(data, date, slot, { completed: true, custom: clean, eaten: null }), clean);
}

/** Back to the plan's meal for this slot, not eaten. */
export function clearCustomMeal(data, date, slot) {
  return setMeal(data, date, slot, { completed: false, custom: null, eaten: null });
}

/** slot -> what was really eaten, for dayTotals. */
export function customMeals(data, date) {
  const out = {};
  for (const m of data.meal_logs || []) {
    if (m.log_date === date && m.custom) out[m.meal_slot] = m.custom;
  }
  return out;
}
