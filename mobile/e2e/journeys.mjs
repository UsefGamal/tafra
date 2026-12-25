// Journeys (TEST-1): the app is tapped through like a person would, at
// 360 px, in Cairo time, with no network. Each journey starts from an empty
// app unless it says otherwise, uses only made-up data, and ends by
// checking the crash screen is not showing.
//
//   setup      every setup step answered, then Home
//   workout    log 3 sets in the set table, leave and return, finish,
//              summary, History
//   bodyweight the home routine: a bodyweight move's tick logs with no kg
//   setkinds   warm-ups logged with one tap fill no planned row, a drop set
//              goes in lighter and counts as a drop, a superset for today
//   resume     a reload in the middle of a workout keeps it
//   weigh-in   save a weight from Home
//   ate-else   "I ate something else" on Meals, Undo after the tick, and the food is remembered
//   restore    export, wipe, restore: the data is the same
//   gate       data with no safety check shows the check first
//   comeback   time travel (T-15): 8, 16, 30 and 70 days after the last
//              session, Home welcomes back at the right level and the
//              first set says why its weight is lighter
//   wrap-up    the Sunday after a week of training: Your week opens
//   target-check  3 flat weeks with every meal ticked: Lower is offered
//              and changes the target
//   arabic     the language is changed in Settings and the app is Arabic,
//              right to left; the same workout done in both languages
//              saves the same data, with English names
//   maintenance   at the goal: Start maintenance, then Meals says week 1
//
//   npm run e2e:journeys   builds with VITE_FAKE_FS=1 into dist-device/,
//                          then runs every journey; exits 1 on a failure
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';

import { chromium } from 'playwright';

import en from '../src/i18n/en.js';
import { addDays } from '../src/lib/dates.js';
import { loadLocale, plainText, setLocale, t } from '../src/lib/i18n.js';
import { harnessPerson, TODAY as PERSON_DAY } from './harnessPerson.mjs';
import { fillSet, nextKg } from './setPick.mjs';

const PORT = 4183;
const URL0 = `http://localhost:${PORT}/`;
const KEY = 'fitness-os-data-v1';
const TZ = 'Africa/Cairo';
// Sunday 8 Nov 2026, 09:00 in Cairo: a training day on every plan.
const NOW = new Date('2026-11-08T07:00:00Z');
const ONLY = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const OUT = new URL('./out/', import.meta.url);

function stop(child) {
  try { process.kill(-child.pid, 'SIGTERM'); } catch { child.kill(); }
}

async function serve() {
  const child = spawn('npx', ['vite', 'preview', '--outDir', 'dist-device', '--port', String(PORT), '--strictPort'], { cwd: new URL('..', import.meta.url), stdio: 'ignore', detached: true });
  for (let i = 0; i < 100; i += 1) {
    try { if ((await fetch(URL0)).ok) return child; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  stop(child);
  throw new Error('vite preview did not start');
}

const results = [];

/** A phone: 360 px, Cairo, a fixed day, no network. */
async function phone(browser, { store = {}, time = NOW } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, reducedMotion: 'reduce', colorScheme: 'dark', timezoneId: TZ, locale: 'en-GB', acceptDownloads: true });
  await ctx.clock.install({ time });
  await ctx.addInitScript((s) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, store);
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('request', (r) => { if (!r.url().startsWith(URL0) && !/^(data|blob):/.test(r.url())) problems.push(`network: ${r.url()}`); });
  // Offline for everything but the app's own files (on a phone those are
  // inside the APK): any other request is refused and fails the journey.
  await ctx.route((url) => !url.href.startsWith(URL0), (route) => route.abort());
  await page.goto(URL0);
  await page.locator('#root > *').first().waitFor({ timeout: 15000 });
  return { ctx, page, problems };
}

const read = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const btn = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });

/** The store saves a moment after a change; let the clock run past it. */
async function settle(page, ms = 1500) {
  await page.clock.runFor(ms);
  await page.waitForTimeout(150);
}

async function noCrash(page) {
  if (await page.getByText(en['crash.title'], { exact: true }).count()) throw new Error('the crash screen is showing');
}

