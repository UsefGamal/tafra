import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import { clock, COUNTDOWN_BEEPS } from '../lib/training.js';
import { restEnding } from '../lib/motion.js';
import { restTip } from '../lib/restTips.js';
import { feedback } from '../store/feedback.js';
import { useTimer } from '../store/useTimer.js';
import Icon from './Icon.jsx';
import StarDust from './StarDust.jsx';
import { t, tc } from '../lib/i18n.js';
import { announce } from '../lib/announce.js';
import { flashPlan } from '../lib/restFlash.js';
import { trainingSettings } from '../lib/training.js';
import { useData } from '../store/useData.js';

/** Reduce motion, from the phone or from Settings. */
function motionReduced() {
  return document.documentElement.dataset.motion === 'reduce'
    || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

// Quick lengths on the full screen timer.
const PRESETS = [45, 60, 90, 120, 180];
const RING_R = 120;
const RING_C = 2 * Math.PI * RING_R;

/** The rest timer: a floating panel above the tab bar with big digits,
 * Resting (or Paused) and the next set, a progress bar and four controls
 * (-15 sec, +15 sec, Pause/Resume, Skip rest; 30 Nov redesign, -15 Dec 2026), and a
 * full screen view (tap the time) with a ring and quick lengths. When the rest
 * is over it stays up with Restart and Close. Away from the workout
 * (`compact`) it is a small solid pill with the time and Skip (P14-16). */
export default function RestTimer({ compact = false }) {
  const navigate = useNavigate();
  const { endsAt, total, label, lines, pausedLeft, shadeBlocked, allowShade, add, pause, resume, skip, stop, start } = useTimer();
  const [now, setNow] = useState(Date.now());
  const [full, setFull] = useState(false);
  const flashOn = useData((s) => trainingSettings(s.data).flash_rest === true);
  const [flash, setFlash] = useState(null); // { key, plan } while the screen flashes
  // One tip per rest; a new rest (or a new length) moves on (BeFit item 4).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tip = useMemo(() => restTip(Math.floor(Date.now() / 1000)), [label, total]);
  const beeped = useRef(null);
  const ringRef = useRef(null);
  const barRef = useRef(null);
  const paused = pausedLeft != null;

  // The ring and the bar move every frame, so they glide instead of jumping
  // in 200 ms steps. They're set on the elements directly: no React render
  // per frame, only the digits re-render (5 times a second, above).
  useEffect(() => {
    if (!endsAt || paused) return undefined;
    let raf = 0;
    const frame = () => {
      const f = total ? Math.min(1, Math.max(0, endsAt - Date.now()) / (total * 1000)) : 0;
      if (ringRef.current) ringRef.current.style.strokeDashoffset = String(RING_C * (1 - f));
      if (barRef.current) barRef.current.style.transform = `scaleX(${f})`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [endsAt, paused, total]);

  useEffect(() => {
    if (!endsAt || paused) return undefined;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [endsAt, paused]);

  const leftMs = paused ? pausedLeft : endsAt ? Math.max(0, endsAt - now) : 0;
  const left = Math.ceil(leftMs / 1000);

  // 3-2-1 beeps, then the done sound once.
  useEffect(() => {
    if (!endsAt || paused) return;
    const key = `${endsAt}:${left}`;
    if (beeped.current === key) return;
    if (COUNTDOWN_BEEPS.includes(left)) {
      beeped.current = key;
      feedback('countdown');
    } else if (left === 0) {
      beeped.current = key;
      feedback('restDone', { inShade: useTimer.getState().inShade });
      announce(t('timer.over', { label }));
      const plan = flashPlan({ on: flashOn && document.visibilityState !== 'hidden', reducedMotion: motionReduced() });
      if (plan) setFlash({ key: endsAt, plan });
    }
  }, [endsAt, left, paused, label, flashOn]);

  // The flash takes itself away when its blinks are over.
  useEffect(() => {
    if (!flash) return undefined;
    const id = setTimeout(() => setFlash(null), flash.plan.totalMs + 50);
    return () => clearTimeout(id);
  }, [flash]);
  const flashEl = flash ? (
    <div key={flash.key} className={`rest-flash ${flash.plan.mode}`} aria-hidden="true"
      style={{ '--flash-ms': `${flash.plan.periodMs}ms`, '--flash-n': flash.plan.count }} />
  ) : null;

  if (!endsAt) return null;
  const done = left === 0 && !paused;
  const fraction = total ? Math.min(1, leftMs / (total * 1000)) : 0;
  const restart = (sec = total) => start(sec, label);
  // Notifications are off, so the countdown can't show in the shade or buzz
  // with the screen off: say so, with the way to turn them on.
  const shadeHint = shadeBlocked && !done ? (
    <div className="timer-hint" role="note">
      <span className="small">{t('timer.noShade')}</span>
      <button type="button" className="pill-btn" onClick={allowShade}>{t('timer.allowShade')}</button>
    </div>
  ) : null;

  const controls = done ? (
    <div className="timer-ctl">
      <button type="button" className="tbtn" onClick={() => restart()}><Icon name="timer" /><span>{t('restTimer.restart', { clock: clock(total) })}</span></button>
      <button type="button" className="tbtn go" onClick={stop}><Icon name="check" /><span>{t('followAlong.done')}</span></button>
    </div>
  ) : (
    <div className="timer-ctl four">
      <button type="button" className="tbtn" onClick={() => add(-15)}><b>{t('timer.minus15n')}</b><span>{t('timer.sec')}</span></button>
      <button type="button" className="tbtn" onClick={() => add(15)}><b>{t('timer.plus15n')}</b><span>{t('timer.sec')}</span></button>
      {/* One pause: the workout pauses with its rest (store/workoutShade.js). */}
      <button type="button" className={`tbtn${paused ? ' go' : ''}`} onClick={paused ? resume : pause} aria-label={t(paused ? 'timer.resumeAria' : 'timer.pauseAria')}>
        <Icon name={paused ? 'play' : 'pause'} /><span>{t(paused ? 'timer.resume' : 'timer.pause')}</span>
      </button>
      <button type="button" className="tbtn" onClick={skip}><Icon name="skip" /><span>{t('timer.skipRest')}</span></button>
    </div>
  );

  if (compact && !full) {
    return (
      <>{flashEl}<div className={`timer-pill${done ? ' done' : ''}${restEnding(left, !paused && !done) ? ' ending' : ''}`} role="timer" aria-live="off">
        <button type="button" className="pill-open" onClick={() => navigate('/workout')} aria-label={t('pill.open')}>
          <Icon name="timer" />
          <span className="t">{done ? t('pill.go') : clock(left)}</span>
          <span className="pill-what">{done ? t('pill.done') : paused ? t('pill.paused') : t('pill.rest')}</span>
        </button>
        {done
          ? <button type="button" className="pill-btn" onClick={stop}>{t('pill.close')}</button>
          : <button type="button" className="pill-btn" onClick={skip}>{t('pill.skip')}</button>}
      </div></>
    );
  }

  if (full) {
    return (
      <>{flashEl}<div className="timer-full" role="timer" aria-live="off">
        <StarDust />
        <button type="button" className="icon-btn timer-close" aria-label={t('aria.backToWorkout')} onClick={() => setFull(false)}><Icon name="chev" /></button>
        <div className="muted">{done ? t('restTimer.restDone') : paused ? t('restTimer.paused') : t('intervals.rest')}</div>
        <svg viewBox="0 0 280 280" className={`ring${done ? ' done' : restEnding(left, !paused) ? ' ending' : ''}`} aria-hidden="true">
          <circle cx="140" cy="140" r={RING_R} fill="none" stroke="var(--surface2)" strokeWidth="14" />
          <circle ref={ringRef} className="ring-fill" cx="140" cy="140" r={RING_R} fill="none" stroke="var(--accent-stroke)" strokeWidth="14" strokeLinecap="round"
            strokeDasharray={RING_C} style={{ strokeDashoffset: RING_C * (1 - fraction) }} transform="rotate(-90 140 140)" />
          <text x="140" y="160" textAnchor="middle" className="ring-t">{done ? t('restTimer.go') : clock(left)}</text>
        </svg>
        <div className="big-next">{t('restTimer.next', { label: tc(label) })}</div>
        {done ? null : <p className="timer-tip"><Icon name="bulb" /><span>{t(tip)}</span></p>}
        {controls}
        {shadeHint}
        <div className="timer-presets" role="group" aria-label={t('aria.newRest')}>
          {PRESETS.map((sec) => (
            <button key={sec} type="button" className={`tpre${sec === total ? ' on' : ''}`} onClick={() => restart(sec)}>{clock(sec)}</button>
          ))}
        </div>
      </div></>
    );
  }

  return (
    <>{flashEl}<div className={`timer${done ? ' done' : paused ? ' paused' : ' resting'}`} role="timer" aria-live="off">
      <button type="button" className="timer-open" onClick={() => setFull(true)}>
        <div className="t">{done ? t('restTimer.go') : clock(left)}</div>
        <div className="grow">
          <div className={`timer-what${done ? '' : paused ? ' paused' : ' resting'}`}>{done ? t('restTimer.restDone') : t(paused ? 'timer.paused' : 'timer.resting')}</div>
          <div className="muted small timer-next">{t('timer.next', { label })}</div>
          {!done && lines?.detail ? <div className="muted small timer-next">{tc(lines.detail)}</div> : null}
        </div>
        <Icon name="chev" className="icon timer-expand" />
      </button>
      <div className={`timer-bar${done || paused ? ' still' : ''}`} aria-hidden="true"><i ref={barRef} style={{ transform: `scaleX(${fraction})` }} /></div>
      {controls}
      {shadeHint}
    </div></>
  );
}
