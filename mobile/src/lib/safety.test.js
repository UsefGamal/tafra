import assert from 'node:assert/strict';
import { test } from 'node:test';

import { emptyData } from './data.js';
import { macroTargets, saveProfile } from './macros.js';
import {
  intervalGate, intervalSafetyData,
  GATES, SKIP_GATES, PROTEIN_CAP_G_PER_KG, QUESTIONS, SCREEN_VERSION, allowedDirections, answeredAll, applyScreening, capProtein,
  celebratesWeightLoss, gateOn, gentleDay, gentleRir, gatesOn, isMinorNow, kcalHidden, markClearanceSeen, needsScreening, safeMode,
  NURSING_KCAL, focusAfterJumps, lowImpact, questionsFor, recheckForSex, safeDay, safeMoves, setInjuryAreas, setLowImpact, swapLimits, unsafeFor, screeningResult, screeningState, setHide, showClearance, skipScreening,
  answerRecentBirth, injuryWithoutSpot, recentBirth,
} from './safety.js';
import { content } from './testContent.js';

const TODAY = '2026-11-12';
const NO = Object.fromEntries(QUESTIONS.map((q) => [q.key, false]));
const adult = (over = {}) => ({
  ...emptyData(content),
  profile: { gender: 'male', date_of_birth: '1990-06-01', height_cm: 180, activity_level: 'moderate' },
  goals: [{ id: 'g1', set_on: '2026-10-01', direction: 'lose', start_weight_kg: 90, target_low_kg: 79, target_high_kg: 81, target_date: '2027-03-01', ended_on: null }],
  body_logs: [{ log_date: '2026-11-10', weight_kg: 90 }],
  diet: { mode: 'plan', plan_start_date: '2026-10-01', ramadan: { from: null, to: null } },
  ...over,
});

test('every question names real gates and hide switches', () => {
  assert.equal(QUESTIONS.length, 8);
  for (const q of QUESTIONS) {
    for (const g of q.gates) assert.ok(GATES.includes(g), `${q.key}: ${g}`);
    for (const h of q.hides) assert.ok(['hide_weight', 'hide_kcal'].includes(h));
    assert.ok(q.gates.length + q.hides.length > 0);
  }
  for (const g of GATES) assert.ok(QUESTIONS.some((q) => q.gates.includes(g)), `${g} can be switched on`);
});

test('all no: nothing on; a yes switches on its gates; no answer counts as yes', () => {
  assert.deepEqual(screeningResult(NO), { gates: Object.fromEntries(GATES.map((g) => [g, false])), hides: [] });
  const preg = screeningResult({ ...NO, pregnant: true });
  assert.equal(preg.gates.no_deficit, true);
  assert.equal(preg.gates.no_fasting_deficit, true);
  assert.equal(preg.gates.protein_cap, false);
  assert.deepEqual(screeningResult({ ...NO, eating: true }).hides, ['hide_weight', 'hide_kcal']);
  assert.equal(screeningResult({ ...NO, kidney: true }).gates.protein_cap, true);
  const missing = { ...NO };
  delete missing.heart;
  assert.equal(screeningResult(missing).gates.needs_clearance, true);
  assert.equal(answeredAll(missing), false);
  assert.equal(answeredAll(NO), true);
  assert.deepEqual(Object.keys(screeningResult({}).gates).filter((g) => screeningResult({}).gates[g]), SKIP_GATES, 'no answers at all: every limit on, nothing that only a yes gives');
});

test('pregnancy and breastfeeding are never asked of a man', () => {
  const keys = (g) => questionsFor(g).map((q) => q.key);
  assert.ok(!keys('male').includes('pregnant'));
  assert.ok(keys('female').includes('pregnant'));
  assert.ok(keys(null).includes('pregnant'), 'sex not given: still asked');
  assert.equal(keys('male').length, QUESTIONS.length - 2);
  assert.ok(!keys('male').includes('breastfeeding') && keys('female').includes('breastfeeding'));
  const man = { ...NO };
  delete man.pregnant;
  delete man.breastfeeding;
  assert.equal(answeredAll(man, 'male'), true, 'a man answering the six others is done');
  assert.equal(answeredAll(man, 'female'), false);
  assert.equal(answeredAll(man), false);
  assert.equal(screeningResult(man, 'male').gates.no_deficit, false, 'not asked counts as no');
  assert.equal(screeningResult(man, 'female').gates.no_deficit, true, 'asked and unanswered counts as yes');
  assert.equal(screeningResult({ ...NO, pregnant: true }, 'male').gates.no_deficit, false, 'a stray answer from a man is ignored');
});