async function journey(name, browser, fn, opts) {
  if (ONLY.length && !ONLY.includes(name)) return;
  const p = await phone(browser, opts);
  let error = null;
  try {
    await fn(p.page, p);
    await noCrash(p.page);
    if (p.problems.length) throw new Error(p.problems.join('; '));
  } catch (err) {
    error = err;
    mkdirSync(OUT, { recursive: true });
    await p.page.screenshot({ path: new URL(`journey-${name}.png`, OUT).pathname }).catch(() => {});
    if (process.env.E2E_VERBOSE) console.log((await p.page.locator('body').innerText().catch(() => '')).slice(0, 1500));
  }
  await p.ctx.close();
  results.push({ name, ok: !error });
  console.log(`${error ? 'FAIL' : 'ok  '} ${name}${error ? `\n     ${String(error.message).split('\n').slice(0, 6).join('\n     ')}` : ''}`);
}

/** Go through first-time setup, answering everything (one question per
 * screen since ONB-2: cards move on by themselves when tapped). `where:
 * 'home'` picks training at home, which gives a no-equipment routine. */
async function setUp(page, { where = null, fitness = null } = {}) {
  const card = async (name) => { await page.getByRole('button', { name, exact: typeof name === 'string' }).first().click(); await page.waitForTimeout(400); };
  await page.getByLabel(en['setup.name']).fill('Sam'); // the name is on the welcome screen
  await btn(page, en['setup.start']).click();
  await card(en['setup.male']); // sex and age share a screen
  await btn(page, en['setup.next']).click(); // age: the wheel's 30
  await page.getByLabel(en['setup.height'], { exact: true }).fill('178'); // height and weight share a screen
  await page.getByLabel(en['setup.weight'], { exact: true }).fill('82');
  await btn(page, en['setup.next']).click();
  // The safety check: every question on one screen (design laws #15),
  // nothing picked for you, Next off until each has an answer.
  await page.locator('.safety-q').first().waitFor();
  if (await page.getByRole('group', { name: en['safety.q.pregnant'] }).count()) throw new Error('a man was asked about pregnancy');
  const nos = await page.locator('.safety-q').getByRole('button', { name: en['safety.no'], exact: true }).all();
  if (nos.length !== 6) throw new Error(`a man got ${nos.length} safety questions, not 6`);
  if (await btn(page, en['setup.next']).isEnabled()) throw new Error('Next works before the safety questions are answered');
  for (const no of nos) await no.click();
  await btn(page, en['setup.next']).click();
  await page.waitForTimeout(400);
  await card(new RegExp(`^${en['setup.goal.lose']}`));
  await btn(page, en['setup.next']).click(); // goal weight
  await btn(page, en['setup.next']).click(); // the goal chart
  await card(new RegExp(`^${en[`setup.${where || 'gym'}`]}`));
  await card(new RegExp(`^${en['setup.expNew']}`));
  await btn(page, en['setup.next']).click(); // days
  await card(new RegExp(`^${en['job.desk']}`));
  if (fitness) await fitness(page);
  else await btn(page, en['ftest.offerLater']).click(); // the fitness check, offered after a clear safety check
  // The time is on this screen, filled in. A short tap only shows the hint;
  // holding about 2 s starts the plan.
  const hold = btn(page, en['story.hold']);
  await hold.click();
  await btn(page, en['story.holdHint']).waitFor();
  if (await page.locator('.home').count()) throw new Error('a short tap started the plan');
  const box = await hold.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(2300);
  await page.mouse.up();
  await page.locator('.home').first().waitFor({ timeout: 10000 });
  // The guided tour plays once after setup (ONB-3); skipping it ends it.
  await page.locator('.tour-card').waitFor({ timeout: 5000 });
  await btn(page, en['tour.skip']).click();
  await page.locator('.tour').waitFor({ state: 'detached', timeout: 3000 });
}

async function setup(page) {
  await setUp(page);
  await settle(page);
  const d = await read(page);
  if (!d.setup?.done_on || d.setup.skipped) throw new Error('setup was not saved as done');
  if (d.profile?.height_cm !== 178) throw new Error('the body answers were not saved');
  if (d.safety?.screen_version == null) throw new Error('the safety check was not saved');
  if (d.settings?.water_goal_ml !== 2750) throw new Error(`water goal from 82 kg should be 2750 ml, got ${d.settings?.water_goal_ml}`);
  if (!(await page.locator('.home .session-card, .home .workout-card, .home [class*=session]').count())) throw new Error('Home has no session card');
  if (await page.getByRole('heading', { name: en['whatsNew.title'] }).count()) throw new Error("a new person is shown What's new");
}

