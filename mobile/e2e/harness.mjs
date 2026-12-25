// Phone harness (E6-S8). Opens every route of the built app at 360, 390 and
// 412 px wide, left-to-right and right-to-left, with a sample data file,
// and counts per route:
//   axe      WCAG 2 A/AA problems from axe-core (contrast included)
//   taps     buttons, links and fields smaller than 44 x 44 px
//   overflow pages that scroll sideways
//   words    words over 60 on the first screen (360 px, wordCheck.mjs)
//   long     sentences over 12 words
//   english  words left in English on the Arabic screens (360 px)
// Like the i18n lint, the counts may only go down: e2e/baseline.json holds
// today's numbers and a PR that raises one fails.
//
//   npm run e2e                 build, then check against the baseline
//   node e2e/harness.mjs --update   record the current counts
//   node e2e/harness.mjs --shots    also save screenshots to e2e/out/
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';

import { chromium } from 'playwright';

import { HOLD_COMMIT_MS } from '../src/lib/holdCommit.js';
import en from '../src/i18n/en.js';
import { SCREENED } from './bigFixture.mjs';
import { harnessPerson } from './harnessPerson.mjs';
import { addExercise, createSession, setDays } from '../src/lib/myRoutine.js';
import { startRoutine } from '../src/lib/routines.js';
import { toDataFile } from '../src/lib/dataFile.js';
import { fillSet, kgCell } from './setPick.mjs';
import { leftEnglish, notTranslated } from './arabicCheck.mjs';
import { LINE_MAX, READING, WORDS_MAX, wordCounts } from './wordCheck.mjs';

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const HERE = new URL('.', import.meta.url);
const BASELINE = new URL('./baseline.json', HERE);
// TEST-1 part B: today's data shape (saved foods, water goal, safety, a
// week of meals), built from the v1 fixture through the real upgrade.
const FIXTURE = harnessPerson();
const KEY = 'fitness-os-data-v1';
// Every run sees the same day, so a screen's numbers don't move with the
// calendar (a Saturday meal day vs a Friday rest day). Friday 6 Nov 2026,
// 09:00 in Cairo: the day the baselines were recorded.
const NOW = new Date('2026-11-06T07:00:00Z');
const SUNDAY = new Date('2026-11-08T07:00:00Z');
const AFTERNOON = new Date('2026-11-06T12:00:00Z');
const PORT = 4179;

