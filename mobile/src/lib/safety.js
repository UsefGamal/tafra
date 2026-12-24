// The safety check (SAFE-1; PRODUCT.md "Stay safe"). One screen of yes/no
// questions at setup and in Settings. The answers are never stored: only
// the limits ("gates") they switch on. Skipping the check counts as gated,
// never as "all clear". Every gate is read through gateOn(), so one place
// decides what a gate means:
//
//   no_deficit          calories stay at maintenance, never a cut
//   no_fasting_deficit  no deficit while fasting in Ramadan (lib/ramadan.js)
//   protein_cap         protein at most 1.2 g per kg
//   beginner_only       beginner labels and easier sets only
//   needs_clearance     "check with your doctor first" note
//   pregnancy_safe      pregnancy swaps: nothing on the back or belly,
//                       no crunches, nothing head down (safeDay)
//   nursing_extra       about 400 kcal a day more while breastfeeding
//   steady_carbs        diabetes note on Meals: carbs spread over meals
//
// An injury also asks where it hurts (INJURY_AREAS); the exercises that load
// those spots are swapped by safeDay (content/safety_swaps.py, SAFE-2).
// "No jumping for now" (safety.low_impact) is a checkbox under the
// questions and a Settings switch, not a question: it swaps jumps for
// low-impact moves (the 'impact' table) and only a tick turns it on.
//
// Under 18 is worked out from the birth date every time, not from an
// answer, so it can't be skipped or go stale. Pure; safety.test.js.
import { addDays, daysBetween } from './dates.js';

export const SCREEN_VERSION = 1;
export const ADULT_YEARS = 18;
export const PROTEIN_CAP_G_PER_KG = 1.2;
export const GATES = ['no_deficit', 'no_fasting_deficit', 'protein_cap', 'beginner_only', 'needs_clearance', 'pregnancy_safe', 'nursing_extra', 'steady_carbs'];
// Gates that only a real "yes" switches on. They add food or change the
// exercises, which nobody should get from a skipped or blank question.
const ANSWER_ONLY = new Set(['pregnancy_safe', 'nursing_extra', 'steady_carbs']);
/** The limits a skipped check switches on: every gate but those. */
export const SKIP_GATES = GATES.filter((g) => !ANSWER_ONLY.has(g));
export const NURSING_KCAL = 400;
export const INJURY_AREAS = ['shoulder', 'elbow_wrist', 'lower_back', 'hip', 'knee', 'ankle'];

/** The questions, in the order asked. A "yes" switches on `gates` and the
 * `hides` switches (hide_weight, hide_kcal). The wording is in i18n under
 * safety.q.<key>. */
export const QUESTIONS = [
  // Not asked when the sex is male (a male answer is "no"). Asked when the
  // sex is female or not given, since then nobody can rule it out.
  { key: 'pregnant', gates: ['no_deficit', 'no_fasting_deficit', 'pregnancy_safe', 'beginner_only'], hides: [], notFor: ['male'] },
  { key: 'breastfeeding', gates: ['no_deficit', 'no_fasting_deficit', 'nursing_extra'], hides: [], notFor: ['male'] },
  { key: 'eating', gates: ['no_deficit'], hides: ['hide_weight', 'hide_kcal'] },
  { key: 'kidney', gates: ['protein_cap'], hides: [] },
  { key: 'heart', gates: ['needs_clearance', 'beginner_only'], hides: [] },
  { key: 'diabetes', gates: ['no_fasting_deficit', 'needs_clearance', 'steady_carbs'], hides: [] },
  { key: 'bp_meds', gates: ['needs_clearance'], hides: [] },
  { key: 'injury', gates: ['beginner_only'], hides: [] },
];

const allGates = (on) => Object.fromEntries(GATES.map((g) => [g, on && !ANSWER_ONLY.has(g)]));

/** The questions to ask someone of this sex ('male' | 'female' | null).
 * Pregnancy and breastfeeding are never asked of a man. */