const tab = (page, name) => page.getByRole('link', { name, exact: true });
const num = (page, label) => page.getByRole('textbox', { name: label, exact: true });

/** Start today's session and log `n` sets with whatever is prefilled. */
async function startAndLog(page, n) {
  await tab(page, 'Start').click();
  await page.getByRole('button', { name: /^Start / }).first().click();
  for (let i = 1; i <= n; i += 1) {
    await fillSet(page, 20);
    await btn(page, en['workout.logSet'].replace('{n}', i)).click();
    await settle(page, 300);
  }
}

async function workout(page) {
  await setUp(page);
  await tab(page, 'Start').click();
  await page.getByRole('button', { name: /^Start / }).first().click();
  // Set 1: tap the kg cell of the set table and type a weight (B1).
  await fillSet(page, 22.5);
  const held = 22.5;
  await btn(page, en['workout.logSet'].replace('{n}', 1)).click();
  await settle(page, 300);
  for (const i of [2, 3]) {
    await btn(page, en['workout.logSet'].replace('{n}', i)).click();
    await settle(page, 300);
  }
  // Leave for another screen and come back: still running, 3 sets. Gym
  // mode is on by default and hides the tab bar mid-workout, so this goes
  // by address, as a notification or the widget would.
  await page.goto(`${URL0}#/meals`);
  await page.getByRole('heading', { name: 'Meals', exact: true }).waitFor();
  await tab(page, 'Start').click();
  await btn(page, en['workout.finishWorkout']).waitFor();
  await settle(page);
  let d = await read(page);
  const open = d.workouts.find((w) => !w.finished_at);
  if (!open || open.sets.length !== 3) throw new Error(`expected a running workout with 3 sets, found ${open ? open.sets.length : 'none'}`);
  if (open.sets[0].weight_kg !== held) throw new Error(`set 1 saved ${open.sets[0].weight_kg} kg, 22,5 was typed`);
  // Finish, summary, History.
  await btn(page, en['workout.finishWorkout']).click();
  await page.getByRole('button', { name: new RegExp(`^(${en['workout.save']}|${en['workout.saveShort']})$`) }).click();
  await page.getByRole('heading', { name: en['finish.title'] }).waitFor();
  await btn(page, en['finish.done']).click();
  await settle(page);
  d = await read(page);
  const saved = d.workouts.find((w) => w.id === open.id);
  if (!saved?.finished_at || saved.sets.length !== 3 || !(saved.duration_min >= 1)) throw new Error('the finished workout was not saved with 3 sets and its minutes');
  await page.goto(`${URL0}#/history`);
  await page.locator('.list-row .meta', { hasText: /\d+ min/ }).first().waitFor();
}

// Bodyweight moves log with no weight typed: the home routine's push-ups
// and squats are added to the Library as 'Body Only', and their tick was
// greyed out waiting for a kg that never comes.
async function bodyweight(page) {
  await setUp(page, { where: 'home' });
  await tab(page, 'Start').click();
  await page.getByRole('button', { name: /^Start / }).first().click();
  await settle(page, 300);
  // Push-ups are in the Library already; the squats join it from the routine.
  await page.locator('.ex-card.collapsed', { hasText: 'Bodyweight Squat' }).click();
  await settle(page, 300);
  const tick = btn(page, en['workout.logSet'].replace('{n}', 1));
  if (await tick.isDisabled()) throw new Error('the tick of a bodyweight move is greyed out until a kg is typed');
  await tick.click();
  await settle(page, 300);
  const d = await read(page);
  const squat = d.exercises.find((e) => e.name === 'Bodyweight Squat');
  const open = d.workouts.find((w) => !w.finished_at);
  if (!open?.sets.some((s) => s.exercise_id === squat?.id)) throw new Error('the squat set was not logged');
}

async function resume(page) {
  await setUp(page);
  await startAndLog(page, 1);
  await settle(page);
  await page.reload();
  await page.locator('#root > *').first().waitFor();
  // The workout is still open where it was left, Home offers to carry
  // on, and the set is still there.
  await btn(page, en['workout.logSet'].replace('{n}', 2)).waitFor();
  // Gym mode hides the tab bar mid-workout: go Home by address.
  await page.goto(`${URL0}#/`);
  // Home's one-row card (Dec 2026) is a link that names the session.
  await page.getByRole('link', { name: new RegExp(`^${en['home.resume']}`) }).click();
  await btn(page, en['workout.logSet'].replace('{n}', 2)).waitFor();
  const d = await read(page);
  const open = d.workouts.find((w) => !w.finished_at);
  if (!open || open.sets.length !== 1) throw new Error('the set logged before the reload is gone');
}

