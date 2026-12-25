// The workout and the notification shade kept in step (30 Nov 2026 redesign,
// the 8/15 vs 5/15 report):
// - one pause: pausing the workout pauses its rest, and pausing the rest (in
//   the app's bar or in the shade) pauses the workout; resuming does both;
// - the workout card (lib/workoutCard.js) goes to the shade each time what it
//   says changes, and is removed when the workout is finished or discarded;
// - Pause or Resume tapped on the card reaches the workout, with the time it
//   was tapped, even when the app was closed then.
import { t } from '../lib/i18n.js';
import { sessionCardInput } from '../lib/liveSession.js';
import { cardAction, cardFor, pauseLink } from '../lib/workoutCard.js';
import { pauseWorkout, resumeWorkout, trainingSettings } from '../lib/training.js';
import { isNative, RestTimer } from './native.js';
import { useData } from './useData.js';
import { useLiveSession } from './liveSession.js';
import { restOwnsShade, shadeTexts, shownNames, shadeTurns, useTimer } from './useTimer.js';

let lastKey = null;

/** Send the workout card to the shade (a lib/workoutCard.js cardFor result), if it changed. */
export function sendCard(card) {
  if (!card) return;
  const { sig: said = card.key, ...rest } = card;
  const sig = `${shadeTurns()} ${said}`;
  if (sig === lastKey) return;
  lastKey = sig;
  if (!isNative()) return;
  RestTimer.card({ card: rest, texts: { ...shadeTexts(), ...shownNames(rest.exercise, rest.title, rest.after?.exercise) } }).catch(() => {});
}

/** No workout under way: the card goes. */
export function clearCard() {
  if (lastKey === '') return;
  lastKey = '';
  if (isNative()) RestTimer.card({ card: null }).catch(() => {});
}

function activeWorkout() {
  const { data, activeWorkoutId } = useData.getState();
  return (data?.workouts || []).find((w) => w.id === activeWorkoutId && !w.finished_at) || null;
}

const sessionWords = () => ({
  allDone: t('session.allDone'),
  steps: (done, of) => t('session.steps', { done, of }),
  planned: (n) => t('session.planned', { n }),
});

/** A home workout, recovery, cardio or padel session timed live, when no
 * gym workout is under way: the same card, with its steps as the bar. */
function sessionShade() {
  if (!useData.getState().ready || activeWorkout()) return;
  const s = useLiveSession.getState().session;
  if (s) sendCard(cardFor(sessionCardInput(s, sessionWords())));
  else clearCard();
}

function snapshot() {
  const { endsAt, pausedLeft } = useTimer.getState();
  const w = activeWorkout();
  // A rest that is over ("Rest done" still up) isn't on: pausing then must not restart it.
  const restOn = restOwnsShade() && (pausedLeft != null || (endsAt != null && endsAt > Date.now()));
  // No gym workout: a timed session (and its rest between exercises) shares the one pause.
  const live = w ? null : useLiveSession.getState().session;
  if (live) return { workoutPaused: Boolean(live.pausedAt), restPaused: pausedLeft != null, restOn, id: live.id, session: true };
  return { workoutPaused: Boolean(w?.paused_at), restPaused: pausedLeft != null, restOn, id: w?.id ?? null };
}

let prev = null;
/** After the workout or the rest changed: keep the one pause. */
function link() {
  const next = snapshot();
  const before = prev;
  prev = next;
  if (!before || before.id !== next.id || next.id == null) return;
  const act = pauseLink(before, next);
  if (next.session && (act === 'pauseWorkout' || act === 'resumeWorkout')) useLiveSession.getState().setPaused(act === 'pauseWorkout');
  else if (act === 'pauseWorkout') useData.getState().update((d) => pauseWorkout(d, next.id));
  else if (act === 'resumeWorkout') useData.getState().update((d) => resumeWorkout(d, next.id));
  else if (act === 'pauseRest') useTimer.getState().pause();
  else if (act === 'resumeRest') useTimer.getState().resume();
}

/** Pause or Resume tapped on the shade's card: apply it to the workout. */
export async function takeCardAction() {
  if (!isNative() || !useData.getState().ready) return;
  let got;
  try {
    got = await RestTimer.takeCardAction();
  } catch {
    return; // An older APK without the card.
  }
  // Every tap in order (Pause then Resume while the app was closed), each at its own time.
  const raw = Array.isArray(got?.actions) ? got.actions : [];
  // A tap on a timed session's card ({ w: its id }) pauses or resumes it.
  const session = useLiveSession.getState().session;
  if (session) {
    for (const a of raw.map((x) => cardAction(x, session.id)).filter(Boolean)) useLiveSession.getState().setPaused(a.paused, a.at);
  }
  const list = raw.map((x) => cardAction(x, useData.getState().activeWorkoutId)).filter(Boolean);
  if (!list.length) return;
  useData.getState().update((d) => list.reduce((acc, a) => (a.paused ? pauseWorkout(acc, a.workoutId, a.at) : resumeWorkout(acc, a.workoutId, a.at)), d));
}

let started = false;
/** Start keeping them in step (once, from App). */
export function startWorkoutShade() {
  if (started) return;
  started = true;
  prev = snapshot();
  // A cold start with no workout: an old card from before goes.
  if (useData.getState().ready && !activeWorkout()) sessionShade();
  useLiveSession.subscribe((s, p) => {
    if (s.session === p.session) return;
    link();
    sessionShade();
  });
  useTimer.subscribe((s, p) => {
    if (s.pausedLeft !== p.pausedLeft || s.endsAt !== p.endsAt) link();
  });
  useData.subscribe((s, p) => {
    if (s.data === p.data && s.activeWorkoutId === p.activeWorkoutId) return;
    link();
    // "Log sets from the lock screen" turned off: its buttons go now, not
    // when the workout screen is next open.
    if (isNative() && trainingSettings(p.data).lock_log && !trainingSettings(s.data).lock_log) {
      lastKey = null;
      RestTimer.lockLogOff().catch(() => {});
    }
    if (s.ready && !activeWorkout()) sessionShade();
  });
  if (isNative()) {
    RestTimer.addListener('card', () => { takeCardAction(); });
    takeCardAction();
  }
}
