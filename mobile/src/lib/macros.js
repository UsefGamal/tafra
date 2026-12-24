// Daily macro targets. Mifflin-St Jeor BMR x activity multiplier = TDEE,
// then by goal direction (E3-S1):
//   lose:     minus the deficit for the pace to reach the goal by the goal
//             date, capped at 25% of TDEE, 1000 kcal and 1% of body weight a
//             week (E3-S2), and never below 1500 kcal (men) / 1200 (women);
//   maintain: TDEE;
//   gain:     TDEE + 300 kcal (about 0.25-0.5% of body weight a week);
//   recomp:   lose fat and build muscle (E3-S13): a small deficit of
//             10-15% of TDEE (the goal pace inside that band, 12.5% without
//             one), same floors.
// Protein is 2.0 / 1.8 / 1.6 / 2.2 g per kg of GOAL weight (lose /
// maintain / gain / recomp) and fat 0.8 g/kg of goal weight (E3-S3);
// carbs fill the rest, up to 5 g/kg; past that the extra goes to fat (to
// 35% of kcal), then back to carbs (carbsAndFat).
// content/tdee.py is the frozen old maths (2 g/kg of current weight, a flat
// 1200 floor); this file has moved on from it on purpose.
// Phone only, and only when switched on in Settings: with enough days of
// watch data from Health Connect, the TDEE follows the measured active calories instead of the activity
// level (lib/activity.js).
import { activeKcalAverage, watchTdee } from './activity.js';
import { addDays, daysBetween } from './dates.js';
import { deficitShare, ramadanActive } from './ramadan.js';
import { NURSING_KCAL, capProtein, gateOn, isMinorNow, safeMode } from './safety.js';
import { reverseStatus } from './maintenance.js';
import { adjustTotal } from './targetCheck.js';
import { firstLogged } from './weighIns.js';

export const ACTIVITY = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9 };
const KCAL_PER_KG_FAT = 7700;
const MAX_DAILY_DEFICIT = 1000;
// The share-of-TDEE cap here is the fallback (1 = no cap). The app sets one
// limit for everyone, 0.25 of TDEE (rule A, E3-S13), through
// content.nutrition.max_deficit_share (scripts/export_content.py).
export const MAX_DEFICIT_SHARE = 1; // of TDEE
export const RECOMP_DEFICIT = { low: 0.1, high: 0.15, default: 0.125 }; // of TDEE
export const MAX_LOSS_SHARE_BW = 0.01; // of body weight a week
export const MIN_KCAL = { male: 1500, female: 1200 };
export const GAIN_SURPLUS = 300;
export const PROTEIN_G_PER_KG = { lose: 2.0, maintain: 1.8, gain: 1.6, recomp: 2.2 };
export const DIRECTIONS = ['lose', 'recomp', 'maintain', 'gain'];
const FAT_G_PER_KG = 0.8;
export const CARB_MAX_G_PER_KG = 5;
const FAT_MAX_SHARE = 0.35; // of the day's kcal
const MIN_BMI = 18.5;
// The weight the protein cap is counted on when the profile has none
// (audit F2): BMI 25 at the person's height, else this. 60 kg gives 72 g.
const CAP_REF_BMI = 25;
const CAP_REF_KG = 60;

/** The goal being worked towards: the latest one that hasn't ended.
 * @param {import('../types').Data} data
 * @returns {import('../types').Goal | null} */
export function currentGoal(data) {
  const goals = Array.isArray(data.goals) ? data.goals : [];
  for (let i = goals.length - 1; i >= 0; i -= 1) if (!goals[i].ended_on) return goals[i];
  return null;
}

/** The profile and the current goal as one flat object (the shape the
 * Profile form and the maths use). No defaults: what isn't filled in is
 * missing, and the targets fall back to the plan's band until it is. */