async function weighIn(page) {
  await setUp(page);
  await page.getByRole('button', { name: new RegExp(`${en['home.weightLog']}|${en['home.weightFirst']}`) }).first().click();
  await num(page, en['weighIn.kg']).fill('80.5');
  await btn(page, en['weighIn.save']).click();
  await page.locator('.home').getByText(/80\.5/).first().waitFor();
  await settle(page);
  const d = await read(page);
  if (d.body_logs.at(-1)?.weight_kg !== 80.5 || d.body_logs.at(-1)?.log_date !== '2026-11-08') throw new Error('the weigh-in was not saved for today');
}

async function ateElse(page) {
  await setUp(page);
  await tab(page, 'Meals').click();
  await page.getByRole('heading', { name: 'Meals', exact: true }).waitFor();
  // Each meal is a row; tapping lunch opens its sheet with every action (red-team 3b).
  const lunchRow = page.locator('.mrow-open[aria-haspopup="dialog"]:not(.mrow-add)').nth(2);
  await lunchRow.click();
  await btn(page, en['other.open']).click();
  await page.getByPlaceholder(en['other.namePlaceholder']).fill('Koshari');
  await num(page, en['other.kcal']).fill('600');
  await num(page, en['other.protein']).fill('40');
  await btn(page, en['other.save']).click();
  await page.getByText('Koshari').first().waitFor();
  await settle(page);
  const d = await read(page);
  const lunch = d.meal_logs.find((m) => m.log_date === '2026-11-08' && m.meal_slot === 'lunch');
  if (!lunch?.completed) throw new Error('lunch is not marked as eaten');
  if (!JSON.stringify(lunch).includes('Koshari') || !JSON.stringify(lunch).includes('600')) throw new Error('the meal did not keep the name and calories');
  // The tick takes it off; Undo puts it back as it was.
  await page.getByRole('button', { name: 'Lunch eaten' }).click();
  await page.locator('.undo-toast .undo').click();
  await settle(page);
  const back = (await read(page)).meal_logs.find((m) => m.log_date === '2026-11-08' && m.meal_slot === 'lunch');
  if (!back?.completed || back.custom?.name !== 'Koshari' || back.custom?.kcal !== 600) throw new Error('Undo did not bring the food back');
  // Open it again: the food is offered under "Your foods".
  await lunchRow.click();
  await btn(page, en['meals.changeOther']).click();
  await page.getByText(en['other.mine'], { exact: true }).waitFor();
  await page.getByRole('button', { name: /Koshari/ }).first().waitFor();
}

/** The data without the fields a restore is allowed to change. */
function comparable(d) {
  const { saved_at: _s, ...rest } = d;
  const { last_backup_at: _b, ...settings } = rest.settings || {};
  return sorted({ ...rest, settings });
}

/** Keys in one order at every level, so the comparison is deep-equal and
 * not "written in the same order". */
function sorted(v) {
  if (Array.isArray(v)) return v.map(sorted);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])]));
  return v;
}

async function restore(page, { ctx }) {
  await setUp(page);
  await startAndLog(page, 2);
  await btn(page, en['workout.finishWorkout']).click();
  await page.getByRole('button', { name: new RegExp(`^(${en['workout.save']}|${en['workout.saveShort']})$`) }).click();
  await btn(page, en['finish.done']).click();
  await page.goto(`${URL0}#/settings/data`);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Export backup/ }).click()]);
  const file = await download.path();
  await settle(page);
  const before = await read(page);
  if (before.workouts.length !== 1) throw new Error('expected one workout before the wipe');
  // Wipe: a new phone has nothing saved.
  await page.evaluate(() => { localStorage.clear(); sessionStorage.setItem('seeded', '1'); });
  await page.reload();
  await btn(page, en['setup.restore']).click();
  await page.locator('input[type=file][accept*=json]').setInputFiles(file);
  // A new phone plays safe until the check is answered, so the import
  // asks which safety answers to keep: the backup's are the person's own.
  await btn(page, en['import.useFileSafety']).click();
  await page.getByText(/^Imported 1 workout/).waitFor();
  await settle(page);
  const after = await read(page);
  const a = JSON.stringify(comparable(after));
  const b = JSON.stringify(comparable(before));
  if (a !== b) {
    const keys = [...new Set([...Object.keys(after), ...Object.keys(before)])].filter((k) => JSON.stringify(comparable(after)[k]) !== JSON.stringify(comparable(before)[k]));
    throw new Error(`the restored data differs in: ${keys.join(', ')}\n${keys.map((k) => `${k}: ${JSON.stringify(comparable(before)[k])?.slice(0, 300)}\n  -> ${JSON.stringify(comparable(after)[k])?.slice(0, 300)}`).join('\n')}`);
  }
  void ctx;
}