test('the check uses the profile sex, and a switch away from male asks again', () => {
  const man = { ...NO };
  delete man.pregnant;
  delete man.breastfeeding;
  const d = applyScreening(adult(), man, TODAY);
  assert.equal(gateOn(d, 'no_deficit', TODAY), false);
  assert.equal(d.safety.screened_as, 'male');
  const woman = adult({ profile: { ...adult().profile, gender: 'female' } });
  assert.equal(applyScreening(woman, man, TODAY).safety.gates.no_deficit, true, 'a woman who left it out is gated');
  assert.equal(applyScreening(woman, NO, TODAY).safety.screened_as, undefined);
  assert.equal(recheckForSex(d), d, 'still male: nothing changes');
  const switched = recheckForSex({ ...d, profile: { ...d.profile, gender: 'female' } });
  assert.equal(needsScreening(switched), true);
  assert.equal(switched.safety.screened_as, undefined);
  assert.equal(switched.safety.gates.no_deficit, false, 'limits stay until answered again');
});

test('only flags are stored, never the answers', () => {
  const d = applyScreening(adult(), { ...NO, kidney: true, eating: true }, TODAY);
  assert.equal(d.safety.screen_version, SCREEN_VERSION);
  assert.equal(d.safety.screened_on, TODAY);
  assert.equal(d.safety.skipped, false);
  assert.equal(d.safety.hide_weight, true);
  assert.equal(d.safety.hide_kcal, true);
  const text = JSON.stringify(d.safety);
  for (const q of QUESTIONS) assert.ok(!text.includes(`"${q.key}"`), `${q.key} is not in the data`);
  assert.equal(needsScreening(d), false);
  assert.equal(needsScreening(adult()), true);
  assert.equal(needsScreening(null), false);
});

test('a later all-clear switches the gates off but leaves the hide switches alone', () => {
  let d = applyScreening(adult(), { ...NO, eating: true }, TODAY);
  d = applyScreening(d, NO, TODAY);
  assert.deepEqual(gatesOn(d, TODAY), []);
  assert.equal(d.safety.hide_weight, true, "the person's own switch stays");
  assert.equal(setHide(d, 'hide_weight', false).safety.hide_weight, false);
  assert.equal(setHide(d, 'gates', true), d);
});

test('skipped is gated: every limit on and kcal hidden, until the check is done', () => {
  const d = skipScreening(adult(), TODAY);
  assert.deepEqual(gatesOn(d, TODAY), SKIP_GATES);
  assert.ok(!gatesOn(d, TODAY).includes('nursing_extra'), 'skipping never adds food');
  assert.equal(kcalHidden(d), true);
  assert.equal(screeningState(d, TODAY), 'skipped');
  assert.equal(showClearance(d, TODAY), false, 'no doctor note for someone who only skipped');
  const done = applyScreening(d, NO, TODAY);
  assert.equal(kcalHidden(done), false);
  assert.equal(screeningState(done, TODAY), 'clear');
  assert.equal(screeningState(adult(), TODAY), 'none');
  assert.equal(screeningState(applyScreening(adult(), { ...NO, injury: true }, TODAY), TODAY), 'limits');
  assert.equal(screeningState(setLowImpact(done, true), TODAY), 'limits', 'No jumping alone is a limit');
  assert.equal(screeningState({ ...done, safety: { ...done.safety, injury_areas: ['knee'] } }, TODAY), 'limits');
});

