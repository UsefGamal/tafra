// The screen flash when a rest ends (openGym gaps 7, Dec 2026). Off by
// default (settings.training.flash_rest). Never faster than 3 flashes a
// second (WCAG 2.3.1); with reduced motion it is one steady colour wash, no
// blinking. Pure helper, tested in restFlash.test.js.

export const FLASH_COUNT = 3;
export const FLASH_PERIOD_MS = 500; // one on + off cycle: 2 flashes a second
export const STEADY_MS = 1500;

/** How to flash: null (off), or { mode: 'blink' | 'steady', count, periodMs, totalMs }. */
export function flashPlan({ on, reducedMotion = false }) {
  if (!on) return null;
  if (reducedMotion) return { mode: 'steady', count: 1, periodMs: STEADY_MS, totalMs: STEADY_MS };
  return { mode: 'blink', count: FLASH_COUNT, periodMs: FLASH_PERIOD_MS, totalMs: FLASH_COUNT * FLASH_PERIOD_MS };
}

/** Flashes per second of a plan (0 for steady or off). */
export function flashesPerSecond(plan) {
  if (!plan || plan.mode !== 'blink') return 0;
  return 1000 / plan.periodMs;
}
