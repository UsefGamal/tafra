// Screenshots of Import from another app, not part of CI: light and dark, LTR and RTL.
//   npx vite preview --port 4313 &   node e2e/shot-import.mjs <out dir> 4313
import { chromium } from 'playwright';

import en from '../src/i18n/en.js';
import { harnessPerson } from './harnessPerson.mjs';

const [out, port] = process.argv.slice(2);
const CSV = ['Date,Workout Name,Exercise Name,Set Order,Weight,Reps', '2024-03-05 07:10:00,Push,Bench Press (Barbell),1,135,8', '2025-06-07 07:10:00,Legs,Single Leg Romanian Deadlift with a long name (Dumbbell),1,60,10'].join('\n');
const FITNOTES = ['Date,Exercise,Category,Weight (kgs),Reps,Distance,Distance Unit,Time', '2024-03-05,Flat Barbell Bench Press,Chest,60,8,,,', '2024-03-05,Barbell Squat,Legs,100,5,,,', '2024-03-05,Incline Hammer Strength Chest Press Machine,Chest,40,10,,,', '2025-03-05,Treadmill,Cardio,,,3.2,km,0:20:00'].join('\n');
const browser = await chromium.launch();
for (const [theme, dir] of [['light', 'ltr'], ['light', 'rtl'], ['dark', 'rtl']]) {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  const data = harnessPerson();
  data.settings = { ...data.settings, theme };
  await page.addInitScript((d) => localStorage.setItem('fitness-os-data-v1', d), JSON.stringify(data));
  await page.goto(`http://localhost:${port}/#/settings/data`);
  await page.addStyleTag({ content: ':root{--sat:32px!important;--sab:48px!important}.fanfare,.popup-dim,.tour{display:none!important}' });
  await page.evaluate((x) => { document.documentElement.dir = x; }, dir);
  await page.getByRole('button', { name: new RegExp(`^${en['import.title']}`) }).click();
  await page.locator('input[data-import]').setInputFiles({ name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await page.getByRole('button', { name: 'lb', exact: true }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/import-${theme}-${dir}.png` });
  // FitNotes: the preview, the names to check, and picking one.
  await page.locator('input[data-import]').setInputFiles({ name: 'b.csv', mimeType: 'text/csv', buffer: Buffer.from(FITNOTES) });
  const check = page.getByRole('button', { name: /^Check \d+ exercise names$/ });
  for (const [step, button] of [['fitnotes', check], ['names', page.getByRole('button', { name: /^Barbell Squat/ })], ['pick', null]]) {
    if (button) await button.waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/import-${step}-${theme}-${dir}.png` });
    if (button) await button.click();
  }
  await page.close();
}
await browser.close();