test('no_deficit: a cut becomes maintenance in the calorie maths', () => {
  const open = applyScreening(adult({ profile: { ...adult().profile, gender: 'female' } }), NO, TODAY);
  const cut = macroTargets(open, content.nutrition, TODAY);
  assert.equal(cut.mode, 'lose');
  assert.ok(cut.deficit > 0);
  assert.equal(cut.gated, undefined);
  const gated = macroTargets(applyScreening(adult({ profile: { ...adult().profile, gender: 'female' } }), { ...NO, pregnant: true }, TODAY), content.nutrition, TODAY);
  assert.equal(gated.mode, 'maintain');
  assert.equal(gated.deficit, 0);
  assert.equal(gated.kcal, cut.tdee);
  assert.deepEqual(gated.gated, ['no_deficit']);
  assert.equal(safeMode(open, 'gain', TODAY), 'gain');
  assert.equal(safeMode(skipScreening(adult(), TODAY), 'recomp', TODAY), 'maintain');
  assert.deepEqual(allowedDirections(skipScreening(adult(), TODAY), ['lose', 'recomp', 'maintain', 'gain'], TODAY), ['maintain', 'gain']);
  assert.deepEqual(allowedDirections(open, ['lose', 'gain'], TODAY), ['lose', 'gain']);
});

test('data that never met the check keeps its numbers until it is asked', () => {
  // The app asks before anything else (needsScreening), so this state is
  // never used for long; Yusuf's own numbers must not move on an update.
  const m = macroTargets(adult(), content.nutrition, TODAY);
  assert.equal(m.mode, 'lose');
  assert.equal(m.gated, undefined);
});

test('protein cap: at most 1.2 g per kg of the lowest of weight, goal and BMI 25, carbs take the rest', () => {
  const open = macroTargets(applyScreening(adult(), NO, TODAY), content.nutrition, TODAY);
  const capped = macroTargets(applyScreening(adult(), { ...NO, kidney: true }, TODAY), content.nutrition, TODAY);
  // 90 kg today, goal 79-81 kg, BMI 25 at 180 cm is 81 kg: the goal's 80 kg counts.
  assert.equal(capped.protein, Math.round(80 * PROTEIN_CAP_G_PER_KG));
  assert.ok(capped.protein < open.protein);
  assert.equal(capped.kcal, open.kcal);
  assert.ok(capped.carbs > open.carbs);
  assert.ok(Math.abs(capped.protein * 4 + capped.carbs * 4 + capped.fat * 9 - capped.kcal) <= 4);
  assert.deepEqual(capped.gated, ['protein_cap']);
  assert.equal(capProtein(open, 200, 90, TODAY), 200);
  assert.equal(capProtein(skipScreening(adult(), TODAY), 50, 90, TODAY), 50, 'never raises protein');
  assert.equal(capProtein(skipScreening(adult(), TODAY), 200, null, TODAY), 200);
});

test('under 18 is worked out from the birth date, whatever the answers', () => {
  const teen = applyScreening(adult({ profile: { gender: 'male', date_of_birth: '2010-01-01', height_cm: 170, activity_level: 'moderate' } }), NO, TODAY);
  assert.equal(isMinorNow(teen, TODAY), true);
  assert.equal(gateOn(teen, 'no_deficit', TODAY), true);
  assert.equal(gateOn(teen, 'beginner_only', TODAY), true);
  assert.equal(gateOn(teen, 'protein_cap', TODAY), false);
  assert.equal(macroTargets(teen, content.nutrition, TODAY).mode, 'maintain');
  assert.equal(isMinorNow(teen, '2028-01-02'), false, 'the gate lifts on the 18th birthday');
  assert.equal(isMinorNow(adult(), TODAY), false);
  assert.equal(isMinorNow({ profile: null }, TODAY), false);
  // Profile can't save a cut for an under-18 (age re-checked on save).
  const saved = saveProfile(adult(), { date_of_birth: '2010-01-01', direction: 'lose' }, TODAY);
  assert.equal(saved.goals.at(-1).direction, 'maintain');
  assert.equal(saveProfile(adult(), { date_of_birth: '2010-01-01', direction: 'gain' }, TODAY).goals.at(-1).direction, 'gain');
  assert.equal(saveProfile(adult(), { direction: 'recomp' }, TODAY).goals.at(-1).direction, 'recomp');
});

test('weight loss is not cheered while weight is hidden or a cut is off', () => {
  const open = applyScreening(adult(), NO, TODAY);
  assert.equal(celebratesWeightLoss(open, TODAY), true);
  assert.equal(celebratesWeightLoss(setHide(open, 'hide_weight', true), TODAY), false);
  assert.equal(celebratesWeightLoss(applyScreening(adult({ profile: { ...adult().profile, gender: 'female' } }), { ...NO, pregnant: true }, TODAY), TODAY), false);
});

