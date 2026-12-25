import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';

import ConfirmSheet from '../components/ConfirmSheet.jsx';
import PainLimitSheet from '../components/PainLimitSheet.jsx';
import { painBefore, painTwice } from '../lib/painNote.js';
import HoloCard from '../components/HoloCard.jsx';
import Icon from '../components/Icon.jsx';
import LeapMark from '../components/LeapMark.jsx';
import MoreMenu from '../components/MoreMenu.jsx';
import Stepper from '../components/Stepper.jsx';
import { formatDate, dateLocale, todayISO } from '../lib/dates.js';
import * as D from '../lib/data.js';
import { setLabel } from '../lib/sets.js';
import { t, tc } from '../lib/i18n.js';
import { starterJustDone, starterProgress, STARTER_SESSIONS } from '../lib/starter.js';
import { workoutSummary } from '../lib/summary.js';
import { keptWeekBy } from '../lib/weekStats.js';
import { useFinishBadges } from '../store/finishBadges.js';
import { finishChips } from '../lib/finishChips.js';
import { scoreRises } from '../lib/scoreMoments.js';
import { compareToLast } from '../lib/lastTime.js';
import BodyMap from '../components/BodyMap.jsx';
import { cooldownLines, cooldownMinutes, workedMuscles } from '../lib/cooldown.js';
import { MUSCLE } from '../lib/muscles.js';
import { activePlan } from '../lib/plan.js';
import { againPath } from '../lib/doAgain.js';
import { nextSessionAfter } from '../lib/schedule.js';
import { restoreSet } from '../lib/training.js';
import { offerUndo } from '../store/undo.js';
import { questsOn } from '../lib/quests.js';
import { content, useData } from '../store/useData.js';
import { cardioText, setSides } from '../lib/setPlan.js';

/** A set or workout with heart rate read from Health Connect. */
const hasHr = (x) => Number.isFinite(x?.hr_avg) && Number.isFinite(x?.hr_max);

function SetEditor({ set, onSave, onCancel, onDelete }) {
  const [w, setW] = useState(set.weight_kg);
  const [r, setR] = useState(set.reps);
  return (
    <div className="stack" style={{ padding: '8px 0' }}>
      <div className="row">
        <div className="grow"><Stepper label={t('history.kg')} value={w} onChange={setW} step={2.5} max={500} decimals={2} /></div>
        <div className="grow"><Stepper label={set.track === 'time' ? t('workout.secsLabel') : t('history.reps')} value={r} onChange={setR} min={1} max={set.track === 'time' ? 3600 : 100} /></div>
      </div>
      <div className="row">
        <button type="button" className="btn small grow" onClick={() => onSave({ weight_kg: w, reps: r })}>{t('history.saveSet')}</button>
        <button type="button" className="btn ghost small" onClick={onCancel}>{t('common.cancel')}</button>
      </div>
      <button type="button" className="btn ghost small" style={{ color: 'var(--danger)' }} onClick={onDelete}><Icon name="trash" /> {t('history.deleteSet', { n: set.set_number })}</button>
    </div>
  );
}

