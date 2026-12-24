// Screenshots of the body map on every screen that shows it (not part of CI):
//   node e2e/shot-body-map.mjs <out dir> [port]   (with vite preview running)
import { chromium } from 'playwright';
import { harnessPerson } from './harnessPerson.mjs';

const out = process.argv[2];
const port = process.argv[3] || '4179';
const HIDE = ':root{--sat:32px!important;--sab:48px!important}.fanfare,.intro,.toast,.tour,.popup-dim{display:none!important}';
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME || '/opt/pw-browsers/chromium' });
const finished = harnessPerson().workouts.filter((w) => w.finished_at && w.workout_type === 'gym').at(-1).id;
// [file, route, scroll to]
const shots = [
  ['1-muscles', '/stats?tab=muscles'],
  ['2-exercise', '/library/1', 'svg[role="img"]'],
  ['3-library', '/library'],
  ['4-plan', '/plan'],
  ['5-workout-done', `/history/${finished}`, 'svg[role="img"]'],
  ['6-my-routine', '/plan/mine'],
];
await Promise.all([360, 412].flatMap((width) => ['dark', 'light'].map(async (theme) => {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2, hasTouch: true, reducedMotion: 'reduce', colorScheme: theme });
  await ctx.clock.setFixedTime(new Date('2026-11-06T09:30:00'));
  const d = harnessPerson();
  d.settings = { ...d.settings, theme, tour: { done_on: '2026-11-01' } };
  await ctx.addInitScript(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('whats_new_seen', '9.9.9'); }, ['fitness-os-data-v1', JSON.stringify(d)]);
  for (const [name, route, to] of shots) {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('err', name, e.message));
    await page.goto(`http://localhost:${port}/#${route}`);
    await page.addStyleTag({ content: HIDE });
    await page.waitForTimeout(900);
    if (to) await page.locator(to).first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/${name}-${width}-${theme}.png` });
    await page.close();
  }
  await ctx.close();
})));
await browser.close();