test('the doctor note shows until the person says they have checked', () => {
  const d = applyScreening(adult(), { ...NO, bp_meds: true }, TODAY);
  assert.equal(showClearance(d, TODAY), true);
  const seen = markClearanceSeen(d);
  assert.equal(showClearance(seen, TODAY), false);
  assert.equal(showClearance(applyScreening(seen, { ...NO, heart: true }, TODAY), TODAY), false, 'stays answered while still flagged');
  const cleared = applyScreening(seen, NO, TODAY);
  assert.equal(cleared.safety.clearance_seen, undefined);
  assert.equal(showClearance(applyScreening(adult(), NO, TODAY), TODAY), false);
});

test('beginner_only: every set stops at least 3 reps short of failure', () => {
  assert.equal(gentleRir('1-2'), '3');
  assert.equal(gentleRir('2-4'), '3-4');
  assert.equal(gentleRir('0'), '3');
  assert.equal(gentleRir(4), '4');
  assert.equal(gentleRir(null), '3');
  assert.equal(gentleRir(''), '3');
  const day = { key: 'a', exercises: [{ name: 'Squat', sets: 3, reps: '8-10', rir: '1-2' }, { name: 'Plank', sets: 2, reps: '30s' }] };
  const open = applyScreening(adult(), NO, TODAY);
  assert.equal(gentleDay(open, day, TODAY), day);
  const g = gentleDay(applyScreening(adult(), { ...NO, injury: true }, TODAY), day, TODAY);
  assert.deepEqual(g.exercises.map((e) => e.rir), ['3', '3']);
  assert.equal(g.gentle, true);
  assert.equal(day.exercises[0].rir, '1-2', 'the plan itself is untouched');
  assert.equal(gentleDay(open, null, TODAY), null);
});

// SAFE-2: what a "yes" changes in the plan, not only a note.
const SWAPS = content.training.safety_swaps.swaps;
const day = (...names) => ({ key: 'x', label: 'Day', exercises: names.map((name) => ({ name, sets: 3, reps: '8-10', rir: '1-2' })) });
const her = (over = {}) => adult({ profile: { ...adult().profile, gender: 'female' }, ...over });

test('pregnancy swaps moves on the back, crunches and head-down moves, and sets stop 3 short', () => {
  const d = applyScreening(her(), { ...NO, pregnant: true }, TODAY);
  assert.equal(gateOn(d, 'pregnancy_safe', TODAY), true);
  const out = safeDay(d, day('Bench Press', 'Cable Crunch', 'Lat Pulldown'), TODAY, SWAPS);
  assert.deepEqual(out.exercises.map((e) => e.name), ['Incline Dumbbell Press', 'Pallof Press', 'Lat Pulldown']);
  assert.equal(out.exercises[0].safety_swap, 'Bench Press');
  assert.equal(out.exercises[0].sets, 3, 'sets and reps stay');
  assert.ok(out.exercises.every((e) => e.rir === '3'), 'gentler sets');
  assert.deepEqual(out.safety_changes[0], { from: 'Bench Press', to: 'Incline Dumbbell Press', why: 'pregnancy' });
});

test('a swap never doubles a move already in the day; none left means it is left out', () => {
  const d = applyScreening(her(), { ...NO, pregnant: true }, TODAY);
  const out = safeDay(d, day('Bench Press', 'Incline Dumbbell Press'), TODAY, SWAPS);
  assert.deepEqual(out.exercises.map((e) => e.name), ['30° Incline DB Press', 'Incline Dumbbell Press']);
  const ankle = applyScreening(adult(), { ...NO, injury: true, injury_areas: ['ankle'] }, TODAY);
  const left = safeDay(ankle, day('Back Squat', 'Standing Calf Raise'), TODAY, SWAPS);
  assert.deepEqual(left.exercises.map((e) => e.name), ['Back Squat']);
  assert.deepEqual(left.safety_changes, [{ from: 'Standing Calf Raise', to: null, why: 'ankle' }]);
});