export default function History() {
  const { id } = useParams();
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const activeWorkoutId = useData((s) => s.activeWorkoutId);
  const setActiveWorkout = useData((s) => s.setActiveWorkout);
  const navigate = useNavigate();
  const justFinished = Boolean(useLocation().state?.finished);
  // This workout's badges (Fanfare hands them over); gone once you leave.
  const earned = useFinishBadges((st) => st.list);
  const clearEarned = useFinishBadges((st) => st.clear);
  useEffect(() => clearEarned, [clearEarned]);
  // A score this session raised (Arise PR 7): one line, only when one rose.
  // Quests off (T-45) hides score lines too.
  const rises = useMemo(() => (justFinished && questsOn(data) ? scoreRises(data, Number(id), content.training) : []), [justFinished, data, id]);
  const [editing, setEditing] = useState(null);
  const [editDate, setEditDate] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // "Set a limit" from a pain note (T-22): the injury areas, as in the safety check.
  const [limits, setLimits] = useState(false);
  const w = data.workouts.find((x) => x.id === Number(id));
  if (!w) return <div className="page"><div className="card empty">{t('history.thatWorkoutIsntHereAnymore')}</div></div>;
  // Do this again (UX-14): start today from this session; today's planned one waits.
  // Not while a workout runs, nor when today's is already done.
  const again = activeWorkoutId || D.workoutOn(data, todayISO())?.finished_at ? null : againPath(w, activePlan(data, content));

  const groups = [];
  for (const s of w.sets) {
    let g = groups.find((x) => x.exercise_id === s.exercise_id);
    if (!g) groups.push((g = { exercise_id: s.exercise_id, name: data.exercises.find((e) => e.id === s.exercise_id)?.name || 'Exercise', sets: [] }));
    g.sets.push(s);
  }
  // Cardio by time and speed: its own line under the date.
  const cardioLine = cardioText(w.cardio, t);
  const volume = w.sets.reduce((v, s) => v + (D.isWorkSet(s) && s.track !== 'time' ? s.weight_kg * s.reps * setSides(s) : 0), 0);

  const sum = justFinished ? workoutSummary(data, w.id) : null;
  const kept = justFinished && questsOn(data) ? keptWeekBy(data, w) : 0;
  // The finish is the moment people remember (LF-9): the mark, the one best
  // number, then what comes next.
  const comingUp = sum ? nextSessionAfter(w.log_date, activePlan(data, content), data.session_moves || []) : null;
  const topBest = sum?.bests?.[0] || null;
  // The hero shows the top best; the list holds only the others (Arise PR 8 #5).
  const otherBests = sum ? sum.bests.slice(1) : [];
  // A backlog of badges (an upgrade with old logs) shows a few and "+N more".
  const chips = finishChips(earned);
  // Against the last run of the same session (charts step 3).
  const cmp = w.session_key ? compareToLast(data, w) : null;
  // Starter fortnight: say where a beginner is after this session.
  const starter = justFinished ? starterProgress(data) : null;
  const starterNote = !justFinished ? null
    : starterJustDone(data, w.id) ? t('starter.finished', { all: STARTER_SESSIONS })
      : starter && starter.done > 0 ? t('starter.done', { n: starter.done, all: starter.total }) : null;

  // Stretch what this session worked (STR-1).
  const worked = workedMuscles(w, data.exercises, content.training);
  const stretches = cooldownLines(worked, content.training.cooldown);

  const remove = () => {
    if (activeWorkoutId === w.id) setActiveWorkout(null);
    update((d) => D.deleteWorkout(d, w.id));
    navigate('/history');
  };

  return (
    <div className="page">
      {sum ? (
        <section className="card finish-card" aria-label={t('finish.title')}>
          <div className="finish-tick" aria-hidden="true"><LeapMark size={34} draw /></div>
          <h2 className="finish-title">{t('finish.title')}</h2>
          <p className="muted" style={{ margin: '2px 0 14px' }}>{t(sum.weekDays === 1 ? 'finish.weekOne' : 'finish.week', { n: sum.weekDays })}</p>
          {starterNote ? <p className="starter-line" style={{ margin: '-6px 0 14px' }}>{starterNote}</p> : null}
          {kept ? <p className="finish-kept small">{kept >= 2 ? t('finish.kept', { n: kept }) : t('finish.keptOne')}</p> : null}
          {chips.shown.length ? (
            <div className="finish-badges">
              <div className="finish-chips" role="list" aria-label={t('finish.badges')}>
                {chips.shown.map((b) => <span key={b.id} role="listitem" className="chip accent"><Icon name="trophy" className="icon" /> {tc(b.label)}</span>)}
              </div>
              {chips.more ? <Link to="/stats?tab=badges" className="finish-more small" onClick={clearEarned}>{t('finish.moreBadges', { n: chips.more })}</Link> : null}
            </div>
          ) : null}
          {rises.length ? <p className="finish-rise small">{rises.map((r, i) => <span key={r.key}>{i ? ' · ' : ''}<bdi>{t('finish.scoreUp', { name: t(`scores.${r.key}`), from: r.from, to: r.to })}</bdi></span>)}</p> : null}
          {topBest ? <HoloCard small big={String(topBest.kg)} label={tc(topBest.name)} sub={t('holo.bestSub', { reps: topBest.reps })} share={{ big: t('unit.kg', { n: topBest.kg }), label: tc(topBest.name), sub: t('holo.bestShare', { reps: topBest.reps }), file: `tafra-best-${w.id}.png` }} /> : null}
          {topBest ? (
            <div className="finish-hero sr-only">
              <span className="muted small">{t('finish.newBest', { name: topBest.name })}</span>
              <span className="hero-num finish-hero-num">{t('workout.setLine', { kg: topBest.kg, reps: topBest.reps })}</span>
            </div>
          ) : null}
          <div className="finish-stats">
            {sum.durationMin ? <div><strong>{sum.durationMin}</strong><span>{t('finish.min')}</span></div> : null}
            <div><strong>{sum.sets}</strong><span>{t('finish.sets')}</span></div>
            <div><strong>{sum.volumeKg.toLocaleString(dateLocale())}</strong><span>{t('finish.lifted')}</span></div>
          </div>
          {sum.ranLong ? <p className="muted small" style={{ margin: '10px 0 0' }}>{t('finish.ranLong')}</p> : null}
          {cmp?.last ? <Compare cmp={cmp} w={w} /> : null}
          {otherBests.length ? (
            <div className="finish-bests">
              <div className="muted small">{t('finish.alsoBests')}</div>
              {otherBests.map((b) => <div key={b.name} className="row between"><span>{tc(b.name)}</span><strong>{t('workout.setLine', { kg: b.kg, reps: b.reps })}</strong></div>)}
            </div>
          ) : null}
          {comingUp ? <p className="finish-next small"><Icon name="calendar" className="icon" /> {t('finish.next', { label: comingUp.label, date: formatDate(comingUp.onDate) })}</p> : null}
          <button type="button" className="btn hero" onClick={() => { clearEarned(); navigate('/', { replace: true }); }}>{t('finish.done')}</button>
        </section>
      ) : (
        <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> {t('common.back')}</button>
      )}
      <div className="plan-head">
        <h1 className="page-title" style={{ marginTop: 4 }}>{tc(w.notes || w.workout_type)}</h1>
        <MoreMenu title={w.notes || w.workout_type} actions={[{ key: 'date', label: t('history.changeDate'), icon: 'calendar', onClick: () => setEditDate(true) }, { key: 'delete', label: t('history.deleteTitle'), icon: 'trash', danger: true, onClick: () => setConfirming(true) }]} />
      </div>
      {editDate ? (
        <div className="row" style={{ margin: '-8px 0 16px' }}>
          <input type="date" value={w.log_date} max={todayISO()} aria-label={t('aria.workoutDate')} onChange={(e) => e.target.value && update((d) => D.editWorkout(d, w.id, { log_date: e.target.value }))} />
          <button type="button" className="btn small" onClick={() => setEditDate(false)}>{t('common.done')}</button>
        </div>
      ) : (
        <div className="tag-row hist-tags">
          <span className="muted small">{formatDate(w.log_date)}</span>
          {w.duration_min ? <span className="chip"><Icon name="timer" className="icon" /> {t('routines.min', { n: w.duration_min })}</span> : null}
          {w.session_rpe ? <span className="chip">{t('history.effort', { n: w.session_rpe })}</span> : null}
        </div>
      )}
      {cardioLine ? <p className="muted small" style={{ margin: '-6px 4px 12px' }}>{cardioLine}</p> : null}
      {w.auto_closed ? <p className="muted small" role="note" style={{ margin: '-8px 0 12px' }}>{t('history.autoClosed')}</p> : null}
      {again && !justFinished ? (
        <button type="button" className="btn secondary again-btn" onClick={() => navigate(again)}><Icon name="copy" /> {t('again.open')}</button>
      ) : null}
      {/* Muscle map of what this session trained (trendy pack): the main muscles bright, helpers dim, lighting up one by one. */}
      {worked.main.length ? (
        <section className="card trained-map" aria-label={t('history.trained')}>
          <strong>{t('history.trained')}</strong>
          <BodyMap primary={worked.main} secondary={worked.helpers} size={240} label={t('muscles.mapLabel', { muscles: worked.main.map((m) => MUSCLE[m]?.label || m).map((x) => tc(x)).join(t('list.sep')) })} />
        </section>
      ) : null}
      {stretches.length ? (
        <Link className="card tap-card" to={`/follow?src=stretch:${w.id}`}>
          <Icon name="person" className="icon" />
          <span className="grow"><strong>{t('cooldown.title')}</strong><span className="muted small">{t(stretches.length === 1 ? 'cooldown.subOne' : 'cooldown.sub', { n: stretches.length, min: cooldownMinutes(stretches) })}</span></span>
          <Icon name="chev" className="icon chev" />
        </Link>
      ) : null}
      {/* The finish card already shows sets and volume (Arise PR 8 #6). */}
      {!sum ? (
        <div className="stat-grid">
          <div className="stat"><div className="label">{t('history.sets')}</div><div className="value">{w.sets.length}</div></div>
          <div className="stat"><div className="label">{t('history.volume')}</div><div className="value">{Math.round(volume).toLocaleString(dateLocale())}<span className="unit">{t('history.kg')}</span></div></div>
        </div>
      ) : null}
      {/* Heart rate from the watch (lib/heartRate.js): only when there is some. */}
      {hasHr(w) ? <p className="muted small" style={{ margin: '0 4px 12px' }}><Icon name="heart" /> {t('history.hr', { avg: w.hr_avg, max: w.hr_max })}</p> : null}
      {!sum && cmp?.last && cmp.counts.up + cmp.counts.held + cmp.counts.down ? <section className="card"><Compare cmp={cmp} w={w} /></section> : null}
      {w.pain_note ? (
        <div className="card small stack" role="note">
          {painTwice(data, w.id) ? <div><strong>{t('pain.twice')}</strong></div> : null}
          <div><span className="chip warn">{t('history.painNote')}</span> {w.pain_note}</div>
          <div className="muted">{t('pain.urgent')}</div>
          {/* Only the last run of this session's note shows next time. */}
          {painBefore(data, w.session_key)?.date === w.log_date ? <div className="muted">{t('pain.next')}</div> : null}
          <button type="button" className="btn secondary small" onClick={() => setLimits(true)}><Icon name="person" /> {t('pain.setLimit')}</button>
        </div>
      ) : null}
      {limits ? <PainLimitSheet data={data} update={update} onClose={() => setLimits(false)} /> : null}
      {groups.map((g) => (
        <section key={g.exercise_id} className="card">
          <div className="row between"><strong>{tc(g.name)}</strong><span className="tag-row">
            {sameEffort(g) && g.sets[0].rpe !== w.session_rpe ? <span className="chip">{t('history.effort', { n: g.sets[0].rpe })}</span> : null}
            {/* The first run of a session has nothing to compare with. */}
            <Outcome row={cmp?.last ? cmp.rows.find((r) => r.exercise_id === g.exercise_id) : null} />
          </span></div>
          <div style={{ marginTop: 6 }}>
            {g.sets.map((s) => (editing === s.id ? (
              <SetEditor key={s.id} set={s} onCancel={() => setEditing(null)} onSave={(changes) => { update((d) => D.updateSet(d, w.id, s.id, changes)); setEditing(null); }} onDelete={() => { update((d) => D.deleteSet(d, w.id, s.id)); setEditing(null); offerUndo(t('undo.set', { n: s.set_number, name: data.exercises.find((e) => e.id === s.exercise_id)?.name || t('undo.exercise') }), (d) => restoreSet(d, w.id, s)); }} />
            ) : (
              <div key={s.id} className="set-row">
                <span className="set-n done">{s.set_number}</span>
                <button type="button" style={{ background: 'none', border: 0, color: 'inherit', textAlign: 'start', minHeight: 44, padding: 0 }} onClick={() => setEditing(s.id)} aria-label={t('history.editSet', { setLabel: setLabel(s), more: s.rpe && !sameEffort(g) ? ` · ${t('history.effort', { n: s.rpe })}` : '', more2: hasHr(s) ? ` ${t('history.hrSet', { avg: s.hr_avg, max: s.hr_max })}` : '', more3: s.rpe && sameEffort(g) ? `, ${t('history.effort', { n: s.rpe })}` : '', set_number: s.set_number })}>
                  {setLabel(s)}{s.rpe && !sameEffort(g) ? <span className="muted nowrap"> · {t('history.effort', { n: s.rpe })}</span> : null}{hasHr(s) ? <>{' '}<span className="muted small" style={{ display: 'block' }}>{t('history.hrSet', { avg: s.hr_avg, max: s.hr_max })}</span></> : null}
                </button>
                <span />
                <Icon name="chev" className="icon chev" />
              </div>
            )))}
          </div>
        </section>
      ))}
      {w.checklist_items.length ? (
        <section className="card">
          {w.checklist_items.map((c) => <div key={c.id} className="row small"><Icon name={c.completed ? 'check' : 'x'} /> {c.item_name}{c.reps_achieved ? ` · ${c.reps_achieved} ${w.intervals ? t('history.rounds') : t('history.reps')}` : ''}</div>)}
        </section>
      ) : null}
      {confirming ? <ConfirmSheet title={t('history.deleteTitle')} body={t('history.deleteBody', { n: w.sets.length })} action={t('history.deleteTitle')} onConfirm={remove} onClose={() => setConfirming(false)} /> : null}
    </div>
  );
}

