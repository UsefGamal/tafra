// "Log sets from the lock screen" (LOCK-1, not part of CI): the switch in
// Settings, and what the workout screen sends the notification with a fake
// RestTimer plugin, through Log set, the last set of a lift and Undo set.
//   node e2e/shot-lock-log.mjs <port> <out dir>   (with vite preview on it)
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import en from '../src/i18n/en.js';
import { harnessPerson } from './harnessPerson.mjs';

const [port, out] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME || '/opt/pw-browsers/chromium' });

async function open(w, theme, { native = false, lock = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, hasTouch: true, colorScheme: theme });
  const d = harnessPerson();
  d.settings = { ...d.settings, theme, tour: { done_on: '2026-11-01' }, training: { ...d.settings.training, lock_log: lock } };
  await ctx.addInitScript(([v, fake]) => {
    localStorage.setItem('fitness-os-data-v1', v);
    const bars = () => { const s = document.createElement('style'); s.textContent = ':root{--sat:32px!important;--sab:48px!important}.fanfare,.intro,.toast,.tour,.popup-dim{display:none!important}'; document.head.append(s); };
    if (document.head) bars(); else document.addEventListener('DOMContentLoaded', bars);
    if (!fake) return;
    const shade = { cards: [], starts: [], off: 0, queue: [], on: {} };
    window.shade = shade;
    const RestTimer = {
      card: async ({ card }) => { shade.cards.push(card); }, start: async (o) => { shade.starts.push(o); }, lockLogOff: async () => { shade.off += 1; },
      pendingLogs: async () => ({ logs: [...shade.queue] }), forgetLogs: async ({ logs }) => { shade.queue = shade.queue.filter((x) => !logs.includes(x)); },
      state: async () => ({ endsAt: 0, pausedLeft: 0, label: '', skipped: true }), takeCardAction: async () => ({ actions: [] }), status: async () => ({ enabled: true }),
    };
    window.CapacitorCustomPlatform = { name: 'android' };
    window.Capacitor = {
      PluginHeaders: [{ name: 'RestTimer', methods: [...Object.keys(RestTimer).map((name) => ({ name, rtype: 'promise' })), { name: 'addListener', rtype: 'callback' }] }],
      nativePromise: async (_plugin, name, o) => RestTimer[name](o),
      nativeCallback: async (_plugin, _name, { eventName }, fn) => { shade.on[eventName] = fn; return eventName; },
    };
  }, [JSON.stringify(d), native]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { if (!/not implemented on android/.test(e.message)) console.log('page error', e.message); });
  return { page, done: () => ctx.close() };
}

if (out) {
  await Promise.all([[360, 'dark'], [360, 'light'], [412, 'dark'], [412, 'light']].map(async ([w, theme]) => {
    const { page, done } = await open(w, theme);
    await page.goto(`http://localhost:${port}/#/settings/training`);
    const row = page.getByRole('switch', { name: new RegExp(en['set.lockLog']) }).or(page.getByRole('button', { name: new RegExp(en['set.lockLog']) })).first();
    await row.click();
    await row.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/lock-log-setting-${w}-${theme}.png` });
    await done();
  }));
}

const { page, done } = await open(360, 'dark', { native: true, lock: true });
await page.goto(`http://localhost:${port}/#/workout`);
const lockCard = async (why, ok) => {
  await page.waitForFunction(() => window.shade?.cards.at(-1)?.lockLog, null, { timeout: 4000 });
  for (let i = 0; i < 40; i += 1) {
    const c = await page.evaluate(() => window.shade.cards.at(-1));
    if (ok(c)) { console.log('ok', why, '|', c.exercise, '|', c.detail, '|', c.logs[0]?.logged || 'no Log set', '| then', c.after?.exercise, c.after?.detail); return c; }
    await page.waitForTimeout(100);
  }
  throw new Error(`${why}: ${JSON.stringify(await page.evaluate(() => window.shade.cards.at(-1)))}`);
};
const tap = (o) => page.evaluate((x) => { window.shade.queue.push(JSON.stringify(x)); window.shade.on.logged({}); }, o);
const press = (name) => page.getByRole('button', { name }).first().click({ timeout: 5000 });
await press('Not now'); // the reminders offer, on a phone
await press(/^Full body A/);
await press(/^Start/);
let c = await lockCard('the card can log the exercise on screen', () => true);
if (!c.logs.length) { // a first time has no weight yet
  assert.match(c.detail, /Tap to set the weight/);
  await press(/^More kg/);
  c = await lockCard('a weight set in the app brings Log set', (x) => x.logs.length > 0);
}
const first = c.exercise;
let last;
while (c.exercise === first && c.logs.length) {
  last = { ...c.logs[0].set, t: await page.evaluate(() => Date.now()) };
  const left = c.logs.length;
  await tap(last);
  c = await lockCard('logged', (x) => x.seen === last.t && (x.logs.length === left - 1 || x.exercise !== first));
  assert.deepEqual(c.last, { t: last.t, r: last.r, kg: last.kg });
}
assert.notEqual(c.exercise, first, 'the next exercise is up');
await tap({ ...last, undo: true, at: last.t + 1000 });
c = await lockCard('undone: back to the exercise it was for', (x) => x.exercise === first && x.logs.length === 1);
assert.equal(c.logs[0].set.n, last.n);
await page.evaluate(() => { window.location.hash = '#/settings/training'; });
await page.getByText(en['set.lockLog']).click();
await page.waitForFunction(() => window.shade.off === 1, null, { timeout: 5000 });
console.log('ok turning it off tells the notification at once');
await done();
await browser.close();