export function profileOf(data) {
  const g = currentGoal(data);
  const goal = g ? { direction: g.direction || 'lose', start_weight_kg: g.start_weight_kg ?? null, goal_weight_low_kg: g.target_low_kg ?? null, goal_weight_high_kg: g.target_high_kg ?? null, goal_date: g.target_date ?? null } : {};
  return { ...(data.profile || {}), ...goal };
}

/** The current goal's direction; 'lose' when none was ever set (the app's
 * first plan was a cut). */
export function goalDirection(data) {
  const d = currentGoal(data)?.direction;
  return DIRECTIONS.includes(d) ? d : 'lose';
}

/** Save the Profile form: body facts to profile, goal fields to the
 * current goal (a first goal is created if there is none). */
export function saveProfile(data, form, today) {
  const { start_weight_kg, goal_weight_low_kg, goal_weight_high_kg, goal_date, direction: asked, ...body } = form;
  // Under 18 a cut is never saved, whatever the form sent (SAFE-1).
  const minor = isMinorNow({ profile: { ...(data.profile || {}), ...body } }, today);
  const direction = minor && (asked === 'lose' || asked === 'recomp') ? 'maintain' : asked;
  const goalFields = { ...(direction ? { direction } : {}), start_weight_kg: start_weight_kg ?? null, target_low_kg: goal_weight_low_kg ?? null, target_high_kg: goal_weight_high_kg ?? null, target_date: goal_date ?? null };
  const goals = Array.isArray(data.goals) ? data.goals : [];
  const g = currentGoal(data);
  // A new direction is a new goal (audit UX-3): the old one ends today, and
  // its weekly kcal cuts and start date don't carry over to the new one.
  const turned = g && direction && direction !== (g.direction || 'lose');
  const fresh = (list) => [...list, { id: `g${list.length + 1}`, set_on: today, direction: 'lose', rate_pct_bw_wk: g?.rate_pct_bw_wk ?? null, ended_on: null, ...goalFields }];
  const nextGoals = !g
    ? fresh(goals)
    : turned
      ? fresh(goals.map((x) => (x === g ? { ...x, ended_on: today } : x)))
      : goals.map((x) => (x === g ? { ...x, ...goalFields } : x));
  return { ...data, profile: { ...(data.profile || {}), ...body }, goals: nextGoals };
}

/** The date the plan's pace is counted from. */
export function planStartOf(data, nutrition) {
  return data.diet?.plan_start_date || nutrition.plan_start_date;
}

export function bmr(weightKg, heightCm, ageYears, gender) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * ageYears;
  return gender === 'male' ? base + 5 : base - 161;
}

export function tdee(bmrKcal, level) {
  return bmrKcal * (ACTIVITY[level] ?? ACTIVITY.moderate);
}

