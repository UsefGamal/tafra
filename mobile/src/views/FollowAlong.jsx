import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import ConfirmSheet from '../components/ConfirmSheet.jsx';
import Icon from '../components/Icon.jsx';
import InfoButton from '../components/InfoButton.jsx';
import { entryFor } from '../lib/catalogue.js';
import { pictureFor } from '../lib/movePicture.js';
import MovePicture from '../components/MovePicture.jsx';
import { mediaOf } from '../lib/exerciseMedia.js';
import { useMediaFiles } from '../store/exerciseMedia.js';
import { todayISO } from '../lib/dates.js';
import * as D from '../lib/data.js';
import { cooldownLines, workedMuscles } from '../lib/cooldown.js';
import { recoveryPlan, weekMuscles } from '../lib/recoverySession.js';
import { amountOf, followSteps, startOf } from '../lib/followAlong.js';
import { effectiveDay } from '../lib/planEdit.js';
import { targetFor } from '../lib/muscles.js';
import { safeSession } from '../lib/madeWorkout.js';
import { guidedLow, guidedPlan, isRest, parseGuided } from '../lib/guidedSessions.js';
import { applyTweaks } from '../lib/tweaks.js';
import { warmupFor } from '../lib/warmupDrills.js';
import { isRecoveryWeek, recoveryDay } from '../lib/recovery.js';
import { allowedFor, safetyRules } from '../lib/exerciseSafety.js';
import { activePlan } from '../lib/plan.js';
import { clock, COUNTDOWN_BEEPS, stepAt, totalSeconds, trainingSettings } from '../lib/training.js';
import { doneCue, followCue } from '../lib/cues.js';
import { speak, stopSpeaking } from '../store/speak.js';
import { useKeepAwake } from '../store/awake.js';
import { followShadeOff, followToShade, onFollowShade } from '../store/followShade.js';
import { useCatalogue } from '../store/catalogue.js';
import { feedback, unlockAudio } from '../store/feedback.js';
import { content, useData } from '../store/useData.js';
import { t, tc, tEn } from '../lib/i18n.js';

/** What to play for `src`: recovery | warmup:<day> | cooldown:<day> |
 * home-warmup:<i> | home-cooldown:<i> | stretch:<workout id> (STR-1) |
 * guided:<key>.<drill> (lib/guidedSessions.js). */
function source(src, data, catalogue, activeId) {
  const T = activePlan(data, content);
  const [kind, arg] = (src || 'recovery').split(':');
  if (kind === 'recovery') {
    // The same session the Recovery sheet showed, for the length picked there.
    const week = weekMuscles(data.workouts, data.exercises, content.training, todayISO());
    const lines = recoveryPlan(content.training.recovery, content.training.cooldown, week, Number(arg) || content.training.recovery.default).lines;
    return { title: 'Recovery', lines, log: 'recovery' };
  }
  if (kind === 'warmup' || kind === 'cooldown') {
    const base = effectiveDay(arg, T, data);
    if (!base) return null;
    // The warm-up follows the day the Start page shows (WUP-1): recovery
    // week, safety swaps, and today's own swaps once that session runs.
    const today = todayISO();
    const running = data.workouts.find((w) => w.id === activeId && !w.finished_at && w.session_key === arg) || null;
    const recovery = running ? Boolean(running.is_deload) : isRecoveryWeek(data, today);
    const safe = safeSession(data, recovery ? recoveryDay(base) : base, today, content.training) || base;
    const day = running ? applyTweaks(safe, running.tweaks) : safe;
    const rules = safetyRules(data, today, content.training.safety_swaps, trainingSettings(data).level);
    const targetOf = (name) => targetFor(name, T, catalogue ? entryFor(name, T, catalogue.byId) : null);
    const lines = kind === 'warmup' ? warmupFor(day, T, { targetOf, allow: (n) => allowedFor(rules, n, catalogue ? entryFor(n, T, catalogue.byId) : null) }).lines : day.cooldown || [];
    // A cool-down saves as a stretch session, so it counts for Mobility.
    return { title: `${day.label} ${kind === 'warmup' ? 'warm-up' : 'cool-down'}`, lines, ...(kind === 'cooldown' ? { log: 'recovery' } : {}) };
  }
  if (kind === 'stretch') {
    const w = data.workouts.find((x) => x.id === Number(arg));
    const lines = w ? cooldownLines(workedMuscles(w, data.exercises, content.training), content.training.cooldown) : [];
    return lines.length ? { title: tEn('cooldown.title'), lines, log: 'recovery' } : null;
  }
  if (kind === 'guided') {
    const at = parseGuided(arg);
    const plan = at ? guidedPlan(content.training.guided, at[0], at[1], { low: guidedLow(data, todayISO()) }) : null;
    return plan ? { title: plan.label, lines: plan.lines, log: at[0] } : null;
  }
  if (kind === 'home-warmup' || kind === 'home-cooldown') {
    const day = T.home_program[Number(arg)];
    if (!day) return null;
    return { title: `${day.label} ${kind === 'home-warmup' ? 'warm-up' : 'cool-down'}`, lines: kind === 'home-warmup' ? day.warmup : day.cooldown, ...(kind === 'home-cooldown' ? { log: 'recovery' } : {}) };
  }
  return null;
}