const STRONG_CSV = ['Date,Workout Name,Exercise Name,Set Order,Weight,Reps', '2024-03-05 07:10:00,Push,Bench Press (Barbell),W,45,10', '2024-03-05 07:10:00,Push,Bench Press (Barbell),1,135,8', '2025-06-07 07:10:00,Legs,Single Leg Romanian Deadlift with a long name (Dumbbell),1,60,10'].join('\n');
const openImport = async (p) => { await p.getByRole('button', { name: new RegExp(`^${en['import.title']}`) }).click(); await p.locator('.sheet').first().waitFor(); };
const pickImport = (p, text) => p.locator('input[type=file][data-import]').setInputFiles({ name: 'export.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
const FITNOTES_CSV = ['Date,Exercise,Category,Weight (kgs),Reps,Distance,Distance Unit,Time', '2024-03-05,Flat Barbell Bench Press,Chest,60,8,,,', '2024-03-05,Barbell Squat,Legs,100,5,,,', '2024-03-05,Incline Hammer Strength Chest Press Machine,Chest,40,10,,,', '2024-03-05,Treadmill,Cardio,,,3.2,km,0:20:00', '2024-03-07,Plank,Abs,0,,,,0:01:30'].join('\n');
const openNames = async (p) => { await openImport(p); await pickImport(p, FITNOTES_CSV); await p.getByRole('button', { name: 'Check 3 exercise names' }).click(); };
// A weigh-in a month from 2018 to 2024, as an Apple Health import leaves them.
const oldWeights = (d) => ({ ...d, body_logs: [...Array.from({ length: 80 }, (_, i) => ({ id: 9000 + i, log_date: `${2018 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-05`, weight_kg: 95 - i / 10, import_fields: { 'apple-1766563200000': { weight_kg: 95 - i / 10 } } })), ...d.body_logs] });
const APPLE_ZIP = { name: 'export.zip', mimeType: 'application/zip', buffer: readFileSync(new URL('./fixtures/apple-export.zip', import.meta.url)) };
const pickApple = async (p) => { await openImport(p); await p.locator('input[type=file][data-import]').setInputFiles(APPLE_ZIP); await p.getByRole('button', { name: en['import.addAll'] }).waitFor(); };
const importedBefore = (d) => ({ ...d, workouts: [...d.workouts, { id: 9700, log_date: '2024-03-05', workout_type: 'gym', notes: 'Push', session_key: null, started_at: null, finished_at: null, imported: true, import_id: `strong-${NOW.getTime() - 86400000}`, sets: [{ id: 97001, exercise_id: d.exercises[0].id, set_number: 1, reps: 8, weight_kg: 60, rpe: null }], checklist_items: [] }] });

export const ROUTES = ['/', '/plan', '/plan/routines', '/plan/mine', '/plan/make', '/plan/build', '/workout', '/meals', '/stats', '/history', '/library', '/settings', '/settings/data', '/settings/training', '/settings/times', '/settings/prefs', '/settings/about', '/settings/install', '/settings/help', '/settings/privacy', '/shopping', '/quests', '/challenges', '/profile', '/snapshots', '/photos', '/intervals', '/session/home', '/session/recovery', '/session/boxing', '/session/sport'];
export const WIDTHS = [360, 390, 412];
export const DIRS = ['ltr', 'rtl'];
export const MIN_TAP = 44;
// A Samsung A55 on Android 15+ draws edge to edge: about 32 px of status bar
// and 48 px of 3-button nav bar sit over the page. Chromium reports 0 for
// env(safe-area-inset-*), so every screen runs with these insets put in
// --sat / --sab instead, and the `bars` check looks at what lands under them.
export const INSETS = { top: 32, bottom: 48 };
const INSET_CSS = `:root{--sat:${INSETS.top}px!important;--sab:${INSETS.bottom}px!important}`;
const withInsets = (ctx) => ctx.addInitScript((css) => {
  const put = () => { const s = document.createElement('style'); s.dataset.insets = ''; s.textContent = css; document.head.append(s); };
  if (document.head) put(); else document.addEventListener('DOMContentLoaded', put);
}, INSET_CSS);
export const STATE_WIDTHS = [360, 412];

// A logged set's line, by how it starts ("Set 1", "Drop set"), named from en.js.
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const doneLine = (page, start) => page.getByRole('button', { name: new RegExp(`^${escRe(start)} · .*${escRe(en['sets.editAria'].replace('{line}', ''))}$`) });
const btnNamed = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const restWeek = (d) => ({ ...d, program: { ...d.program, blocks: d.program.blocks.map((b) => ({ ...b, schedule: b.schedule.map((x) => ({ ...x, session: 'rest', cardio_after: null })) })) } });
const fasting = (d) => ({ ...d, diet: { ...d.diet, ramadan: { from: '2026-11-01', to: '2026-11-29', iftar: '17:00', suhoor: '04:30' } } });
const afterEid = (d) => ({ ...d, diet: { ...d.diet, ramadan: { from: '2026-10-05', to: '2026-11-03', iftar: '17:00', suhoor: '04:30' } } });
// FIRST-1: set up two days ago, no workout finished, nothing backed up.
// Bodyweight only: push-ups, pull-ups and planks over 8 weeks, no kg at all.
const bodyOnly = (d) => {
  const ex = [{ id: 9501, name: 'Push-up', equipment: 'Bodyweight', muscle_group: 'Chest' }, { id: 9502, name: 'Pull-up', equipment: 'Bodyweight', muscle_group: 'Back' }, { id: 9503, name: 'Plank', equipment: 'Bodyweight', muscle_group: 'Core' }];
  const days = ['2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11', '2026-10-18', '2026-10-25', '2026-11-01', '2026-11-03', '2026-11-05'];
  const workouts = days.map((log_date, i) => ({ id: 9500 + i, log_date, workout_type: 'gym', duration_min: 30, notes: 'Home', session_rpe: 7, is_deload: false, pain_note: null, result: null, session_key: null, started_at: null, finished_at: Date.parse(`${log_date}T08:00:00Z`), checklist_items: [],
    sets: [1, 2, 3].flatMap((n) => [
      { id: 950000 + i * 10 + n, exercise_id: 9501, set_number: n, reps: 18 + i * 2 - n, weight_kg: 0 },
      { id: 950100 + i * 10 + n, exercise_id: 9502, set_number: n, reps: 4 + Math.floor(i / 2), weight_kg: 0 },
      { id: 950200 + i * 10 + n, exercise_id: 9503, set_number: n, reps: 40 + i * 5, duration_s: 40 + i * 5, track: 'time', weight_kg: 0 },
    ]) }));
  return { ...d, exercises: [...d.exercises, ...ex], workouts };
};
const firstWeek = (d) => ({ ...d, setup: { ...(d.setup || {}), done_on: '2026-11-04' }, workouts: d.workouts.filter((w) => !w.finished_at), settings: { ...d.settings, last_backup_at: null, last_sent_at: null, auto_backup: undefined, first_week: undefined, tour: { done_on: '2026-11-04' } } });
// UIUX-2: the biggest text size.
const bigText = (d) => ({ ...d, settings: { ...d.settings, text_size: 130 } });
// T-42: the 160% step, on every route.
const hugeText = (d) => ({ ...d, settings: { ...d.settings, text_size: 160 } });
// UIUX-4: gym mode switched on.
// A finished session two days back with every exercise in it, so the set
// next set shows "last time 50 × 6" (the 27 Nov screenshot's row).
// Friday is a rest day in the starting plan: open Full body A from the list.
// Start's other sessions (Dec 2026): inline on the pick list, else in the Start options sheet.
const openOther = async (p) => { if (await p.locator('.other-card').count()) return; await p.getByRole('button', { name: en['home.startMore'] }).first().click(); await p.locator('.split-menu').getByRole('button', { name: new RegExp(en['start.otherItem']) }).click(); await p.locator('.sheet .other-card').first().waitFor(); };
const openFullA = async (p) => { const a = p.getByRole('button', { name: /^Full body A/ }).first(); if (await a.count()) { await a.click(); await p.locator('[data-tour="start-go"]').waitFor(); } };
// T-22: pain noted on the last two sessions, the first one today's session.
const painData = (d) => ({
  ...d,
  session_moves: [...(d.session_moves || []), { from: null, to: '2026-11-06', key: 'full_a' }],
  workouts: [...d.workouts.filter((w) => w.log_date < '2026-10-29'),
    { id: 9811, log_date: '2026-10-29', workout_type: 'gym', session_key: 'full_a', notes: 'Full body A', pain_note: 'Left knee aches on squats', started_at: 1, checklist_items: [], finished_at: Date.parse('2026-10-29T08:00:00Z'), sets: [] },
    { id: 9812, log_date: '2026-10-31', workout_type: 'gym', session_key: 'full_b', notes: 'Full body B', pain_note: 'Knee again', started_at: 1, checklist_items: [], finished_at: Date.parse('2026-10-31T08:00:00Z'), sets: [] }],
});
// Lift balance (openGym gap 10/11): one workout of the main lifts, by name -> top kg x 5.
const mainLifts = (kgByName) => (d) => ({ ...d, workouts: [...d.workouts, { id: 9101, log_date: '2026-11-05', workout_type: 'strength', duration_min: 60, notes: 'Main lifts', session_rpe: 7, is_deload: false, pain_note: null, result: null, session_key: null, started_at: null, finished_at: Date.parse('2026-11-05T08:00:00Z'), checklist_items: [], sets: Object.entries(kgByName).flatMap(([name, kg], i) => [1, 2, 3].map((n) => ({ id: 91000 + i * 3 + n, exercise_id: d.exercises.find((x) => x.name === name).id, set_number: n, reps: 5, weight_kg: kg, rpe: 8 }))) }] });
const doneBefore = (d) => ({ ...d, workouts: [...d.workouts, { id: 9001, log_date: '2026-11-04', workout_type: 'strength', duration_min: 60, notes: 'Earlier', session_rpe: 7, is_deload: false, pain_note: null, result: null, session_key: null, started_at: null, finished_at: Date.parse('2026-11-04T08:00:00Z'), checklist_items: [], sets: d.exercises.flatMap((x, i) => [1, 2, 3].map((n) => ({ id: 90000 + i * 3 + n, exercise_id: x.id, set_number: n, reps: 6, weight_kg: 50, rpe: 8 }))) }] });
const gymOn = (d) => ({ ...d, settings: { ...d.settings, training: { ...d.settings?.training, gym_mode: true } } });
// openGym gaps 6-8: a second gym with its own plates, machine weights on
// every exercise, and the list layout.
const STACK_5_100 = Array.from({ length: 20 }, (_, i) => (i + 1) * 5);
const twoGyms = (d) => ({ ...d, settings: { ...d.settings, training: { ...d.settings?.training, gym_name: 'Club', gyms: [{ id: 'g1', name: 'Home', bar: 'olympic', plates: [10, 5, 2.5], equipment: ['Dumbbell'], db_step: 2, stacks: {} }] } } });
const withStacks = (d) => ({ ...d, settings: { ...d.settings, training: { ...d.settings?.training, stacks: Object.fromEntries(d.exercises.map((x) => [x.name.toLowerCase(), STACK_5_100])) } } });
const listView = (d) => ({ ...d, settings: { ...d.settings, training: { ...d.settings?.training, workout_layout: 'list' } } });
// MAINT-1: the goal range is where the weight already is; then the second
// week of maintenance after it.
const goalReached = (d) => ({ ...d, goals: d.goals.map((g) => (g.ended_on ? g : { ...g, target_low_kg: 94, target_high_kg: 97 })) });
const maintaining = (d) => ({ ...d, goals: [...d.goals.map((g) => ({ ...g, ended_on: g.ended_on || '2026-10-30' })), { id: 'gm', set_on: '2026-10-30', direction: 'maintain', start_weight_kg: 95, target_low_kg: 94, target_high_kg: 96, target_date: null, ended_on: null, reverse: { from_kcal: 1940, started_on: '2026-10-30', step: 150, weeks: 6 } }] });
// TARGET-1: three flat weeks with every meal ticked, then after "Lower".
const flatWeeks = (d) => {
  const slots = [...new Set(d.meal_logs.map((m) => m.meal_slot))];
  const day = (i) => new Date(Date.UTC(2026, 10, 6 - i)).toISOString().slice(0, 10);
  const logs = Array.from({ length: 28 }, (_, i) => ({ id: 9000 + i, log_date: day(i), weight_kg: 95 }));
  const meals = Array.from({ length: 21 }, (_, i) => slots.map((s, j) => ({ id: 9100 + i * 10 + j, log_date: day(i), meal_slot: s, option_key: 'option_a', completed: true }))).flat();
  // A slower goal than the fixture's own, so the target is under the 25% cap and a cut can still be offered.
  return { ...d, body_logs: logs, meal_logs: meals, goals: d.goals.map((g) => (g.ended_on ? g : { ...g, set_on: '2026-09-01', target_date: '2028-06-01' })) };
};
// Two-way check-in: about 1.4 kg a week lost over 4 weeks.
const fastWeeks = (d) => {
  const day = (i) => new Date(Date.UTC(2026, 10, 6 - i)).toISOString().slice(0, 10);
  const logs = Array.from({ length: 28 }, (_, i) => ({ id: 9000 + i, log_date: day(i), weight_kg: Math.round((95 + i * 0.2) * 10) / 10 }));
  return { ...flatWeeks(d), body_logs: logs };
};
const adjusted = (d) => ({ ...d, goals: d.goals.map((g) => (g.ended_on ? g : { ...g, kcal_adjust: [{ on: '2026-11-01', kcal: -150 }] })) });
// RT-2: run one of the newer ready-made routines from the fixture's start.
const CONTENT = JSON.parse(readFileSync(new URL('../src/content.json', import.meta.url), 'utf8'));
const onRoutine = (id) => (d) => startRoutine(d, CONTENT, id, '2026-11-04');
// UX-13: foods on top of lunch and in the Extra slot today, and yesterday's breakfast ticked (so "Same as yesterday" shows).
const withExtras = (d) => ({
  ...d,
  meal_logs: [...(d.meal_logs || []).filter((m) => m.log_date !== '2026-11-05'), { id: 9901, log_date: '2026-11-05', meal_slot: 'breakfast', completed: true, option_key: null, drink_key: null, eaten: { kcal: 520, protein: 42, carbs: 50, fat: 14, fiber: 6 } }],
  food_extras: [{ id: 1, log_date: '2026-11-06', meal_slot: 'lunch', name: 'Greek yoghurt', kcal: 150, protein: 15 }, { id: 2, log_date: '2026-11-06', meal_slot: 'extra', name: 'Protein shake', kcal: 160, protein: 30 }],
});
const lightTheme = (d) => ({ ...d, settings: { ...d.settings, theme: 'light' } });
// Heart rate read from a watch for workout 4 (lib/heartRate.js); one set has none.
const heartData = (d) => ({ ...d, workouts: d.workouts.map((w) => (w.id === 4 ? { ...w, hr_avg: 128, hr_max: 161, sets: w.sets.map((s, i) => (i === w.sets.length - 1 ? s : { ...s, hr_avg: 120 + i * 4, hr_max: 140 + i * 5 })) } : w)) });
// Lunch cooked twice today, then something else eaten instead (red-team 3b).
const cookedThenOther = (d) => ({
  ...d,
  meal_logs: [...(d.meal_logs || []).filter((m) => !(m.meal_slot === 'lunch' && ['2026-11-06', '2026-11-07'].includes(m.log_date))),
    { id: 9902, log_date: '2026-11-06', meal_slot: 'lunch', completed: true, option_key: null, drink_key: null, custom: { name: 'Koshari from the shop', kcal: 700, protein: 22 }, eaten: null },
    { id: 9903, log_date: '2026-11-07', meal_slot: 'lunch', completed: false, option_key: 'leftover', drink_key: null }],
  leftovers: [{ from: '2026-11-06', to: '2026-11-07', slot: 'lunch', option: { name: 'Chicken and rice', kcal: 600, protein: 50, carbs: 60, fat: 15, fiber: 5, items: ['grilled_chicken_breast_200g', 'white_rice_150g'] } }],
});
// A fresh phone, so setup shows (lib/setup.js needsSetup).
const freshInstall = (d) => ({ ...d, setup: undefined, profile: undefined, goals: [], workouts: [], body_logs: [] });
/** Walk setup up to the fitness test offer (lib/fitnessLevel.js), with a
 * clear safety check: `stage` 'offer', 'squats' or 'result'; or on to the
 * plan-ready screen with 'done'. `o`: { goal: 'lose' (with a goal weight),
 * noBody: skip height and weight, noCheck: skip the safety check }. */
async function toSetupTest(p, stage, o = {}) {
  const card = async (name) => { await p.getByRole('button', { name }).first().click(); await p.waitForTimeout(400); };
  await btnNamed(p, en['setup.start']).click();
  // Shorter setup (#288): sex and age share a screen, height and weight share one.
  await card(new RegExp(`^${en['setup.male']}`));
  await btnNamed(p, en['setup.next']).click();
  await btnNamed(p, o.noBody ? en['story.skip'] : en['setup.next']).click();
  await p.waitForTimeout(400);
  if (o.noCheck) {
    await btnNamed(p, en['story.skipSafety']).click();
  } else {
    for (const no of await p.locator('.safety-q').getByRole('button', { name: en['safety.no'], exact: true }).all()) await no.click();
    await btnNamed(p, en['setup.next']).click();
  }
  await p.waitForTimeout(400);
  await card(new RegExp(`^${en[`setup.goal.${o.goal || 'maintain'}`]}`));
  if (o.goal === 'lose' && !o.noBody) {
    await btnNamed(p, en['setup.next']).click(); // goal weight
    await p.waitForTimeout(400);
    if (!o.noCheck) { await btnNamed(p, en['setup.next']).click(); await p.waitForTimeout(400); } // the goal line
  }
  await card(new RegExp(`^${en['setup.gym']}`));
  await card(new RegExp(`^${en['setup.expNew']}`));
  await btnNamed(p, en['setup.next']).click();
  await card(new RegExp(`^${en['job.desk']}`));
  if (stage === 'done') {
    if (await btnNamed(p, en['ftest.offerStart']).count()) await btnNamed(p, en['story.skip']).click();
    await btnNamed(p, en['story.hold']).waitFor();
    if (o.hold) await holdDown(p, o.hold);
    return;
  }
  await btnNamed(p, en['ftest.offerStart']).waitFor();
  if (stage === 'offer') return;
  await btnNamed(p, en['ftest.offerStart']).click();
  for (let i = 0; i < 30; i += 1) await p.getByRole('button', { name: /^More Push-ups/ }).click();
  await btnNamed(p, en['ftest.next']).click();
  if (stage === 'squats') return;
  for (let i = 0; i < 45; i += 1) await p.getByRole('button', { name: /^More Squats/ }).click();
  await btnNamed(p, en['ftest.next']).click();
  // The plank left out: two strong moves are Strong, so a plan for people who have trained is offered.
  await btnNamed(p, en['story.skip']).click();
  await btnNamed(p, en['ftest.usePlan']).waitFor();
}
/** Press the hold-to-start button for `ms`, then let go. `keep`: leave it
 * held, stopped `ms` in, so the checks see the hold mid-way: the commit
 * timer (HOLD_COMMIT_MS) never fires and the ring's clock stands still.
 * (A paused Playwright clock would also stop axe's own timers.) */
async function holdDown(p, { ms, keep = false }) {
  const box = await btnNamed(p, en['story.hold']).boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  if (keep) {
    await p.evaluate((holdMs) => {
      const st = window.setTimeout;
      window.setTimeout = (fn, wait, ...rest) => (wait === holdMs ? 0 : st(fn, wait, ...rest));
    }, HOLD_COMMIT_MS);
    await p.mouse.down();
    await p.waitForTimeout(ms);
    await p.evaluate(() => { const now = performance.now(); performance.now = () => now; });
    await p.waitForTimeout(100);
    return;
  }
  await p.mouse.down();
  await p.waitForTimeout(ms);
  await p.mouse.up();
  await p.waitForTimeout(200);
}
/** A strong test a week ago, on the starting plan. */
const strongTest = (d) => ({ ...d, fitness_tests: [{ date: '2026-10-30', results: { pushups: { value: 35, move: 'Push-up' }, squats: { value: 48, move: 'Bodyweight Squat' }, plank: { value: 95, move: 'Plank' } } }] });
const eightWeeks = (d) => {
  const id = d.program?.active_block;
  const blocks = (d.program?.blocks || []).map((b) => (b.id === id ? { ...b, started_on: '2026-09-01', template_id: b.template_id || 'starter-3' } : b));
  const extra = Array.from({ length: 8 }, (_, i) => ({ id: 9000 + i, log_date: `2026-09-${String(2 + i * 3).padStart(2, '0')}`, workout_type: 'gym', started_at: null, finished_at: `2026-09-${String(2 + i * 3).padStart(2, '0')}T08:00:00`, sets: [], block_id: id }));
  return { ...d, program: { ...d.program, blocks }, workouts: [...extra, ...d.workouts.map((w) => ({ ...w, block_id: id }))] };
};
// Mountain Climbers and its closest catalogue matches (free-exercise-db
// fields the swap sheet reads): every match is a jump.
const climber = (id, name, equipment, force, secondary) => ({ id, name, level: 'beginner', equipment, category: 'plyometrics', force, mechanic: 'compound', primary: ['quadriceps'], secondary });
const CLIMBER_CATALOGUE = [
  climber('Mountain_Climbers', 'Mountain Climbers', null, 'pull', ['chest', 'hamstrings', 'shoulders']),
  climber('Star_Jump', 'Star Jump', 'body only', 'push', ['calves', 'glutes', 'hamstrings', 'shoulders']),
  climber('Quick_Leap', 'Quick Leap', 'other', 'push', ['calves', 'hamstrings']),
  climber('Rocket_Jump', 'Rocket Jump', 'body only', 'push', ['calves', 'hamstrings']),
];
const noJumps = (d) => ({ ...d, safety: { ...(d.safety || SCREENED), low_impact: true } });
const withKnee = (d) => ({ ...d, safety: { ...(d.safety || SCREENED), injury_areas: ['knee'] } });
const gated = (d) => ({ ...d, safety: { ...SCREENED, gates: { ...SCREENED.gates, no_deficit: true, protein_cap: true, beginner_only: true, needs_clearance: true } } });
// Arise PR 7: Back Squat (exercise 28) on 20 Oct, 26 Oct and today, heavier
// today, so Strength has a score and today's session raises it.
const squatSets = (wid, kg) => [1, 2, 3].map((n) => ({ id: wid * 10 + n, exercise_id: 28, set_number: n, reps: 5, weight_kg: kg, rpe: 8, is_warmup: false }));
const squatDay = (id, date, kg) => ({ id, log_date: date, workout_type: 'gym', duration_min: 50, notes: 'Lower', session_rpe: 7, is_deload: false, pain_note: null, result: null, session_key: null, started_at: Date.parse(`${date}T07:00:00Z`), finished_at: Date.parse(`${date}T07:50:00Z`), checklist_items: [], sets: squatSets(id, kg) });
const squatDays = (d) => ({ ...d, workouts: [...d.workouts, squatDay(9100, '2026-10-20', 100), squatDay(9101, '2026-10-26', 100), squatDay(9102, '2026-11-06', 115)] });
const trainedFriday = (d) => ({ ...d, workouts: [...d.workouts, { ...d.workouts[0], id: 9999, log_date: '2026-11-06', started_at: null, finished_at: '2026-11-06T08:00:00', sets: [] }] });
// Meals list (red-team 3b): each meal is a row; its sheet holds the actions.
const openMeal = async (page, n = 0) => { await page.locator('.mrow-open[aria-haspopup="dialog"]:not(.mrow-add)').nth(n).click(); await page.locator('.msheet-acts').waitFor(); };
const mealAction = async (page, name, n = 0) => { await openMeal(page, n); await page.locator('.msheet-act', { hasText: name }).click(); };
const addElse = async (page, name) => { await page.locator('.mrow-add').click(); if (name) await page.locator('.msheet-act', { hasText: name }).click(); };
/** A two-column label as the phone's text reader gives it (store/labelScan.js). */
const LABEL_WORDS = [
  [[400, 'Per'], [440, '100g'], [600, 'Per'], [640, 'serving'], [730, '(30'], [780, 'g)']],
  [[0, 'Energy'], [400, '378'], [440, 'kcal'], [600, '113'], [640, 'kcal']],
  [[0, 'Fat'], [400, '5.0g'], [600, '1.5g']],
  [[0, 'Carbohydrate'], [400, '69g'], [600, '21g']],
  [[0, 'Protein'], [400, '12g'], [600, '3.6g']],
].flatMap((row, i) => row.map(([x, word]) => ({ t: word, x0: x, y0: i * 40, x1: x + word.length * 10, y1: i * 40, h: 24 })));
const scanLabel = async (page, words) => {
  await page.evaluate((w) => { globalThis.__tafraLabel = () => w; }, words);
  await mealAction(page, en['other.open']);
  await page.locator('.label-photo').setInputFiles({ name: 'label.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') });
  await (words.length ? page.locator('#label-title') : page.getByText(en['label.none'])).waitFor();
};
const noKcal = async (p) => { const text = await p.locator('#root').innerText(); if (/\d\s*kcal/.test(text)) throw new Error(`kcal shown while hidden: ${text.match(/.{0,30}\d\s*kcal.{0,10}/)[0]}`); };
const kcalOff = (d) => ({ ...gated(d), safety: { ...gated(d).safety, hide_kcal: true } });

/** Three picked habits (lib/habits.js): mobility ticked most days, a walk missed yesterday. */
const withHabits = (d) => ({
  ...d,
  settings: { ...d.settings, habits: [{ key: 'mobility', anchor: 'after_workout', added_on: '2026-10-20' }, { key: 'extra_walk', anchor: 'after_dinner', added_on: '2026-10-20' }, { key: 'hydration', anchor: 'all_day', added_on: '2026-10-20' }] },
  bonus_logs: [...(d.bonus_logs || []), ...['2026-11-01', '2026-11-02', '2026-11-04'].map((log_date, i) => ({ id: 9100 + i, log_date, task_key: 'mobility', points: 5 })), { id: 9110, log_date: '2026-11-04', task_key: 'extra_walk', points: 10 }],
});

/** First Thing started on `start`: bed made most days, one miss. */
const withChallenge = (start) => (d) => {
  const days = Array.from({ length: 21 }, (_, i) => { const x = new Date(`${start}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + i); return x.toISOString().slice(0, 10); }).filter((x) => x < '2026-11-06');
  return {
    ...d,
    settings: { ...d.settings, challenge: { id: 'first_thing', start } },
    bonus_logs: [...(d.bonus_logs || []), ...days.filter((_, i) => i !== 2).map((log_date, i) => ({ id: 9200 + i, log_date, task_key: 'make_bed', points: 5 }))],
  };
};

/** Body scores (lib/bodyScores.js) with every score shown: 20 weeks of barbell
 * squat and bench getting heavier, cardio twice a week, stretching after
 * most sessions, and a weigh-in before them. */
const withScores = (d) => {
  const id = (name) => d.exercises.find((e) => e.name === name)?.id;
  const day = (i) => new Date(Date.UTC(2026, 10, 6 - i)).toISOString().slice(0, 10);
  const at = (date) => Date.parse(`${date}T08:00:00Z`);
  const extra = [];
  for (let i = 140; i >= 1; i -= 3) {
    const kg = 60 + Math.round((140 - i) / 6) * 2.5;
    extra.push({ id: 7000 + i, log_date: day(i), workout_type: 'gym', duration_min: 55, notes: 'Full body', session_rpe: 7, is_deload: false, pain_note: null, result: null, session_key: null, started_at: null, finished_at: at(day(i)), checklist_items: [],
      sets: [1, 2, 3].flatMap((n) => [{ id: 700000 + i * 10 + n, exercise_id: id('Back Squat'), set_number: n, reps: 5, weight_kg: kg + 20, rpe: 8 }, { id: 700005 + i * 10 + n, exercise_id: id('Bench Press'), set_number: n, reps: 5, weight_kg: kg, rpe: 8 }]) });
    if (i % 2) extra.push({ id: 7500 + i, log_date: day(i), workout_type: 'recovery', duration_min: 10, notes: 'Recovery', session_rpe: null, is_deload: false, pain_note: null, result: null, session_key: null, started_at: null, finished_at: at(day(i)) + 1, checklist_items: [], sets: [] });
    else extra.push({ id: 7500 + i, log_date: day(i - 1), workout_type: 'cardio', duration_min: 35, notes: 'Easy Run', session_rpe: 6, is_deload: false, pain_note: null, result: null, session_key: null, started_at: null, finished_at: at(day(i - 1)), checklist_items: [], sets: [] });
  }
  return { ...d, workouts: [...extra, ...d.workouts], body_logs: [{ id: 6999, log_date: day(145), weight_kg: 95 }, ...d.body_logs] };
};

/** Eight weeks of losing while the lifts go up, with a phone sending steps. */
const losingAndLifting = (d) => {
  const day = (i) => new Date(Date.UTC(2026, 10, 6 - i)).toISOString().slice(0, 10);
  const s = withScores(d);
  return {
    ...s,
    settings: { ...s.settings, health: { ...s.settings?.health, enabled: true } },
    body_logs: Array.from({ length: 19 }, (_, i) => ({ id: 6800 + i, log_date: day(54 - i * 3), weight_kg: 94 - i * 0.25 })),
    health_daily: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [day(13 - i), { steps: 7000 + i * 200, sleep_min: 410 + i }])),
  };
};
/** Stats > Overview: open the fold at the end. */
const openMore = (p) => p.getByRole('button', { name: en['ov.more'], exact: true }).click();

/** withScores plus kept ranks (settings.ranks, lib/ranks.js). */
const withRanks = (d) => {
  const s = withScores(d);
  return { ...s, settings: { ...s.settings, ranks: { strength: { letter: 'C', on: '2026-10-20' }, stamina: { letter: 'D', on: '2026-09-29' }, mobility: { letter: 'B', on: '2026-10-13' } } } };
};

/** Start today's session on /workout (or the first one on a rest day). */
// openGym gaps 1, 2, 4: rotation mode on; the first session's first move with a planned backup; linear rule.
const rotationOn = (d) => ({ ...d, settings: { ...d.settings, training: { ...(d.settings?.training || {}), plan_mode: 'rotation' } } });
const withBackup = (d) => ({
  ...d,
  program: { ...d.program, blocks: d.program.blocks.map((b, i) => {
    if (i !== 0) return b;
    const first = (b.sessions || [])[0];
    if (!first) return b;
    const list = (b.overrides?.[first.key] || first.exercises).map((x, j) => (j === 0 ? { ...x, backup: 'Goblet Squat', progression: 'linear' } : x));
    return { ...b, overrides: { ...(b.overrides || {}), [first.key]: list } };
  }) },
});
const linearPlan = (d) => ({ ...d, program: { ...d.program, blocks: d.program.blocks.map((b, i) => (i === 0 ? { ...b, progression: 'linear' } : b)) } });
export const startSession = async (p) => {
  // A rest day (the starting plan rests on this Friday) asks for a session first.
  if (!(await p.getByRole('button', { name: /^Start / }).count())) await p.locator('[data-tour="start-pick"]').locator('a, button').first().click();
  await p.waitForTimeout(500);
  const start = p.getByRole('button', { name: /^Start / }).first();
  if (await start.count()) await start.click();
  await kgCell(p).first().waitFor();
};

// Your own photo or video (lib/exerciseMedia.js): a small PNG, a 2 s clip.
export const OWN_PHOTO = { name: 'mine.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') };
export const OWN_VIDEO = { name: 'mine.webm', mimeType: 'video/webm', buffer: readFileSync(new URL('./fixtures/own-video.webm', import.meta.url)) };
// A move with a bundled clip (content/move_clips.py). CI has no downloaded
// clips or photos, so every clip is the 2 s fixture and a one-move catalogue
// stands in. The harness runs with Reduce motion on; `still` keeps it so.
const clipMove = (d) => ({ ...d, exercises: [...d.exercises, { id: 9402, name: 'Jumping jacks', muscle_group: 'Legs', equipment: null }] });
const picLabel = (key, name) => en[key].replace('{name}', name);
const HOW_TO = ['Repeat for the recommended amount of repetitions.', 'Repeat for the recommended amount of times.'];
const withClip = ({ still = false, broken = false } = {}) => async (p) => {
  await p.route('**/move-clips/*.webm', (r) => (broken ? r.fulfill({ status: 404 }) : r.fulfill({ contentType: OWN_VIDEO.mimeType, body: OWN_VIDEO.buffer })));
  await p.route('**/exercise-db/index.json', (r) => r.fulfill({ json: { exercises: [{ ...climber('Jumping_Jacks', 'Jumping Jacks', 'body only', 'push', ['calves']), photos: ['a/0.webp', 'a/1.webp'], instructions: ['Jump.'] }] } }));
  if (!still) await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.reload();
  await p.waitForTimeout(700);
};
const clipPlays = (p) => p.waitForFunction(() => { const v = document.querySelector('video'); return v && !v.paused && v.currentTime > 0; });
export const ownMove = (d) => ({ ...d, exercises: [...d.exercises, { id: 9401, name: 'Cable Y raise', muscle_group: 'Shoulders', equipment: null, custom: true }] });
const ownMissing = (d) => ({ ...ownMove(d), exercises: ownMove(d).exercises.map((e) => (e.id === 9401 ? { ...e, media: { kind: 'photo', file: 'exercise-media/9401-1.jpg', thumb: 'exercise-media/9401-1-t.jpg', w: 4, h: 3, bytes: 1 } } : e)) });
// The first lift of the session Start offers, as one you added yourself.
export const SQUAT = FIXTURE.exercises.find((e) => e.name === 'Back Squat').id;
export const ownToday = (d) => ({ ...d, exercises: d.exercises.map((e) => (e.id === SQUAT ? { ...e, custom: true } : e)) });
/** Through the button, so the file picker is really opened by the tap. */
export const pickOwn = async (p, file) => {
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), btnNamed(p, en['own.add']).click()]);
  await chooser.setFiles(file);
};
export const addOwn = async (p, file) => { await pickOwn(p, file); await p.locator('.own-media').waitFor(); };

/** A fat-loss goal whose range the last weigh-in is already under. */
const pastGoal = (d) => ({ ...d, goals: [{ ...(d.goals?.[0] || { id: 'g1' }), direction: 'lose', start_weight_kg: 90, target_low_kg: 80, target_high_kg: 82 }], body_logs: [{ id: 1, log_date: '2026-10-01', weight_kg: 85 }, { id: 2, log_date: '2026-11-05', weight_kg: 79 }] });

/** TEST-1 part B: sheets and states a route alone never shows. Each runs
 * at 360 and 412 px, left to right, with the same checks as the routes.
 * Not here: the permissions sheet (only on a phone) and DaySheet (no
 * screen opens it today). */
// "Build a workout for me": a sheet from one of its three chips, or a row's.
const makeSheet = (icon) => async (p) => { await p.locator(`.make-chips .chip-btn:has([data-icon="${icon}"])`).click(); await p.locator('.sheet').waitFor(); };
const makeRow = async (p, n = 0) => { await p.locator('.make-row').nth(n).click(); await p.locator('.sheet').waitFor(); };
const inSheet = async (p, name) => { await p.locator('.sheet').getByRole('button', { name }).first().click(); await p.locator('.sheet').waitFor({ state: 'detached' }); };
const kitIs = (equipment) => (d) => ({ ...d, settings: { ...d.settings, training: { ...(d.settings?.training || {}), equipment } } });
const safetyIs = (gates, more = {}) => (d) => ({ ...d, safety: { ...SCREENED, gates: { ...SCREENED.gates, ...gates }, ...more } });
const allWorked = (d) => ({ ...d, workouts: [...d.workouts, { id: 9900, log_date: '2026-11-05', workout_type: 'gym', notes: 'Everything', session_key: null, started_at: null, finished_at: Date.parse('2026-11-05T08:00:00Z'), checklist_items: [], sets: d.exercises.filter((x) => ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'].includes(x.muscle_group)).slice(0, 40).flatMap((x, i) => [1, 2, 3].map((n) => ({ id: 99000 + i * 3 + n, exercise_id: x.id, set_number: n, reps: 8, weight_kg: 30, rpe: 8 }))) }] });
const skilled = (d) => ({ ...d, settings: { ...d.settings, training: { ...(d.settings?.training || {}), level: 'intermediate' } } });
const knownLifts = (d) => ({ ...d, workouts: [2, 9, 16, 23, 30].map((n, i) => ({ id: 9800 + i, log_date: new Date(NOW.getTime() - n * 86400000).toISOString().slice(0, 10), workout_type: 'gym', notes: 'Gym', session_key: null, started_at: null, finished_at: '2026-10-01T08:00:00', sets: d.exercises.map((e, k) => ({ id: 980000 + i * 1000 + k, exercise_id: e.id, set_number: 1, reps: 6, weight_kg: 40, rpe: null })), checklist_items: [] })) });
const buildReady = (p) => p.locator('.build-day').first().waitFor();
const buildDay = async (p) => { await p.locator('.list-row:has(.build-day)').first().click(); await p.locator('.sheet .make-row').first().waitFor(); };
const makeHead = (p) => p.locator('.make-head').waitFor();
const another = (p) => p.getByRole('button', { name: en['make.another'] }).click();
const secondOption = (p) => p.locator('p, .make-quiet', { hasText: /Option 2 of \d/ }).waitFor();
const makeNone = (p) => p.locator('.make-none').waitFor();

const open3d = (p) => p.getByRole('button', { name: en['body3d.open'] }).click();
const shown3d = (p) => p.waitForFunction(() => document.querySelector('.body3d canvas') && !document.querySelector('.body3d-flat'));
const tapChest3d = async (p) => { const b = await p.locator('.body3d canvas').boundingBox(); await p.mouse.click(b.x + b.width / 2 + 14, b.y + b.height * 0.25); };

export const STATES = [
  // Build a workout for me (Dec 2026).
  { name: 'make: light', route: '/plan/make', data: lightTheme, check: makeHead },
  { name: 'make: time sheet', route: '/plan/make', act: makeSheet('timer') },
  { name: 'make: muscle sheet', route: '/plan/make', act: async (p) => { await makeSheet('person')(p); await p.locator('.sheet .chip-btn').first().click(); } },
  { name: 'make: equipment sheet', route: '/plan/make', data: twoGyms, act: makeSheet('dumbbell') },
  { name: 'make: two muscles', route: '/plan/make', act: async (p) => { await makeSheet('person')(p); for (const m of ['Shoulders', 'Arms']) await p.locator('.sheet .chip-btn', { hasText: m }).click(); await inSheet(p, en['make.useMuscles']); }, check: makeHead },
  { name: 'make: second option', route: '/plan/make', act: another, check: secondOption },
  { name: 'make: kept, the number stays', route: '/plan/make', act: async (p) => { await makeRow(p); await p.locator('.sheet').getByRole('button', { name: en['make.keep'] }).click(); await p.locator('.sheet-x').click(); await p.locator('.sheet').waitFor({ state: 'detached' }); }, check: (p) => p.locator('p', { hasText: /Option 1 of \d/ }).waitFor() },
  { name: 'make: exercise sheet', route: '/plan/make', act: (p) => makeRow(p) },
  { name: 'light: make: exercise sheet', route: '/plan/make', data: lightTheme, act: (p) => makeRow(p, 1) },
  { name: 'make: kept and swapped', route: '/plan/make', act: async (p) => { await makeRow(p); await p.locator('.sheet .list-row').first().click(); await p.locator('.sheet').waitFor({ state: 'detached' }); await p.getByRole('button', { name: en['make.another'] }).click(); }, check: (p) => p.locator('.make-row [data-icon="lock"]').waitFor() },
  { name: 'make: saved', route: '/plan/make', act: (p) => p.getByRole('button', { name: en['make.save'], exact: true }).click(), check: async (p) => { await p.locator('.toast').waitFor({ state: 'attached' }); await p.locator('.toast').waitFor({ state: 'detached' }); } },
  { name: 'make: started', route: '/plan/make', act: (p) => p.getByRole('button', { name: en['make.start'], exact: true }).click(), check: (p) => p.locator('.head-line').waitFor() },
  { name: 'make: undo right after start', route: '/plan/make', act: async (p) => { await makeRow(p); const to = await p.locator('.sheet .list-row .grow').first().innerText(); await p.locator('.sheet .list-row').first().click(); await p.locator('.sheet').waitFor({ state: 'detached' }); await p.getByRole('button', { name: en['make.start'], exact: true }).click(); await p.locator('.undo-toast .undo').dispatchEvent('click'); await p.locator('.make-row', { hasText: to }).waitFor(); }, check: makeHead },
  { name: 'make: answers changed since it was saved', route: '/plan/make', act: async (p) => {
    await p.getByRole('button', { name: en['make.save'], exact: true }).click();
    await p.getByText(en['make.savedShort'], { exact: true }).waitFor();
    await p.waitForTimeout(600);
    await p.evaluate(() => { const k = 'fitness-os-data-v1'; const d = JSON.parse(localStorage.getItem(k)); d.safety = { ...d.safety, gates: { ...d.safety.gates, needs_clearance: true, beginner_only: true } }; localStorage.setItem(k, JSON.stringify(d)); location.hash = '#/workout?session=made_1'; location.reload(); });
  }, check: (p) => p.getByText(en['make.doctor']).waitFor() },
  { name: 'make: too few for the equipment', route: '/plan/make', data: (d) => kitIs([])(safetyIs({}, { injury_areas: ['lower_back'] })(d)), act: async (p) => { await makeSheet('person')(p); await inSheet(p, en['make.focus.upper']); }, check: makeNone },
  { name: 'make: limits leave too few', route: '/plan/make', data: safetyIs({ pregnancy_safe: true, beginner_only: true }, { injury_areas: ['shoulder', 'elbow_wrist', 'lower_back', 'hip', 'knee', 'ankle'] }), act: async (p) => { await makeSheet('person')(p); await inSheet(p, en['make.focus.lower']); } },
  { name: 'make: everything recovering', route: '/plan/make', data: allWorked, check: makeNone },
  { name: 'make: doctor and breathing', route: '/plan/make', data: safetyIs({ needs_clearance: true, beginner_only: true }), check: makeHead },
  { name: 'make: birth question', route: '/plan/make', data: safetyIs({ nursing_extra: true }), check: (p) => p.getByText(en['make.birthQ']).waitFor() },
  { name: 'make: injury spot not picked', route: '/plan/make', data: safetyIs({ beginner_only: true }, { injury_no_spot: true }), check: (p) => p.getByText(en['make.spotNote']).waitFor() },
  { name: 'make: pain last time', route: '/plan/make', data: painData, check: (p) => p.getByText('Knee again').waitFor() },
  { name: 'make: a workout is running', route: '/workout', act: async (p) => { await startSession(p); await p.evaluate(() => { location.hash = '#/plan/make'; }); }, check: (p) => p.getByText(en['make.running']).waitFor() },
  { name: 'build: light', route: '/plan/build', data: lightTheme, check: buildReady },
  { name: 'build: days sheet, five days', route: '/plan/build', data: skilled, act: async (p) => { await makeSheet('calendar')(p); await inSheet(p, en['build.daysN'].replace('{n}', '5')); await p.locator('.build-day').nth(4).waitFor(); await makeSheet('calendar')(p); } },
  { name: 'build: second option', route: '/plan/build', act: another, check: secondOption },
  { name: 'build: goal sheet', route: '/plan/build', act: makeSheet('trend') },
  { name: 'build: time sheet', route: '/plan/build', act: makeSheet('timer') },
  { name: 'build: equipment sheet', route: '/plan/build', act: makeSheet('dumbbell') },
  { name: 'build: a day', route: '/plan/build', act: buildDay },
  { name: 'light: build: a day', route: '/plan/build', data: lightTheme, act: buildDay },
  { name: 'build: short, light on some muscles', route: '/plan/build', act: async (p) => { await makeSheet('timer')(p); await inSheet(p, en['make.min'].replace('{n}', '20')); await makeSheet('calendar')(p); await inSheet(p, en['build.daysN'].replace('{n}', '2')); }, check: (p) => p.getByText(en['build.low'].split('{list}')[1].trim()).waitFor() },
  { name: 'build: get stronger, nothing logged yet', route: '/plan/build', data: (d) => skilled({ ...d, workouts: [] }), act: async (p) => { await makeSheet('trend')(p); await inSheet(p, en['build.goal.strong']); }, check: (p) => p.getByText(en['build.noHeavy']).first().waitFor() },
  { name: 'build: too few exercises for five days', route: '/plan/build', data: (d) => skilled(kitIs([])(d)), act: async (p) => { await makeSheet('calendar')(p); await inSheet(p, en['build.daysN'].replace('{n}', '5')); }, check: makeNone },
  { name: 'build: too little time', route: '/plan/build', data: skilled, act: async (p) => { await makeSheet('timer')(p); await inSheet(p, en['make.min'].replace('{n}', '20')); await makeSheet('calendar')(p); await inSheet(p, en['build.daysN'].replace('{n}', '4')); }, check: makeNone },
  { name: 'build: get stronger, lifts known', route: '/plan/build', data: (d) => skilled(knownLifts(d)), act: async (p) => { await makeSheet('trend')(p); await inSheet(p, en['build.goal.strong']); }, check: (p) => p.getByText(en['build.heavy'].split('{n}')[0].trim()).first().waitFor() },
  { name: 'build: easier training', route: '/plan/build', data: safetyIs({ needs_clearance: true, beginner_only: true }), act: makeSheet('calendar'), check: (p) => p.getByText(en['build.daysNote']).waitFor() },
  { name: 'build: use this plan', route: '/plan/build', act: async (p) => { await p.locator('.make-start').click(); await p.locator('.sheet').waitFor(); } },
  { name: 'build: in use, under Your plans', route: '/plan/build', act: async (p) => { await p.locator('.make-start').click(); await inSheet(p, en['routines.use']); await p.waitForURL(/#\/plan$/); await p.evaluate(() => { location.hash = '#/plan/routines'; }); }, check: (p) => p.getByText(en['routines.running']).first().waitFor() },
  { name: 'start: build a workout on a rest day', route: '/workout', data: restWeek, act: (p) => p.getByText(en['make.open']).scrollIntoViewIfNeeded() },
  { name: 'text 160%: make', route: '/plan/make', data: hugeText, check: makeHead },
  { name: 'sheet: weigh-in', route: '/', act: (p) => btnNamed(p, new RegExp(`${en['home.weightLog']}|${en['home.weightFirst']}`)).first().click() },
  { name: 'meals: extra foods', route: '/meals', data: withExtras, act: (p) => p.getByText('+ Protein shake').scrollIntoViewIfNeeded() },
  { name: 'sheet: add something else', route: '/meals', data: withExtras, act: (p) => addElse(p), check: (p) => p.locator('.msheet-act', { hasText: en['repeat.open'] }).waitFor() },
  { name: 'sheet: add food', route: '/meals', data: withExtras, act: (p) => addElse(p, en['add.food']) },
  { name: 'sheet: add food to a meal', route: '/meals', data: withExtras, act: (p) => mealAction(p, en['extra.add'], 2) },
  { name: 'sheet: same as yesterday', route: '/meals', data: withExtras, act: (p) => addElse(p, en['repeat.open']) },
  { name: 'sheet: meal', route: '/meals', act: (p) => openMeal(p, 2), check: (p) => p.locator('.msheet-swap').waitFor() },
  { name: 'light: sheet: meal', route: '/meals', data: lightTheme, act: (p) => openMeal(p, 2), check: (p) => p.locator('.msheet-swap').waitFor() },
  { name: 'meals: ticked row', route: '/meals', act: async (p) => { await p.getByRole('button', { name: 'Breakfast eaten' }).click(); await p.locator('.mrow .check.on').first().waitFor(); } },
  { name: 'meals: cooked twice', route: '/meals', act: async (p) => { await mealAction(p, en['cook.open'], 2); await p.getByText(/^Cooking twice/).first().waitFor(); } },
  { name: 'sheet: meal cooked twice', route: '/meals', act: async (p) => { await mealAction(p, en['cook.open'], 2); await p.getByText(/^Cooking twice/).first().waitFor(); await openMeal(p, 2); }, check: (p) => p.locator('.msheet-act', { hasText: en['cook.undoRow'] }).waitFor() },
  { name: 'meals: leftover day', route: '/meals', act: async (p) => { await mealAction(p, en['cook.open'], 2); await p.getByRole('button', { name: en['meals.nextDay'] }).click(); await p.getByText(/^Leftovers from/).first().waitFor(); } },
  { name: 'meals: supplements', route: '/meals', data: (d) => ({ ...d, supplements: { list: ['Creatine 5 g', 'Vitamin D', 'Fish oil'], days: { '2026-11-06': ['Creatine 5 g'] } } }), act: async (p) => { await p.getByRole('button', { name: /Vitamin D/ }).scrollIntoViewIfNeeded(); } },
  { name: 'meals: supplements edit', route: '/meals', data: (d) => ({ ...d, supplements: { list: ['Creatine 5 g', 'Vitamin D'], days: {} } }), act: async (p) => { await btnNamed(p, en['supp.edit']).click(); } },
  { name: 'meals: first supplement from the chooser', route: '/meals', act: async (p) => { await addElse(p, en['add.supplement']); await p.getByRole('textbox', { name: en['supp.name'] }).waitFor(); } },
  // Food label scan: a made-up reader gives the words, the photo is a stand-in.
  { name: 'sheet: food label scanned', route: '/meals', act: (p) => scanLabel(p, LABEL_WORDS), check: async (p) => { if (await p.getByRole('textbox', { name: en['other.carbs'] }).last().inputValue() !== '21') throw new Error('30 g of 69 g carbs per 100 g should fill in 21'); if (await p.getByRole('button', { name: en['other.save'] }).isDisabled()) throw new Error('a full label can be saved'); } },
  { name: 'light: sheet: food label scanned', route: '/meals', data: lightTheme, act: (p) => scanLabel(p, LABEL_WORDS) },
  { name: 'sheet: food label with a number missing', route: '/meals', act: (p) => scanLabel(p, LABEL_WORDS.filter((w) => w.t !== 'Protein')), check: async (p) => { await p.getByText(en['label.gap']).scrollIntoViewIfNeeded(); if (await p.getByRole('button', { name: en['other.save'] }).isEnabled()) throw new Error('saved without the missing protein'); } },
  { name: 'sheet: food label with no heading', route: '/meals', act: (p) => scanLabel(p, LABEL_WORDS.filter((w) => w.y0 > 0 && w.x0 < 600)), check: async (p) => { await p.getByText(en['label.which']).waitFor(); const save = p.getByRole('button', { name: en['other.save'] }); if (await save.isEnabled()) throw new Error('saved before the column was chosen'); await p.getByRole('button', { name: en['label.serving'] }).click(); if (await save.isDisabled()) throw new Error('column chosen, still not saveable'); } },
  { name: 'sheet: food label removed', route: '/meals', act: (p) => scanLabel(p, LABEL_WORDS), check: async (p) => { await p.getByRole('button', { name: en['label.close'] }).click(); if (await p.getByRole('textbox', { name: en['other.carbs'] }).inputValue() !== '') throw new Error('scanned carbs left behind'); } },
  { name: 'sheet: food label not read', route: '/meals', act: (p) => scanLabel(p, []), check: (p) => p.getByText(en['label.none']).scrollIntoViewIfNeeded() },
  { name: 'sheet: food label, calories hidden', route: '/meals', data: (d) => ({ ...withExtras(d), safety: { ...(d.safety || {}), hide_kcal: true } }), act: (p) => scanLabel(p, LABEL_WORDS), check: async (p) => { if (await p.locator('.sheet').getByText(/kcal/i).count()) throw new Error('kcal shown with Hide calories on'); } },
  { name: 'sheet: food found by barcode', route: '/meals', data: (d) => ({ ...d, my_foods: (d.my_foods || []).map((f, i) => (i === 0 ? { ...f, barcode: '6221234567891' } : f)) }), act: async (p) => { await mealAction(p, en['other.open']); await p.getByRole('textbox', { name: en['barcode.label'] }).fill('6221234567891'); await p.getByText(/^Found: /).waitFor(); } },
  { name: 'sheet: ate something else', route: '/meals', act: (p) => mealAction(p, en['other.open']) },
  { name: 'meals: something else sized bigger', route: '/meals', act: async (p) => { await mealAction(p, en['other.open']); await p.getByRole('button', { name: en['other.size.bigger'], exact: true }).click(); }, check: (p) => p.getByText(en['other.size.biggerName']).first().waitFor() },
  // T-09: typed text, then the backdrop: asks before throwing it away.
  { name: 'sheet: discard what you typed?', route: '/meals', act: async (p) => { await mealAction(p, en['other.open']); await p.getByRole('textbox', { name: en['other.name'] }).fill('Koshari'); await p.locator('.sheet-x').click(); }, check: async (p) => { await p.getByText(en['sheet.discardQ']).first().waitFor(); await p.getByRole('button', { name: en['sheet.keep'] }).click(); if ((await p.getByRole('textbox', { name: en['other.name'] }).inputValue()) !== 'Koshari') throw new Error('typed text lost'); await p.locator('.sheet-x').click(); } },
  // T-08: set up at 21:00 today, session 07:00: Home is calm.
  { name: 'home: setup day, after the session time', route: '/', now: new Date('2026-11-06T19:30:00Z'), data: (d) => ({ ...d, setup: { ...(d.setup || {}), done_on: '2026-11-06', done_min: 21 * 60 }, workouts: d.workouts.filter((w) => w.log_date !== '2026-11-06'), settings: { ...d.settings, habits_invite: {}, modules: { ...(d.settings?.modules || {}), quests: false } } }), check: async (p) => { await p.locator('.page').first().waitFor(); if (await p.getByText(en['invite.title']).count()) throw new Error('habits invite on setup day'); if (await p.locator('.today-move').count()) throw new Error('Still time today? on setup day'); } },
  // T-02: Hide calories on, the sheet shows no kcal at all (saved foods too).
  { name: 'sheet: ate something else, calories hidden', route: '/meals', data: (d) => ({ ...withExtras(d), safety: { ...(d.safety || {}), hide_kcal: true } }), act: (p) => mealAction(p, en['other.open']), check: async (p) => { if (await p.locator('.sheet').getByText(/kcal/i).count()) throw new Error('kcal shown with Hide calories on'); } },
  // T-04: no profile yet, no plan-default "/ 1970 kcal" as if it were theirs.
  { name: 'meals: empty profile', route: '/meals', data: (d) => ({ ...d, profile: {}, body_logs: [] }), check: async (p) => { await p.getByText(en['meals.setTargets']).waitFor(); if (await p.locator('.meals-top').getByText(/\/ \d+ kcal/).count()) throw new Error('plan kcal shown as a target'); } },
  // T-03: photos due, but weight hidden: no photo card on Home.
  { name: 'home: start menu, last workout again', route: '/', now: new Date('2026-11-08T04:30:00Z'), data: (d) => ({ ...d, workouts: [...d.workouts, { id: 9851, log_date: '2026-11-05', workout_type: 'gym', session_key: 'full_b', notes: 'Full body B', started_at: 1, checklist_items: [], finished_at: Date.parse('2026-11-05T08:00:00Z'), sets: [] }] }), act: async (p) => { await btnNamed(p, en['home.startMore']).click(); }, check: (p) => p.locator('.split-menu').getByText(en['home.startAgain']).waitFor() },
  { name: 'home: water goal met, big text', route: '/', data: (d) => bigText({ ...d, hydration_logs: [...d.hydration_logs, { id: 9901, log_date: '2026-11-06', ml: 4000 }] }), check: (p) => p.locator('[data-tile="water"] .tone-water').waitFor() },
  { name: 'home: weight card', route: '/', act: (p) => p.locator('.weight-card').scrollIntoViewIfNeeded(), check: (p) => p.getByRole('link', { name: en['home.weightPhoto'] }).waitFor() },
  { name: 'home: split start menu', route: '/', now: new Date('2026-11-08T04:30:00Z'), act: async (p) => { await btnNamed(p, en['home.startMore']).click(); }, check: (p) => p.locator('.split-menu').getByRole('button', { name: en['home.startShortTime'] }).waitFor() },
  { name: 'home: night look', route: '/', now: new Date('2026-11-07T21:30:00Z'), check: (p) => p.locator('.night-card').waitFor() },
  { name: 'home: next thing light', route: '/', now: new Date('2026-11-07T14:00:00Z'), check: (p) => p.locator('.stat-tile.card-glow').waitFor() },
  { name: 'night: wind down', route: '/night', now: new Date('2026-11-07T21:30:00Z'), check: (p) => p.locator('.night-next').waitFor() },
  { name: 'light: night: wind down', route: '/night', now: new Date('2026-11-07T21:30:00Z'), data: lightTheme, check: (p) => p.locator('.night-next').waitFor() },
  { name: 'home: rest day aurora', route: '/', check: (p) => p.locator('.aurora[data-mood="rest"]').waitFor({ state: 'attached' }) },
  { name: 'home: photos due, weight hidden', route: '/', data: (d) => ({ ...d, safety: { ...(d.safety || {}), hide_weight: true }, progress_photos: [{ id: 1, date: '2026-09-01', pose: 'front', file: 'a.jpg' }] }), check: async (p) => { await p.locator('.page').first().waitFor(); if (await p.getByText(en['photos.dueTitle']).count()) throw new Error('photo nudge with weight hidden'); } },
  { name: 'sheet: something else eaten, cooked twice', route: '/meals', data: cookedThenOther, act: (p) => openMeal(p, 2), check: async (p) => { await p.locator('.msheet-act', { hasText: en['cook.undoRow'] }).waitFor(); await p.locator('.msheet-act', { hasText: en['meals.changeOther'] }).waitFor(); } },
  // T-33: extras with no carbs or fat given: Meals says the numbers read low.
  { name: 'meals: carbs and fat read low', route: '/meals', data: withExtras, check: (p) => p.getByText(en['meals.cfPartial']).waitFor() },
  // T-31: swapping a meal: every row says how it differs from the meal now.
  { name: 'library: swap shows the difference', route: '/meals/library?slot=lunch&date=2026-11-06', check: (p) => p.getByText(/ vs now$|^About the same as now$/).first().waitFor() },
  { name: 'meals: undo something else', route: '/meals', data: cookedThenOther, act: async (p) => { await p.addStyleTag({ content: '.toast.undo-toast{display:flex!important}' }); await p.getByRole('button', { name: 'Lunch eaten' }).click(); }, check: (p) => p.locator('.undo-toast .undo').waitFor() },
  { name: 'stats: meals last 7 days', route: '/stats', act: openMore, check: (p) => p.getByText(en['mweek.title']).waitFor() },
  { name: "sheet: what's new", route: '/settings/about', act: (p) => p.getByRole('button', { name: new RegExp(`^${en['whatsNew.title']}`) }).first().click() },
  { name: 'settings: search', route: '/settings', act: async (p) => { await p.getByRole('button', { name: en['settings.search'] }).click(); await p.getByRole('searchbox').fill('rest'); } },
  { name: 'settings: training all open', route: '/settings/training', act: async (p) => { for (const k of ['set.equipExp', 'set.soundsVib', 'set.advanced']) await p.getByRole('button', { name: en[k] }).click(); } },
  { name: 'sheet: rest time', route: '/settings/training', act: (p) => p.getByRole('button', { name: new RegExp(`^${en['set.restBig']}`) }).click() },
  // Q175: after Export backup, the offer to send a copy off the phone.
  { name: 'settings: send backup offer', route: '/settings/data', act: async (p) => { await p.getByRole('button', { name: /^Export backup/ }).click(); await p.getByRole('button', { name: en['send.notNow'] }).waitFor(); } },
  // Import from another app: the sheet, its preview (unit asked, trimmed), a refusal, a workout open, and taking an import out.
  { name: 'sheet: import from another app', route: '/settings/data', act: openImport, check: (p) => p.getByRole('button', { name: en['import.choose'] }).waitFor() },
  { name: 'sheet: import preview asks the unit', route: '/settings/data', act: async (p) => { await openImport(p); await pickImport(p, STRONG_CSV); }, check: async (p) => { await p.getByText(en['import.unit']).waitFor(); await p.locator('.sheet details summary').first().click(); if (!(await p.getByRole('button', { name: /^Add \d+ workouts?$/ }).isDisabled())) throw new Error('Add is on before a unit is picked'); } },
  { name: 'sheet: import refused', route: '/settings/data', act: async (p) => { await openImport(p); await pickImport(p, 'a,b\n1,2'); }, check: (p) => p.getByText(en['import.err.unknown']).waitFor() },
  { name: 'import: added, with Undo', route: '/settings/data', act: async (p) => { await openImport(p); await pickImport(p, STRONG_CSV); await p.getByRole('button', { name: 'lb', exact: true }).click(); await p.getByRole('button', { name: 'Add 2 workouts' }).click(); await p.locator('.sheet').first().waitFor({ state: 'detached' }); }, check: async (p) => { await p.getByText(/^7 workouts/).waitFor(); await p.locator('.undo-toast .undo').dispatchEvent('click'); await p.getByText(/^5 workouts/).waitFor(); } },
  { name: 'sheet: import from FitNotes', route: '/settings/data', act: async (p) => { await openImport(p); await pickImport(p, FITNOTES_CSV); }, check: async (p) => { await p.getByText('3 workouts from FitNotes').waitFor(); await p.getByRole('button', { name: 'Add 3 workouts' }).waitFor(); } },
  { name: 'sheet: import, check names', route: '/settings/data', act: openNames, check: async (p) => { if (!(await p.locator('.sheet .list-row').first().innerText()).includes(en['import.nameNew'])) throw new Error('new names come first'); await p.getByText('Goes to Back Squat').waitFor(); } },
  { name: 'sheet: import, pick an exercise', route: '/settings/data', act: async (p) => { await openNames(p); await p.getByRole('button', { name: /^Barbell Squat/ }).click(); }, check: async (p) => { await p.getByText(en['import.nameAsk']).waitFor(); await p.getByRole('button', { name: 'Back Squat', pressed: true }).waitFor(); await p.getByLabel(en['import.nameSearch']).fill('one-arm dumbbell row'); await p.getByRole('button', { name: 'One-Arm Dumbbell Row' }).waitFor(); } },
  { name: 'sheet: import, name kept as new', route: '/settings/data', act: async (p) => { await openNames(p); await p.getByRole('button', { name: /^Barbell Squat/ }).click(); await p.getByRole('button', { name: en['import.nameKeep'] }).click(); }, check: (p) => p.getByRole('button', { name: `Barbell Squat ${en['import.nameNew']}` }).waitFor() },
  { name: 'sheet: import, FitNotes backup refused', route: '/settings/data', act: async (p) => { await openImport(p); await pickImport(p, 'SQLite format 3\0'); }, check: (p) => p.getByText(en['import.err.fitnotes']).waitFor() },
  { name: 'sheet: import from Apple Health', route: '/settings/data', act: pickApple, check: async (p) => { await p.getByText('2 workouts from Apple Health').waitFor(); await p.getByText('Days of weight or waist: 2').waitFor(); await p.locator('.sheet details summary').first().click(); await p.getByText(/^Left out: 1 /).waitFor(); } },
  { name: 'sheet: import, reading a big file', route: '/settings/data', act: async (p) => { await p.evaluate(() => { window.Worker = class { terminate() {} postMessage() { setTimeout(() => this.onmessage({ data: { part: 0.42 } }), 50); } }; }); await openImport(p); await p.locator('input[type=file][data-import]').setInputFiles(APPLE_ZIP); }, check: async (p) => { await p.getByText('Reading your file… 42%').waitFor(); await p.getByRole('button', { name: en['common.cancel'] }).waitFor(); } },
  { name: 'sheet: remove an Apple Health import', route: '/settings/data', act: async (p) => { await pickApple(p); await p.getByRole('button', { name: en['import.addAll'] }).click(); await p.locator('.sheet').first().waitFor({ state: 'detached' }); await openImport(p); await p.getByRole('button', { name: new RegExp(`^${en['import.remove']}`) }).click(); }, check: async (p) => { await p.getByText(/Workouts: 2. Days of weight or waist: 2/).waitFor(); await p.getByRole('button', { name: en['import.removeGo'], exact: true }).waitFor(); } },
  { name: 'sheet: import with a workout open', route: '/settings/data', data: (d) => ({ ...d, workouts: [...d.workouts, { ...importedBefore(d).workouts.at(-1), id: 9701, log_date: '2026-11-06', imported: undefined, import_id: undefined, started_at: NOW.getTime() - 600000 }] }), act: openImport, check: (p) => p.getByRole('button', { name: en['import.goWorkout'] }).waitFor() },
  { name: 'sheet: remove last import', route: '/settings/data', data: importedBefore, act: async (p) => { await openImport(p); await p.getByRole('button', { name: new RegExp(`^${en['import.remove']}`) }).click(); }, check: (p) => p.getByRole('button', { name: en['import.removeGo'], exact: true }).waitFor() },
  { name: 'sheet: export CSV', route: '/settings/data', act: (p) => p.getByRole('button', { name: new RegExp(`^${en['set.exportCsv']}`) }).click() },
  // The guided tour walks every page (29 Nov): replay it from Help, then
  // Next until the stop on that page is lit.
  ...[['tour: plan week', 'tour.planWeek.title'], ['tour: start', 'tour.startGo.title'], ['tour: meal tick', 'tour.mealsCard.title'], ['tour: stats views', 'tour.statsTabs.title'], ['tour: settings', 'tour.settingsSearch.title']].map(([name, key]) => ({
    name,
    route: '/settings/help',
    act: async (p) => {
      await btnNamed(p, new RegExp(`^${en['tour.replay']}`)).click();
      for (let n = 0; n < 30; n += 1) {
        const title = p.locator('.tour-card:not(.wait) .tour-title');
        await title.waitFor({ timeout: 3000 });
        if ((await title.textContent()) === en[key]) break;
        await p.locator('.tour-card .tour-btn').last().click();
      }
      await p.waitForTimeout(450);
    },
  })),
  { name: 'library: muscle swipe cards', route: '/library', act: async (p) => { await p.route('**/exercise-db/index.json', (r) => r.fulfill({ json: { exercises: CLIMBER_CATALOGUE } })); await p.reload(); }, check: (p) => p.locator('.muscle-cards .m-card').first().waitFor() },
  // Layout A (Dec 2026): See all opens every session; stars pin up to 4.
  { name: 'home: see all sessions sheet', route: '/', act: async (p) => { await p.locator('.deck-all').click(); await p.locator('.all-grid').first().waitFor(); }, check: (p) => p.getByText(en['deck.allTitle']).first().waitFor() },
  { name: 'home: see all, deck full note', route: '/', act: async (p) => { await p.locator('.deck-all').click(); await p.locator('.deck-yoga .all-pin').click(); }, check: (p) => p.getByText(en['deck.full'].replace('{n}', '4')).waitFor() },
  { name: 'home: deck with pinned boxing and yoga', route: '/', data: (d) => ({ ...d, settings: { ...d.settings, deck_pins: ['boxing', 'yoga', 'recovery'] } }), check: (p) => p.locator('.deck-boxing, .deck-yoga').first().waitFor() },
  { name: 'session: yoga, drill sets', route: '/session/yoga', check: (p) => p.getByRole('button', { name: 'Open hips' }).waitFor() },
  { name: 'session: jump rope, no jumping on', route: '/session/rope', data: (d) => ({ ...d, safety: { ...(d.safety || {}), low_impact: true } }), check: (p) => p.getByText(en['guided.low']).waitFor() },
  { name: 'session: another sport, match result', route: '/session/sport', check: (p) => p.getByRole('button', { name: 'Win' }).waitFor() },
  { name: 'follow: shadow boxing', route: '/follow?src=guided:boxing.0' },
  { name: 'follow: wake-up, playing (photo)', route: '/follow?src=guided:wake.0', act: async (p) => { await p.getByRole('button', { name: /^Start/ }).click(); }, check: (p) => p.locator('.timer-full .move-pic :is(img, video)').first().waitFor() },
  { name: 'follow: yoga, playing (pose photo)', route: '/follow?src=guided:yoga.0', act: async (p) => { await p.getByRole('button', { name: /^Start/ }).click(); for (let i = 0; i < 8 && !(await p.locator('.timer-full .move-pic :is(img, video)[src*="move-"]').count()); i++) { await btnNamed(p, en['aria.next']).click(); await p.waitForTimeout(150); } }, check: (p) => p.locator('.timer-full .move-pic :is(img, video)[src*="move-"]').first().waitFor() },
  { name: 'follow: core, playing (photo)', route: '/follow?src=guided:core.0', act: async (p) => { await p.getByRole('button', { name: /^Start/ }).click(); } },
  { name: 'home: session deck, second card brought up', route: '/', act: async (p) => { const d = p.locator('.session-deck'); await d.scrollIntoViewIfNeeded(); await d.locator('.deck-pos-1').dispatchEvent('click'); await d.locator('.deck-pos-0').waitFor(); } },
  { name: 'sheet: stats tiles', route: '/stats', act: async (p) => { await openMore(p); await p.getByRole('button', { name: en['tiles.edit'] }).click(); await p.getByRole('dialog', { name: en['tiles.title'] }).waitFor(); } },
  { name: 'stats: tiles chosen', route: '/stats', data: (d) => ({ ...d, settings: { ...d.settings, stats_tiles: { order: ['weight', 'week'], hidden: ['sleep'] } } }), check: (p) => p.locator('.bento').waitFor() },
  { name: 'library: one group', route: '/library', act: (p) => p.getByRole('button', { name: 'Shoulders', exact: true }).first().click() },
  { name: 'library: equipment filter', route: '/library', act: async (p) => { const s = p.getByRole('combobox', { name: 'Equipment' }); await s.waitFor(); await s.selectOption('dumbbell'); } },
  { name: 'exercise: chart top set, 3 months', route: '/library/1', act: async (p) => { await p.getByRole('button', { name: en['chart.m.top'], exact: true }).click(); await p.getByRole('button', { name: en['chart.r.3m'], exact: true }).click(); } },
  { name: 'start: recovery from the week', route: '/workout', act: async (p) => { await openOther(p); await p.getByRole('button', { name: /^Recovery/ }).first().click(); await p.locator('.sheet').first().waitFor(); await p.getByRole('button', { name: '10 min' }).click(); } },
  { name: 'follow: recovery, 35 min', route: '/follow?src=recovery:35' },
  // WUP-1: the warm-up drills follow the day's exercises, on Plan, Start and the follow-along.
  { name: 'plan: warm-up open', route: '/plan', act: async (p) => { await p.locator('details.warm-more summary').first().click(); }, check: (p) => p.getByText('Reach and Pull-down', { exact: false }).first().waitFor() },
  { name: 'start: start options menu', route: '/workout', act: async (p) => { await openFullA(p); await btnNamed(p, en['home.startMore']).click(); }, check: (p) => p.locator('.split-menu').getByRole('button', { name: new RegExp(en['start.otherItem']) }).waitFor() },
  { name: 'start: other sessions cover flow', route: '/workout', act: async (p) => { await openFullA(p); await openOther(p); }, check: (p) => p.locator('.sheet .other-card').first().waitFor() },
  { name: 'follow: warm-up', route: '/follow?src=warmup:full_a', check: (p) => p.getByText('Reach and Pull-down', { exact: false }).first().waitFor() },
  // Move pictures (Dec 2026): the list before Start has a small picture per
  // move; playing, the big picture swaps start and end poses.
  { name: 'follow: warm-up playing', route: '/follow?src=warmup:full_a', act: async (p) => {
    await p.getByRole('button', { name: /^Start / }).click();
    // CI has no downloaded photos (no exercise-db catalogue), so wait on the step, not its picture.
    await p.locator('.timer-full .follow-name').waitFor();
  } },
  { name: 'follow: reach and pull-down photo', route: '/follow?src=warmup:full_a', act: async (p) => {
    await p.getByRole('button', { name: /^Start / }).click();
    for (let i = 0; i < 8 && !(await p.locator('.follow-name', { hasText: 'Reach and Pull-down' }).count()); i++) await p.getByRole('button', { name: en['aria.next'] }).click();
    await p.locator('.follow-name', { hasText: 'Reach and Pull-down' }).waitFor();
  } },
  // D-19: the install guide's file card names tafra-<version>.apk.
  { name: 'install guide: file name', route: '/settings/install', check: (p) => p.getByText(en['install.card.file']).first().waitFor() },
  // S-JRN-6: done this week / not done yet on Start's list.
  { name: 'start: short on time', route: '/workout', act: async (p) => { await openFullA(p); await btnNamed(p, en['home.startMore']).click(); }, check: (p) => p.locator('.split-menu').getByRole('button', { name: new RegExp(en['home.startShortTime']) }).waitFor() },
  { name: 'start: short on time, started', route: '/workout', act: async (p) => { await openFullA(p); await btnNamed(p, en['home.startMore']).click(); await p.locator('.split-menu').getByRole('button', { name: new RegExp(en['home.startShortTime']) }).click(); } },
  { name: 'start: done this week', route: '/workout', data: (d) => ({ ...d, workouts: [...d.workouts, { id: 9801, log_date: '2026-11-03', workout_type: 'gym', session_key: 'full_a', notes: 'Full body A', started_at: 1, finished_at: '2026-11-03T08:00:00Z', sets: [] }] }), check: async (p) => { const done = p.getByText(en['start.doneWeek'], { exact: true }); await done.first().waitFor(); if (await done.count() !== 1) throw new Error('only the session done this week says so'); } },
  { name: 'start: log another session', route: '/workout', act: async (p) => { await p.getByRole('button', { name: /^Padel/ }).first().click(); await p.locator('.sheet').first().waitFor(); } },
  { name: 'library: search', route: '/library', act: (p) => p.getByRole('textbox', { name: 'Search exercises' }).fill('press') },
  { name: 'library: search in Arabic', route: '/library', data: (d) => ({ ...d, exercises: [...d.exercises, { id: 9402, name: 'سكوات خلفي', muscle_group: 'Legs', equipment: null, custom: true }] }), act: (p) => p.getByRole('textbox', { name: 'Search exercises' }).fill('سكوات'), check: async (p) => { await p.getByText('سكوات خلفي').first().waitFor(); if (await p.getByText('Bench Press', { exact: true }).count()) throw new Error('an Arabic search lists every exercise'); } },
  { name: 'quests: weekly and milestones unfold', route: '/quests', act: async (p) => { await p.getByRole('button', { name: new RegExp(`^${en['quests.group.once']}`) }).click(); }, check: (p) => p.locator('#fold-once .list-row').first().waitFor() },
  { name: 'intervals: adjust open', route: '/intervals', act: async (p) => { await p.getByRole('button', { name: new RegExp(`^${en['intervals.adjust']}`) }).click(); }, check: (p) => p.locator('#fold-adjust input').first().waitFor() },
  { name: 'settings: photo and clip credits', route: '/settings/credits', check: (p) => p.getByText(en['about.photos']).waitFor() },
  { name: 'settings: other data checks open', route: '/settings/data', act: async (p) => { const b = p.getByRole('button', { name: new RegExp(`^${en['dh.good']}`) }); if (await b.count()) await b.click(); } },
  { name: 'session: cardio targets open', route: '/session/cardio', act: (p) => p.getByText(en['cardioLog.about']).click() },
  { name: 'session: recovery timed', route: '/session/recovery', act: async (p) => { await btnNamed(p, en['session.start']).click(); await p.locator('.live-session .live-clock').waitFor(); } },
  { name: 'profile: Arabic digits', route: '/profile', act: async (p) => { const h = p.getByLabel('Height (cm)'); await h.fill(''); await h.focus(); await p.keyboard.insertText('١٧٨٫٥'); }, check: async (p) => { const h = p.getByLabel('Height (cm)'); if (await h.inputValue() !== '١٧٨٫٥') throw new Error('shows what was typed'); await h.blur(); if (await h.inputValue() !== '178.5') throw new Error(`Arabic digits were not read: ${await h.inputValue()}`); } },
  { name: 'library: search by a short name', route: '/library', act: (p) => p.getByRole('textbox', { name: 'Search exercises' }).fill('rdl') },
  // BeFit item 10: Swap by muscle (the chips work without the catalogue).
  {
    name: 'sheet: swap by muscle',
    route: '/workout',
    act: async (p) => {
      await startSession(p);
      await p.locator('.tbtn[aria-haspopup="dialog"]').first().click();
      await btnNamed(p, en['workout.swap']).click();
      await p.locator('.sheet .chip-btn').nth(2).click();
    },
  },
  { name: 'plan: another day picked', route: '/plan', act: (p) => p.locator('.week-day').nth(0).click() },
  // X-style bars (AppBar.jsx): scrolled down both bars slide away; a scroll back up brings them back.
  { name: 'bars: scrolled away', route: '/stats', act: async (p) => { await p.mouse.wheel(0, 700); await p.waitForFunction(() => document.documentElement.classList.contains('bars-hidden')); } },
  { name: 'bars: scrolled back up', route: '/plan', act: async (p) => { await p.mouse.wheel(0, 700); await p.waitForTimeout(200); await p.mouse.wheel(0, -120); await p.waitForFunction(() => !document.documentElement.classList.contains('bars-hidden') && window.scrollY > 100); } },
  { name: 'stats: one group of muscles', route: '/stats?tab=muscles', act: async (p) => { await p.locator('[data-group="Legs"]').click(); await p.locator('.sheet .mvol-row').first().click(); }, check: (p) => p.locator('.sheet .mvol-ex .list-row').first().waitFor() },
  { name: 'light: one group of muscles', route: '/stats?tab=muscles', data: lightTheme, act: (p) => p.locator('[data-group="Back"]').click(), check: (p) => p.locator('.sheet .mvol-row').first().waitFor() },
  { name: 'stats: recovery of one group', route: '/stats?tab=muscles', act: async (p) => { await p.getByRole('button', { name: 'Recovery' }).click(); await p.locator('[data-group="Arms"]').click(); }, check: (p) => p.locator('.sheet .rec-row').first().waitFor() },
  { name: 'stats: every leg muscle recovering, big text', route: '/stats?tab=muscles', data: (d) => { const x = bigText(mainLifts({ 'Back Squat': 100, Deadlift: 120, 'Leg Extension': 40, 'Seated Leg Curl': 40, 'Seated Calf Raise': 40 })(d)); return x; }, act: (p) => p.getByRole('button', { name: 'Recovery' }).click(), check: (p) => p.locator('[data-group="Legs"] .chip .icon').waitFor() },
  { name: 'stats: muscles low in the plan', route: '/stats?tab=muscles', act: (p) => p.locator('[data-row="plan-low"]').click(), check: (p) => p.locator('.sheet').getByText(en['mvol.openPlan']).waitFor() },
  { name: 'stats: strength records', route: '/stats?tab=strength', act: (p) => p.locator('[data-row="records"]').click(), check: (p) => p.locator('.sheet .list-row').first().waitFor() },
  { name: 'stats: bodyweight bests', route: '/stats?tab=strength', data: bodyOnly, act: (p) => p.locator('[data-row="records"]').click(), check: (p) => p.locator('.sheet .list-row').first().waitFor() },
  { name: 'stats: recovery by group', route: '/stats?tab=muscles', act: (p) => p.getByRole('button', { name: 'Recovery' }).click() },
  // The typed welcome line (PR 6): the first Home after setup. The harness
  // runs with reduced motion, so this one shows the whole line at once.
  { name: 'home: welcome line reduced motion', route: '/', data: (d) => ({ ...d, settings: { ...d.settings, tour: { done_on: '2026-10-01' } }, setup: { ...(d.setup || {}), done_on: d.setup?.done_on || '2026-11-01', welcome_due: true } }), check: (p) => p.locator('.welcome-line .typed-text').getByText(/ at | is today|First up/).waitFor() },
  // With motion on: the line starts typing (the harness clock stands still),
  // and a tap shows it all.
  { name: 'home: welcome line', route: '/', data: (d) => ({ ...d, setup: { ...(d.setup || {}), done_on: d.setup?.done_on || '2026-11-01', welcome_due: true } }), act: async (p) => {
    await p.emulateMedia({ reducedMotion: 'no-preference' });
    await p.waitForTimeout(1500); // the cleared flag is saved first
    await p.evaluate((k) => { const d = JSON.parse(localStorage.getItem(k)); d.setup = { ...d.setup, welcome_due: true }; localStorage.setItem(k, JSON.stringify(d)); }, KEY);
    await p.reload();
    await p.addStyleTag({ content: '.fanfare,.intro,.toast{display:none!important}' });
    await p.locator('.welcome-line').click();
    // Motion off again and let the page settle, so the measures don't catch a card mid-rise.
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.waitForTimeout(1000);
  }, check: (p) => p.locator('.welcome-line .typed-text').getByText(/ at | is today|First up/).waitFor() },
  { name: 'home: photo day', route: '/', data: (d) => ({ ...d, progress_photos: [{ id: 1, date: '2026-10-01', pose: 'front', file: 'old-front.jpg' }] }), check: (p) => p.getByRole('link', { name: new RegExp(en['photos.dueTitle']) }).waitFor() },
  { name: 'photos: line up with the last one', route: '/photos', data: (d) => ({ ...d, progress_photos: [{ id: 1, date: '2026-10-01', pose: 'front', file: 'old-front.jpg' }] }), act: async (p) => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    await p.locator('input[type=file]').setInputFiles({ name: 'new.png', mimeType: 'image/png', buffer: png });
    await p.getByRole('dialog', { name: en['photos.checkTitle'] }).waitFor();
  } },
  { name: 'stats: body scores', route: '/stats', data: withScores, check: (p) => p.locator('[data-score="strength"] .p-ring-fill').waitFor() },
  { name: 'stats: body scores not enough data', route: '/stats', data: firstWeek, check: (p) => p.locator('[data-score="strength"]').getByText(en['scores.notEnough']).waitFor() },
  { name: 'stats: score sheet', route: '/stats', data: withScores, act: async (p) => { await p.locator('[data-score="stamina"]').click(); await p.getByRole('dialog', { name: en['scores.sheetTitle'] }).waitFor(); } },
  { name: 'stats: recovery score sheet', route: '/stats', data: withScores, act: async (p) => { await p.locator('[data-score="recovery"]').click(); await p.getByRole('dialog', { name: en['scores.sheetTitle'] }).waitFor(); } },
  { name: 'light: body scores', route: '/stats', data: (d) => lightTheme(withScores(d)), check: (p) => p.locator('[data-score="strength"] .p-ring-fill').waitFor() },
  { name: 'stats: ranks', route: '/stats', data: withRanks, check: (p) => p.locator('[data-score="strength"]').getByText(en['rank.letter'].replace('{letter}', 'C')).waitFor() },
  { name: 'stats: rank sheet', route: '/stats', data: withRanks, act: async (p) => { await p.locator('[data-score="strength"]').click(); await p.getByRole('dialog', { name: en['scores.sheetTitle'] }).locator('.rank-bands').waitFor(); } },
  { name: 'quests: no level line', route: '/quests', check: async (p) => { await p.getByText(en['quests.points'], { exact: true }).waitFor(); if (await p.getByText(/^Level \d+/).count()) throw new Error('Level N is back on Quests'); } },
  // Weight to go: the same words on Home and Stats, also past the goal range.
  { name: 'home: past the goal range', route: '/', data: pastGoal, act: (p) => p.locator('[data-tour="weight"]').scrollIntoViewIfNeeded(), check: (p) => p.getByText(en['body.pastGoal']).waitFor() },
  { name: 'stats: past the goal range', route: '/stats?tab=body', data: pastGoal, check: (p) => p.getByText(en['body.pastGoal']).waitFor() },
  { name: 'stats: weight milestones', route: '/stats?tab=body', check: (p) => p.getByText(/^Milestones \d+ of \d+$/).first().waitFor() },
  { name: 'stats: recovery counts hard sets', route: '/stats?tab=muscles', data: (d) => { for (const w of d.workouts) if (w.id === 3) { w.log_date = '2026-11-05'; w.sets = [...w.sets, ...w.sets, ...w.sets, ...w.sets, ...w.sets].map((s, i) => ({ ...s, id: 9000 + i })); } return d; }, act: (p) => p.getByRole('button', { name: 'Recovery' }).click() },
  { name: 'stats: body', route: '/stats?tab=body' },
  { name: 'stats: badges', route: '/stats?tab=badges' },
  { name: 'stats: strength, bodyweight only', route: '/stats?tab=strength', data: bodyOnly, check: (p) => p.locator('[data-card="body-movers"] .mover-row').first().waitFor() },
  // The 3D body: the browser's own software drawing stands in for the phone's.
  { name: 'stats: 3D body', route: '/stats?tab=muscles', act: open3d, check: shown3d },
  { name: 'light: 3D body, a muscle picked', route: '/stats?tab=muscles', data: lightTheme, act: async (p) => { await open3d(p); await shown3d(p); await tapChest3d(p); }, check: (p) => p.locator('.body3d-fact strong', { hasText: 'Chest' }).waitFor() },
  { name: 'stats: 3D body, recovery from the back', route: '/stats?tab=muscles', act: async (p) => { await open3d(p); await shown3d(p); await p.locator('.sheet').getByRole('button', { name: 'Recovery' }).click(); await p.locator('.sheet').getByRole('button', { name: en['body3d.back'], exact: true }).click(); }, check: (p) => p.locator('.sheet .seg button.on', { hasText: en['body3d.back'] }).waitFor() },
  { name: 'stats: 3D body, big text', route: '/stats?tab=muscles', data: bigText, act: async (p) => { await open3d(p); await shown3d(p); await tapChest3d(p); }, check: (p) => p.locator('.body3d-fact strong', { hasText: 'Chest' }).waitFor() },
  { name: 'stats: 3D body not available', route: '/stats?tab=muscles', act: async (p) => { await p.evaluate(() => { HTMLCanvasElement.prototype.getContext = ((real) => function get(kind, ...rest) { return kind === 'webgl2' ? null : real.call(this, kind, ...rest); })(HTMLCanvasElement.prototype.getContext); }); await open3d(p); }, check: (p) => p.getByText(en['body3d.off']).waitFor() },
  { name: 'light: muscle map, a tapped group', route: '/stats?tab=muscles', data: lightTheme, act: (p) => p.locator('svg[role="img"] path', { has: p.locator('title', { hasText: /^Chest$/ }) }).nth(2).click(), check: (p) => p.locator('.sheet .mvol-row', { hasText: 'Chest' }).first().waitFor() },
  { name: 'light: strength, bodyweight only', route: '/stats?tab=strength', data: (d) => lightTheme(bodyOnly(d)), check: (p) => p.locator('[data-card="body-chart"] .seg').waitFor() },
  { name: 'stats: overview, bodyweight week', route: '/stats', data: bodyOnly, check: (p) => p.getByText(en['bento.weekSets']).first().waitFor() },
  { name: 'stats: strength, lift balance and body weight', route: '/stats?tab=strength', data: mainLifts({ 'Back Squat': 100, 'Bench Press': 60, Deadlift: 125, 'Overhead Press': 45, 'Bent-over Row': 55 }), act: (p) => p.locator('[data-row="balance"]').click(), check: (p) => p.locator('[data-card="balance"] .balance-line').first().waitFor() },
  { name: 'light: strength, lift balance', route: '/stats?tab=strength', data: (d) => lightTheme(mainLifts({ 'Back Squat': 100, 'Bench Press': 75, Deadlift: 120 })(d)), act: (p) => p.locator('[data-row="balance"]').click(), check: (p) => p.locator('[data-card="size"]').waitFor() },
  { name: 'stats: strength, lift balance with a sore shoulder', route: '/stats?tab=strength', data: (d) => { const x = mainLifts({ 'Back Squat': 100, 'Bench Press': 60 })(d); return { ...x, safety: { ...x.safety, injury_areas: ['shoulder'] } }; }, act: (p) => p.locator('[data-row="balance"]').click(), check: (p) => p.getByText(en['balance.below']).waitFor() },
  { name: 'stats: strength, lift balance waiting', route: '/stats?tab=strength', data: mainLifts({ 'Back Squat': 100 }), act: (p) => p.locator('[data-row="balance"]').click(), check: (p) => p.getByText(/to see how your main lifts balance/).waitFor() },
  { name: 'sheet: earned badge, holo card', route: '/stats?tab=badges', data: withScores, act: async (p) => { await p.locator('.badge.b-earned').first().click(); }, check: (p) => p.locator('.holo').waitFor() },
  { name: 'stats: pause a week sheet', route: '/stats', act: async (p) => { await p.locator('.week-card').click(); await p.getByRole('dialog').getByRole('button', { name: en['pause.open'] }).click(); await p.getByRole('dialog', { name: en['pause.title'] }).waitFor(); } },
  { name: 'stats: week paused', route: '/stats', data: (d) => ({ ...d, workouts: d.workouts.slice(0, -1), settings: { ...d.settings, streak_pauses: ['2026-11-04'] } }), check: (p) => p.getByText(en['week.paused'], { exact: true }).waitFor() },
  { name: 'stats: week not kept yet', route: '/stats', data: (d) => ({ ...d, workouts: d.workouts.filter((w) => w.log_date < '2026-11-01').concat(d.workouts.filter((w) => w.log_date >= '2026-11-01').slice(0, 1)) }), check: (p) => p.locator('.week-card').getByText(en['week.open']).waitFor() },
  { name: 'stats: 12 weeks sheet', route: '/stats', act: (p) => p.locator('.week-card').click(), check: (p) => p.getByRole('dialog', { name: en['ov.weeksTitle'] }).waitFor() },
  { name: 'stats: stronger while losing', route: '/stats', data: losingAndLifting, act: (p) => p.locator('.kept-card').click(), check: (p) => p.getByRole('dialog').locator('.kept-chart').waitFor() },
  { name: 'stats: chart card and More', route: '/stats', data: losingAndLifting, act: openMore, check: (p) => p.locator('.kept-mini').waitFor() },
  { name: 'stats: your pace', route: '/stats?tab=body', act: (p) => p.getByRole('button', { name: en['info.about'].replace('{title}', en['body.paceTitle']) }).click(), check: (p) => p.getByRole('dialog').waitFor() },
  { name: 'stats: weekly averages', route: '/stats?tab=body', act: (p) => p.locator('.tap-card').click(), check: (p) => p.getByRole('dialog', { name: en['wavg.title'] }).waitFor() },
  { name: 'stats: steps chart', route: '/stats?tab=body', data: losingAndLifting, act: (p) => p.locator('.metric-tiles button').first().click(), check: (p) => p.getByRole('dialog').locator('.chart').waitFor() },
  // T-24: this week paused: Home says so and doesn't nag about the session.
  { name: 'home: paused week', route: '/', data: (d) => ({ ...d, settings: { ...d.settings, streak_pauses: ['2026-11-04'] } }), check: (p) => p.getByText(en['pause.home']).waitFor() },
  // STR-1: the stretch card on a finished session, and its follow-along.
  // The first run of a session has nothing to compare with: no "new" on every exercise.
  { name: 'history: first run of a session', route: '/history/9001', data: (d) => { const n = doneBefore(d); return { ...n, workouts: n.workouts.map((w) => (w.id === 9001 ? { ...w, session_key: 'first_ever' } : w)) }; }, check: async (p) => { await p.locator('.set-row').first().waitFor(); if (await p.getByText(en['compare.new'], { exact: true }).count()) throw new Error('a first run is tagged as new'); } },
  { name: 'history: stretch what you trained', route: '/history/9001', data: doneBefore, check: (p) => p.getByText(en['cooldown.title']).first().waitFor() },
  // Trendy pack: muscle map, monthly recap, voice logging, home layout, icon shortcuts.
  { name: 'history: muscle map of what you trained', route: '/history/9001', data: doneBefore, check: (p) => p.getByText(en['history.trained']).first().waitFor() },
  { name: 'stats: monthly recap link', route: '/stats', data: doneBefore, act: openMore, check: (p) => p.locator('.recap-link').first().waitFor() },
  { name: 'recap: first card', route: '/recap/2026-11', data: doneBefore, check: (p) => p.locator('.recap-card').waitFor() },
  { name: 'recap: last card', route: '/recap/2026-11', data: doneBefore, act: async (p) => { const next = p.getByRole('button', { name: en['recap.next'] }); while (await next.isEnabled()) await next.click(); }, check: (p) => p.getByText(en['recap.endBig']).last().waitFor() },
  { name: 'workout: set said out loud', route: '/workout', data: doneBefore, act: async (p) => { await p.evaluate(() => { globalThis.__tafraVoice = () => '60 kilos for 8'; }); await startSession(p); await p.getByRole('button', { name: en['voice.setAria'].replace('{n}', 1) }).click(); }, check: (p) => p.locator('.voice-heard').waitFor() },
  { name: 'sheet: ate something else, said out loud', route: '/meals', act: async (p) => { await p.evaluate(() => { globalThis.__tafraVoice = () => 'chicken shawarma 600 calories 35 grams of protein'; }); await mealAction(p, en['other.open']); await p.getByRole('button', { name: en['voice.food'] }).click(); }, check: async (p) => { await p.getByRole('textbox', { name: en['other.name'] }).and(p.locator('[value="Chicken shawarma"]')).waitFor(); } },
  { name: 'settings: home layout, own order', route: '/settings/modules', data: (d) => ({ ...d, settings: { ...d.settings, home_layout: { order: ['weight', 'week', 'stats'], hidden: ['stats'] } } }), check: (p) => p.getByText(en['layout.reset']).waitFor() },
  { name: 'home: own layout, week hidden', route: '/', data: (d) => ({ ...d, settings: { ...d.settings, home_layout: { order: ['weight', 'stats', 'week'], hidden: ['week'] } } }), check: async (p) => { if (await p.locator('.home-week').count()) throw new Error('week shown though hidden'); } },
  { name: 'home: shortcut add water asks first', route: '/', act: (p) => p.evaluate(() => { window.location.hash = '#/?do=water'; }), check: (p) => p.getByText(en['home.shortcutWaterQ']).waitFor() },
  { name: 'home: shortcut log weight', route: '/', act: (p) => p.evaluate(() => { window.location.hash = '#/?do=weigh'; }), check: (p) => p.locator('.sheet').first().waitFor() },
  // T-44: a session the app closed for you says so.
  { name: 'history: heart rate per set', route: '/history/4', data: heartData, check: (p) => p.getByText(en['history.hr'].replace('{avg}', '128').replace('{max}', '161')).waitFor() },
  { name: 'light: history: heart rate per set', route: '/history/4', data: (d) => lightTheme(heartData(d)), check: (p) => p.getByText(en['history.hr'].replace('{avg}', '128').replace('{max}', '161')).waitFor() },
  { name: 'history: closed by the app', route: '/history/4', data: (d) => ({ ...d, workouts: d.workouts.map((w) => (w.id === 4 ? { ...w, auto_closed: true } : w)) }), check: (p) => p.getByText(en['history.autoClosed']).waitFor() },
  // T-38: a recovery week: Plan shows the fewer sets Workout will.
  { name: 'plan: recovery week', route: '/plan', data: (d) => ({ ...d, program: { ...d.program, blocks: d.program.blocks.map((b, i) => (i === 0 ? { ...b, deload_weeks: ['2026-11-01'] } : b)) } }) },
  { name: 'history: do this again', route: '/history/4', data: (d) => ({ ...d, workouts: d.workouts.map((w) => (w.id === 4 ? { ...w, session_key: 'full_a', notes: 'Full body A', tweaks: { order: [], extra: {}, swaps: { 0: 'Leg Press' }, pairs: {} } } : w)) }), check: (p) => p.getByRole('button', { name: en['again.open'] }).waitFor() },
  { name: 'follow: stretch cool-down', route: '/follow?src=stretch:9001', data: doneBefore, check: (p) => p.getByText(en['cooldown.title']).first().waitFor() },
  // RT-2: a timed run-walk day and a sport plan's week.
  { name: 'routine: walk to 5 km run, workout', route: '/workout', data: onRoutine('walk-to-run-3'),
    act: async (p) => {
      if (!(await p.getByRole('button', { name: /^Start / }).count())) await p.locator('[data-tour="start-pick"]').locator('a, button').first().click();
      await p.getByRole('button', { name: /^Start / }).first().click();
      await p.getByText('Easy Run').first().waitFor();
    },
  },
  { name: 'routine: padel player, plan', route: '/plan', data: onRoutine('padel-2') },
  { name: 'stats: weight over years', route: '/stats?tab=body', data: oldWeights, act: (p) => p.getByRole('button', { name: en['wchart.all'], exact: true }).first().click(), check: (p) => p.locator('.weight-chart text', { hasText: '2020' }).waitFor() },
  { name: 'stats: weigh-ins from years ago', route: '/stats/body/weigh-ins', data: oldWeights, act: (p) => p.locator('.list-row').last().scrollIntoViewIfNeeded(), check: (p) => p.getByText('5 Jan 2018').waitFor() },
  { name: 'stats: weigh-in history', route: '/stats/body/weigh-ins' },
  { name: 'stats: quests off, no badges tab', route: '/stats', data: (d) => ({ ...d, settings: { ...d.settings, modules: { ...d.settings.modules, quests: false } } }) },
  { name: 'undo: weigh-in deleted', route: '/stats/body/weigh-ins', act: async (p) => { await p.locator('.list-row').first().click(); await btnNamed(p, en['weighIn.delete']).click(); await p.addStyleTag({ content: '.toast.undo-toast{display:flex!important}' }); await p.locator('.undo-toast').waitFor(); } },
  // The fitness test at the end of setup, and its level on the test page (Dec 2026).
  { name: 'setup: welcome', route: '/', data: freshInstall, act: (p) => p.locator('.story-welcome').waitFor() },
  { name: 'setup: fitness check offer', route: '/', data: freshInstall, act: (p) => toSetupTest(p, 'offer') },
  { name: 'setup: fitness check squats', route: '/', data: freshInstall, act: (p) => toSetupTest(p, 'squats') },
  { name: 'setup: fitness level and plan', route: '/', data: freshInstall, act: (p) => toSetupTest(p, 'result') },
  // The plan-ready screen (Arise, Dec 2026): every row, no body answers, the check skipped.
  { name: 'setup: plan ready full', route: '/', data: freshInstall, act: (p) => toSetupTest(p, 'done', { goal: 'lose' }) },
  { name: 'setup: plan ready no body', route: '/', data: freshInstall, act: (p) => toSetupTest(p, 'done', { noBody: true }) },
  { name: 'setup: plan ready check skipped', route: '/', data: freshInstall, act: (p) => toSetupTest(p, 'done', { noCheck: true }) },
  { name: 'setup: holding commit', route: '/', data: freshInstall, act: (p) => toSetupTest(p, 'done', { hold: { ms: 1000, keep: true } }) },
  { name: 'setup: hold released early', route: '/', data: freshInstall, act: (p) => toSetupTest(p, 'done', { hold: { ms: 300 } }) },
  { name: 'light: plan ready', route: '/', data: (d) => lightTheme(freshInstall(d)), act: (p) => toSetupTest(p, 'done', { goal: 'lose' }) },
  { name: 'fitness test: mobility check picked', route: '/stats/fitness-test', act: async (p) => { await btnNamed(p, en['ftest.start']).click(); await p.locator('#mobility-check').scrollIntoViewIfNeeded(); await p.getByRole('button', { name: 'Touched toes' }).click(); await p.getByRole('button', { name: 'Heels lift' }).click(); } },
  { name: 'stats: mobility score measured', route: '/stats', data: (d) => ({ ...withScores(d), fitness_tests: [{ date: '2026-11-01', results: { toe_touch: { value: 1, move: 'Toe touch' }, deep_squat: { value: 2, move: 'Deep squat hold' }, shoulder_reach: { value: 0, move: 'Shoulder reach' } } }] }), act: async (p) => { await p.locator('[data-score="mobility"]').click(); await p.getByRole('dialog', { name: en['scores.sheetTitle'] }).waitFor(); } },
  { name: 'fitness test: level and plan', route: '/stats/fitness-test', data: strongTest, check: (p) => p.locator('[data-ftest="level"]').waitFor() },
  { name: 'light: fitness test level', route: '/stats/fitness-test', data: (d) => lightTheme(strongTest(d)), check: (p) => p.locator('[data-ftest="level"]').waitFor() },
  { name: 'stats: body measurements', route: '/stats/body/measurements' },
  // Friend feedback (Dec 2026): a changed plan is saved when switching away, and Add to a workout on an exercise page.
  {
    name: 'routines: your plans',
    route: '/plan/routines',
    data: (d) => {
      const made = createSession(d, 'Arms');
      const mine = setDays(addExercise(made.data, made.key, { name: 'Hammer Curl', group: 'Arms' }), made.key, ['saturday']);
      return startRoutine(mine, CONTENT, 'ppl-3', '2026-11-05');
    },
    act: (p) => p.locator('.routine-row').first().click(),
    check: (p) => p.locator('.sheet .routine-days').waitFor(),
  },
  { name: 'exercise: records sheet', route: `/library/${SQUAT}`, data: squatDays, act: (p) => p.locator('[data-row="records"]').click(), check: (p) => p.locator('.sheet .records-table').waitFor() },
  { name: 'exercise: records without weight', route: '/library/9301', data: (d) => ({ ...d, exercises: [...d.exercises, { id: 9301, name: 'Plank', muscle_group: 'Core', equipment: 'Body Only' }], workouts: [...d.workouts, { id: 9302, log_date: '2026-11-04', workout_type: 'gym', session_key: null, notes: 'Core', started_at: 1, finished_at: Date.parse('2026-11-04T08:00:00Z'), sets: [{ id: 93021, exercise_id: 9301, set_number: 1, weight_kg: 0, reps: 75, track: 'time', duration_s: 75, is_warmup: false }] }] }), check: (p) => p.getByText(en['records.longestHold']).waitFor() },
  // Your own photo or video on an exercise you added (Dec 2026).
  { name: 'exercise: own photo', route: '/library/9401', data: ownMove, act: (p) => addOwn(p, OWN_PHOTO), check: (p) => p.locator('.own-media img').waitFor() },
  { name: 'exercise: own video', route: '/library/9401', data: ownMove, act: (p) => addOwn(p, OWN_VIDEO), check: (p) => p.locator('.own-media video').waitFor() },
  // Clips of a move (lib/movePicture.js).
  { name: 'exercise: clip', route: '/library/9402', data: clipMove, act: withClip(), check: clipPlays },
  { name: 'light: exercise clip', route: '/library/9402', data: (d) => lightTheme(clipMove(d)), act: withClip(), check: clipPlays },
  { name: 'exercise: clip waits for a tap', route: '/library/9402', data: clipMove, act: withClip({ still: true }), check: async (p) => { await btnNamed(p, picLabel('pic.play', 'Jumping jacks')).click(); await clipPlays(p); } },
  { name: 'exercise: clip file missing', route: '/library/9402', data: clipMove, act: withClip({ broken: true }), check: async (p) => { await btnNamed(p, picLabel('pic.pause', 'Jumping jacks')).waitFor(); if (await p.locator('video').count()) throw new Error('the broken clip still shows'); } },
  { name: 'catalogue: clip', route: '/catalogue/Jumping_Jacks', act: withClip(), check: clipPlays },
  { name: 'follow: clip', route: '/follow?src=guided:boxing.1', act: async (p) => { await withClip()(p); await p.getByRole('button', { name: /^Start / }).click(); for (let i = 0; i < 12 && !(await p.locator('.move-pic.big video').count()); i++) { await btnNamed(p, en['aria.next']).click(); await p.waitForTimeout(250); } }, check: clipPlays },
  { name: 'workout: clip', route: '/workout', act: async (p) => { await withClip()(p); await startSession(p); await btnNamed(p, en['workout.showPhoto']).first().click(); }, check: clipPlays },
  // Your own picture on any exercise, not only ones you added.
  { name: 'exercise: own photo on a built-in one', route: `/library/${SQUAT}`, act: (p) => addOwn(p, OWN_PHOTO), check: (p) => p.locator('.own-media img').waitFor() },
  // Steps with an Arabic version (content/i18n/ar.json): the numbers stay inside the card in both directions.
  {
    name: 'catalogue: how-to steps',
    route: '/catalogue/Leg_Press',
    act: async (p) => {
      await p.route('**/exercise-db/index.json', (r) => r.fulfill({ json: { exercises: [{ ...climber('Leg_Press', 'Leg Press', 'machine', 'push', ['calves']), photos: [], instructions: HOW_TO }] } }));
      await p.reload();
      await p.locator('.seg button, [role="tab"]').nth(1).click();
    },
    check: (p) => p.locator('ol.steps li').nth(HOW_TO.length - 1).waitFor(),
  },
  { name: 'catalogue: own photo adds it to the Library', route: '/catalogue/Jumping_Jacks', act: async (p) => { await withClip()(p); await addOwn(p, OWN_PHOTO); }, check: async (p) => { await p.locator('.own-media img').waitFor(); await p.getByRole('link', { name: 'In your Library' }).waitFor(); } },
  { name: 'follow: own video', route: '/catalogue/Jumping_Jacks', act: async (p) => { await withClip()(p); await addOwn(p, OWN_VIDEO); await p.waitForTimeout(1200); await p.goto(p.url().replace(/#.*/, '#/follow?src=guided:sweat.0')); await p.getByRole('button', { name: /^Start / }).click(); for (let i = 0; i < 30 && !(await p.locator('.move-own video').count()); i++) { await btnNamed(p, en['aria.next']).click(); await p.waitForTimeout(150); } }, check: (p) => p.locator('.move-own video').waitFor() },
  { name: 'exercise: absent files take no room', route: '/library/9401', data: (d) => ({ ...ownMove(d), exercises: ownMove(d).exercises.map((e) => (e.id === SQUAT ? { ...e, media: { kind: 'video', file: 'exercise-media/1-1.mp4', thumb: 'exercise-media/1-1-t.jpg', w: 4, h: 3, bytes: 500 * 1024 * 1024 } } : e)) }), act: async (p) => { await addOwn(p, OWN_PHOTO); }, check: (p) => p.locator('.own-media img').waitFor() },
  { name: 'sheet: exercise clip credits', route: '/settings/credits', act: (p) => p.getByRole('button', { name: new RegExp(`^${en['about.clips']}`) }).click(), check: (p) => p.getByRole('dialog').getByText('CC BY-SA 4.0', { exact: false }).first().waitFor() },
  { name: 'light: own video', route: '/library/9401', data: (d) => lightTheme(ownMove(d)), act: (p) => addOwn(p, OWN_VIDEO), check: (p) => p.locator('.own-media video').waitFor() },
  { name: 'exercise: own picture not on this phone', route: '/library/9401', data: ownMissing, check: (p) => p.getByText(en['own.missing']).waitFor() },
  { name: 'exercise: own file not a photo', route: '/library/9401', data: ownMove, act: (p) => pickOwn(p, { name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') }), check: (p) => p.getByText(en['own.err.type']).waitFor() },
  { name: 'sheet: own photo or video', route: '/library/9401', data: ownMove, act: async (p) => { await addOwn(p, OWN_VIDEO); await btnNamed(p, en['own.change']).click(); await p.getByRole('dialog').waitFor(); } },
  { name: 'exercise: own video changed to a photo', route: '/library/9401', data: ownMove, act: async (p) => { await addOwn(p, OWN_VIDEO); await btnNamed(p, en['own.change']).click(); const [chooser] = await Promise.all([p.waitForEvent('filechooser'), btnNamed(p, en['own.choose']).click()]); await chooser.setFiles(OWN_PHOTO); await p.getByRole('dialog').waitFor({ state: 'detached' }); }, check: (p) => p.locator('.own-media img').waitFor() },
  { name: 'exercise: own picture removed', route: '/library/9401', data: ownMove, act: async (p) => { await addOwn(p, OWN_PHOTO); await btnNamed(p, en['own.change']).click(); await p.getByRole('button', { name: en['own.remove'] }).click(); await p.getByRole('dialog', { name: en['own.removeTitle'] }).getByRole('button', { name: en['own.remove'], exact: true }).click(); }, check: async (p) => { await btnNamed(p, en['own.add']).waitFor(); await p.locator('.own-media').waitFor({ state: 'detached' }); } },
  { name: 'sheet: remove own picture', route: '/library/9401', data: ownMove, act: async (p) => { await addOwn(p, OWN_PHOTO); await btnNamed(p, en['own.change']).click(); await p.getByRole('button', { name: en['own.remove'] }).click(); await p.getByRole('dialog', { name: en['own.removeTitle'] }).waitFor(); } },
  { name: 'library: own picture in the list', route: '/library/9401', data: ownMove, act: async (p) => { await addOwn(p, OWN_PHOTO); await p.waitForTimeout(1200); await p.goto(p.url().replace('/library/9401', '/library')); await p.getByRole('textbox', { name: 'Search exercises' }).fill('cable y'); }, check: (p) => p.locator('img.thumb').first().waitFor() },
  { name: 'workout: own video open', route: `/library/${SQUAT}`, data: ownToday, act: async (p) => { await addOwn(p, OWN_VIDEO); await p.waitForTimeout(1200); await p.goto(p.url().replace(/#.*/, '#/workout')); await startSession(p); await btnNamed(p, en['workout.showPhoto']).first().click(); }, check: (p) => p.locator('.own-media.compact video').waitFor() },
  { name: 'sheet: add to a workout', route: '/library/1', act: (p) => btnNamed(p, en['addTo.button']).click() },
  { name: 'sheet: more menu', route: '/plan', act: (p) => btnNamed(p, en['more.label']).first().click() },
  {
    name: 'sheet: swap similar',
    route: '/plan/mine/my_1',
    data: (d) => {
      const made = createSession(d, 'Chest day').data;
      return addExercise(addExercise(made, 'my_1', { name: 'Bench Press', group: 'Chest', equipment: 'barbell' }), 'my_1', { name: 'Push-Up', group: 'Chest', equipment: 'bodyweight' });
    },
    act: (p) => p.getByRole('button', { name: /^Swap .* for a similar exercise$/ }).first().click(),
  },
  {
    name: 'sheet: finish summary',
    route: '/workout',
    act: async (p) => {
      await startSession(p);
      await fillSet(p, 20);
      await btnNamed(p, en['workout.logSet'].replace('{n}', 1)).click();
      await btnNamed(p, en['workout.finishWorkout']).click();
      await p.getByRole('button', { name: new RegExp(`^(${en['workout.save']}|${en['workout.saveShort']})$`) }).click();
      await p.getByRole('heading', { name: en['finish.title'] }).waitFor({ timeout: 5000 });
    },
  },
  // Design laws plan #1: a logged set's tick opens this sheet, never a delete.
  {
    name: 'sheet: edit a logged set',
    route: '/workout',
    act: async (p) => {
      await startSession(p);
      await fillSet(p, 20);
      await btnNamed(p, en['workout.logSet'].replace('{n}', 1)).click();
      await doneLine(p, en['picker.title'].replace('{n}', 1)).click();
      await p.getByRole('button', { name: en['setEdit.delete'] }).waitFor({ timeout: 5000 });
    },
  },
  // UX compare: how hard a set was, picked in the set sheet ("All out" holds the weight).
  {
    name: 'sheet: set marked all out',
    route: '/workout',
    act: async (p) => {
      await startSession(p);
      await fillSet(p, 20);
      await btnNamed(p, en['workout.logSet'].replace('{n}', 1)).click();
      await doneLine(p, en['picker.title'].replace('{n}', 1)).click();
      await p.getByRole('button', { name: en['rpe.max'] }).click();
      await p.getByRole('button', { name: en['rpe.max'], pressed: true }).waitFor({ timeout: 5000 });
    },
  },
  // openGym gaps 6-8: gyms, machine weights, list layout.
  { name: 'settings: two gyms and machine weights', route: '/settings/training', data: (d) => withStacks(twoGyms(d)), act: (p) => btnNamed(p, en['set.equipExp']).click(), check: (p) => p.locator('.gym-stack-open').first().waitFor() },
  { name: 'sheet: machine weights', route: '/settings/training', data: withStacks, act: async (p) => { await btnNamed(p, en['set.equipExp']).click(); await p.locator('.gym-stack-open').first().click(); }, check: (p) => p.getByRole('dialog').getByText(en['stack.label']).waitFor() },
  {
    name: 'workout: start with two gyms',
    route: '/workout',
    data: twoGyms,
    act: async (p) => { if (!(await p.getByRole('button', { name: /^Start / }).count())) await p.locator('[data-tour="start-pick"]').locator('a, button').first().click(); },
    check: (p) => p.locator('.start-gym').waitFor(),
  },
  { name: 'workout: list layout', route: '/workout', data: (d) => listView(doneBefore(d)), act: async (p) => { await startSession(p); await p.locator('.ex-lrow').last().scrollIntoViewIfNeeded(); }, check: (p) => p.locator('.ex-lrow').first().waitFor() },
  {
    name: 'sheet: set rulers on a machine stack',
    route: '/workout',
    data: (d) => withStacks(doneBefore(d)),
    act: async (p) => { await startSession(p); await kgCell(p).first().click(); },
    check: (p) => p.locator('.stack-picks').waitFor(),
  },
  // The next set's weight and reps as rulers (SetPicker).
  {
    name: 'sheet: set rulers',
    route: '/workout',
    act: async (p) => {
      await startSession(p);
      await kgCell(p).first().click();
      await p.getByRole('dialog').getByRole('textbox', { name: /^Weight for set \d+, in kg$/ }).waitFor();
    },
  },
  // Design laws plan #7: the bottom bar and the finish sheet.
  {
    name: 'workout: log bar after a set',
    route: '/workout',
    act: async (p) => {
      await startSession(p);
      await fillSet(p, 20);
      await btnNamed(p, en['workout.logSet'].replace('{n}', 1)).click();
      await p.locator('.log-bar').waitFor({ timeout: 5000 }).catch(() => {});
    },
  },
  // 30 Nov redesign: one pause for the workout and its rest. The header
  // says Paused with Resume, and the rest bar shows Paused with Resume.
  {
    name: 'workout: paused during a rest',
    route: '/workout',
    data: doneBefore,
    act: async (p) => {
      await startSession(p);
      await btnNamed(p, en['workout.logSet'].replace('{n}', 1)).click();
      await p.locator('.timer').first().waitFor({ timeout: 5000 });
      await btnNamed(p, en['timer.pauseAria']).click();
      await p.locator('.head-state.paused').waitFor({ timeout: 5000 });
    },
  },
  // The rest after a set, in gym mode (no tab bar, so the nav bar sits right
  // under the timer), as the bar and opened full screen.
  {
    name: 'gym mode: resting after a set',
    route: '/workout',
    data: (d) => gymOn(doneBefore(d)),
    act: async (p) => {
      await startSession(p);
      await btnNamed(p, en['workout.logSet'].replace('{n}', 1)).click();
      await p.locator('.timer, .timer-pill').first().waitFor({ timeout: 5000 });
    },
  },
  // UX compare: -15 sec, and the rest picked for an exercise is kept (here 3:00 for every move).
  {
    name: 'rest: remembered length, 15 s taken off',
    route: '/workout',
    data: (d) => ({ ...doneBefore(d), settings: { ...d.settings, rest_by_exercise: Object.fromEntries((d.exercises || []).map((e) => [e.name.toLowerCase(), 180])) } }),
    act: async (p) => {
      await startSession(p);
      await btnNamed(p, en['workout.logSet'].replace('{n}', 1)).click();
      await p.locator('.timer .tbtn').first().click({ timeout: 5000 });
      await p.locator('.timer .t').filter({ hasText: /^2:4[0-5]$/ }).waitFor({ timeout: 5000 });
    },
  },
  {
    name: 'gym mode: rest full screen',
    route: '/workout',
    data: (d) => gymOn(doneBefore(d)),
    act: async (p) => {
      await startSession(p);
      await btnNamed(p, en['workout.logSet'].replace('{n}', 1)).click();
      await p.locator('.timer-open').click({ timeout: 5000 });
      await p.locator('.timer-full').waitFor();
    },
  },
  {
    name: 'sheet: finish a workout',
    route: '/workout',
    act: async (p) => {
      await startSession(p);
      await fillSet(p, 20);
      await btnNamed(p, en['workout.logSet'].replace('{n}', 1)).click();
      await btnNamed(p, en['workout.finishWorkout']).click();
      await p.getByRole('radiogroup', { name: en['finish.effort'] }).waitFor({ timeout: 5000 });
    },
  },
  { name: 'empty week on Plan', route: '/plan', data: restWeek },
  // Arise PR 7: the finish card with a badge backlog (an upgrade with old
  // logs: 3 chips and "+N more"), and with a score that rose.
  // 7002 is withScores' last gym session.
  { name: 'finish: badge backlog', route: '/history/7002', finished: true, data: (d) => ({ ...withScores(d), achievements: {} }), check: (p) => p.locator('.finish-more').waitFor() },
  { name: 'finish: score rose', route: '/history/9102', finished: true, data: squatDays, check: (p) => p.locator('.finish-rise').waitFor() },
  { name: 'finish: best as holo card', route: '/history/9102', finished: true, data: squatDays, check: (p) => p.locator('.holo-share').waitFor() },
  { name: 'light: finish: best as holo card', route: '/history/9102', finished: true, data: (d) => lightTheme(squatDays(d)), check: (p) => p.locator('.holo-share').waitFor() },
  { name: 'home: welcome back with a score', route: '/', data: (d) => { const s = squatDays(d); return { ...s, workouts: s.workouts.filter((w) => w.log_date <= '2026-10-26') }; }, check: (p) => p.getByText(/held at/).waitFor() },
  // BACK-1: the last workout 11 days ago; and the session time long gone
  // (the starting plan rests on Fridays, so a session is put on it).
  { name: 'welcome back on Home', route: '/', data: (d) => ({ ...d, workouts: d.workouts.filter((w) => w.log_date <= '2026-10-26') }), check: (p) => p.getByText(en['back.title']).waitFor() },
  { name: 'send backup: passphrase sheet', route: '/settings/data', act: async (p) => { await p.getByRole('button', { name: new RegExp(`^${en['send.title']}`) }).first().click(); await p.locator('.sheet').first().waitFor(); }, check: (p) => p.getByRole('button', { name: en['send.passSend'] }).waitFor() },
  { name: 'pain: note before the session', route: '/workout', data: painData, act: async (p) => { const a = p.getByRole('button', { name: /^Full body A/ }).first(); if (await a.count()) await a.click(); }, check: (p) => p.getByText(en['pain.before']).first().waitFor() },
  { name: 'pain: history note', route: '/history/9811', data: painData, check: (p) => p.getByRole('button', { name: en['pain.setLimit'] }).waitFor() },
  { name: 'pain: set a limit sheet', route: '/history/9811', data: painData, act: async (p) => { await p.getByRole('button', { name: en['pain.setLimit'] }).click(); await p.locator('.sheet').first().waitFor(); }, check: (p) => p.getByRole('button', { name: en['pain.limitSave'] }).waitFor() },
  { name: 'recheck: answers 6 months old', route: '/', data: (d) => ({ ...d, safety: { ...d.safety, screened_on: '2026-04-01' } }), check: (p) => p.getByRole('button', { name: en['recheck.same'] }).waitFor() },
  { name: 'recheck: after a long break', route: '/', data: (d) => ({ ...d, workouts: [{ id: 9821, log_date: '2026-09-10', workout_type: 'gym', session_key: 'full_a', notes: 'Full body A', pain_note: null, started_at: 1, finished_at: Date.parse('2026-09-10T08:00:00Z'), sets: [] }], safety: { ...d.safety, screened_on: '2026-09-01' } }), check: (p) => p.getByRole('button', { name: en['recheck.check'] }).waitFor() },
  { name: 'missed yesterday on Home', route: '/', data: (d) => ({ ...d, workouts: d.workouts.filter((w) => w.log_date < '2026-11-05'), session_moves: [{ from: null, to: '2026-11-05', key: 'full_a' }, { from: null, to: '2026-11-06', key: 'rest' }] }), check: (p) => p.getByRole('button', { name: en['missed.today'] }).waitFor() },
  { name: 'still time today on Home', route: '/', now: AFTERNOON, data: (d) => ({ ...d, workouts: d.workouts.filter((w) => w.log_date < '2026-11-06'), session_moves: [{ from: null, to: '2026-11-06', key: 'full_a' }] }), check: (p) => p.locator('.today-move').waitFor() },
  { name: 'still time today: skip in the menu', route: '/', now: AFTERNOON, data: (d) => ({ ...d, workouts: d.workouts.filter((w) => w.log_date < '2026-11-06'), session_moves: [{ from: null, to: '2026-11-06', key: 'full_a' }] }), act: (p) => p.locator('.today-card .split-more').click(), check: (p) => p.getByText(en['still.skip']).waitFor() },
  // WRAP-1: Sunday, the week that ended on Saturday (trained Friday, so
  // it isn't a welcome back).
  { name: 'wrap-up card on Home', route: '/', now: SUNDAY, data: trainedFriday, check: (p) => p.getByRole('button', { name: new RegExp(en['wrap.open']) }).waitFor() },
  { name: 'sheet: your week', route: '/', now: SUNDAY, data: trainedFriday, act: (p) => p.getByRole('button', { name: new RegExp(en['wrap.open']) }).click() },
  // T-12: Meals off, the wrap-up has no meal-days row.
  { name: 'sheet: your week, meals off', route: '/', now: SUNDAY, data: (d) => { const x = trainedFriday(d); return { ...x, settings: { ...x.settings, modules: { ...(x.settings?.modules || {}), meals: false } } }; }, act: (p) => p.getByRole('button', { name: new RegExp(en['wrap.open']) }).click(), check: async (p) => { if (await p.getByText(en['wrap.rowMealDays']).count()) throw new Error('meal days with Meals off'); } },
  // T-11: day 14 is a refeed day: labelled for a cut, not for no deficit.
  { name: 'meals: refeed day, losing', route: '/meals', data: (d) => ({ ...d, diet: { ...(d.diet || {}), plan_start_date: '2026-10-24' } }), check: (p) => p.getByText(en['meals.refeedWhy']).waitFor() },
  { name: 'meals: refeed day, no deficit', route: '/meals', data: (d) => ({ ...d, diet: { ...(d.diet || {}), plan_start_date: '2026-10-24' }, safety: { ...(d.safety || {}), gates: { ...(d.safety?.gates || {}), no_deficit: true } } }), check: async (p) => { await p.locator('.meals-top').waitFor(); if (await p.getByText(en['meals.refeed'], { exact: true }).count() || await p.getByText(en['meals.refeedWhy']).count()) throw new Error('refeed shown without a deficit'); } },
  // T-12: a beginner in the starter fortnight reads what RIR means.
  { name: 'workout: RIR explained for a beginner', route: '/workout', data: (d) => ({ ...d, workouts: [], settings: { ...d.settings, training: { ...(d.settings?.training || {}), level: 'beginner' } } }), act: (p) => startSession(p), check: (p) => p.locator('.rir-explain').first().waitFor() },
  // T-25: the week's one change: here the 8-week check-in, which comes before a recovery week after 4 hard weeks.
  { name: 'sheet: your week, one change', route: '/', now: SUNDAY, data: (d) => ({ ...trainedFriday(d), workouts: [...trainedFriday(d).workouts, ...['2026-10-13', '2026-10-20', '2026-10-27', '2026-11-03'].map((date, i) => ({ ...d.workouts[0], id: 9800 + i, log_date: date, workout_type: 'gym', started_at: null, finished_at: `${date}T08:00:00`, sets: [] }))] }), act: (p) => p.getByRole('button', { name: new RegExp(en['wrap.open']) }).click(), check: (p) => p.locator('[data-change="checkin"]').waitFor() },
  { name: 'beginner: session 1 of 6', route: '/', data: (d) => ({ ...d, workouts: [], settings: { ...d.settings, training: { ...d.settings?.training, level: 'beginner' } } }) },
  // Habits (discipline plan): training first, three picked, one missed yesterday; the Home line; the Add sheet.
  { name: 'habits: quests with three', route: '/quests', data: withHabits },
  { name: 'habits: Home line', route: '/', data: withHabits, check: (p) => p.locator('.habit-line').waitFor() },
  { name: 'sheet: add a habit', route: '/quests', act: (p) => btnNamed(p, en['habit.add']).click() },
  // Challenges: the list, the Start sheet, day 6 of First Thing (a free miss), its finish, and the Home line.
  { name: 'sheet: start a challenge', route: '/challenges', act: (p) => p.locator('.list-row').first().click() },
  { name: 'challenge: running', route: '/challenge', data: withChallenge('2026-11-01') },
  { name: 'challenge: finished', route: '/challenge', data: withChallenge('2026-10-14'), check: (p) => p.locator('.chal-done').waitFor() },
  { name: 'challenge: Home line', route: '/', data: withChallenge('2026-11-01'), check: (p) => p.locator('.challenge-line').waitFor() },
  { name: 'quests off: score sheet without ranks', route: '/stats', data: (d) => ({ ...d, settings: { ...d.settings, modules: { ...d.settings?.modules, quests: false } } }), act: async (p) => { await p.locator('.score-ring').first().click(); await p.locator('.sheet').first().waitFor(); } },
  { name: 'quests off: Home', route: '/', data: (d) => ({ ...d, settings: { ...d.settings, modules: { ...d.settings?.modules, quests: false } } }) },
  { name: 'safety limits on: Home', route: '/', data: gated },
  // No jumping for now (PR 4): the Settings switch on, a jump in the plan
  // swapped and labelled, and the HIIT preset's jumps swapped.
  // The "i" beside a title (InfoButton) opens its explanation in a sheet.
  { name: 'stats: how sets are counted', route: '/stats?tab=muscles', act: (p) => p.getByRole('button', { name: en['info.about'].replace('{title}', en['stats.howCounted']) }).click(), check: (p) => p.getByRole('dialog').getByText(en['mvol.dots']).waitFor() },
  { name: 'safety: no jumps on', route: '/settings/safety', data: noJumps, check: (p) => p.locator('[role="switch"][aria-checked="true"]', { hasText: en['safety.lowImpact'] }).waitFor() },
  { name: 'plan: jump swapped', route: '/plan', data: (d) => noJumps(onRoutine('circuit-20')(d)), act: (p) => p.locator('.week-day').nth(4).click(), check: (p) => p.locator('.ex-row .chip', { hasText: en['safety.lowImpactSwap'] }).first().waitFor() },
  { name: 'session: home timing', route: '/session/home', act: async (p) => { await btnNamed(p, en['session.start']).click(); await p.locator('.live-session .live-clock').waitFor(); } },
  { name: 'session: pill on home', route: '/session/cardio', act: async (p) => { await btnNamed(p, en['session.start']).click(); await p.evaluate(() => { window.location.hash = '#/'; }); }, check: (p) => p.getByRole('button', { name: en['session.pillOpen'] }).waitFor() },
  { name: 'intervals: hiit low impact', route: '/intervals', data: noJumps, check: (p) => p.locator('.list-row .chip', { hasText: en['safety.lowImpactSwap'] }).first().waitFor() },
  // Swap safety (audit C-F1-F3, Q187): Intervals holds hard sets back
  // until the doctor note is answered, then runs gentler rounds; the swap
  // places read the person's limits (knee + no jumping here).
  { name: 'intervals: doctor note first', route: '/intervals', data: gated, check: (p) => p.getByRole('button', { name: en['intervals.clearanceDone'] }).waitFor() },
  { name: 'intervals: gentle rounds', route: '/intervals', data: (d) => ({ ...gated(d), safety: { ...gated(d).safety, clearance_seen: true } }), check: (p) => p.getByText(en['intervals.gentle']).waitFor() },
  {
    name: 'sheet: swap with limits',
    route: '/workout',
    data: (d) => noJumps(withKnee(d)),
    act: async (p) => {
      await startSession(p);
      await p.locator('.tbtn[aria-haspopup="dialog"]').first().click();
      await btnNamed(p, en['workout.swap']).click();
    },
  },
  // Every close match breaks a limit: the sheet says so instead of "no
  // close matches" (Mountain Climbers' neighbours are all jumps). A small
  // catalogue stands in for the bundled one, which preview doesn't serve.
  {
    name: 'sheet: swap, nothing fits the limits',
    route: '/workout',
    data: (d) => noJumps(onRoutine('circuit-20')(d)),
    act: async (p) => {
      await p.route('**/exercise-db/index.json', (r) => r.fulfill({ json: { exercises: CLIMBER_CATALOGUE } }));
      await p.reload();
      await p.waitForTimeout(700);
      // A timed circuit has no kg cell for startSession to wait on.
      if (!(await p.getByRole('button', { name: /^Start / }).count())) await p.locator('[data-tour="start-pick"]').locator('a, button').first().click();
      await p.getByRole('button', { name: /^Start / }).first().click();
      await p.locator('.ex-card.collapsed', { hasText: 'Mountain Climbers' }).first().click();
      await p.locator('.tbtn[aria-haspopup="dialog"]').first().click();
      await btnNamed(p, en['workout.swap']).click();
    },
    check: (p) => p.getByText(en['swap.noneSafe'].replace('{name}', 'Mountain Climbers')).waitFor(),
  },
  // openGym gaps 1, 2, 4 (Dec 2026): rotation mode, progression rule per plan and move, planned backup.
  { name: 'plan: my week in rotation', route: '/plan', data: rotationOn, act: async (p) => { await btnNamed(p, en['more.label']).first().click(); await p.getByRole('button', { name: new RegExp(en['plan.opt.week']) }).first().click(); }, check: (p) => p.getByText(en['week.modeRotationNote']).waitFor() },
  { name: 'start: rotation on a weekday rest day', route: '/workout', data: rotationOn, check: (p) => p.getByRole('button', { name: /^Start / }).first().waitFor() },
  { name: 'plan: edit with backup and rule', route: '/plan', data: (d) => withBackup(rotationOn(d)), act: async (p) => { await btnNamed(p, en['plan.edit']).first().click(); await p.locator('details.ex-more summary').first().click(); }, check: (p) => p.getByText(en['backup.label']).first().waitFor() },
  { name: 'workout: backup offered', route: '/workout', data: (d) => withBackup(rotationOn(d)), act: (p) => startSession(p), check: (p) => p.getByRole('button', { name: /^Machine taken\? Use / }).first().waitFor() },
  { name: 'workout: linear rule reason', route: '/workout', data: (d) => linearPlan(doneBefore(rotationOn(d))), act: (p) => startSession(p), check: (p) => p.locator('.reason', { hasText: /^Linear/ }).first().waitFor() },
  { name: 'light: my week in rotation', route: '/plan', data: (d) => lightTheme(rotationOn(d)), act: async (p) => { await btnNamed(p, en['more.label']).first().click(); await p.getByRole('button', { name: new RegExp(en['plan.opt.week']) }).first().click(); }, check: (p) => p.getByText(en['week.modeRotationNote']).waitFor() },
  { name: 'light: workout backup offered', route: '/workout', data: (d) => lightTheme(withBackup(rotationOn(d))), act: (p) => startSession(p), check: (p) => p.getByRole('button', { name: /^Machine taken\? Use / }).first().waitFor() },
  // openGym gaps 3, 5, 9: pyramid sets, reps each side, cardio by speed.
  { name: 'plan: pyramid sets and each side', route: '/plan', act: async (p) => { await btnNamed(p, en['plan.edit']).first().click(); await p.getByRole('switch', { name: /^Different reps per set/ }).first().click(); await p.getByRole('textbox', { name: 'Set 1 reps' }).first().fill('15'); await p.getByRole('switch', { name: /^Reps each side/ }).first().click(); }, check: (p) => p.getByRole('group', { name: /^Reps and rest per set/ }).first().waitFor() },
  { name: 'workout: pyramid set, each side', route: '/plan', act: async (p) => { await btnNamed(p, en['plan.edit']).first().click(); await p.getByRole('switch', { name: /^Different reps per set/ }).first().click(); await p.getByRole('textbox', { name: 'Set 1 reps' }).first().fill('15'); await p.getByRole('switch', { name: /^Reps each side/ }).first().click(); await p.evaluate(() => { window.location.hash = '#/workout'; }); await startSession(p); }, check: (p) => p.getByText(/each side/).first().waitFor() },
  { name: 'session: cardio speed and distance', route: '/session/cardio', act: async (p) => { await p.getByRole('textbox', { name: en['cardioLog.speed'] }).fill('6.5'); await p.getByRole('textbox', { name: en['cardioLog.incline'] }).scrollIntoViewIfNeeded(); }, check: (p) => p.getByRole('textbox', { name: en['cardioLog.distance'] }).waitFor() },
  { name: 'history: cardio with speed and distance', route: '/history/9990', data: (d) => ({ ...d, workouts: [...d.workouts, { id: 9990, log_date: '2026-11-05', workout_type: 'cardio', duration_min: 30, notes: 'Treadmill', session_rpe: 6, is_deload: false, pain_note: null, result: null, session_key: null, started_at: null, finished_at: Date.parse('2026-11-05T17:00:00Z'), checklist_items: [], sets: [], cardio: { speed_kmh: 6.5, incline_pct: 8, distance_km: 3.25 } }] }), check: (p) => p.getByText(/3\.25 km/).first().waitFor() },
  { name: 'plan: edit with limits', route: '/plan', data: (d) => noJumps(withKnee(d)), act: (p) => btnNamed(p, en['plan.edit']).first().click(), check: (p) => p.getByText(/Swap for/).first().waitFor() },
  // Minimalist pass (PR 8): a restore that would drop an injury area asks
  // first, the Safety card lists areas on their own, and a stretch
  // cool-down finished with Save to History.
  { name: 'sheet: restore asks about injury areas', route: '/settings/data', data: withKnee, act: async (p) => {
    await p.locator('input[type=file][accept*=json]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(toDataFile({ ...harnessPerson(), safety: SCREENED })) });
    await p.getByText(en['import.gate.injury_areas']).waitFor();
    await p.getByRole('button', { name: en['import.useFileSafety'] }).scrollIntoViewIfNeeded();
  } },
  { name: 'safety: injury areas only', route: '/settings/safety', data: withKnee, check: (p) => p.getByText(en['safety.state.limits']).waitFor() },
  { name: 'follow: cool-down done', route: '/follow?src=stretch:9001', data: doneBefore, act: async (p) => {
    await p.getByRole('button', { name: /^Start / }).click();
    await p.clock.setFixedTime(new Date(NOW.getTime() + 60 * 60000));
    await p.getByRole('button', { name: 'Save to History' }).waitFor();
  } },
  // Strength level on a barbell lift's page: bench 100 kg × 1 at 92 kg bodyweight.
  {
    name: 'exercise: strength level',
    route: '/library/9001',
    data: (d) => {
      const w = d.workouts.find((x) => x.sets?.length);
      const set = { ...w.sets[0], id: 900100, exercise_id: 9001, weight_kg: 100, reps: 1, is_warmup: false };
      return {
        ...d,
        profile: { ...d.profile, gender: 'male' },
        exercises: [...d.exercises, { id: 9001, name: 'Bench Press', muscle_group: 'Chest', equipment: 'Barbell' }],
        workouts: [...d.workouts, { ...w, id: 9001, log_date: '2026-11-04', sets: [set] }],
      };
    },
    check: (p) => p.locator('.strength-level').waitFor(),
  },
  // Injury map B: the safety check with "injury" answered yes, the knee tapped on the map.
  {
    name: 'safety check: injury map',
    route: '/',
    data: (d) => ({ ...d, safety: { ...(d.safety || {}), screen_version: null } }),
    act: async (p) => {
      await p.getByRole('group', { name: en['safety.q.injury'] }).getByRole('button', { name: en['safety.yes'] }).click();
      await p.getByRole('button', { name: en['safety.area.knee'] }).click();
      // A tap on the map flips the same list: the shoulder lights its chip.
      await p.locator('.safety-map path[style*="pointer"]').first().click();
    },
    check: (p) => p.locator('.safety-areas .story-chip.on').nth(1).waitFor(),
  },
  {
    name: 'sheet: kind of set',
    route: '/workout',
    act: async (p) => {
      await startSession(p);
      await fillSet(p, 20);
      await btnNamed(p, en['workout.logSet'].replace('{n}', 1)).click();
      await doneLine(p, en['picker.title'].replace('{n}', 1)).click();
      // In the sheet: the workout's own Drop set button has the same words.
      await p.getByRole('dialog').getByRole('button', { name: new RegExp(en['setType.drop']) }).click();
      await doneLine(p, en['setType.drop']).click();
      await p.getByText(en['setType.failureNote']).waitFor({ timeout: 5000 });
    },
  },
  {
    name: 'help: an answer open',
    route: '/settings/help',
    act: async (p) => { await p.getByText(en['help.update.q']).click(); await p.getByText(en['help.update.a']).waitFor({ timeout: 5000 }); },
  },
  // Q175: the new answer, on its own.
  {
    name: 'help: lost phone answer',
    route: '/settings/help',
    act: async (p) => { await p.getByText(en['help.lost.q']).click(); await p.getByText(en['help.lost.a']).waitFor({ timeout: 5000 }); },
  },
  // Q175 / T-06: Send a backup first says what happened inside the sheet.
  {
    name: 'sheet: delete everything, sent',
    route: '/settings/privacy',
    act: async (p) => {
      await btnNamed(p, new RegExp(`^${en['wipe.title']}`)).click();
      await btnNamed(p, en['wipe.export']).click();
      await p.locator('.sheet [role="status"]').waitFor({ timeout: 5000 });
    },
  },
  { name: 'privacy: every copy', route: '/settings/privacy', check: (p) => p.getByText(en['privacy.google.title']).waitFor() },
  {
    name: 'sheet: delete everything',
    route: '/settings/privacy',
    act: async (p) => {
      await btnNamed(p, new RegExp(`^${en['wipe.title']}`)).click();
      await p.getByRole('textbox').fill('DELETE');
    },
  },
  // FLOW-3: Quests off (new installs) shows one card to habits and challenges.
  { name: 'habits invite on Home', route: '/', data: (d) => ({ ...d, settings: { ...d.settings, modules: { ...(d.settings?.modules || {}), quests: false }, habits_invite: {} } }), check: (p) => p.getByText(en['invite.title']).waitFor() },
  { name: 'first week on Home', route: '/', data: firstWeek, check: (p) => p.getByText(en['first.title']).waitFor() },
  { name: 'sheet: add the widget', route: '/', data: firstWeek, act: (p) => btnNamed(p, en['first.widget']).click() },
  { name: 'text 130%: Plan', route: '/plan', data: bigText },
  { name: 'text 130%: Stats', route: '/stats', data: bigText },
  { name: 'text 130%: Settings', route: '/settings', data: bigText },
  { name: 'light: Home', route: '/', data: lightTheme },
  { name: 'light: Plan', route: '/plan', data: lightTheme },
  { name: 'light: Workout', route: '/workout', data: lightTheme },
  { name: 'light: Meals', route: '/meals', data: lightTheme },
  // Logic test A5 (3 Dec 2026): a passed goal date uses the safe pace, and Meals asks for a new date.
  { name: 'meals: goal date passed', route: '/meals', data: (d) => ({ ...d, goals: d.goals.map((g) => (g.ended_on ? g : { ...g, target_date: '2026-10-01' })) }), check: (p) => p.getByText(en['meals.datePassed']).waitFor() },
  { name: 'light: meals goal date passed', route: '/meals', data: (d) => lightTheme({ ...d, goals: d.goals.map((g) => (g.ended_on ? g : { ...g, target_date: '2026-10-01' })) }), check: (p) => p.getByText(en['meals.datePassed']).waitFor() },
  { name: 'light: Stats', route: '/stats', data: lightTheme },
  { name: 'light: Settings', route: '/settings/modules', data: lightTheme },
  { name: 'light: History', route: '/history', data: lightTheme },
  { name: 'light: Library', route: '/library', data: lightTheme },
  // PAL-1: each colour palette on Home and a workout, dark and light.
  ...['ocean', 'gold', 'mono', 'desert'].flatMap((p) => [
    { name: `palette ${p}: Home`, route: '/', data: (d) => ({ ...d, settings: { ...d.settings, palette: p } }) },
    { name: `palette ${p}: Plan, light`, route: '/plan', data: (d) => ({ ...d, settings: { ...d.settings, palette: p, theme: 'light' } }) },
    { name: `palette ${p}: workout, light`, route: '/workout', data: (d) => ({ ...d, settings: { ...d.settings, palette: p, theme: 'light' } }), act: startSession },
  ]),
  { name: 'check-in card on Plan', route: '/plan', data: eightWeeks, check: (p) => p.getByText(/^\d+ weeks on this plan/).first().waitFor() },
  // T-01: beginner-only on, Best fit marks a starter routine only.
  { name: 'routines: beginner only', route: '/plan/routines', data: (d) => ({ ...d, setup: { ...(d.setup || {}), days: 4, experience: 'some' }, safety: { ...(d.safety || {}), gates: { ...(d.safety?.gates || {}), beginner_only: true } } }), check: (p) => p.getByText(en['split.why.safety']).first().waitFor() },
  { name: 'plan check-in', route: '/plan/checkin', data: eightWeeks, check: (p) => p.getByRole('heading', { name: en['checkin.title'] }).waitFor() },
  { name: 'monday week on Plan', route: '/plan', data: (d) => ({ ...d, profile: { ...d.profile, week_start: 'mon' } }) },
  { name: 'time varies on Home', route: '/', data: (d) => ({ ...d, settings: { ...d.settings, times: { ...d.settings?.times, session_varies: true } } }) },
  { name: 'time varies: settings', route: '/settings/training', data: (d) => ({ ...d, settings: { ...d.settings, times: { ...d.settings?.times, session_varies: true } } }), act: (p) => p.getByText(en['set.trainingTimes']).click(), check: (p) => p.getByText(en['times.varies']).first().waitFor() },
  { name: 'settings: training times', route: '/settings/training', act: (p) => p.getByText(en['set.trainingTimes']).click(), check: (p) => p.getByText(en['times.evening']).waitFor() },
  { name: 'ramadan: Home', route: '/', data: fasting, check: (p) => p.getByText(en['ramadan.chip']).first().waitFor() },
  { name: 'ramadan: Meals', route: '/meals', data: fasting, check: (p) => p.getByText(en['ramadan.meal.breakfast']).first().waitFor() },
  { name: 'ramadan: meal sheet', route: '/meals', data: fasting, act: (p) => openMeal(p, 0), check: (p) => p.getByRole('dialog').getByText(new RegExp(`^${en['ramadan.meal.breakfast']} · `)).waitFor() },
  { name: 'light: ramadan Meals', route: '/meals', data: (d) => lightTheme(fasting(d)), check: (p) => p.getByText(en['ramadan.meal.breakfast']).first().waitFor() },
  { name: 'ramadan: settings', route: '/settings/times', data: fasting, check: (p) => p.getByText(en['ramadan.from']).first().waitFor() },
  { name: 'ramadan: health note', route: '/settings/times', data: (d) => fasting({ ...d, safety: { ...d.safety, gates: { ...(d.safety?.gates || {}), steady_carbs: true, no_fasting_deficit: true } } }), check: (p) => p.getByText(en['ramadan.health.chip']).first().waitFor() },
  { name: 'after Eid on Home', route: '/', data: afterEid, check: (p) => p.getByText(en['ramadan.afterChip']).first().waitFor() },
  { name: 'safety limits on: Meals', route: '/meals', data: gated },
  // Audit NUT-2: calories hidden means no kcal anywhere in the full plan.
  {
    name: 'calories hidden: full plan',
    route: '/meals',
    data: (d) => ({ ...gated(d), safety: { ...gated(d).safety, hide_kcal: true } }),
    check: noKcal,
  },
  { name: 'calories hidden: meal sheet', route: '/meals', data: kcalOff, act: (p) => openMeal(p, 2), check: noKcal },
  { name: 'calories hidden: extras', route: '/meals', data: (d) => withExtras(kcalOff(d)), check: noKcal },
  // T-05: a floor above maintenance on a cut gives maintenance, with one line.
  { name: 'profile: no safe deficit at this size', route: '/profile', data: (d) => ({ ...d, profile: { ...d.profile, gender: 'female', date_of_birth: '1951-07-01', height_cm: 150, activity_level: 'sedentary', start_weight_kg: 45, direction: 'lose', goal_weight_low_kg: null, goal_weight_high_kg: null, goal_date: null }, goals: [], body_logs: [{ id: 1, log_date: '2026-11-01', weight_kg: 45 }] }), act: (p) => p.getByText(en['profile.how']).first().click(), check: (p) => p.getByText(/Any deficit would go under the lowest safe daily intake/).waitFor() },
  // Audit F5: Profile follows the same rule: protein, no kcal, BMR or deficit.
  {
    name: 'profile: calories hidden',
    route: '/profile',
    // No cut and breastfeeding too: their notes name calories unless hidden.
    data: (d) => ({ ...gated(d), safety: { ...gated(d).safety, gates: { ...gated(d).safety.gates, nursing_extra: true }, hide_kcal: true } }),
    check: async (p) => {
      const text = await p.locator('#root').innerText();
      if (/calorie|kcal|BMR/i.test(text)) throw new Error(`kcal shown while hidden: ${text.match(/.{0,30}(calorie|kcal|BMR).{0,10}/i)[0]}`);
      await p.getByText(en['safety.gateNoKcal.nursing_extra'], { exact: false }).first().waitFor();
    },
  },
  // Audit privacy F2: a snapshot from before the limits asks first, like an import.
  {
    name: 'snapshots: restore asks about safety limits',
    route: '/snapshots',
    data: gated,
    act: async (p) => {
      await p.evaluate(([k, at]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(`fitness-os-fs:snapshots/${at}-update.json`, JSON.stringify({ ...d, safety: { ...d.safety, gates: {} } })); }, [KEY, NOW.getTime() - 86400000]);
      await p.reload();
      // The app's own snapshot from this start is newer: ours is the last row.
      await p.locator('.list-row').last().click();
      await p.getByText(en['import.gate.protein_cap']).waitFor();
      await p.getByRole('button', { name: en['snap.useSnapSafety'] }).scrollIntoViewIfNeeded();
    },
  },
  { name: 'gym mode: last time under each set', route: '/workout', data: (d) => gymOn(doneBefore(d)), act: startSession },
  { name: 'gym mode: logging a set', route: '/workout', data: gymOn, act: startSession, check: async (p) => { if (await p.locator('.tabbar').isVisible()) throw new Error('tab bar still shown in gym mode'); } },
  { name: 'goal reached on Home', route: '/', data: goalReached, check: (p) => p.getByText(en['maint.title']).waitFor() },
  { name: 'maintenance week on Meals', route: '/meals', data: maintaining },
  // UX compare: staples always at home leave the list (lib/pantry.js).
  // A group finished before the page opens is folded; it opens with a tap.
  { name: 'shopping: finished group folded', route: '/shopping', act: async (p) => {
    for (const g of [0, 1]) {
      const rows = p.locator('.page > div > .list').nth(g).locator('.list-row');
      const n = await rows.count();
      for (let i = 0; i < n; i += 1) await rows.nth(i).click();
    }
    await p.evaluate(() => { window.location.hash = '#/meals'; });
    // Really off the page first: both pages have rows.
    await p.locator('.page-title', { hasText: en['shop.title'] }).waitFor({ state: 'detached' });
    await p.evaluate(() => { window.location.hash = '#/shopping'; });
  }, check: (p) => p.locator('.fold .chip').nth(1).waitFor() },
  { name: 'shopping: marking staples', route: '/shopping', act: async (p) => { await p.getByRole('button', { name: en['shop.staples'] }).click(); await p.locator('.list .list-row').first().click(); await p.locator('.list .list-row[aria-pressed="true"]').first().waitFor(); } },
  { name: 'shopping: staples at home', route: '/shopping', act: async (p) => { await p.getByRole('button', { name: en['shop.staples'] }).click(); await p.locator('.list .list-row').first().click(); await p.getByRole('button', { name: en['shop.staplesDone'] }).click(); await p.getByText(en['shop.atHome']).waitFor(); } },
  { name: 'target check on Home', route: '/', data: flatWeeks, check: (p) => p.getByText(en['tcheck.title']).waitFor() },
  { name: 'target check: eat more', route: '/', data: fastWeeks, check: (p) => p.getByText(en['tcheck.titleUp']).waitFor() },
  { name: 'adjusted target on Meals', route: '/meals', data: adjusted, check: (p) => p.getByRole('button', { name: en['tcheck.undo'] }).waitFor() },
  // UIUX-2: the app's own 130% text size (Settings > Look).
  { name: 'text 130%: Home', route: '/', data: bigText },
  { name: 'text 130%: Workout', route: '/workout', data: bigText },
  // FEEL-1: the set table's tick stays a 44 px target at 360 px and 130% text.
  { name: 'text 130%: logging a set', route: '/workout', data: bigText, act: startSession, floor: { sel: '.set-next .st-tick, .step-btn, .step-val', min: 44 } },
  { name: 'text 130%: Meals', route: '/meals', data: bigText },
  { name: 'text 130%: meal sheet', route: '/meals', data: bigText, act: (p) => openMeal(p, 2) },
  // T-42: 160% text on every route, the set logger and a meal sheet.
  ...ROUTES.map((route) => ({ name: `text 160%: ${route}`, route, data: hugeText })),
  { name: 'text 160%: logging a set', route: '/workout', data: hugeText, act: startSession, floor: { sel: '.set-next .st-tick, .step-btn, .step-val', min: 44 } },
  { name: 'text 160%: meal sheet', route: '/meals', data: hugeText, act: (p) => openMeal(p, 2) },
];

/** Interactive elements under 44 x 44, measured in the page. Inline links
 * inside a sentence are left out (WCAG 2.5.8 exempts them). */
function smallTaps(arg) {
  const { min, detail } = typeof arg === 'number' ? { min: arg, detail: false } : arg;
  const found = [];
  const sel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button]';
  let n = 0;
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    if (el.tagName === 'A' && style.display === 'inline' && el.parentElement && /\S/.test(el.parentElement.textContent.replace(el.textContent, ''))) continue;
    // A pseudo-element can widen the tap area (see .check::after).
    const after = getComputedStyle(el, '::after');
    const grow = after.content !== 'none' && after.position === 'absolute' ? -parseFloat(after.top || '0') * 2 : 0;
    if (r.width + grow < min || r.height + grow < min) {
      n += 1;
      if (detail) found.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
  }
  return detail ? found : n;
}

/** Text or controls drawn over the status bar or nav bar. body::before and
 * body::after are opaque strips under the bars (styles.css); anything in a
 * layer stacked above a strip, while inside its band, collides with the
 * clock or the nav buttons. Also counts a missing strip. */
function barClashes({ top, bottom, detail }) {
  const found = [];
  const strip = (pseudo) => getComputedStyle(document.body, pseudo);
  const before = strip('::before');
  const after = strip('::after');
  if (before.position !== 'fixed' || parseFloat(before.height) < top - 0.5) found.push('no status bar strip');
  if (after.position !== 'fixed' || parseFloat(after.height) < bottom - 0.5) found.push('no nav bar strip');
  const zTop = Number(before.zIndex) || 0;
  const zBottom = Number(after.zIndex) || 0;
  const H = window.innerHeight;
  // The z-index of the outermost positioned ancestor: the layer the element
  // paints in, compared with the strips' layer (both are children of body).
  const layer = (el) => {
    let z = 0;
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.position !== 'static' && cs.zIndex !== 'auto') z = Number(cs.zIndex);
    }
    return z;
  };
  const seen = new Set();
  const sel = 'button, a[href], input, select, textarea, [role=button], img, svg';
  const items = [...document.querySelectorAll(sel)];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (t) => (/\S/.test(t.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  for (let t = walker.nextNode(); t; t = walker.nextNode()) items.push(t.parentElement);
  for (const el of items) {
    if (!el || seen.has(el)) continue;
    seen.add(el);
    if (el.closest('.sr-only')) continue;
    // Only the part a scrolling box (a sheet's list) actually shows.
    const b = el.getBoundingClientRect();
    const r = { top: b.top, bottom: b.bottom, width: b.width, height: b.height };
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const o = getComputedStyle(n);
      if (o.overflowY === 'visible' && o.overflowX === 'visible') continue;
      const c = n.getBoundingClientRect();
      r.top = Math.max(r.top, c.top);
      r.bottom = Math.min(r.bottom, c.bottom);
    }
    r.height = r.bottom - r.top;
    // Full-screen layers (a sheet's dim backdrop) are meant to run under the bars.
    if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= H || r.height >= H * 0.9) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    const inTop = r.top < top - 0.5;
    const inBottom = r.bottom > H - bottom + 0.5;
    if (!inTop && !inBottom) continue;
    const z = layer(el);
    if ((inTop && z >= zTop) || (inBottom && z > zBottom)) {
      found.push(`${inTop ? 'status' : 'nav'} bar: ${el.tagName.toLowerCase()}.${String(el.className.baseVal ?? el.className).split(' ')[0]} "${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 30)}"`);
    }
  }
  return detail ? found : found.length;
}

/** Controls painting over an outline: a box with an inset ring (box-shadow
 * inset or a border) whose descendants with a background reach into the
 * ring, like the set pickers over the next set's green outline (27 Nov). */
function ringOverlaps(detail) {
  const found = [];
  const opaque = (cs) => cs.backgroundImage !== 'none' || !/[/,]\s*0(\.0+)?\)$|transparent/.test(cs.backgroundColor);
  // The spread (4th length) of each inset shadow; blur is not a ring.
  const spread = (shadow) => Math.max(0, ...shadow.split(/,(?![^(]*\))/).filter((x) => x.includes('inset')).map((x) => Number((x.replace(/rgba?\([^)]*\)|color\([^)]*\)/g, '').match(/-?[\d.]+px/g) || [])[3]?.slice(0, -2) || 0)));
  for (const box of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(box);
    const inset = cs.boxShadow.includes('inset') ? spread(cs.boxShadow) : 0;
    const border = Math.min(...['Top', 'Right', 'Bottom', 'Left'].map((k) => parseFloat(cs[`border${k}Width`]) || 0));
    const ring = Math.max(inset, border);
    if (ring < 1 || cs.display === 'none') continue;
    const r = box.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    for (const kid of box.querySelectorAll('*')) {
      const k = getComputedStyle(kid);
      if (!opaque(k) || k.visibility === 'hidden' || Number(k.opacity) === 0 || k.position === 'fixed') continue;
      if (k.position === 'absolute' && !box.contains(kid.offsetParent)) continue;
      const q = kid.getBoundingClientRect();
      if (q.width < 1 || q.height < 1) continue;
      const into = q.top < r.top + ring - 0.5 || q.bottom > r.bottom - ring + 0.5 || q.left < r.left + ring - 0.5 || q.right > r.right - ring + 0.5;
      if (into) found.push(`${box.tagName.toLowerCase()}.${String(box.className.baseVal ?? box.className).split(' ').join('.')} > ${kid.tagName.toLowerCase()}.${String(kid.className.baseVal ?? kid.className).split(' ')[0]}`);
    }
  }
  return detail ? found : found.length;
}

function stop(child) {
  try { process.kill(-child.pid, 'SIGTERM'); } catch { child.kill(); }
}

async function serve() {
  // Its own process group, so stop() ends vite too and not just npx;
  // otherwise vite keeps the pipe open and node never exits.
  const child = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: new URL('..', HERE), stdio: 'ignore', detached: true });
  for (let i = 0; i < 100; i += 1) {
    try { if ((await fetch(`http://localhost:${PORT}/`)).ok) return child; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  stop(child);
  throw new Error('vite preview did not start');
}

/** axe, small taps, sideways overflow and page errors for what is showing. */
async function measure(page, errors, key, shot, floor) {
  await page.addScriptTag({ content: AXE });
  const axe = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    return r.violations.map((v) => ({ id: v.id, nodes: v.nodes.length }));
  });
  let taps = await page.evaluate(smallTaps, MIN_TAP);
  // A stricter floor for some controls (a state's `floor`), counted as taps.
  if (floor) taps += await page.evaluate(({ sel, min }) => [...document.querySelectorAll(sel)].filter((el) => { const r = el.getBoundingClientRect(); return r.width && (r.width < min || r.height < min); }).length, floor);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  // The bars check at the top and scrolled halfway, where sticky headers stick.
  let bars = await page.evaluate(barClashes, INSETS);
  const tall = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  if (tall > 100) {
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(tall / 2));
    await page.waitForTimeout(150);
    bars += await page.evaluate(barClashes, INSETS);
    // And at the very end, where the last control must clear the nav bar.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(150);
    bars += await page.evaluate(barClashes, INSETS);
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  const ring = await page.evaluate(ringOverlaps, false);
  // Where, so a CI failure names the element without a re-run.
  const where = {
    ring: ring ? await page.evaluate(ringOverlaps, true) : [],
    bars: bars ? await page.evaluate(barClashes, { ...INSETS, detail: true }) : [],
  };
  const errs = errors.splice(0);
  if (process.env.E2E_VERBOSE) {
    console.log(key, errs.join(' | '));
    if (process.env.E2E_VERBOSE === '2') {
      if (bars) console.log('  bars:', (await page.evaluate(barClashes, { ...INSETS, detail: true })).join('; '));
      if (ring) console.log('  ring:', (await page.evaluate(ringOverlaps, true)).join('; '));
      if (taps) console.log('  taps:', (await page.evaluate(smallTaps, { min: MIN_TAP, detail: true })).join('; '));
      const nodes = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2aa'] } })).violations.flatMap((v) => v.nodes.map((n) => `${v.id} ${n.target.join(' ')} ${n.any[0]?.message?.slice(0, 90) || ''}`)));
      if (nodes.length) console.log('  axe:', nodes.join('\n       '));
    }
  }
  if (shot) {
    mkdirSync(new URL('./out/', HERE), { recursive: true });
    await page.screenshot({ path: new URL(`./out/${shot}.png`, HERE).pathname, fullPage: true });
  }
  return {
    axe: axe.reduce((n, v) => n + v.nodes, 0),
    rules: Object.fromEntries(axe.map((v) => [v.id, v.nodes])),
    where,
    taps,
    overflow: overflow ? 1 : 0,
    bars,
    ring,
    errors: errs.length,
  };
}

/** English left on an Arabic screen, on the row (arabicCheck.mjs). */
function countEnglish(row, left) {
  row.english = left.length;
  row.where.english = left;
}

/** Run jobs a few at a time; results come back in job order. */
async function pool(jobs, size) {
  const out = new Array(jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const i = next;
      next += 1;
      out[i] = await jobs[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, worker));
  return out;
}

// Screens run in parallel browser contexts (CI: 4 at a time on a 4-core
// runner). Each context has its own fixed clock and storage, so the counts
// don't depend on the order. E2E_WORKERS=1 runs one at a time.
const WORKERS = Math.max(1, Number(process.env.E2E_WORKERS) || Math.min(4, availableParallelism()));

export async function run({ shots = false } = {}) {
  const server = await serve();
  const browser = await chromium.launch();
  const jobs = [];
  // E2E_STATES_ONLY=1 skips the routes, for working on the states.
  for (const dir of process.env.E2E_STATES_ONLY ? [] : DIRS) {
    for (const width of WIDTHS) {
      jobs.push(async () => {
        const rows = {};
        const raw = structuredClone(FIXTURE);
        raw.profile = { ...(raw.profile || {}), locale: dir === 'rtl' ? 'ar' : 'en' };
        // The fixture person has answered the safety check with no limits
        // (SAFE-1), so the screens under test are the app, not the check.
        raw.safety = SCREENED;
        const ctx = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce', colorScheme: 'dark', bypassCSP: true });
        await ctx.clock.setFixedTime(NOW);
        await withInsets(ctx);
        await ctx.addInitScript(([k, d]) => { try { if (!localStorage.getItem(k)) localStorage.setItem(k, d); } catch { /* fresh */ } }, [KEY, JSON.stringify(raw)]);
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        for (const route of ROUTES) {
          await page.goto(`http://localhost:${PORT}/#${route}`, { timeout: 15000 });
          await page.waitForTimeout(700);
          const key = `${route} ${width} ${dir}`;
          rows[key] = await measure(page, errors, key, shots && `${route.replace(/\W+/g, '_') || 'home'}-${width}-${dir}`);
          // Text is the same at every width, so it is counted once, after
          // measure(): the page has long settled and is back at the top.
          if (width === 360 && dir === 'ltr' && !READING.includes(route)) {
            const { first, long } = await page.evaluate(wordCounts, { lineMax: LINE_MAX });
            Object.assign(rows[key], { words: Math.max(0, first - WORDS_MAX), long: long.length });
            Object.assign(rows[key].where, { words: [`${first} words`], long });
          }
          if (width === 360 && dir === 'rtl') countEnglish(rows[key], await page.evaluate(leftEnglish));
        }
        await ctx.close();
        return rows;
      });
    }
  }
  // E2E_WIDTH=360 runs the states at that width only (a quick look at the Arabic).
  // E2E_ONLY=text runs only the states whose name has it.
  for (const state of STATES.filter((s) => !process.env.E2E_ONLY || s.name.includes(process.env.E2E_ONLY))) {
    for (const width of STATE_WIDTHS.filter((w) => !process.env.E2E_WIDTH || w === Number(process.env.E2E_WIDTH))) {
      jobs.push(async () => {
        const raw = structuredClone(FIXTURE);
        const data = state.data ? state.data(raw) : raw;
        const ctx = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce', colorScheme: 'dark', bypassCSP: true });
        await ctx.clock.setFixedTime(state.now || NOW);
        await withInsets(ctx);
        await ctx.addInitScript(([k, d]) => { try { if (!localStorage.getItem(k)) localStorage.setItem(k, d); } catch { /* fresh */ } }, [KEY, JSON.stringify(data)]);
        // `finished`: open the route the way Finish does (router state), so
        // the finish card shows from the first paint.
        if (state.finished) await ctx.addInitScript(() => { window.history.replaceState({ usr: { finished: true }, key: 'fin', idx: 0 }, '', window.location.href); });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(`http://localhost:${PORT}/#${state.route}`, { timeout: 15000 });
        await page.waitForTimeout(700);
        if (state.font) await page.evaluate((f) => { document.documentElement.style.fontSize = f; }, state.font);
        // The badge fanfare and the open-on-start sheets would sit over the
        // control a state taps; they have their own rows above.
        await page.addStyleTag({ content: '.fanfare,.intro,.toast{display:none!important}' });
        page.setDefaultTimeout(8000);
        const key = `state: ${state.name} ${width}`;
        try {
          for (let i = 0; i < 3 && await page.getByRole('dialog').count(); i += 1) {
            const close = page.getByRole('dialog').getByRole('button', { name: /^(Done|Close|Got it|Later)$/ }).last();
            if (!(await close.count())) break;
            await close.click({ force: true });
            await page.waitForTimeout(600);
          }
          if (state.act) await state.act(page);
          if (state.check) await state.check(page);
          await page.waitForTimeout(500);
        } catch (err) {
          // A state that can't be reached counts as an error, not a crash of the run.
          errors.push(`could not open: ${err.message.split('\n')[0]}`);
        }
        const row = await measure(page, errors, key, shots && `state-${state.name.replace(/\W+/g, '_')}-${width}`, state.floor);
        const rows = { [key]: row };
        // The same screen in Arabic, once: what is open stays open.
        if (width === 360 && !row.errors) {
          const arKey = `${key} ar`;
          await page.evaluate((loc) => window.__tafraLang(loc), 'ar');
          // The tour's card moves to a new place once its longer text is in.
          await page.waitForTimeout(state.name.startsWith('tour') ? 1200 : 300);
          rows[arKey] = await measure(page, errors, arKey, shots && `state-${state.name.replace(/\W+/g, '_')}-${width}-ar`, state.floor);
          countEnglish(rows[arKey], await notTranslated(await page.evaluate(leftEnglish)));
        }
        await ctx.close();
        return rows;
      });
    }
  }
  try {
    return Object.assign({}, ...(await pool(jobs, WORKERS)));
  } finally {
    await browser.close();
    stop(server);
  }
}

const CHECKS = ['axe', 'taps', 'overflow', 'bars', 'ring', 'errors', 'words', 'long', 'english'];

export function compare(now, base) {
  const worse = [];
  for (const [key, row] of Object.entries(now)) {
    const was = base[key] || {};
    for (const c of CHECKS) if ((row[c] ?? 0) > (was[c] ?? 0)) worse.push(`${key}: ${c} ${was[c] ?? 0} -> ${row[c]}${c === 'axe' ? ` ${JSON.stringify(row.rules)}` : ''}${row.where?.[c]?.length ? ` at ${row.where[c].slice(0, 4).join('; ')}` : ''}`);
  }
  return worse;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = await run({ shots: process.argv.includes('--shots') });
  const totals = Object.fromEntries(CHECKS.map((c) => [c, Object.values(report).reduce((n, r) => n + (r[c] ?? 0), 0)]));
  console.log(`Phone harness: ${Object.keys(report).length} screens.`, totals);
  let base = {};
  try { base = JSON.parse(readFileSync(BASELINE, 'utf8')); } catch { /* none yet */ }
  const worse = compare(report, base);
  for (const w of worse) console.log(`WORSE ${w}`);
  if (process.argv.includes('--update')) {
    // The counts only go down: a part run would drop the other rows, and a
    // worse count needs a decision, not a new record.
    if (process.env.E2E_ONLY || process.env.E2E_STATES_ONLY || process.env.E2E_WIDTH || (worse.length && !process.argv.includes('--allow-worse'))) {
      console.log('Baseline not updated: run every screen, and fix what got worse (or pass --allow-worse).');
      process.exit(1);
    }
    writeFileSync(BASELINE, `${JSON.stringify(Object.fromEntries(Object.entries(report).map(([k, r]) => [k, Object.fromEntries(CHECKS.filter((c) => r[c] || (c !== 'words' && c !== 'long')).map((c) => [c, r[c]]))])), null, 1)}\n`);
    console.log('Baseline updated.');
  } else {
    if (worse.length) process.exit(1);
    console.log('No screen got worse.');
  }
  process.exit(0);
}