test('injury areas swap what loads them, and only with a yes to the injury question', () => {
  const knee = applyScreening(adult(), { ...NO, injury: true, injury_areas: ['knee', 'nope', 'knee'] }, TODAY);
  assert.deepEqual(knee.safety.injury_areas, ['knee'], 'known areas, once');
  assert.deepEqual(safeDay(knee, day('Back Squat', 'Leg Extension'), TODAY, SWAPS).exercises.map((e) => e.name), ['Romanian Deadlift', 'Leg Curl']);
  const no = applyScreening(adult(), { ...NO, injury_areas: ['knee'] }, TODAY);
  assert.equal(no.safety.injury_areas, undefined);
  assert.equal(safeDay(no, day('Back Squat'), TODAY, SWAPS).exercises[0].name, 'Back Squat');
  const both = applyScreening(adult(), { ...NO, injury: true, injury_areas: ['knee', 'lower_back'] }, TODAY);
  assert.deepEqual(swapLimits(both, TODAY), ['lower_back', 'knee']);
  const two = safeDay(both, day('Back Squat'), TODAY, SWAPS);
  assert.equal(two.exercises[0].name, 'Glute Bridge', 'a swap must be safe for every area: not Leg Press (knee) or Romanian Deadlift (lower back)');
  const fixed = applyScreening(knee, NO, TODAY);
  assert.equal(fixed.safety.injury_areas, undefined, 'answering no again clears the areas');
});

test('impact swaps apply: jumps become their low-impact version, labelled, sets kept', () => {
  const d = applyScreening(adult(), { ...NO, low_impact: true }, TODAY);
  assert.equal(lowImpact(d), true);
  assert.deepEqual(swapLimits(d, TODAY), ['impact']);
  const plan = day('Jump Squat', 'Box Jump', 'Push-up');
  plan.exercises[0].note = 'Land softly; plain squats are fine.';
  const out = safeDay(d, plan, TODAY, SWAPS);
  assert.deepEqual(out.exercises.map((e) => e.name), ['Bodyweight Squat', 'Step-up', 'Push-up']);
  assert.equal(out.exercises[0].low_impact, true);
  assert.equal(out.exercises[0].sets, 3, 'counts like the move it replaces');
  assert.equal(out.exercises[0].note, null, "the jump's note goes with it");
  assert.equal(out.exercises[2].low_impact, undefined);
  assert.deepEqual(out.safety_changes[0], { from: 'Jump Squat', to: 'Bodyweight Squat', why: 'impact', low_impact: true });
  assert.equal(unsafeFor(d, 'Tuck Jump', TODAY, SWAPS), 'impact');
});

test('the focus line follows the jump swaps', () => {
  const d = applyScreening(adult(), { ...NO, low_impact: true }, TODAY);
  const plan = { ...day('Walking Lunge', 'Star Jump', 'Glute Bridge'), focus: 'Lunges, star jumps, rows, glutes' };
  assert.equal(safeDay(d, plan, TODAY, SWAPS).focus, 'Lunges, bear planks, rows, glutes');
  const squats = { ...day('Jump Squat', 'Push-up'), focus: 'Jump squats, push-ups, bridges, core' };
  assert.equal(safeDay(d, squats, TODAY, SWAPS).focus, 'Bodyweight squats, push-ups, bridges, core');
  const box = { ...day('Romanian Deadlift', 'Box Jump'), focus: 'Single-leg, hinge, jumps, calves' };
  assert.equal(safeDay(d, box, TODAY, SWAPS).focus, 'Single-leg, hinge, step-ups, calves');
  assert.equal(safeDay(applyScreening(adult(), NO, TODAY), box, TODAY, SWAPS).focus, 'Single-leg, hinge, jumps, calves', 'no limit, no change');
  assert.equal(focusAfterJumps(undefined, [{ from: 'Box Jump', to: 'Step-up', low_impact: true }]), undefined);
});

test('skip check leaves low_impact off; recheck without the tick clears it', () => {
  assert.equal(lowImpact(skipScreening(adult(), TODAY)), false);
  assert.equal(lowImpact(applyScreening(adult(), NO, TODAY)), false);
  const on = applyScreening(adult(), { ...NO, low_impact: true }, TODAY);
  assert.equal(lowImpact(skipScreening(on, TODAY)), true, 'Not now keeps a tick already given');
  const again = applyScreening(on, NO, TODAY);
  assert.equal(again.safety.low_impact, undefined);
  assert.deepEqual(swapLimits(again, TODAY), []);
});