export function questionsFor(gender) {
  return QUESTIONS.filter((q) => !(q.notFor || []).includes(gender));
}

/** Every question for this sex answered yes or no? */
export function answeredAll(answers, gender = null) {
  return questionsFor(gender).every((q) => typeof answers?.[q.key] === 'boolean');
}

/** What the answers switch on: { gates, hides }. A question asked but left
 * without an answer counts as "yes" (skipped = gated); a question not asked
 * of this sex counts as "no". */
export function screeningResult(answers = {}, gender = null) {
  const gates = allGates(false);
  const hides = [];
  for (const q of questionsFor(gender)) {
    if (answers?.[q.key] === false) continue;
    const yes = answers?.[q.key] === true;
    for (const g of q.gates) if (yes || !ANSWER_ONLY.has(g)) gates[g] = true;
    for (const h of q.hides) if (!hides.includes(h)) hides.push(h);
  }
  return { gates, hides };
}

/** Save the check. Only flags land in the data. The hide switches are the
 * person's own: the check can turn them on, never off. */
export function applyScreening(data, answers, today, gender = data?.profile?.gender ?? null) {
  const { gates, hides } = screeningResult(answers, gender);
  const old = data.safety || {};
  const next = { ...old, screen_version: SCREEN_VERSION, screened_on: today, skipped: false, gates: { ...(old.gates || {}), ...gates } };
  if (gender === 'male') next.screened_as = 'male'; else delete next.screened_as;
  // Where an injury hurts: kept only with a "yes" to the injury question.
  const areas = answers?.injury === true ? injuryAreas(answers.injury_areas) : [];
  if (areas.length) next.injury_areas = areas; else delete next.injury_areas;
  if (answers?.injury === true && !areas.length) next.injury_no_spot = true; else delete next.injury_no_spot;
  // No jumping: only a tick turns it on; answering again without it clears it.
  if (answers?.low_impact === true) next.low_impact = true; else delete next.low_impact;
  for (const h of hides) next[h] = true;
  if (!gates.needs_clearance) delete next.clearance_seen;
  // The birth question belongs to the breastfeeding answer, and a pregnancy
  // since then makes an old answer wrong.
  if (!gates.nursing_extra || gates.pregnancy_safe || old.gates?.pregnancy_safe) { delete next.recent_birth; delete next.recent_birth_until; }
  return { ...data, safety: next };
}

/** Known injury areas, in INJURY_AREAS order, no repeats. */
export function injuryAreas(list) {
  const on = new Set(Array.isArray(list) ? list : []);
  return INJURY_AREAS.filter((a) => on.has(a));
}

/** What the plan's day needs changing for: 'pregnancy', the injury
 * areas, in the order content/safety_swaps.py lists them, then 'impact'
 * when "No jumping for now" is on. */
export function swapLimits(data, today) {
  return [
    ...(gateOn(data, 'pregnancy_safe', today) ? ['pregnancy'] : []),
    ...injuryAreas(data?.safety?.injury_areas),
    ...(lowImpact(data) ? ['impact'] : []),
  ];
}

/** Is "No jumping for now" on? */
export function lowImpact(data) {
  return data?.safety?.low_impact === true;
}

/** The Settings switch for "No jumping for now". Off deletes the key, so
 * older data and "off" look the same. */
export function setLowImpact(data, on) {
  const { low_impact: _drop, ...rest } = data.safety || {};
  return { ...data, safety: on ? { ...rest, low_impact: true } : rest };
}

/** Is this move a jump (the 'impact' table names it)? Its swap is then
 * labelled "Low-impact version", whichever limit made it. */
function isJump(name, swaps) {
  return Boolean(swaps?.impact?.[name]);
}

/** The safe swap for `name` among the limits' tables: the first option
 * that isn't `taken` and isn't unsafe itself, or null. */
function pickSwap(tables, name, taken) {
  const flagged = (n) => tables.some(([, t]) => t[n]);
  return tables.flatMap(([, t]) => t[name] || []).find((o) => !taken.has(o) && !flagged(o)) || null;
}