async function gate(page) {
  // The fixture person never saw the safety check.
  await page.getByRole('heading', { name: en['safety.title'] }).waitFor();
  for (const no of await btn(page, en['safety.no']).all()) await no.click();
  await btn(page, en['safety.save']).click();
  await page.locator('.home').first().waitFor();
  await settle(page);
  const d = await read(page);
  if (d.safety?.screen_version == null) throw new Error('the answers were not saved');
}

function unscreened() {
  const d = JSON.parse(readFileSync(new URL('../src/lib/fixtures/v2-friend.json', import.meta.url), 'utf8'));
  return JSON.stringify({ ...d, safety: { ...d.safety, screen_version: null, screened_on: null, skipped: false } });
}

/** A phone with limits on (kidney, calories hidden) and an older snapshot
 * from before the check: restoring it asks first, like an import does
 * (audit privacy F2), and "keep these on" keeps them. */
function limitsOn() {
  const d = JSON.parse(readFileSync(new URL('../src/lib/fixtures/v2-friend.json', import.meta.url), 'utf8'));
  // The first-run tour would hold Home; this person has seen it.
  d.settings = { ...d.settings, tour: { done_on: '2026-11-01' } };
  const on = { ...d, safety: { ...d.safety, screen_version: 1, screened_on: '2026-11-01', skipped: false, hide_kcal: true, gates: { ...d.safety?.gates, protein_cap: true } } };
  const old = { ...d, safety: { ...d.safety, screen_version: 1, screened_on: '2026-10-01', skipped: false, hide_kcal: false, gates: {} } };
  return { [KEY]: JSON.stringify(on), 'fitness-os-fake-fs': JSON.stringify({ [`snapshots/${NOW.getTime() - 86400000}-update.json`]: JSON.stringify(old) }) };
}

async function snapshotLimits(page) {
  await page.goto(`${URL0}#/snapshots`);
  // An update snapshot from this start may be newer: ours is the oldest.
  await page.locator('.list-row').last().click();
  await page.getByText(en['snap.stillTrueNote']).waitFor();
  await page.getByText(en['import.gate.protein_cap']).waitFor();
  await page.getByText(en['import.gate.hide_kcal']).waitFor();
  if (await btn(page, en['snap.restore']).count()) throw new Error('offered a plain restore that drops the limits');
  await btn(page, en['snap.keepSafety']).click();
  await page.getByText(/^Restored: /).waitFor();
  await settle(page);
  const d = await read(page);
  if (d.safety?.gates?.protein_cap !== true || d.safety?.hide_kcal !== true) throw new Error(`limits lost on restore: ${JSON.stringify(d.safety)}`);
}