test('the Settings switch turns no jumping on and off', () => {
  const on = setLowImpact(adult(), true);
  assert.equal(on.safety.low_impact, true);
  const off = setLowImpact(on, false);
  assert.equal('low_impact' in off.safety, false);
});

test('intervals presets swapped: HIIT and Tabata keep their rounds without a jump', () => {
  const preset = (key) => content.training.intervals.preset_moves[key];
  const isJump = (m) => Boolean(SWAPS.impact[m]);
  const d = applyScreening(adult(), { ...NO, low_impact: true }, TODAY);
  for (const key of ['hiit', 'tabata', 'hiit45']) {
    const { moves, changes } = safeMoves(d, preset(key), TODAY, SWAPS);
    assert.equal(moves.length, preset(key).length, `${key}: same number of moves`);
    assert.ok(!moves.some(isJump), `${key}: ${moves}`);
    assert.equal(new Set(moves).size, moves.length, `${key}: no move twice`);
    assert.ok(changes.length > 0 && changes.every((c) => c.low_impact));
  }
  assert.deepEqual(safeMoves(d, preset('hiit'), TODAY, SWAPS).moves, ['Bodyweight Squat', 'Mountain Climbers', 'Push-up', 'Bear Plank', 'Walking Lunge']);
  // Pregnancy and knee swap the jumps without the tick.
  const preg = applyScreening(her(), { ...NO, pregnant: true }, TODAY);
  assert.ok(!safeMoves(preg, preset('tabata'), TODAY, SWAPS).moves.some(isJump));
  const knee = applyScreening(adult(), { ...NO, injury: true, injury_areas: ['knee'] }, TODAY);
  const kneeHiit = safeMoves(knee, preset('hiit'), TODAY, SWAPS).moves;
  assert.ok(!kneeHiit.some(isJump) && !kneeHiit.includes('Bodyweight Squat') && !kneeHiit.includes('Walking Lunge'), String(kneeHiit));
  // No limit: the list as it is.
  const none = applyScreening(adult(), NO, TODAY);
  assert.deepEqual(safeMoves(none, preset('hiit'), TODAY, SWAPS), { moves: preset('hiit'), changes: [] });
});

test('no limits: the day is the gentle day, untouched', () => {
  const d = applyScreening(adult(), NO, TODAY);
  const plain = day('Bench Press');
  assert.equal(safeDay(d, plain, TODAY, SWAPS), plain);
  assert.equal(safeDay(d, null, TODAY, SWAPS), null);
});

test('breastfeeding adds about 400 kcal on top of maintenance, and only a real yes does', () => {
  const base = macroTargets(applyScreening(her(), NO, TODAY), content.nutrition, TODAY);
  const nursing = macroTargets(applyScreening(her(), { ...NO, breastfeeding: true }, TODAY), content.nutrition, TODAY);
  assert.equal(nursing.mode, 'maintain');
  assert.equal(nursing.kcal, base.tdee + NURSING_KCAL);
  assert.ok(nursing.gated.includes('nursing_extra') && nursing.reasons.includes('nursing'));
  const blank = { ...NO };
  delete blank.breastfeeding;
  const unsure = applyScreening(her(), blank, TODAY);
  assert.equal(gateOn(unsure, 'no_deficit', TODAY), true, 'blank still plays safe');
  assert.equal(gateOn(unsure, 'nursing_extra', TODAY), false, 'but adds no food');
});

test('diabetes switches on the steady-carbs note', () => {
  assert.equal(gateOn(applyScreening(adult(), { ...NO, diabetes: true }, TODAY), 'steady_carbs', TODAY), true);
  assert.equal(gateOn(applyScreening(adult(), NO, TODAY), 'steady_carbs', TODAY), false);
});

test('TRN-8: a swap picked in a workout is checked against the limits that are on', () => {
  const swaps = content.training.safety_swaps.swaps;
  const area = Object.keys(swaps).find((k) => k !== 'pregnancy' && Object.keys(swaps[k]).length);
  const name = Object.keys(swaps[area])[0];
  const d = { ...adult(), safety: { ...adult().safety, injury_areas: [area] } };
  assert.equal(unsafeFor(d, name, TODAY, swaps), area);
  assert.equal(unsafeFor(adult(), name, TODAY, swaps), null);
  assert.equal(unsafeFor(d, 'Not An Exercise', TODAY, swaps), null);
});

