// Screenshots for your own photo or video on an exercise (not part of CI).
// With `vite preview` on 4173: node e2e/shot-own-media.mjs <outdir> <photo.jpg> <video.webm>
import { chromium } from 'playwright';

import { SCREENED } from './bigFixture.mjs';
import { addOwn, ownMove, ownToday, SQUAT, startSession } from './harness.mjs';
import { harnessPerson } from './harnessPerson.mjs';
import en from '../src/i18n/en.js';

const [out, photo, video] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const CSS = '.fanfare,.intro,.toast,.tour,.popup-dim{display:none!important} body::before{height:32px!important} :root{--sat:32px;--sab:48px}';
const at = 'http://localhost:4173/#';
await Promise.all([['dark', 360], ['light', 360], ['dark', 412], ['light', 412]].map(async ([theme, width]) => {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2, hasTouch: true, colorScheme: theme });
  const d = ownToday(ownMove(harnessPerson()));
  d.safety = SCREENED;
  d.settings = { ...d.settings, theme, tour: { done_on: '2026-11-01' } };
  await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); localStorage.setItem('whats_new_seen', '9.9.9'); }, ['fitness-os-data-v1', JSON.stringify(d)]);
  await ctx.clock.setFixedTime(new Date('2026-11-06T09:30:00'));
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => console.log('page error', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log(theme, width, m.text().slice(0, 200)); });
  const shot = async (name) => { await page.addStyleTag({ content: CSS }); await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${name}-${width}-${theme}.png` }); };
  const go = async (to) => { await page.goto(at + to); await page.addStyleTag({ content: CSS }); await page.waitForTimeout(900); };
  await go('/library/9401');
  await shot('1-add');
  await page.getByRole('button', { name: en['own.add'] }).click();
  await shot('2-sheet');
  await page.getByRole('dialog').getByRole('button', { name: en['common.close'] || 'Close' }).first().click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await addOwn(page, photo);
  await shot('3-photo');
  await go(`/library/${SQUAT}`);
  await addOwn(page, video);
  await page.waitForTimeout(1200);
  const v = await page.evaluate(() => { const x = document.querySelector('.own-media video'); return { paused: x.paused, t: x.currentTime, muted: x.muted }; });
  console.log(theme, width, 'video', JSON.stringify(v));
  await shot('4-video');
  await go('/library');
  await page.getByRole('textbox', { name: 'Search exercises' }).fill('cable');
  await shot('5-library');
  await go('/workout');
  await startSession(page);
  await page.getByRole('button', { name: en['workout.showPhoto'] }).first().click();
  await shot('6-workout');
  await ctx.close();
}));
await browser.close();
