// Screenshots of the 3D body on Stats > Muscles, and a check of turning,
// losing the graphics memory and opening it 20 times (not part of CI):
//   node e2e/shot-body-3d.mjs <out dir> [port]   (with vite preview running)
import { chromium } from 'playwright';
import { harnessPerson } from './harnessPerson.mjs';

const out = process.argv[2];
const port = process.argv[3] || '4179';
const HIDE = ':root{--sat:32px!important;--sab:48px!important}.fanfare,.intro,.toast,.tour,.popup-dim{display:none!important}';
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME || '/opt/pw-browsers/chromium' });
const shown = (p) => p.waitForFunction(() => document.querySelector('.body3d canvas') && !document.querySelector('.body3d-flat'));
const open = async (p) => { await p.locator('.btn-3d').click(); await shown(p); };
const drag = async (p, dx, dy = 0) => {
  const b = await p.locator('.body3d canvas').boundingBox();
  const [x, y] = [b.x + b.width / 2 - dx / 2, b.y + b.height / 2];
  await p.mouse.move(x, y);
  await p.mouse.down();
  for (let i = 1; i <= 6; i += 1) await p.mouse.move(x + (dx * i) / 6, y + (dy * i) / 6);
  await p.mouse.up();
};
await Promise.all([360, 412].flatMap((width) => ['dark', 'light'].map(async (theme) => {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2, reducedMotion: 'reduce', colorScheme: theme });
  await ctx.clock.setFixedTime(new Date('2026-11-06T09:30:00'));
  const d = harnessPerson();
  d.settings = { ...d.settings, theme, tour: { done_on: '2026-11-01' } };
  await ctx.addInitScript(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('whats_new_seen', '9.9.9'); }, ['fitness-os-data-v1', JSON.stringify(d)]);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('err', e.message));
  await p.goto(`http://localhost:${port}/#/stats?tab=muscles`);
  await p.addStyleTag({ content: HIDE });
  await p.locator('.btn-3d').waitFor();
  await p.waitForTimeout(300);
  const shot = (name) => p.screenshot({ path: `${out}/${name}-${width}-${theme}.png` });
  await shot('1-page');
  await open(p);
  await p.waitForTimeout(400);
  await shot('2-open');
  await p.locator('.sheet').getByRole('button', { name: 'Side', exact: true }).click();
  const b = await p.locator('.body3d canvas').boundingBox();
  await p.mouse.click(b.x + b.width / 2 - 8, b.y + b.height * 0.36);
  await p.waitForTimeout(100);
  await shot('3-side-picked');
  await p.locator('.sheet').getByRole('button', { name: 'Recovery' }).click();
  await p.locator('.sheet').getByRole('button', { name: 'Back', exact: true }).click();
  await p.waitForTimeout(100);
  await shot('4-back-recovery');
  if (width === 412 && theme === 'dark') {
    await p.evaluate(() => { document.documentElement.dir = 'rtl'; });
    await p.waitForTimeout(100);
    await shot('5-rtl');
  }
  if (width === 360 && theme === 'light') {
    // Auto theme turning dark with the sheet open repaints the body.
    await p.evaluate(() => { delete document.documentElement.dataset.theme; });
    await p.waitForTimeout(150);
    await shot('6-theme-changed');
    await p.locator('.sheet-x').click();
    await p.waitForTimeout(500);
    await open(p);
    await p.getByRole('button', { name: 'Open muscle list' }).click();
    await p.waitForTimeout(200);
    console.log('list: focus on', await p.evaluate(() => document.activeElement.dataset.group));
    await shot('7-list');
  }
  if (width === 360 && theme === 'dark') {
    const on = () => p.evaluate(() => document.querySelector('.sheet .seg:not(.muscle-mode) button.on')?.textContent || 'between');
    await drag(p, 90);
    console.log('after a drag:', await on());
    // The phone takes the graphics memory back, then gives it again.
    const lose = () => p.evaluate(() => { const x = document.querySelector('.body3d canvas').getContext('webgl2').getExtension('WEBGL_lose_context'); globalThis.lost3d = x; x.loseContext(); });
    await lose();
    await p.locator('.body3d-flat').waitFor();
    await p.evaluate(() => globalThis.lost3d.restoreContext());
    await shown(p);
    await lose();
    await p.locator('.body3d-off').waitFor();
    console.log('memory lost once: comes back; twice: flat map');
    await p.reload();
    await p.addStyleTag({ content: HIDE });
    if (await p.locator('.sheet').count()) await p.locator('.sheet-x').click();
    await p.waitForTimeout(500);
    for (let i = 0; i < 20; i += 1) { await open(p); await p.locator('.sheet-x').click(); await p.locator('.sheet').waitFor({ state: 'detached' }); }
    console.log('opened 20 times');
    await open(p);
    await p.locator('.sheet').getByRole('button', { name: 'Front', exact: true }).click();
    const c = await p.locator('.body3d canvas').boundingBox();
    await p.mouse.click(c.x + c.width / 2 + 14, c.y + c.height * 0.25);
    console.log('front tap:', await p.locator('.body3d-fact strong').textContent());
    await p.getByRole('button', { name: 'See exercises' }).click();
    await p.locator('.sheet .mvol-ex .list-row').first().waitFor();
    console.log('exercises sheet:', await p.locator('.sheet h2').textContent(), await p.locator('.sheet-wrap').count());
    await p.locator('.sheet-x').click();
    await p.locator('.sheet').waitFor({ state: 'detached' });
    console.log('focus back on', await p.evaluate(() => document.activeElement.className));
  }
  await ctx.close();
})));
await browser.close();