test('intervals: the doctor note blocks hard intervals, then gentle ones (Q187)', () => {
  const heart = { safety: { screen_version: 1, gates: { needs_clearance: true, beginner_only: true } } };
  assert.equal(intervalGate(heart, '2026-12-08'), 'clearance');
  assert.equal(intervalGate({ safety: { ...heart.safety, clearance_seen: true } }, '2026-12-08'), 'gentle');
  assert.equal(intervalGate({ safety: { screen_version: 1, gates: { beginner_only: true } } }, '2026-12-08'), 'gentle');
  // A skipped check has its own banner: gentle, not blocked.
  assert.equal(intervalGate({ safety: { screen_version: 1, skipped: true, gates: { needs_clearance: true, beginner_only: true } } }, '2026-12-08'), 'gentle');
  assert.equal(intervalGate({ safety: { screen_version: 1, gates: {} } }, '2026-12-08'), null);
});

test('intervals: gentle sets take jumps away too, without saving the switch', () => {
  const swaps = content.training.safety_swaps.swaps;
  const heart = { safety: { screen_version: 1, clearance_seen: true, gates: { needs_clearance: true } } };
  const checked = intervalSafetyData(heart, TODAY);
  assert.equal(lowImpact(checked), true);
  assert.equal(lowImpact(heart), false);
  assert.ok(!safeMoves(checked, ['Jump Squat'], TODAY, swaps).moves.includes('Jump Squat'));
  const plain = { safety: { screen_version: 1, gates: {} } };
  assert.equal(intervalSafetyData(plain, TODAY), plain);
});

test('T-21 anything changed: after a 28+ day break that began after the answers, and every 6 months', async () => {
  const { recheckDue, confirmScreening, setInjuryAreas, hideRecheck, RECHECK_DAYS } = await import('./safety.js');
  const d = { safety: { screen_version: 3, screened_on: '2027-01-01', gates: {} } };
  assert.equal(recheckDue(d, '2027-02-01', 10), null);
  assert.equal(recheckDue(d, '2027-02-01', 27), null);
  assert.equal(recheckDue(d, '2027-02-01', 28), 'break');
  // Answered during the break (after the last workout): not asked again.
  assert.equal(recheckDue(d, '2027-01-20', 40), null);
  assert.equal(recheckDue(d, '2027-07-01', null), null);
  assert.equal(recheckDue(d, '2027-07-02', null), 'age');
  assert.equal(RECHECK_DAYS, 182);
  // "Not today": back the next day.
  assert.equal(recheckDue(hideRecheck(d, '2027-07-02'), '2027-07-02', null), null);
  assert.equal(recheckDue(hideRecheck(d, '2027-07-02'), '2027-07-03', null), 'age');
  // Never answered: the app asks the whole check anyway; future dates are ignored.
  assert.equal(recheckDue({}, '2027-07-02', 100), null);
  assert.equal(recheckDue(d, '2026-12-01', null), null);
  // "Nothing changed" keeps every answer, dated today.
  const kept = confirmScreening({ safety: { ...d.safety, gates: { protein_cap: true }, injury_areas: ['knee'] } }, '2027-07-02');
  assert.deepEqual(kept.safety, { ...d.safety, screened_on: '2027-07-02', gates: { protein_cap: true }, injury_areas: ['knee'] });
  assert.equal(recheckDue(kept, '2027-07-02', 200), null);
  // T-22 Set a limit: injury areas only, in order, none clears them.
  assert.deepEqual(setInjuryAreas(d, ['knee', 'shoulder', 'nose']).safety.injury_areas, ['shoulder', 'knee']);
  assert.equal('injury_areas' in setInjuryAreas({ safety: { injury_areas: ['knee'] } }, []).safety, false);
  assert.deepEqual(setInjuryAreas(d, ['knee']).safety.gates, {});
});