/** An interval move list (presets, content/interval_program.py) as it is
 * safe to do: each move that loads a limit swapped as in safeDay, or left
 * out when there is no safe one. { moves, changes }, changes as in
 * safeDay. Intervals has no plan day, so this is its safeDay. */
export function safeMoves(data, moves, today, swaps) {
  const list = Array.isArray(moves) ? moves : [];
  const limits = swapLimits(data, today);
  if (!limits.length || !swaps) return { moves: list, changes: [] };
  const tables = limits.map((why) => [why, swaps[why] || {}]);
  const out = [];
  const changes = [];
  for (const name of list) {
    const hit = tables.find(([, t]) => t[name]);
    if (!hit) { if (!out.includes(name)) out.push(name); continue; }
    const to = pickSwap(tables, name, new Set([...out, ...list]));
    changes.push({ from: name, to, why: hit[0], ...(to && isJump(name, swaps) ? { low_impact: true } : {}) });
    if (to) out.push(to);
  }
  return { moves: out, changes };
}

/** The day as it is safe to train: gentler sets (gentleDay), then each
 * exercise that loads a limit swapped for the first safer one not already
 * in the day, or left out when there is none. `swaps` is content's
 * training.safety_swaps.swaps. The changes are listed in
 * `safety_changes` ({ from, to | null, why }) for the screen to show. */
export function safeDay(data, day, today, swaps) {
  const gentle = gentleDay(data, day, today);
  const limits = swapLimits(data, today);
  if (!gentle || !limits.length || !swaps) return gentle;
  const tables = limits.map((why) => [why, swaps[why] || {}]);
  // Unsafe for any limit that's on: a swap must clear all of them.
  const changes = [];
  const exercises = [];
  for (const e of gentle.exercises) {
    const hit = tables.find(([, t]) => t[e.name]);
    if (!hit) { exercises.push(e); continue; }
    const to = pickSwap(tables, e.name, new Set([...exercises, ...gentle.exercises].map((x) => x.name)));
    const jump = Boolean(to) && isJump(e.name, swaps);
    changes.push({ from: e.name, to, why: hit[0], ...(jump ? { low_impact: true } : {}) });
    if (!to) continue;
    // The original's note, video and alternative are about the original
    // ("Land softly"), so they go, as in tweaks.js.
    exercises.push({ ...e, name: to, safety_swap: e.name, video: null, note: null, alternative: null, ...(jump ? { low_impact: true } : {}) });
  }
  if (!changes.length) return gentle;
  const focus = focusAfterJumps(gentle.focus, changes);
  return { ...gentle, exercises, safety_changes: changes, ...(focus !== gentle.focus ? { focus } : {}) };
}

/** The day's focus line with each swapped jump named as its low-impact
 * version ("Lunges, star jumps" -> "Lunges, bear planks"). A plain "jumps"
 * left over takes the first swap's name. Other swaps leave it alone. */
export function focusAfterJumps(focus, changes) {
  if (typeof focus !== 'string' || !focus) return focus;
  const jumps = (changes || []).filter((c) => c.low_impact && c.to);
  if (!jumps.length) return focus;
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const as = (match, to, plural) => {
    const word = to.toLowerCase() + (plural ? 's' : '');
    return /^[A-Z]/.test(match) ? word[0].toUpperCase() + word.slice(1) : word;
  };
  let out = focus;
  for (const c of jumps) out = out.replace(new RegExp(`\\b${esc(c.from)}(s?)\\b`, 'gi'), (m, s) => as(m, c.to, Boolean(s)));
  return out.replace(/\bjump(s?)\b/gi, (m, s) => as(m, jumps[0].to, Boolean(s)));
}

/** Does this exercise load a limit that is on (pregnancy, an injury
 * area)? The limit's name, or null. For swaps picked during a workout,
 * which come after safeDay (audit TRN-8). */