/** Stretch and mobility follow-along: each line plays as a timed hold with
 * the interval sounds and moves on by itself. */
export default function FollowAlong() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const { catalogue } = useCatalogue();
  const files = useMediaFiles((s) => s.files);
  const activeWorkoutId = useData((s) => s.activeWorkoutId);
  // Worked out once per source, so what plays is what is saved, even across
  // midnight or a data change, and not again on every timer tick.
  const srcKey = params.get('src');
  // The catalogue can arrive a moment later (own exercises' muscles); once
  // the timer runs, what plays stays put.
  const [frozen, setFrozen] = useState(null);
  const fresh = useMemo(() => source(srcKey, data, catalogue, activeWorkoutId), [srcKey, catalogue]); // eslint-disable-line react-hooks/exhaustive-deps
  const src = frozen?.key === srcKey ? frozen.src : fresh;
  const steps = useMemo(() => (src ? followSteps(src.lines) : []), [src]);
  const [run, setRun] = useState(null); // { startedAt, pausedAt, pausedMs }
  const [now, setNow] = useState(Date.now());
  const [saved, setSaved] = useState(false);
  const [stopping, setStopping] = useState(false);
  const last = useRef(null);
  useKeepAwake(Boolean(run));
  // Pause or leaving the screen cuts a cue short.
  useEffect(() => { if (run?.pausedAt) stopSpeaking(); }, [run?.pausedAt]);
  useEffect(() => () => stopSpeaking(), []);

  const moves = src ? src.lines.filter((l) => !isRest(l)).length : 0;
  const total = totalSeconds(steps);
  const elapsedMs = run ? (run.pausedAt || now) - run.startedAt - run.pausedMs : 0;
  const at = run ? stepAt(steps, Math.floor(elapsedMs / 1000)) : null;

  useEffect(() => {
    if (!run || run.pausedAt || at?.done) return undefined;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [run, at?.done]);

  useEffect(() => {
    if (!run || run.pausedAt) return;
    if (at.done) {
      if (last.current !== 'done') { last.current = 'done'; feedback('workoutSaved'); speak(doneCue()); }
      return;
    }
    const key = `${at.index}:${at.left}`;
    if (last.current === key) return;
    const first = last.current === null || !last.current.startsWith(`${at.index}:`);
    last.current = key;
    if (first) {
      feedback('work');
      if (at.left >= steps[at.index].seconds - 2) speak(followCue(steps, at.index));
    }
    else if (COUNTDOWN_BEEPS.includes(at.left)) feedback('countdown');
  });

  // The move now and its countdown in the notification shade, sent again
  // whenever the move changes, pauses, resumes or jumps.
  const shadeKey = run && !at?.done ? `${at.index}:${run.pausedAt ? 'p' : 'r'}:${run.startedAt}:${run.pausedMs}` : null;
  useEffect(() => {
    if (!shadeKey) {
      followShadeOff();
      return;
    }
    const doneMs = (run.pausedAt || Date.now()) - run.startedAt - run.pausedMs;
    const leftMs = startOf(steps, at.index + 1) * 1000 - doneMs;
    followToShade({ steps, index: at.index, title: src.title, leftMs, totalS: steps[at.index].seconds, paused: Boolean(run.pausedAt) });
  }, [shadeKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => followShadeOff(), []);

  // Pause, Resume, ±15 s and Next pressed in the shade.
  const running = Boolean(run) && !at?.done;
  useEffect(() => {
    if (!running) return undefined;
    return onFollowShade((e) => {
      const t = Date.now();
      setRun((r) => {
        if (!r) return r;
        const elapsed = (r.pausedAt || t) - r.startedAt - r.pausedMs;
        const here = stepAt(steps, Math.floor(elapsed / 1000));
        if (here.done) return r;
        // Next: start the next move now. Otherwise put the clock where the
        // shade says this move has `leftMs` to go.
        const end = startOf(steps, here.index + 1) * 1000;
        const want = e.skipped ? end : end - Math.max(0, e.leftMs);
        const at2 = e.paused ? (r.pausedAt || t) : t;
        return { startedAt: at2 - r.pausedMs - want, pausedMs: r.pausedMs, pausedAt: e.paused ? at2 : null };
      });
      last.current = null;
      setNow(t);
    });
  }, [running]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!src) return <div className="page"><div className="card empty">{t('followAlong.nothingToFollowHere')}</div></div>;

  const start = () => {
    unlockAudio();
    last.current = null;
    setSaved(false);
    setFrozen({ key: srcKey, src });
    setRun({ startedAt: Date.now(), pausedAt: null, pausedMs: 0 });
  };
  const togglePause = () => setRun((r) => (r.pausedAt ? { ...r, pausedAt: null, pausedMs: r.pausedMs + (Date.now() - r.pausedAt) } : { ...r, pausedAt: Date.now() }));
  // Jump to the start of step i: move startedAt so elapsed time lands there.
  const jump = (i) => {
    const t = Date.now();
    setRun((r) => ({ ...r, startedAt: (r.pausedAt || t) - r.pausedMs - startOf(steps, i) * 1000 }));
    last.current = null;
    setNow(t);
  };
  const save = () => {
    const mins = Math.max(1, Math.round(elapsedMs / 60000));
    update((d) => D.logSession(d, { date: todayISO(), type: src.log, label: src.title, durationMin: mins, checklist: src.lines.filter((l) => !isRest(l)).map((l) => ({ item_name: l, completed: true })) }));
    setSaved(true);
  };
  // Every move has a real photo (content/move_photos.py, lib/movePicture.js).
  const picture = (name) => pictureFor(name, content.training, catalogue?.byId);
  if (run) {
    if (at.done) {
      return (
        <div className="timer-full" role="timer" aria-live="polite">
          <div className="muted">{tc(src.title)}</div>
          <div className="interval-phase work">{t('followAlong.done')}</div>
          <div className="big-next">{clock(total)} · {t(moves === 1 ? 'follow.moveOne' : 'follow.moves', { n: moves })}</div>
          {src.log ? (saved ? <div className="muted">{t('followAlong.savedToHistory')}</div> : <button type="button" className="btn" style={{ width: 240 }} onClick={save}><Icon name="check" /> {t('followAlong.saveToHistory')}</button>) : null}
          <button type="button" className="btn ghost" style={{ width: 240 }} onClick={() => navigate(-1)}>{t('followAlong.close')}</button>
        </div>
      );
    }
    const step = steps[at.index];
    const next = steps[at.index + 1];
    const media = mediaOf(data, step.name, files);
    const stock = picture(step.name);
    const pic = media ? { kind: 'own', media, next: stock } : stock;
    return (
      <div className="timer-full follow" role="timer" aria-live="polite">
        <div className="muted small">{t('followAlong.of', { title: tc(src.title), x: at.index + 1, length: steps.length })}</div>
        {pic ? <MovePicture key={step.name} picture={pic} name={step.name} /> : null}
        <div className="follow-name">{tc(step.name)}</div>
        {step.side ? <div className="interval-phase rest">{step.side}</div> : null}
        {amountOf(step) ? <div className="muted small follow-line">{amountOf(step)}</div> : null}
        <div style={{ fontSize: 80, fontWeight: 800, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{clock(at.left)}</div>
        <div className="muted">{next ? t('followAlong.next', { name: tc(next.name), more: next.side ? ` (${next.side.toLowerCase()})` : '' }) : t('followAlong.lastOne')}</div>
        <div className="row" style={{ gap: 12 }}>
          <button type="button" className="icon-btn" aria-label={t('aria.backOne')} disabled={at.index === 0} onClick={() => jump(at.index - 1)}><Icon name="back" /></button>
          <button type="button" className="btn secondary" style={{ width: 140 }} onClick={togglePause}><Icon name={run.pausedAt ? 'play' : 'pause'} /> {run.pausedAt ? t('followAlong.resume') : t('followAlong.pause')}</button>
          <button type="button" className="icon-btn" aria-label={t('aria.next')} onClick={() => jump(at.index + 1)}><Icon name="skip" /></button>
        </div>
        <button type="button" className="btn ghost" style={{ width: 200 }} onClick={() => setStopping(true)}><Icon name="x" /> {t('followAlong.stop')}</button>
        {stopping ? <ConfirmSheet title={t('follow.stopTitle')} body={t('follow.stopBody')} action={t('follow.stop')} onConfirm={() => setRun(null)} onClose={() => setStopping(false)} /> : null}
      </div>
    );
  }

  return (
    <div className="page">
      <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> {t('nav.back')}</button>
      <div className="row info-head"><h1 className="page-title">{tc(src.title)}</h1><InfoButton title={tc(src.title)}><p>{t('follow.note')}</p></InfoButton></div>
      <p className="page-sub">{t(moves === 1 ? 'follow.moveOne' : 'follow.moves', { n: moves })} · {clock(total)}</p>
      <div className="list">
        {steps.map((s, i) => (
          <div key={`${s.label}-${i}`} className="list-row">
            {s.side !== 'Right side' ? <MovePicture picture={picture(s.name)} size="thumb" /> : <span className="move-pic thumb" style={{ background: 'none' }} aria-hidden="true" />}
            <div className="grow"><div>{tc(s.name)}{s.side ? <span className="meta"> · {s.side.toLowerCase()}</span> : null}</div>{s.side !== 'Right side' && amountOf(s) ? <div className="meta">{amountOf(s)}</div> : null}</div>
            <span className="meta">{clock(s.seconds)}</span>
          </div>
        ))}
      </div>
      <button type="button" className="btn" onClick={start}><Icon name="play" /> {t('followAlong.start', { clock: clock(total) })}</button>
    </div>
  );
}