// Python's round() rounds halves to even; match it so both sides agree.
export function pyRound(x) {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

/** The largest daily deficit that is still safe at this weight and TDEE. */
export function maxDeficit(tdeeKcal, weightKg, share = MAX_DEFICIT_SHARE) {
  return Math.min(MAX_DAILY_DEFICIT, tdeeKcal * share, (weightKg * MAX_LOSS_SHARE_BW * KCAL_PER_KG_FAT) / 7);
}

/** Daily kcal for a goal direction, with the reasons it isn't the plain
 * pace maths: { kcal, deficit, reasons }. Reasons: 'capped' (the pace asked
 * for needs more than the safe deficit), 'floor' (held up at the minimum),
 * 'no_pace' (losing, but no goal date or start weight to set a pace: the
 * safe pace is used), 'floor_maint' (the floor is at or above maintenance,
 * so there is no safe deficit: the target is maintenance, T-05). macroTargets adds 'date_passed' for a goal date that
 * is today or gone. */
export function energyTarget({ tdee: t, rate, weight, mode = 'lose', gender, share = MAX_DEFICIT_SHARE }) {
  if (mode === 'maintain') return { kcal: pyRound(t), deficit: 0, reasons: [] };
  if (mode === 'gain') return { kcal: pyRound(t + GAIN_SURPLUS), deficit: -GAIN_SURPLUS, reasons: [] };
  const reasons = [];
  if (mode === 'recomp') {
    const paced = rate > 0 ? (rate * KCAL_PER_KG_FAT) / 7 : t * RECOMP_DEFICIT.default;
    const want = Math.min(Math.max(paced, t * RECOMP_DEFICIT.low), t * RECOMP_DEFICIT.high);
    const floorR = MIN_KCAL[gender] ?? MIN_KCAL.female;
    let kcalR = pyRound(t - Math.min(want, maxDeficit(t, weight, share)));
    if (kcalR < floorR) { kcalR = floorR; reasons.push('floor'); }
    return atMostMaintenance({ kcal: kcalR, deficit: Math.max(0, pyRound(t) - kcalR), reasons }, t, floorR);
  }
  const cap = maxDeficit(t, weight, share);
  // No pace to aim for (no goal date, or it has passed): cut at the safe
  // pace, the 25% cap (decided 3 Dec 2026), and the screens ask for a date.
  // With no deficit allowed at all (Ramadan's no_fasting_deficit) there is no pace to speak of.
  if (rate == null && cap > 0) reasons.push('no_pace');
  const asked = rate == null ? cap : rate > 0 ? (rate * KCAL_PER_KG_FAT) / 7 : 0;
  if (asked > cap) reasons.push('capped');
  const floor = MIN_KCAL[gender] ?? MIN_KCAL.female;
  let kcal = pyRound(t - Math.min(asked, cap));
  if (kcal < floor) { kcal = floor; reasons.push('floor'); }
  return atMostMaintenance({ kcal, deficit: Math.max(0, pyRound(t) - kcal), reasons }, t, floor);
}

/** A cut whose floor is at or above maintenance (a small, older or very
 * inactive person) is no cut: the target is maintenance, with the reason
 * 'floor_maint' in place of 'floor' (T-05, decided 10 Dec 2026). */
export function atMostMaintenance(energy, t, floor) {
  const maint = pyRound(t);
  if (floor < maint) return energy;
  const reasons = [...new Set([...energy.reasons.filter((r) => r !== 'floor' && r !== 'capped' && r !== 'no_pace'), 'floor_maint'])];
  return { ...energy, kcal: Math.min(energy.kcal, maint), deficit: 0, reasons };
}

/** Old two-argument form, kept for the drift maths: the lose-mode kcal. */
export function targetKcal(tdeeKcal, ratePerWeek, weightKg = Infinity, gender = 'male') {
  return energyTarget({ tdee: tdeeKcal, rate: ratePerWeek, weight: weightKg, gender }).kcal;
}

/** Carbs and fat for the kcal left after protein. Fat starts at 0.8 g/kg
 * and carbs fill the rest, up to 5 g/kg (the top of the 3-5 g/kg range for
 * people who train about an hour a day). Past that the extra goes to fat,
 * up to 35% of the day's kcal, and only then back to carbs, so a big
 * gainer no longer gets over 600 g of carbs. */
export function carbsAndFat(kcal, protein, refWeightKg) {
  const fat = pyRound(refWeightKg * FAT_G_PER_KG);
  const left = Math.max(kcal - protein * 4 - fat * 9, 0);
  const cap = refWeightKg * CARB_MAX_G_PER_KG;
  if (left / 4 <= cap) return { carbs: pyRound(left / 4), fat };
  const fatMax = Math.max(fat, Math.floor((kcal * FAT_MAX_SHARE) / 9));
  const fatTo = Math.min(fatMax, pyRound(fat + (left - cap * 4) / 9));
  return { carbs: pyRound(Math.max(kcal - protein * 4 - fatTo * 9, 0) / 4), fat: fatTo };
}

export function macroSplit(kcal, refWeightKg, mode = 'lose') {
  const protein = pyRound(refWeightKg * (PROTEIN_G_PER_KG[mode] ?? PROTEIN_G_PER_KG.lose));
  const { carbs, fat } = carbsAndFat(kcal, protein, refWeightKg);
  return { protein, carbs, fat, fiber: pyRound((kcal / 1000) * 14), kcal };
}

/** Problems with a goal before it is saved: ['bmi'] when the low goal
 * weight is under BMI 18.5 for this height. */
export function goalIssues(p, weightKg = null) {
  const out = [];
  if (p.height_cm && p.goal_weight_low_kg != null && p.goal_weight_low_kg / (p.height_cm / 100) ** 2 < MIN_BMI) out.push('bmi');
  // The goal and the way there must agree: losing to a weight above where
  // you are, or gaining to one below it, gives targets that pull the wrong
  // way (a surplus while the goal is 17 kg lighter).
  const dir = p.direction || 'lose';
  if (weightKg > 0 && dir === 'lose' && p.goal_weight_low_kg != null && p.goal_weight_low_kg > weightKg) out.push('loseAbove');
  if (weightKg > 0 && dir === 'gain' && p.goal_weight_high_kg != null && p.goal_weight_high_kg < weightKg) out.push('gainBelow');
  return out;
}

/** The lowest goal weight allowed for a height (BMI 18.5), to 0.5 kg up. */
export function minGoalWeight(heightCm) {
  return Math.ceil(MIN_BMI * (heightCm / 100) ** 2 * 2) / 2;
}

/** The earliest date the goal can be reached at the safe pace, from today
 * at this weight; null when already there or not losing. */
export function safeGoalDate(t) {
  if (!t || t.mode !== 'lose' || t.goal_weight == null || t.weight <= t.goal_weight || !t.tdee) return null;
  const perWeek = (maxDeficit(t.tdee, t.weight, t.share ?? MAX_DEFICIT_SHARE) * 7) / KCAL_PER_KG_FAT;
  const days = Math.ceil(((t.weight - t.goal_weight) / perWeek) * 7);
  return addDays(t.today, days);
}

export function targetRate(startWeight, goalMid, startDate, goalDate) {
  const days = daysBetween(startDate, goalDate);
  if (days <= 0) return null;
  return Math.round(((startWeight - goalMid) / days) * 7 * 1000) / 1000;
}

const goalWeightOf = (p) => (p.goal_weight_low_kg != null && p.goal_weight_high_kg != null ? (p.goal_weight_low_kg + p.goal_weight_high_kg) / 2 : null);

/** The weight the protein cap is counted on: the lowest one known of the
 * weigh-in, the goal and BMI 25 at this height; null when none is known. */
export function capRefWeight(weightKg, goalKg, heightCm) {
  const known = [weightKg, goalKg, heightCm > 0 ? CAP_REF_BMI * (heightCm / 100) ** 2 : null].filter((x) => x > 0);
  return known.length ? Math.min(...known) : null;
}

/** Is this target the person's own (T-04)? The plan's fallback numbers,
 * used while the profile can't produce one, are not shown as "your" target. */
export function isOwnTarget(target) {
  return Boolean(target) && target.source !== 'plan';
}

/** Targets plus how they were worked out; falls back to the plan's static band. */
export function macroTargets(data, nutrition, today) {
  const p = profileOf(data);
  const logs = data.body_logs;
  const current = logs.length ? logs[logs.length - 1].weight_kg : null;
  const start = p.start_weight_kg || (firstLogged(logs)?.weight_kg ?? null);
  const weight = current ?? start;
  const age = p.date_of_birth ? daysBetween(p.date_of_birth, today) / 365.25 : NaN;
  if (weight == null || !p.height_cm || !p.gender || !(age >= 10 && age <= 100)) {
    const m = nutrition.macro_targets;
    const kcal = pyRound(m.protein * 4 + m.carbs * 4 + m.fat * 9);
    // The safety gates hold here too (audit F2): the kidney answer or a
    // skipped check caps the plan's protein, counted on the lowest weight we
    // know (weigh-in, goal, BMI 25 at this height), else a reference weight.
    const ref = capRefWeight(weight, goalWeightOf(p), p.height_cm) ?? CAP_REF_KG;
    const protein = capProtein(data, m.protein, ref, today);
    if (protein >= m.protein) return { ...m, kcal, source: 'plan' };
    // Carbs take up the kcal it frees, up to 5 g/kg; then fat, up to 35% of
    // the day; anything past that is simply not eaten (kcal drop a little).
    const carbs = Math.max(m.carbs, Math.min(m.carbs + (m.protein - protein), Math.floor(ref * CARB_MAX_G_PER_KG)));
    const left = kcal - protein * 4 - carbs * 4 - m.fat * 9;
    const fatMax = Math.floor((FAT_MAX_SHARE * (protein + carbs) * 4) / ((1 - FAT_MAX_SHARE) * 9)); // 35% of the day it makes
    const fat = m.fat + Math.max(0, Math.min(Math.floor(left / 9), fatMax - m.fat));
    return { ...m, protein, carbs, fat, kcal: protein * 4 + carbs * 4 + fat * 9, gated: ['protein_cap'], source: 'plan' };
  }
  const hasGoal = p.goal_weight_low_kg != null && p.goal_weight_high_kg != null && p.goal_date;
  // The goal weight counts with or without a date (a reached goal never cuts).
  const goalMid = p.goal_weight_low_kg != null && p.goal_weight_high_kg != null ? (p.goal_weight_low_kg + p.goal_weight_high_kg) / 2 : null;
  // The pace is counted from the day this goal was set (logic test A4), not
  // from setup day. A goal date that has passed gives no pace: the safe one.
  const datePassed = Boolean(hasGoal && p.goal_date <= today);
  const goalStart = currentGoal(data)?.set_on || planStartOf(data, nutrition);
  const reached = goalMid != null && weight <= goalMid;
  // With no goal saved at all there is nothing to cut towards: maintenance.
  const rate = !currentGoal(data) && !hasGoal ? 0 : start != null && hasGoal && !datePassed ? targetRate(start, goalMid, goalStart, p.goal_date) : reached ? 0 : null;
  const b = bmr(weight, p.height_cm, age, p.gender);
  const activeAvg = data.settings?.health?.adaptive === true ? activeKcalAverage(data.health_daily, today) : null;
  const t = activeAvg != null ? watchTdee(b, activeAvg) : tdee(b, p.activity_level);
  const asked = goalDirection(data);
  // The safety check: no cut while no_deficit is on (or under 18).
  const mode = safeMode(data, asked, today);
  // Ramadan: at most 15% of TDEE, none with the no_fasting_deficit gate.
  const share = deficitShare(data, today, nutrition.max_deficit_share ?? MAX_DEFICIT_SHARE);
  const plain0 = energyTarget({ tdee: t, rate, weight, mode, gender: p.gender, share });
  const plain = datePassed && plain0.reasons.includes('no_pace') ? { ...plain0, reasons: plain0.reasons.map((r) => (r === 'no_pace' ? 'date_passed' : r)) } : plain0;
  // After a reached goal (MAINT-1): maintenance comes in weekly steps.
  // Not while a gate asks for no deficit at all (audit NUT-1): then it is
  // maintenance from today, not a step-up from the cut's kcal.
  const noCut = gateOn(data, 'no_deficit', today) || share === 0;
  const rev = mode === 'maintain' && !noCut && currentGoal(data)?.reverse ? reverseStatus(currentGoal(data).reverse, logs, t, today) : null;
  let energy = rev && !rev.done ? { kcal: rev.kcal, deficit: Math.max(0, pyRound(t) - rev.kcal), reasons: ['reverse'] } : plain;
  // The weekly target check's confirmed adjustments (TARGET-1), on a cut
  // only, never under the floor, and never past the safe deficit: the 25%
  // cap, or Ramadan's limit (audit NUT-4, decided 27 Nov 2026).
  const adjust = mode === 'lose' || mode === 'recomp' ? adjustTotal(data) : 0;
  if (adjust) {
    const floor = MIN_KCAL[p.gender] ?? MIN_KCAL.female;
    // Recomp keeps its own ceiling (15% of TDEE), a cut the 25% cap.
    const most = mode === 'recomp' ? Math.min(maxDeficit(t, weight, share), t * RECOMP_DEFICIT.high) : maxDeficit(t, weight, share);
    const limit = pyRound(t - most);
    // A raise (losing too fast) never goes past maintenance.
    const wanted = adjust > 0 ? Math.min(plain.kcal + adjust, Math.max(plain.kcal, pyRound(t))) : plain.kcal + adjust;
    const kcal = Math.max(floor, limit, wanted);
    const held = kcal > wanted && kcal === limit && limit > floor;
    energy = atMostMaintenance({ kcal, deficit: Math.max(0, pyRound(t) - kcal), reasons: [...new Set([...plain.reasons, ...(kcal === floor ? ['floor'] : []), ...(held ? ['capped'] : []), 'adjusted'])] }, t, floor);
  }
  // Breastfeeding (SAFE-2): milk takes about 400 kcal a day on top.
  const nursing = gateOn(data, 'nursing_extra', today);
  if (nursing) energy = { ...energy, kcal: energy.kcal + NURSING_KCAL, reasons: [...new Set([...energy.reasons, 'nursing'])] };
  const split = macroSplit(energy.kcal, goalMid ?? weight, mode);
  // The protein cap is counted on the lowest of the weight today, the goal
  // and BMI 25 at this height (a 150 kg man aiming for 90 kg gets 1.2 x 90
  // at most, not 180 g), and carbs and fat take up the rest.
  const protein = capProtein(data, split.protein, capRefWeight(weight, goalMid, p.height_cm), today);
  const capped = protein < split.protein;
  const gated = [...(mode !== asked ? ['no_deficit'] : []), ...(capped ? ['protein_cap'] : []), ...(nursing ? ['nursing_extra'] : [])];
  return {
    ...split,
    ...(capped ? { protein, ...carbsAndFat(energy.kcal, protein, goalMid ?? weight) } : {}),
    ...(gated.length ? { gated } : {}),
    source: activeAvg != null ? 'watch' : 'profile',
    mode,
    reasons: energy.reasons,
    deficit: energy.deficit,
    // The pace the deficit really gives, in kg a week.
    pace: Math.round(((energy.deficit * 7) / KCAL_PER_KG_FAT) * 100) / 100,
    goal_weight: goalMid,
    bmr: Math.round(b),
    tdee: Math.round(t),
    rate,
    weight,
    today,
    ...(share !== MAX_DEFICIT_SHARE ? { share } : {}),
    ...(activeAvg != null ? { active_avg: activeAvg } : {}),
    ...(ramadanActive(data, today) ? { ramadan: true } : {}),
    ...(rev ? { reverse: rev } : {}),
    ...(adjust ? { adjust } : {}),
  };
}

/** The target's macros for the rings on Profile: grams, and each one's
 * share of the calories (protein and carbs 4 kcal a gram, fat 9). */
export function macroShares({ protein = 0, carbs = 0, fat = 0 }) {
  const kcal = { protein: protein * 4, carbs: carbs * 4, fat: fat * 9 };
  const all = kcal.protein + kcal.carbs + kcal.fat;
  const ring = (key, grams) => ({ key, grams: Math.round(grams), share: all > 0 ? kcal[key] / all : 0 });
  return [ring('protein', protein), ring('carbs', carbs), ring('fat', fat)];
}