const MARK = { up: '▲', held: '=', down: '▼' };

/** Every set of the exercise felt the same: it is said once, not per set. */
const sameEffort = (g) => Boolean(g.sets[0]?.rpe) && g.sets.every((s) => s.rpe === g.sets[0].rpe);

/** How this exercise went against the last run of the session. */
function Outcome({ row }) {
  if (!row) return null;
  return <span className={`chip${row.outcome === 'up' ? ' accent' : ''}`}>{row.outcome ? <><span aria-hidden="true">{MARK[row.outcome]}</span> {t(`movers.${row.outcome}`)}</> : t('compare.new')}</span>;
}

/** Lifts up / held / down against the last run of this session (charts
 * step 3); each exercise carries its own tag in its card below. A
 * recovery-week session says lower is expected, so a dip never reads as a
 * failure. */
function Compare({ cmp, w }) {
  const judged = cmp.counts.up + cmp.counts.held + cmp.counts.down;
  if (!judged) return null;
  return (
    <div className="compare">
      <div className="muted small">{t('compare.title', { date: formatDate(cmp.last.log_date) })}</div>
      <div className="movers-counts" role="group" aria-label={t('movers.aria', cmp.counts)}>
        <div className={cmp.counts.up ? 'up' : ''}><strong>{cmp.counts.up}</strong><span>{t('movers.up')}</span></div>
        <div><strong>{cmp.counts.held}</strong><span>{t('movers.held')}</span></div>
        <div className={cmp.counts.down ? 'down' : ''}><strong>{cmp.counts.down}</strong><span>{t('movers.down')}</span></div>
      </div>
      {w.is_deload ? <p className="muted small" style={{ margin: '0 0 6px' }}>{t('compare.deload')}</p> : null}
    </div>
  );
}