async function setkinds(page) {
  await setUp(page);
  await tab(page, 'Start').click();
  await page.getByRole('button', { name: /^Start / }).first().click();
  await fillSet(page, 40);
  // The day's first lift: warm-up sets, logged with one tap.
  await page.locator('.warm-card').waitFor({ timeout: 3000 });
  if (process.env.E2E_SHOTS) await page.screenshot({ path: new URL('setkinds-1-warmup.png', OUT).pathname });
  await page.locator('.warm-card button').click();
  await settle(page);
  let d = await read(page);
  // Stored sparsely: a warm-up is is_warmup with no set_type (lib/sets.js).
  const warm = d.workouts[0].sets.filter((s) => s.is_warmup);
  if (!warm.length || warm.length !== d.workouts[0].sets.length) throw new Error(`expected only warm-ups, got ${JSON.stringify(d.workouts[0].sets)}`);
  if (await page.locator('.warm-card').count()) throw new Error('the warm-up card stayed after logging');
  // Warm-ups fill no planned row: the next tick is still set 1, at 40 kg.
  await btn(page, en['workout.logSet'].replace('{n}', 1)).click();
  await settle(page);
  // A drop set: about 20% lighter, logged as a drop, then back to 40 kg.
  await page.getByRole('button', { name: en['drop.aria'] }).click();
  await page.locator('.drop-note').waitFor();
  await page.waitForTimeout(100);
  const dropped = await nextKg(page);
  if (!(dropped < 40 && dropped >= 30)) throw new Error(`drop weight ${dropped}`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: new URL('setkinds-2-drop.png', OUT).pathname, fullPage: true });
  await btn(page, en['workout.logSet'].replace('{n}', 2)).click();
  await settle(page);
  d = await read(page);
  const last = d.workouts[0].sets.at(-1);
  if (last.set_type !== 'drop' || last.weight_kg !== dropped) throw new Error(`the drop set was saved as ${JSON.stringify(last)}`);
  if ((await nextKg(page)) !== 40) throw new Error('the weight did not go back after the drop set');
  await btn(page, en['workout.logSet'].replace('{n}', 2)).waitFor();
  // A superset with the next exercise, for today only.
  await page.locator('.ex-card.current .tool-row').getByRole('button', { name: new RegExp(en['workout.moreShort']) }).click();
  await btn(page, new RegExp(`^${en['superset.withNext']}`)).click();
  await settle(page);
  d = await read(page);
  const pairs = Object.values(d.workouts[0].tweaks?.pairs || {}).filter(Boolean);
  if (pairs.length !== 2 || pairs[0] !== pairs[1]) throw new Error(`today's superset: ${JSON.stringify(d.workouts[0].tweaks)}`);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: new URL('setkinds-3-superset.png', OUT).pathname, fullPage: true });
  // Routines: the days a week are saved and the best fit is marked.
  await page.goto(`${URL0}#/plan/routines`);
  await btn(page, en['split.daysValueMax']).click();
  await settle(page);
  d = await read(page);
  if (d.setup?.days !== 5) throw new Error(`days a week saved as ${d.setup?.days}`);
  if ((await page.locator('.chip.accent', { hasText: en['split.best'] }).count()) !== 1) throw new Error('expected one best-fit plan');
  if (process.env.E2E_SHOTS) await page.screenshot({ path: new URL('setkinds-4-routines.png', OUT).pathname });
}

/** The fitness check at the end of setup: strong results move a new
 * person from the starter plan to full body, the test is saved, and the
 * test page shows the level and no switch (already on the plan). */
async function fitnessCheck(page) {
  await setUp(page, {
    fitness: async (p) => {
      await btn(p, en['ftest.offerStart']).click();
      for (let i = 0; i < 30; i += 1) await p.getByRole('button', { name: /^More Push-ups/ }).click();
      await btn(p, en['ftest.next']).click();
      for (let i = 0; i < 45; i += 1) await p.getByRole('button', { name: /^More Squats/ }).click();
      await btn(p, en['ftest.next']).click();
      // The plank: left out with Skip, the level still comes from two moves.
      await btn(p, en['story.skip']).click();
      await p.getByRole('heading', { name: en['ftest.levelTitle'].replace('{level}', en['ftest.level.strong']) }).waitFor();
      await btn(p, en['ftest.usePlan']).click();
    },
  });
  await settle(page);
  const d = await read(page);
  const block = d.program.blocks.find((b) => b.id === d.program.active_block);
  if (block?.template_id !== 'full-body-3') throw new Error(`plan after the check: ${block?.template_id}`);
  const test = d.fitness_tests?.[0];
  if (d.fitness_tests?.length !== 1 || test.results.pushups.value !== 30 || test.results.squats.value !== 45 || test.results.plank) throw new Error(`saved test: ${JSON.stringify(d.fitness_tests)}`);
  await page.evaluate(() => { window.location.hash = '#/settings/training'; });
  await page.getByRole('button', { name: new RegExp(en['set.equipExp']) }).first().click();
  await page.getByRole('button', { name: new RegExp(`^${en['ftest.settingsRow']}`) }).click();
  await page.locator('[data-ftest="level"] .ftest-level-name').getByText(en['ftest.level.strong'], { exact: true }).waitFor();
  if (await btn(page, en['ftest.usePlan']).count()) throw new Error('offered a switch to the plan already running');
}