export function unsafeFor(data, name, today, swaps) {
  if (!swaps || !name) return null;
  for (const why of swapLimits(data, today)) if (swaps[why]?.[name]) return why;
  return null;
}

/** After the sex in Profile changes from male: the check answered as a man
 * never asked about pregnancy, so it is asked again on the next open. */
export function recheckForSex(data) {
  const s = data?.safety;
  if (s?.screened_as !== 'male' || data?.profile?.gender === 'male') return data;
  const { screened_as: _drop, ...rest } = s;
  return { ...data, safety: { ...rest, screen_version: null } };
}

/** "Not now": every limit on and calories hidden (kcalHidden), until the
 * check is done. */
export function skipScreening(data, today) {
  const old = data.safety || {};
  return { ...data, safety: { ...old, screen_version: SCREEN_VERSION, screened_on: today, skipped: true, gates: { ...(old.gates || {}), ...allGates(true) } } };
}

/** Are calorie numbers hidden? By the person's switch, or while the check
 * is skipped (flagged or unscreened people see no kcal). */
export function kcalHidden(data) {
  return data?.safety?.hide_kcal === true || data?.safety?.skipped === true;
}

/** Has this data never met the check (older installs, older backups)? The
 * app then asks before anything else. First-time setup asks it itself. */
export function needsScreening(data) {
  return Boolean(data) && data.safety?.screen_version == null;
}

/** Under 18 today, from the profile's birth date. False when unknown. */
export function isMinorNow(data, today) {
  const dob = data?.profile?.date_of_birth;
  if (!dob || !today) return false;
  const age = daysBetween(dob, today) / 365.25;
  return age >= 0 && age < ADULT_YEARS;
}

/** Is this limit on today? Under 18 switches on no_deficit and
 * beginner_only whatever the answers were. */
export function gateOn(data, gate, today) {
  if (data?.safety?.gates?.[gate] === true) return true;
  return (gate === 'no_deficit' || gate === 'beginner_only') && isMinorNow(data, today);
}

/** "Anything changed?" (T-21): safety answers don't last for ever. Ask
 * again after a break of RECHECK_BREAK_DAYS or more that began after the
 * last answers, and when the answers are RECHECK_DAYS (about 6 months)
 * old. `away` is the days since the last workout (lib/comeback.js), or
 * null. Nothing is locked meanwhile: every limit already on stays on.
 * @returns {'break' | 'age' | null} */
export const RECHECK_BREAK_DAYS = 28;
export const RECHECK_DAYS = 182;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
export function recheckDue(data, today, away = null) {
  if (needsScreening(data) || data?.settings?.recheck_seen === today) return null;
  const on = data?.safety?.screened_on;
  if (!ISO_DAY.test(on || '') || !today) return null;
  const since = daysBetween(on, today);
  if (since < 0) return null;
  if (away != null && away >= RECHECK_BREAK_DAYS && since >= away) return 'break';
  if (since >= RECHECK_DAYS) return 'age';
  return null;
}

/** Set the injury areas straight from a pain note (T-22 "Set a limit"):
 * swaps then keep moves that load them out of the plan, as if picked in
 * the safety check. Nothing else changes. */
export function setInjuryAreas(data, areas) {
  const next = { ...(data.safety || {}) };
  const list = injuryAreas(areas);
  if (list.length) { next.injury_areas = list; delete next.injury_no_spot; } else delete next.injury_areas;
  return { ...data, safety: next };
}

/** "Not today" on the re-check line: back tomorrow. */
export function hideRecheck(data, today) {
  return { ...data, settings: { ...(data.settings || {}), recheck_seen: today } };
}

/** "Nothing changed": the same answers, dated today. */
export function confirmScreening(data, today) {
  if (!data?.safety) return data;
  return { ...data, safety: { ...data.safety, screened_on: today } };
}

