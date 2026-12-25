// Hold to commit (Arise Dec 2026, PR 3): the plan-ready screen's Start
// button is held for about 2 s while a ring fills, as a small promise to
// yourself. Pure parts here; components/HoldButton.jsx is the DOM side.
// A screen reader double-tap or the keyboard (a click with no pointer
// before it) commits at once, so nobody is locked out.

import { t } from './i18n.js';
import { shortWeekday } from './dates.js';

export const HOLD_COMMIT_MS = 1800;
/** With reduced motion the ring fills in this many steps, with no animation. */
export const HOLD_STEPS = 4;

/** How full the ring is, 0..1, `elapsed` ms into a hold. `steps` > 0 rounds
 * down to whole steps (reduced motion). */
export function holdProgress(elapsed, { ms = HOLD_COMMIT_MS, steps = 0 } = {}) {
  if (!(elapsed > 0) || !(ms > 0)) return 0;
  const f = Math.min(1, elapsed / ms);
  return steps > 0 ? Math.floor(f * steps) / steps : f;
}

/** What a hold ends in: 'commit' when held long enough, 'reset' when the
 * system took the pointer away (a scroll, a call), 'early' when let go too
 * soon (the screen then shows the quiet "keep holding" hint). */
export function holdOutcome({ elapsed, cancelled = false, ms = HOLD_COMMIT_MS }) {
  if (cancelled) return 'reset';
  return elapsed >= ms ? 'commit' : 'early';
}

/**
 * One hold button's state, with the clock and timers passed in so tests can
 * drive it. `onCommit` runs at most once per controller. Returns
 * { down(), up(), cancel(), click(fromPointer), stop(), get committed }.
 * `click(detail)`: a click with detail 0 (TalkBack, Enter, Space) or one with
 * no pointer press before it commits at once; the click after a pointer
 * press is ignored (the hold already decided).
 * @param {{ onCommit: () => void, onEarly?: () => void, onProgress?: (p: number) => void, ms?: number,
 *   now?: () => number, setTimer?: (fn: () => void, ms: number) => any, clearTimer?: (h: any) => void }} o
 */
export function holdController({ onCommit, onEarly = () => {}, onProgress = () => {}, ms = HOLD_COMMIT_MS, now = () => Date.now(), setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (h) => clearTimeout(h) }) {
  let startedAt = null;
  let timer = null;
  let committed = false;
  let pressed = false;
  const commit = () => {
    if (committed) return;
    committed = true;
    startedAt = null;
    if (timer) { clearTimer(timer); timer = null; }
    onProgress(1);
    onCommit();
  };
  const end = (cancelled) => {
    if (startedAt == null || committed) return;
    const elapsed = now() - startedAt;
    startedAt = null;
    if (timer) { clearTimer(timer); timer = null; }
    const out = holdOutcome({ elapsed, cancelled, ms });
    if (out === 'commit') { commit(); return; }
    onProgress(0);
    if (out === 'early') onEarly();
  };
  return {
    get committed() { return committed; },
    get holding() { return startedAt != null; },
    elapsed() { return startedAt == null ? 0 : now() - startedAt; },
    down() {
      if (committed) return;
      pressed = true;
      if (startedAt != null) return;
      startedAt = now();
      timer = setTimer(commit, ms);
    },
    up() { end(false); },
    cancel() { end(true); },
    click(detail) {
      const fromPointer = pressed && detail !== 0;
      pressed = false;
      if (!fromPointer) commit();
    },
    stop() {
      if (timer) { clearTimer(timer); timer = null; }
      startedAt = null;
    },
  };
}

/** '07:00' -> '7:00'. */
export function shortTime(hhmm) {
  return typeof hhmm === 'string' ? hhmm.replace(/^0(\d)/, '$1') : null;
}

/** The days of a schedule week (lib/schedule.js weekView, in week order)
 * that have a session: ['Sun', 'Tue', 'Thu']. */
export function sessionDays(week) {
  return (week || []).filter((d) => d && d.key && d.key !== 'rest').map((d) => d.short || shortWeekday(d.date));
}

/** The promise-to-self line above the button, from the real schedule and
 * time: { days: 'Sun, Tue, Thu', time: '7:00' | null }, or null with no
 * planned days. `varies`: no set time, so the line names days only.
 * `clock` writes the time the way the time field shows it (dates.js
 * clockTime: '7:00 AM' on a 12-hour phone). */
export function promiseParts(week, time, varies = false, clock = shortTime) {
  const days = sessionDays(week);
  if (!days.length) return null;
  return { days: days.join(t('list.sep')), time: varies ? null : clock(time) };
}