// ── Time travel (T-15): the harness's person, days or weeks on ─────────
// A day's 09:00 in Cairo (UTC+2): Home before the 7 AM session's "still
// time" window closes is not needed here, only a stable morning.
const APP_VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const at9 = (iso) => new Date(`${iso}T07:00:00Z`);
const person = (change = (d) => d) => {
  const d = harnessPerson();
  return change({ ...d, settings: { ...d.settings, tour: { done_on: '2026-10-01' }, whats_new_seen: APP_VERSION } });
};
const lastSession = (d) => d.workouts.filter((w) => w.finished_at).reduce((a, w) => (w.log_date > a ? w.log_date : a), '');
const storeOf = (d) => ({ [KEY]: JSON.stringify(d) });

// Each lands on a training day, so Home's Start opens that session.
const AWAY = [[8, 'back.short'], [16, 'back.easy'], [30, 'back.easy'], [70, 'back.fresh']];
const comebackJourneys = Object.fromEntries(AWAY.map(([days, line]) => [`comeback-${days}`, {
  fn: async (page) => {
    await page.getByText(en['back.title'].replace(/\.$/, '')).first().waitFor();
    await page.getByText(en[line]).waitFor();
    if (days < 14) return;
    // The first set says why it is lighter (or asks for a fresh pick).
    // Home's card opens Start; Start's button begins the session.
    await page.locator('.today-open').click();
    await page.getByRole('button', { name: /^Start / }).first().click();
    await page.getByText(/^Welcome back: /).first().waitFor();
  },
  opts: () => { const d = person(); return { store: storeOf(d), time: at9(addDays(lastSession(d), days)) }; },
}]));

/** The Sunday after the person's week: Your week, opened. */
async function wrapUp(page) {
  await btn(page, new RegExp(en['wrap.open'])).click();
  await page.getByRole('dialog', { name: en['wrap.title'] }).waitFor();
  await page.getByRole('dialog').getByText(en['wrap.rowSessions']).waitFor();
}

// Three flat weeks at 95 kg, every meal ticked, on a slower goal so a
// cut can still be offered (the harness's flatWeeks).
const flat = (d) => {
  const slots = [...new Set(d.meal_logs.map((m) => m.meal_slot))];
  const day = (i) => addDays(PERSON_DAY, -i);
  const logs = Array.from({ length: 28 }, (_, i) => ({ id: 9000 + i, log_date: day(i), weight_kg: 95 }));
  const meals = Array.from({ length: 21 }, (_, i) => slots.map((s, j) => ({ id: 9100 + i * 10 + j, log_date: day(i), meal_slot: s, option_key: 'option_a', completed: true }))).flat();
  return { ...d, body_logs: logs, meal_logs: meals, goals: d.goals.map((g) => (g.ended_on ? g : { ...g, set_on: '2026-09-01', target_date: '2028-06-01' })) };
};

async function targetCheck(page) {
  const lower = btn(page, new RegExp(`^${en['tcheck.lower'].replace('{step}', '\\d+')}$`));
  await lower.waitFor();
  const before = await read(page);
  await lower.click();
  await page.getByText(/^Done\. Your target is now \d+ kcal a day\.$/).waitFor();
  await settle(page);
  const after = await read(page);
  const adj = (d) => (d.goals.find((g) => !g.ended_on)?.kcal_adjust || []).length;
  if (adj(after) !== adj(before) + 1) throw new Error(`target not lowered: ${JSON.stringify(after.goals)}`);
}

async function maintenance(page) {
  await btn(page, new RegExp(en['maint.start'])).click();
  await settle(page);
  const d = await read(page);
  if (d.goals.find((g) => !g.ended_on)?.direction !== 'maintain') throw new Error(`no maintenance goal: ${JSON.stringify(d.goals)}`);
  await page.evaluate(() => { window.location.hash = '#/meals'; });
  await page.getByText(/^Maintenance, week 1 of \d+: \d+ kcal a day\./).waitFor();
}

const TIME_TRAVEL = {
  ...comebackJourneys,
  // Sunday 8 Nov: the week of 1-7 Nov just ended.
  'wrap-up': { fn: wrapUp, opts: () => ({ store: storeOf(person()), time: at9('2026-11-08') }) },
  'target-check': { fn: targetCheck, opts: () => ({ store: storeOf(person(flat)), time: at9(PERSON_DAY) }) },
  maintenance: { fn: maintenance, opts: () => ({ store: storeOf(person((d) => ({ ...d, goals: d.goals.map((g) => (g.ended_on ? g : { ...g, target_low_kg: 94, target_high_kg: 97 })) }))), time: at9(PERSON_DAY) }) },
};