test('T-17 Ramadan health note: only for the answers that need a doctor, plus a skipped check', async () => {
  const { ramadanHealthNote } = await import('./safety.js');
  assert.equal(ramadanHealthNote({}), null);
  assert.equal(ramadanHealthNote({ safety: { gates: { beginner_only: true } } }), null); // injury only
  assert.equal(ramadanHealthNote({ safety: { gates: { needs_clearance: true, beginner_only: true } } }), 'doctor'); // heart
  assert.equal(ramadanHealthNote({ safety: { skipped: true, gates: { no_deficit: true } } }), 'skipped');
  // Calories hidden (the eating answer): no word about calories.
  assert.equal(ramadanHealthNote({ safety: { hide_kcal: true, gates: { no_deficit: true } } }), 'doctor');
  assert.equal(ramadanHealthNote({ safety: { gates: { protein_cap: true } } }), 'doctor'); // kidney
  for (const g of ['pregnancy_safe', 'nursing_extra', 'steady_carbs', 'no_deficit', 'no_fasting_deficit']) {
    assert.equal(ramadanHealthNote({ safety: { gates: { [g]: true } } }), g === 'pregnancy_safe' || g === 'nursing_extra' || g === 'steady_carbs' ? 'doctor' : 'doctor_no_deficit', g);
  }
  // From real answers: each of the five gives a note; heart or injury alone doesn't.
  const { applyScreening, QUESTIONS } = await import('./safety.js');
  const no = Object.fromEntries(QUESTIONS.map((q) => [q.key, false]));
  for (const k of ['pregnant', 'breastfeeding', 'diabetes', 'kidney', 'eating', 'heart', 'bp_meds']) {
    assert.ok(ramadanHealthNote(applyScreening({}, { ...no, [k]: true }, '2027-01-01', 'female')), k);
  }
  for (const k of ['injury']) assert.equal(ramadanHealthNote(applyScreening({}, { ...no, [k]: true }, '2027-01-01', 'female')), null, k);
  assert.equal(ramadanHealthNote(applyScreening({}, { ...no, diabetes: true }, '2027-01-01')), 'doctor_no_deficit');
});

test('after birth: asked once while breastfeeding, a yes lasts 12 weeks', () => {
  const d = { safety: { screen_version: 1, gates: { nursing_extra: true } } };
  assert.equal(recentBirth({ safety: { gates: {} } }, '2026-12-24'), 'no');
  assert.equal(recentBirth(d, '2026-12-24'), 'ask');
  const yes = answerRecentBirth(d, true, '2026-12-24');
  assert.equal(yes.safety.recent_birth_until, '2027-03-18');
  assert.equal(recentBirth(yes, '2027-03-17'), 'yes');
  assert.equal(recentBirth(yes, '2027-03-18'), 'no');
  const no = answerRecentBirth(yes, false, '2026-12-24');
  assert.equal(recentBirth(no, '2026-12-24'), 'no');
  assert.equal('recent_birth_until' in no.safety, false);
  // No longer breastfeeding: the answer goes, so a later baby is asked about.
  const later = applyScreening(no, Object.fromEntries(QUESTIONS.map((q) => [q.key, false])), '2027-06-01', 'female');
  assert.equal('recent_birth' in later.safety, false);
});

test('an injury with no spot is told apart from the other answers', () => {
  const of = (gates, more = {}) => injuryWithoutSpot({ safety: { gates, ...more } });
  assert.equal(of({ beginner_only: true }), true);
  assert.equal(of({ beginner_only: true }, { injury_areas: ['knee'] }), false);
  assert.equal(of({ beginner_only: true, needs_clearance: true }), false);
  assert.equal(of({ beginner_only: true, pregnancy_safe: true }), false);
  assert.equal(of({ beginner_only: true }, { skipped: true }), false);
  assert.equal(injuryWithoutSpot({}), false);
});

test('a pregnancy since the last check clears an old answer about birth', () => {
  const nursing = { safety: { gates: { nursing_extra: true }, recent_birth: false } };
  assert.equal(recentBirth(nursing, TODAY), 'no');
  const again = applyScreening({ ...nursing, safety: { ...nursing.safety, gates: { nursing_extra: true, pregnancy_safe: true } } }, { ...NO, breastfeeding: true }, TODAY, 'female');
  assert.equal(recentBirth(again, TODAY), 'ask');
});

test('an injury with no spot is remembered next to other answers, until a spot is set', () => {
  const d = applyScreening({}, { ...NO, injury: true, heart: true }, TODAY, 'male');
  assert.equal(injuryWithoutSpot(d), true);
  assert.equal(injuryWithoutSpot(setInjuryAreas(d, ['knee'])), false);
  assert.equal('injury_no_spot' in applyScreening(d, NO, TODAY, 'male').safety, false);
});
