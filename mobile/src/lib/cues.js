// Spoken cues (UX-16): a short line said aloud as each interval step or
// follow-along move starts, like Seconds or Down Dog, so the phone can stay
// on the floor. Settings > Training > Sounds > Spoken cues (on unless
// switched off: settings.training.voice !== false). The words come from
// here; store/speak.js says them with the phone's own offline voice.
// Pure; cues.test.js.
import { t, tc } from './i18n.js';
import { sideText } from './followAlong.js';
import { moveAt, nextMove, PHASE_LABEL } from './intervals.js';

/** Spoken cues are on unless switched off, and only with Sounds on. */
export function voiceOn(training) {
  return training?.sounds !== false && training?.voice !== false;
}

/** "30 seconds", "1 minute 30", "2 minutes". */
export function sayTime(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const said = (key, n) => t(n === 1 ? `cue.${key}One` : `cue.${key}`, { n });
  if (s < 60) return said('sec', s);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? t('cue.minSec', { min: said('min', m), n: r }) : said('min', m);
}

/** What is said as interval step `index` starts. */
export function intervalCue(steps, index, moves) {
  const step = steps[index];
  if (!step) return '';
  if (step.kind === 'work') return t('cue.step', { what: moveAt(steps, index, moves) || PHASE_LABEL.work, time: sayTime(step.seconds) });
  const coming = nextMove(steps, index, moves);
  if (step.kind === 'cooldown') return t('cue.step', { what: PHASE_LABEL.cooldown, time: sayTime(step.seconds) });
  const said = t('cue.step', { what: PHASE_LABEL[step.kind] || 'Rest', time: sayTime(step.seconds) });
  return coming ? t('cue.next', { said, next: coming }) : said;
}

/** What is said as follow-along move `index` starts: name, side, time, and the next move. */
export function followCue(steps, index) {
  const step = steps[index];
  if (!step) return '';
  const named = (s) => (s.side ? t('cue.step', { what: s.name, time: sideText(s.side) }) : tc(s.name));
  const next = steps[index + 1];
  const said = t('cue.step', { what: named(step), time: sayTime(step.seconds) });
  return next ? t('cue.next', { said, next: named(next) }) : t('cue.last', { said });
}

export const doneCue = () => t('cue.done');
