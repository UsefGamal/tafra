// Screenshots for move photos (Dec 2026; not part of CI): Follow along's list
// and playing screen for a warm-up, boxing, yoga and a home session, the
// Plan's warm-up list, and the photo credits in Settings > About.
//   node e2e/shot-move-pictures.mjs <out dir> [port]   (MOTION=1 plays the clips; with vite preview running,
//   dist/exercise-db and dist/move-photos in place: npm run photos, then build)
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import en from '../src/i18n/en.js';
import { startSession } from './harness.mjs';
import { harnessPerson } from './harnessPerson.mjs';
import { startRoutine } from '../src/lib/routines.js';

const out = process.argv[2];
const port = process.argv[3] || '4179';
const CONTENT = JSON.parse(readFileSync(new URL('../src/content.json', import.meta.url), 'utf8'));
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME || '/opt/pw-browsers/chromium' });
const ulppl = (d) => startRoutine(d, CONTENT, 'ul-ppl', '2026-11-01');
const play = async (p) => { await p.getByRole('button', { name: /^Start / }).click(); await p.waitForTimeout(500); };
const nextTo = (src) => async (p) => {
  await play(p);
  for (let i = 0; i < 12 && !(await p.locator(`.timer-full .move-pic :is(img, video)[src*="${src}"]`).count()); i++) { await p.getByRole('button', { name: en['aria.next'] }).click(); await p.waitForTimeout(250); }
};
const withJacks = (d) => ({ ...d, exercises: [...d.exercises, { id: 9402, name: 'Jumping jacks', muscle_group: 'Legs', equipment: null }] });
const SHOTS = [
  ['1-follow-list', '/follow?src=warmup:upper', ulppl, null],
  ['2-follow-warmup', '/follow?src=warmup:upper', ulppl, play],
  ['3-follow-boxing', '/follow?src=guided:boxing.1', (d) => d, nextTo('move-clips/straight')],
  ['4-follow-yoga', '/follow?src=guided:yoga.1', (d) => d, nextTo('move-clips/warrior-1')],
  ['7-exercise-clip', '/library/9402', withJacks, null],
  ['8-exercise-photos', '/library/28', (d) => d, null],
  ['9-catalogue-clip', '/catalogue/Childs_Pose', (d) => d, null],
  ['10-workout-photos', '/workout', (d) => d, async (p) => { await startSession(p); await p.getByRole('button', { name: en['workout.showPhoto'] }).first().click(); }],
  ['11-exercise-gym-clip', '/library/28', (d) => d, null],
  ['12-catalogue-gym-clip', '/catalogue/Pullups', (d) => d, null],
  ['13-workout-gym-clip', '/workout', (d) => d, async (p) => { await startSession(p); await p.getByRole('button', { name: en['workout.showPhoto'] }).first().click(); await p.waitForTimeout(900); }],
  ['14-clip-credits', '/settings/credits', (d) => d, async (p) => { await p.getByRole('button', { name: new RegExp(`^${en['about.clips']}`) }).click(); }],
  ['4b-yoga-list', '/follow?src=guided:yoga.1', (d) => d, null],
  ['5-plan-warmup', '/plan', ulppl, async (p) => { await p.locator('details.warm-more summary').first().click(); await p.waitForTimeout(400); await p.locator('details.warm-more').first().scrollIntoViewIfNeeded(); }],
  ['6-about-credit', '/settings/credits', (d) => d, async (p) => { await p.getByText(en['about.photos']).scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, 200)); }],
];

for (const width of [360, 412]) {
  for (const theme of ['dark', 'light']) {
    for (const [name, route, data, act] of SHOTS.filter(([n]) => !process.env.ONLY || process.env.ONLY.split(',').some((o) => n.startsWith(o)))) {
      const ctx = await browser.newContext({ viewport: { width, height: Number(process.env.HEIGHT || 800) }, deviceScaleFactor: 3, hasTouch: true, reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce', colorScheme: theme });
      await ctx.clock.setFixedTime(new Date('2026-11-02T07:00:00Z'));
      const d = data(harnessPerson());
      d.settings = { ...d.settings, theme };
      await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, ['fitness-os-data-v1', JSON.stringify(d)]);
      await ctx.addInitScript(() => {
        const put = () => { const s = document.createElement('style'); s.textContent = ':root{--sat:32px!important;--sab:48px!important}.fanfare,.popup-dim,.intro,.toast{display:none!important}'
          + 'html::before,html::after{content:"";position:fixed;left:0;right:0;z-index:2147483647;pointer-events:none;background:rgba(200,0,80,.45)}html::before{top:0;height:32px}html::after{bottom:0;height:48px}'; document.head.append(s); };
        if (document.head) put(); else document.addEventListener('DOMContentLoaded', put);
      });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.log('err', e.message));
      await page.goto(`http://localhost:${port}/#${route}`);
      await page.waitForTimeout(900);
      for (let i = 0; i < 3 && await page.getByRole('dialog').count(); i += 1) {
        const close = page.getByRole('dialog').getByRole('button', { name: /^(Done|Close|Got it|Later)$/ }).last();
        if (!(await close.count())) break;
        await close.click({ force: true });
        await page.waitForTimeout(500);
      }
      try {
        if (act) await act(page);
      } catch (e) {
        console.log(name, width, theme, 'act failed:', e.message.split('\n')[0]);
      }
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${out}/${name}-${width}-${theme}.png` });
      await ctx.close();
    }
  }
}
await browser.close();