/** The Ramadan health note (T-17): which line Settings > Ramadan shows when
 * the safety check said pregnant, breastfeeding, diabetes, kidney or an
 * eating issue (or was skipped, which counts as yes). The check keeps only
 * the gates, so they stand in for the answers. 'no_deficit' adds that the
 * app keeps no deficit while fasting. Null for everyone else. It only
 * advises; it never stops anyone fasting.
 * @returns {'doctor' | 'doctor_no_deficit' | 'skipped' | null} */
// needs_clearance adds the heart and blood-pressure medicine answers
// (panel review): both are classic reasons to ask a doctor about fasting.
export const RAMADAN_NOTE_GATES = ['pregnancy_safe', 'nursing_extra', 'steady_carbs', 'protein_cap', 'no_deficit', 'no_fasting_deficit', 'needs_clearance'];
export function ramadanHealthNote(data) {
  // A skipped check has no answers to point at: its own line.
  if (data?.safety?.skipped === true) return 'skipped';
  const g = data?.safety?.gates || {};
  if (!RAMADAN_NOTE_GATES.some((k) => g[k] === true)) return null;
  // With calories hidden (the eating answer) the line says nothing about them.
  if (kcalHidden(data)) return 'doctor';
  return g.no_deficit === true || g.no_fasting_deficit === true ? 'doctor_no_deficit' : 'doctor';
}

/** The gates that keep a person on a beginner routine: beginner_only, a
 * doctor's OK still to come, or pregnancy. */
export const BEGINNER_GATES = ['beginner_only', 'needs_clearance', 'pregnancy_safe'];

/** Is this person only ever given or offered a beginner routine? */
export function beginnerOnlyOn(data, today) {
  return BEGINNER_GATES.some((g) => gateOn(data, g, today));
}

// Someone who told the check they are breastfeeding may have just given
// birth, and the check never asks when. The workout generator asks once
// ("Did you give birth in the last 12 weeks?"): a yes keeps its workouts
// gentle until safety.recent_birth_until, a no is safety.recent_birth
// false. Not answered counts as yes.
export const AFTER_BIRTH_DAYS = 84;

/** Did this person give birth in the last 12 weeks? 'no', 'yes' or 'ask'
 * (breastfeeding, never answered: treat as yes). */
export function recentBirth(data, today) {
  if (!gateOn(data, 'nursing_extra', today)) return 'no';
  const s = data.safety || {};
  if (s.recent_birth_until) return today < s.recent_birth_until ? 'yes' : 'no';
  return s.recent_birth === false ? 'no' : 'ask';
}

/** Keep the answer. The date is 12 weeks from today: the longest it can be. */
export function answerRecentBirth(data, yes, today) {
  const { recent_birth: _a, recent_birth_until: _b, ...rest } = data.safety || {};
  return { ...data, safety: { ...rest, ...(yes ? { recent_birth_until: addDays(today, AFTER_BIRTH_DAYS) } : { recent_birth: false }) } };
}

/** "Yes" to the injury question with no spot picked. Nothing can be swapped
 * until the spot is known. The check keeps that as injury_no_spot; from
 * before it did, only that answer switched on beginner_only by itself (the
 * heart answer brings needs_clearance along, pregnancy pregnancy_safe). */
export function injuryWithoutSpot(data) {
  const s = data?.safety;
  if (s?.injury_no_spot === true) return !injuryAreas(s.injury_areas).length;
  const g = s?.gates || {};
  return g.beginner_only === true && !s.skipped && !g.needs_clearance && !g.pregnancy_safe && !injuryAreas(s.injury_areas).length;
}

/** The limits that are on today, in GATES order. */
export function gatesOn(data, today) {
  return GATES.filter((g) => gateOn(data, g, today));
}

/** The goal direction the calorie maths may use: a cut (lose, recomp)
 * becomes 'maintain' while no_deficit is on. */
export function safeMode(data, mode, today) {
  return (mode === 'lose' || mode === 'recomp') && gateOn(data, 'no_deficit', today) ? 'maintain' : mode;
}

/** Goal directions Profile may offer today. */
export function allowedDirections(data, directions, today) {
  return gateOn(data, 'no_deficit', today) ? directions.filter((d) => d !== 'lose' && d !== 'recomp') : directions;
}

