// Screenshots for pyramid sets, reps each side and cardio by speed
// (openGym gaps 3, 5, 9): node e2e/shot-og-sets.mjs <out dir>, with vite preview on 4173.
import { chromium } from 'playwright';
import { harnessPerson } from './harnessPerson.mjs';
import { STATES } from './harness.mjs';
const out = process.argv[2];
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const pick = [
  ['1-plan-pyramid', 'plan: pyramid sets and each side', '.pyramid-steps'],
  ['2-workout-pyramid', 'workout: pyramid set, each side', '.ex-card.current'],
  ['3-cardio-log', 'session: cardio speed and distance', 'input[inputmode="decimal"]'],
  ['4-history-cardio', 'history: cardio with speed and distance', null],
];
for (const [file, name, focus] of pick.filter(([f]) => !process.env.ONLY || f.startsWith(process.env.ONLY))) {
  const st = STATES.find((x) => x.name === name);
  for (const w of [360, 412]) {
    for (const theme of ['dark', 'light']) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, hasTouch: true, reducedMotion: 'reduce', colorScheme: theme });
      await ctx.clock.setFixedTime(new Date('2026-11-06T07:30:00Z'));
      const raw = harnessPerson();
      const d = st.data ? st.data(raw) : raw;
      d.settings = { ...d.settings, theme };
      await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, ['fitness-os-data-v1', JSON.stringify(d)]);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.log('err', e.message));
      await page.goto(`http://localhost:${process.env.PORT || 4173}/#${st.route}`);
      await page.waitForTimeout(900);
      await page.addStyleTag({ content: ':root{--sat:32px!important;--sab:48px!important} .fanfare,.popup-dim,.toast,.intro{display:none!important}' });
      page.setDefaultTimeout(8000);
      if (st.act) await st.act(page);
      if (st.check) await st.check(page);
      if (focus) await page.locator(focus).first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${out}/${file}-${w}-${theme}.png` });
      await ctx.close();
    }
  }
}
await browser.close();
