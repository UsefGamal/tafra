// The week's shopping list from the meal plan. Units parse and format like
// content/food_items.py's parse_shopping_unit / format_shopping_qty: seven
// days from today,
// quantities merged across portion sizes ("chicken 200g" + "chicken 150g").
// With `pickOf` the list holds only the option picked for each meal (the
// first one when nothing is picked), so it buys what will be eaten (UX-18).
// Without it, every option of every meal.
import { t, tc, upperFirst } from './i18n.js';
import { addDays, daysBetween } from './dates.js';
import { mealDayFor } from './meals.js';

const UNIT_RE = /^(.+)_(\d+(?:\.\d+)?)(g|tbsp|pc|slices?)$/;
const FALLBACK_CATEGORY = 'Nuts, Sauces & Extras';

export function parseShoppingUnit(key) {
  const m = UNIT_RE.exec(key);
  if (m) return [m[1], Number(m[2]), m[3].startsWith('slice') ? 'slice' : m[3]];
  if (key.endsWith('_half')) return [key.slice(0, -'_half'.length), 0.5, 'unit'];
  return [key, 1, 'unit'];
}

// Python's f"{x:g}": no trailing zeros.
const g = (x) => String(Number(x.toPrecision(6)));

/** What to buy (T-33): eggs, slices and whole items are bought whole, so
 * a scaled week's 3.5 eggs is 4; grams and spoons stay as they are. */
export function toBuy(total, unit) {
  return unit === 'pc' || unit === 'slice' || unit === 'unit' ? Math.ceil(total - 1e-9) : total;
}

export function formatShoppingQty(total, unit) {
  if (unit === 'g') return total >= 1000 ? t('unit.kg', { n: g(total / 1000) }) : t('unit.g', { n: g(total) });
  if (unit === 'tbsp' || unit === 'pc') return t(`shop.qty.${unit}`, { n: g(total) });
  if (unit === 'slice') return t(total === 1 ? 'shop.qty.sliceOne' : 'shop.qty.slice', { n: g(total) });
  return `×${g(total)}`;
}

/** A food's name for the list, in sentence case (P14-19): the content's
 * own name when it has one ("Low-fat Greek yogurt"), else the key in words. */
export function displayName(key, names = {}) {
  const s = names[key] || key.replace(/_/g, ' ');
  return upperFirst(tc(s));
}

/** The option key picked for each (date, slot), from the meal log. */
export function picksFrom(mealLogs = []) {
  const map = new Map(mealLogs.filter((m) => m.option_key).map((m) => [`${m.log_date}|${m.meal_slot}`, m.option_key]));
  return (date, slot) => map.get(`${date}|${slot}`) || null;
}

/** [[key, units]] of an option: its scaled `portions` (FIT-1) when it has
 * them, else its items counted. */
function unitsOf(option) {
  if (option.portions) return option.portions.map((p) => [p.key, p.units]);
  return option.items.map((key) => [key, 1]);
}

/** [{ name, items: [{ key, name, qty }] }] in the plan's category order.
 * `pickOf(date, slot)` -> option key or null; leave it out for both options.
 * `dayOf(date)` -> the meal day fitted to the person (FIT-1's planDayFor);
 * left out, the plan's own day. */
/** The first day of the shopping list (logic test, 3 Dec 2026). The list
 * covers 7 days from it and its ticks are kept under it, so they stay with
 * the list they were ticked on. A list with ticks keeps its start for its 7
 * days; with no ticks, or once its days are over, a new list starts today.
 * Ticks saved by older builds under the week's first day carry on the same way. */
export function shoppingStart(shopping, today) {
  const start = shopping?.week;
  const ticked = Array.isArray(shopping?.checked) && shopping.checked.length > 0;
  if (!ticked || typeof start !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return today;
  const age = daysBetween(start, today);
  return age >= 0 && age <= 6 ? start : today;
}

export function shoppingList(startIso, nutrition, days = 7, pickOf = null, planStart = nutrition.plan_start_date, dayOf = null) {
  const totals = new Map();
  const category = new Map();
  for (let i = 0; i < days; i += 1) {
    const date = addDays(startIso, i);
    const day = dayOf ? dayOf(date) : mealDayFor(date, nutrition, planStart);
    for (const meal of day.meals) {
      const chosen = pickOf ? [meal.options.find((o) => o.key === pickOf(date, meal.slot)) || meal.options[0]].filter(Boolean) : meal.options;
      for (const option of chosen) {
        for (const [item, units] of unitsOf(option)) {
          const [base, qty, unit] = parseShoppingUnit(item);
          const k = `${base}|${unit}`;
          totals.set(k, (totals.get(k) || 0) + qty * units);
          if (!category.has(base)) category.set(base, nutrition.food_categories[item] || FALLBACK_CATEGORY);
        }
      }
    }
  }
  const groups = new Map(nutrition.category_order.map((c) => [c, []]));
  for (const [k, total] of totals) {
    const [base, unit] = k.split('|');
    const cat = category.get(base) || FALLBACK_CATEGORY;
    if (!groups.has(cat)) groups.set(cat, []);
    groups.get(cat).push({ key: k, name: displayName(base, nutrition.food_names), qty: formatShoppingQty(toBuy(total, unit), unit) });
  }
  return [...groups]
    .filter(([, items]) => items.length)
    .map(([name, items]) => ({ name, items: items.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) }));
}