/** Protein in grams after the cap, when the cap is on. */
export function capProtein(data, proteinG, weightKg, today) {
  if (!gateOn(data, 'protein_cap', today) || !(weightKg > 0)) return proteinG;
  return Math.min(proteinG, Math.round(weightKg * PROTEIN_CAP_G_PER_KG));
}

export const GENTLE_RIR = 3;

/** Reps left in the tank, never under 3: '1-2' -> '3', '2-4' -> '3-4',
 * none -> '3'. So no set is taken close to failure. */
export function gentleRir(rir) {
  const nums = String(rir ?? '').match(/\d+/g)?.map(Number) || [];
  if (!nums.length) return String(GENTLE_RIR);
  const lo = Math.max(GENTLE_RIR, nums[0]);
  const hi = Math.max(lo, nums[nums.length - 1]);
  return lo === hi ? String(lo) : `${lo}-${hi}`;
}

/** A plan day as it is shown and run while beginner_only is on: every
 * exercise stops at least 3 reps short of failure. The saved plan is not
 * changed. */
export function gentleDay(data, day, today) {
  if (!day || !gateOn(data, 'beginner_only', today)) return day;
  return { ...day, gentle: true, exercises: day.exercises.map((e) => ({ ...e, rir: gentleRir(e.rir) })) };
}

/** May the app cheer a lower weight (badges, "kg down")? Not while weight
 * is hidden or a cut is off. */
export function celebratesWeightLoss(data, today) {
  return data?.safety?.hide_weight !== true && !gateOn(data, 'no_deficit', today);
}

/** Are weight-loss rewards (the 5 kg badge and quest) on? Only for a lose
 * goal, and never while weight is hidden or a cut is off (REW-1).
 * `direction` is the current goal's direction. */
export function rewardsWeightLoss(data, direction, today) {
  return direction === 'lose' && celebratesWeightLoss(data, today);
}

/** Show the "check with your doctor" note? Until the person says they have. */
export function showClearance(data, today) {
  return gateOn(data, 'needs_clearance', today) && data?.safety?.skipped !== true && data?.safety?.clearance_seen !== true;
}

/** How the Intervals screen may run today (audit Q187): 'clearance'
 * while the "check with your doctor" note is still open (no hard
 * intervals until the person says they have checked), 'gentle' while
 * beginner_only or needs_clearance is on (shorter work, as much rest),
 * else null. The plan does the same with gentleDay and the Today note. */
export function intervalGate(data, today) {
  if (showClearance(data, today)) return 'clearance';
  return gateOn(data, 'beginner_only', today) || gateOn(data, 'needs_clearance', today) ? 'gentle' : null;
}

/** The data the Intervals screen checks its moves with: while sets are
 * gentle (or held for the doctor note), jumps go too, as if "No jumping
 * for now" were on (coach review, PR #305). Only for checking: never
 * saved. */
export function intervalSafetyData(data, today) {
  if (!intervalGate(data, today) || lowImpact(data)) return data;
  return { ...data, safety: { ...(data.safety || {}), low_impact: true } };
}

export function markClearanceSeen(data) {
  return { ...data, safety: { ...(data.safety || {}), clearance_seen: true } };
}

/** The person's own switches (Settings): 'hide_weight' | 'hide_kcal'. */
export function setHide(data, key, on) {
  if (key !== 'hide_weight' && key !== 'hide_kcal') return data;
  return { ...data, safety: { ...(data.safety || {}), [key]: Boolean(on) } };
}

/** One word for the Settings row: 'none' (never asked), 'skipped',
 * 'limits' (answered, some limit on) or 'clear'. */
export function screeningState(data, today) {
  if (needsScreening(data)) return 'none';
  if (data.safety?.skipped) return 'skipped';
  // No jumping and injury swaps are limits too, not only the gates.
  return gatesOn(data, today).length || swapLimits(data, today).length ? 'limits' : 'clear';
}