/** The workout from Start to saved, with the app in `loc`. Returns the data
 * without what differs by the clock or by the language itself. */
async function workoutIn(loc) {
  const p = await phone(browser, { store: storeOf(person()), time: NOW });
  const { page } = p;
  page.setDefaultTimeout(8000);
  const press = (key, vars) => { setLocale(loc); const name = t(key, vars); setLocale('en'); return btn(page, name).first().click(); };
  try {
    if (loc !== 'en') {
      await page.goto(`${URL0}#/settings/prefs`);
      await page.getByLabel(en['settings.language']).selectOption(loc);
      await page.waitForFunction((l) => document.documentElement.lang === l && document.documentElement.dir === 'rtl', loc);
      await page.locator('#root > *').first().waitFor();
      await settle(page);
    }
    await page.goto(`${URL0}#/workout`);
    await page.getByRole('button', { name: loc === 'en' ? /^Start / : /^بدء / }).first().click();
    // The first weight is typed, as in fillSet, by the words of this language.
    const says = (key) => {
      setLocale(loc);
      const letters = [...plainText(t(key, { n: '#', kg: '#' }))];
      setLocale('en');
      return new RegExp(letters.map((c) => (c === '#' ? '[\\d.–-]+' : c === ' ' ? '\\s' : c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('[\u2066-\u2069]*'));
    };
    await page.getByRole('button', { name: says('workout.pickKg') }).first().click();
    await page.getByRole('dialog').getByRole('textbox', { name: says('workout.editKg') }).fill('22.5');
    await page.getByRole('dialog').getByRole('button', { name: says('common.close') }).first().click();
    await settle(page, 600);
    for (const n of [1, 2]) { await press('workout.logSet', { n }); await settle(page, 300); }
    await press('workout.finishWorkout');
    const all = page.getByRole('dialog').getByRole('button');
    setLocale(loc);
    const names = [t('workout.save'), t('workout.saveShort')];
    setLocale('en');
    await all.filter({ hasText: new RegExp(names.join('|')) }).first().click();
    await settle(page);
    const d = await read(page);
    await noCrash(page);
    if (p.problems.length) throw new Error(p.problems.join('; '));
    if ((d.profile.locale || 'en') !== loc) throw new Error(`the data says ${d.profile.locale}, not ${loc}`);
    const w = d.workouts[d.workouts.length - 1];
    if (!w.finished_at || w.sets.length !== 2) throw new Error(`${loc}: the workout was not saved with 2 sets`);
    return JSON.stringify({ ...d, profile: { ...d.profile, locale: null }, saved_at: null }).replace(/"[\w]*_at":"[^"]*"|"\w*(_at|_ms|_s|_min)":\d+/g, '""');
  } finally {
    await p.ctx.close();
  }
}

async function arabic() {
  await loadLocale('ar');
  const [english, own] = [await workoutIn('en'), await workoutIn('ar')];
  if (/[\u0600-\u06FF]/.test(own)) throw new Error(`Arabic was saved: ${own.match(/.{60}[\u0600-\u06FF]+.{20}/)?.[0]}`);
  if (english !== own) {
    const i = [...english].findIndex((c, k) => c !== own[k]);
    throw new Error(`the saved data differs: ${english.slice(i - 60, i + 60)} / ${own.slice(i - 60, i + 60)}`);
  }
}

const JOURNEYS = { arabic, setup, 'fitness-check': fitnessCheck, workout, bodyweight, setkinds, resume, 'weigh-in': weighIn, 'ate-else': ateElse, restore, gate, 'snapshot-limits': snapshotLimits };
const STORES = { gate: () => ({ [KEY]: unscreened() }), 'snapshot-limits': limitsOn };

const server = await serve();
const browser = await chromium.launch();
try {
  for (const [name, fn] of Object.entries(JOURNEYS)) await journey(name, browser, fn, { store: STORES[name]?.() });
  for (const [name, j] of Object.entries(TIME_TRAVEL)) await journey(name, browser, j.fn, j.opts());
} finally {
  await browser.close();
  stop(server);
}
const failed = results.filter((r) => !r.ok);
console.log(`Journeys: ${results.length - failed.length}/${results.length} passed.`);
process.exit(failed.length ? 1 : 0);
