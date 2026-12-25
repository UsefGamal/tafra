import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import Fold from '../components/Fold.jsx';
import Icon from '../components/Icon.jsx';
import InfoButton from '../components/InfoButton.jsx';
import SafetyChanges from '../components/SafetyChanges.jsx';
import Sheet, { useCloseSheet } from '../components/Sheet.jsx';
import { entryFor, photoSrc, thumbOf } from '../lib/catalogue.js';
import { gentleIntervals, gentlerThan, intervalLines, plainName, moveAt, workBefore, MAX_MOVES, movePool, nextMove, PHASE_LABEL, presetMoves, roundsDone, toggleMove } from '../lib/intervals.js';
import { todayISO } from '../lib/dates.js';
import { intervalGate, intervalSafetyData, markClearanceSeen, safeMoves } from '../lib/safety.js';
import { allowedFor, safetyRules } from '../lib/exerciseSafety.js';
import { clock, INTERVAL_PRESETS, intervalSteps, normalizeIntervals, totalSeconds } from '../lib/training.js';
import { useCatalogue } from '../store/catalogue.js';
import { unlockAudio } from '../store/feedback.js';
import { elapsedOf, positionOf, useIntervalRun } from '../store/intervalRun.js';
import { content, useData } from '../store/useData.js';
import { t, tc } from '../lib/i18n.js';
import NumField from '../components/NumField.jsx';

const T = content.training;
const SWAPS = T.safety_swaps?.swaps;

function Num({ label, value, onChange, unit }) {
  return (
    <label className="field grow">
      <span>{tc(label)}{unit ? ` (${tc(unit)})` : ''}</span>
      <NumField inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** A move's photo path (catalogue), or null. */
function usePhotoOf() {
  const { catalogue } = useCatalogue();
  return (name, thumb = false) => {
    const e = name && catalogue ? entryFor(name, T, catalogue.byId) : null;
    if (!e) return null;
    return photoSrc(thumb ? thumbOf(e) : e.photos?.[0] || thumbOf(e));
  };
}

function MoveThumb({ src }) {
  if (!src) return <span className="ex-thumb empty" aria-hidden="true"><Icon name="waves" /></span>;
  return <span className="ex-thumb" aria-hidden="true"><img src={src} alt="" decoding="async" onError={(e) => { e.currentTarget.hidden = true; }} /></span>;
}

/** Interval mode: HIIT, Tabata, EMOM or a custom set, with a move for each
 * work round. It runs on in the background (IntervalRunner) and saves
 * itself to History as a cardio session. */
export default function Intervals() {
  const run = useIntervalRun((s) => s.run);
  return run ? <Running run={run} /> : <SetUp />;
}

function SetUp() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const photoOf = usePhotoOf();
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  // The safety check's limits, as the plan has them (audit Q187): the
  // doctor note holds hard intervals back until the person says they have
  // checked; beginner_only or needs_clearance makes every set gentler.
  const gate = intervalGate(data, todayISO());
  const gentle = gate !== null;
  // Gentle sets drop the jumps too, as "No jumping for now" would (coach
  // review): checked with low_impact on, never saved.
  const checkData = intervalSafetyData(data, todayISO());
  // A preset the cap changes loses its old numbers: "HIIT, gentler", not
  // "HIIT 45/15" over a 30/30 line.
  const nameOf = (p) => (gentle && gentlerThan(p) ? t('intervals.gentlerName', { name: plainName(p.label) }) : p.label);
  const shown = (p) => (gentle ? { ...gentleIntervals(p), label: nameOf(p) } : p);
  const metaOf = (p) => {
    if (!gentle || !(shown(p).rest > 0)) return tc(p.note);
    const g = shown(p);
    return g.sets > 1 ? t('intervals.gentleMetaSets', { work: g.work, rest: g.rest, sets: g.sets, rounds: g.rounds }) : t('intervals.gentleMeta', { work: g.work, rest: g.rest });
  };
  // ?preset=tabata opens with that preset picked (the 8 PM session links here).
  const [config, setConfig] = useState(() => shown(INTERVAL_PRESETS.find((p) => p.key === params.get('preset')) || INTERVAL_PRESETS[0]));
  // The preset's moves go through the safety check like a plan day (no
  // jumping, pregnancy, knee, ankle): a jump becomes its low-impact version.
  const safePreset = (key) => safeMoves(checkData, presetMoves(T, key), todayISO(), SWAPS);
  const [first] = useState(() => safePreset(config.key));
  const [moves, setMoves] = useState(first.moves);
  const [changes, setChanges] = useState(first.changes);
  const [adding, setAdding] = useState(false);
  const [adjust, setAdjust] = useState(false);
  const clean = gentle ? gentleIntervals(normalizeIntervals(config)) : normalizeIntervals(config);
  const steps = intervalSteps(clean);
  const total = totalSeconds(steps);
  const pickPreset = (p) => { const safe = safePreset(p.key); setConfig(shown(p)); setMoves(safe.moves); setChanges(safe.changes); };
  const lowImpact = new Set(changes.filter((c) => c.low_impact && moves.includes(c.to)).map((c) => c.to));
  const rules = safetyRules(checkData, todayISO(), T.safety_swaps, null);
  const unsafe = (m) => !allowedFor(rules, m);
  const custom = (field) => (v) => setConfig((c) => ({ ...c, key: 'custom', label: 'Custom intervals', note: '', [field]: v }));
  const start = () => {
    unlockAudio();
    useIntervalRun.getState().start(clean, moves);
  };
  return (
    <div className="page">
      <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> {t('nav.back')}</button>
      <div className="row info-head"><h1 className="page-title">{t('intervals.title')}</h1><InfoButton title={t('intervals.title')}><p>{t('intervals.sub')}</p><p>{t('intervals.savedNote')}</p></InfoButton></div>
      <div className="list">
        {INTERVAL_PRESETS.map((p) => (
          <button key={p.key} type="button" className="list-row" aria-pressed={config.key === p.key} onClick={() => pickPreset(p)}>
            <div className="grow"><div>{tc(nameOf(p))}</div><div className="meta">{metaOf(p)} · {clock(totalSeconds(intervalSteps(shown(p))))}</div></div>
            <span className={`check${config.key === p.key ? ' on' : ''}`}>{config.key === p.key ? <Icon name="check" /> : null}</span>
          </button>
        ))}
      </div>

      {gentle ? <p className="muted small" role="note" style={{ margin: '8px 4px 0' }}><Icon name="info" className="icon" /> {t('intervals.gentle')}</p> : null}

      {/* Start sits right under the presets, so it is on the first screen. */}
      {gate === 'clearance' ? (
        <section className="card stack intervals-gate" role="note">
          <div className="row intervals-gate-text"><Icon name="alert" className="icon" /> <span><strong>{t('intervals.clearance')}</strong> <span className="muted">{t('intervals.clearanceWhy')}</span></span></div>
          <button type="button" className="btn secondary" onClick={() => update(markClearanceSeen)}>{t('intervals.clearanceDone')}</button>
        </section>
      ) : (
        <button type="button" className="btn" onClick={start}><Icon name="play" /> {t('followAlong.start', { clock: clock(total) })}</button>
      )}

      <div className="section-label">{t('intervals.moves')}</div>
      <SafetyChanges changes={changes} />
      <div className="list">
        {moves.map((m, i) => (
          <div key={m} className="list-row">
            <MoveThumb src={photoOf(m, true)} />
            <div className="grow"><div>{tc(m)}{lowImpact.has(m) ? <> <span className="chip small">{t('safety.lowImpactSwap')}</span></> : null}</div><div className="meta">{t('intervals.roundsOf', { list: roundsList(steps, moves, i) })}</div></div>
            <button type="button" className="icon-btn" aria-label={t('intervals.removeMove', { name: m })} onClick={() => setMoves((ms) => ms.filter((x) => x !== m))}><Icon name="x" /></button>
          </div>
        ))}
        <button type="button" className="list-row" onClick={() => setAdding(true)} disabled={moves.length >= MAX_MOVES}>
          <Icon name="plus" />
          <div className="grow"><div>{t('intervals.addMove')}</div><div className="meta">{moves.length ? t('intervals.addMeta') : t('intervals.noMoves')}</div></div>
        </button>
      </div>
      {adding ? <MovesSheet moves={moves} photoOf={photoOf} hide={unsafe} onToggle={(m) => setMoves((ms) => toggleMove(ms, m))} onClose={() => setAdding(false)} /> : null}

      <Fold id="adjust" title={t('intervals.adjust')} tag={t('unit.seconds', { n: `${clean.sets > 1 ? `${clean.sets} × ` : ''}${clean.rounds} × ${clean.work}${clean.rest ? `/${clean.rest}` : ''}` })} open={adjust} onToggle={() => setAdjust(!adjust)}>
      <section className="card stack">
        <div className="row"><Num label={t('intervals.work')} unit="s" value={config.work} onChange={custom('work')} /><Num label={t('intervals.rest')} unit="s" value={config.rest} onChange={custom('rest')} /><Num label={t('intervals.rounds2')} value={config.rounds} onChange={custom('rounds')} /></div>
        <div className="row"><Num label={t('intervals.sets')} value={config.sets} onChange={custom('sets')} /><Num label={t('intervals.betweenSets')} unit="s" value={config.setRest} onChange={custom('setRest')} /></div>
        <div className="row"><Num label={t('intervals.warmup')} unit="s" value={config.warmup} onChange={custom('warmup')} /><Num label={t('intervals.cooldown')} unit="s" value={config.cooldown} onChange={custom('cooldown')} /></div>
        {gentle && (clean.work !== Number(config.work) || clean.rest !== Number(config.rest) || clean.setRest !== Number(config.setRest)) ? (
          <div className="small intervals-capped" role="note"><Icon name="info" className="icon" /> <span>{t('intervals.gentleCapped', { work: clean.work, rest: clean.rest })}</span></div>
        ) : null}
        <div className="muted small">{t('intervals.total', { time: clock(total) })}</div>
      </section>
      </Fold>
    </div>
  );
}

/** "1, 5, 9" style: the rounds a move plays, for the moves list. */
function roundsList(steps, moves, i) {
  const out = [];
  let n = 0;
  for (let s = 0; s < steps.length; s += 1) {
    if (steps[s].kind !== 'work') continue;
    n += 1;
    if (moveAt(steps, s, moves) === moves[i]) out.push(n);
  }
  return out.length > 4 ? `${out.slice(0, 3).join(t('list.sep'))} … ${out[out.length - 1]}` : out.join(t('list.sep')) || '–';
}

function MovesSheet({ moves, photoOf, hide, onToggle, onClose }) {
  return (
    <Sheet title={t('intervals.addMove')} onClose={onClose}>
      <MovesList moves={moves} photoOf={photoOf} hide={hide} onToggle={onToggle} onClose={onClose} />
    </Sheet>
  );
}

/** Every move the timer offers, less those a safety limit takes away
 * (as the Workout swap list does, audit TRN-8). */
function MovesList({ moves, photoOf, hide, onToggle, onClose }) {
  const close = useCloseSheet(onClose);
  return (
    <>
      <div className="list">
        {movePool(T).filter((m) => !hide(m)).map((m) => {
          const on = moves.includes(m);
          return (
            <button key={m} type="button" className="list-row" aria-pressed={on} onClick={() => onToggle(m)}>
              <MoveThumb src={photoOf(m, true)} />
              <div className="grow">{tc(m)}</div>
              <span className={`check${on ? ' on' : ''}`}>{on ? <Icon name="check" /> : null}</span>
            </button>
          );
        })}
      </div>
      <button type="button" className="btn" style={{ marginTop: 12 }} onClick={close}>{t('common.done')}</button>
    </>
  );
}

function Running({ run }) {
  const navigate = useNavigate();
  const photoOf = usePhotoOf();
  const { togglePause, jump, clear, save } = useIntervalRun.getState();
  const [stopping, setStopping] = useState(false);
  // The clock is kept by IntervalRunner; this page re-reads it each frame.
  const [, setNow] = useState(0);
  useEffect(() => {
    if (run.pausedAt) return undefined;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [run.pausedAt]);
  const { steps, at } = positionOf(run);
  const total = totalSeconds(steps);
  const elapsedS = Math.floor(elapsedOf(run) / 1000);
  const label = tc(run.config.label) || t('intervals.name');

  if (at.done) {
    const { rounds, byMove } = roundsDone(steps, elapsedS, run.moves);
    return (
      <div className="page interval-run">
        <div className="muted">{tc(label)}</div>
        <div className="interval-phase work">{t('intervals.done')}</div>
        <div className="big-next">{clock(total)} · {t('intervals.rounds', { n: rounds })}</div>
        {byMove.length ? <div className="list inset">{byMove.map(([m, n]) => <div key={m} className="list-row"><MoveThumb src={photoOf(m, true)} /><div className="grow">{tc(m)}</div><span className="muted small">{t('intervals.rounds', { n })}</span></div>)}</div> : null}
        <p className="muted small" style={{ margin: 0 }}>{run.saved ? t('intervals.saved') : null}</p>
        <div className="stack" style={{ width: '100%' }}>
          <button type="button" className="btn" onClick={() => { clear(); navigate('/history'); }}><Icon name="calendar" /> {t('intervals.seeHistory')}</button>
          <button type="button" className="btn secondary" onClick={clear}>{t('pill.close')}</button>
        </div>
      </div>
    );
  }

  const step = steps[at.index];
  const lines = intervalLines(steps, at.index, run.moves, { sets: run.config.sets });
  const move = moveAt(steps, at.index, run.moves);
  const shown = move || nextMove(steps, at.index, run.moves);
  const img = photoOf(shown);
  return (
    <div className="page interval-run" role="timer" aria-live="polite">
      <div className="row between" style={{ width: '100%' }}>
        <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> {t('nav.back')}</button>
        <span className="muted small">{tc(label)}</span>
      </div>
      <div className={`interval-phase ${step.kind}`}>{tc(PHASE_LABEL[step.kind])}</div>
      {img ? (
        <figure className={`interval-photo${move ? '' : ' next'}`}>
          <img key={img} src={img} alt="" onError={(e) => { e.currentTarget.parentElement.hidden = true; }} />
          {move ? null : <figcaption>{t('intervals.nextUp')}</figcaption>}
        </figure>
      ) : null}
      <div className="follow-name">{move || (shown ? t('intervals.nextIs', { name: shown }) : tc(lines.title))}</div>
      <div className="interval-clock">{clock(at.left)}</div>
      <div className="muted">{move || !shown ? tc(lines.detail) : t('intervals.roundNext', { n: workBefore(steps, at.index) + 1, of: steps.filter((x) => x.kind === 'work').length })}</div>
      <div className="muted small">{t('intervals.left', { time: clock(Math.max(0, total - elapsedS)) })}</div>
      <div className="row" style={{ gap: 12, justifyContent: 'center' }}>
        <button type="button" className="icon-btn" aria-label={t('aria.backOne')} disabled={at.index === 0} onClick={() => jump(at.index - 1)}><Icon name="back" /></button>
        <button type="button" className="btn secondary" style={{ minWidth: 140 }} onClick={togglePause}><Icon name={run.pausedAt ? 'play' : 'pause'} /> {run.pausedAt ? t('followAlong.resume') : t('followAlong.pause')}</button>
        <button type="button" className="icon-btn" aria-label={t('aria.next')} onClick={() => jump(at.index + 1)}><Icon name="skip" /></button>
      </div>
      <button type="button" className="btn ghost" onClick={() => setStopping(true)}><Icon name="x" /> {t('intervals.stop')}</button>
      {stopping ? <StopSheet rounds={roundsDone(steps, elapsedS, run.moves).rounds} minutes={Math.max(1, Math.round(elapsedS / 60))} onSave={() => { save(); clear(); }} onDiscard={clear} onClose={() => setStopping(false)} /> : null}
    </div>
  );
}

/** Stop early: save the rounds done so far, or drop them. */
function StopSheet({ rounds, minutes, onSave, onDiscard, onClose }) {
  return (
    <Sheet title={t('intervals.stopTitle')} onClose={onClose}>
      <StopButtons rounds={rounds} minutes={minutes} onSave={onSave} onDiscard={onDiscard} onClose={onClose} />
    </Sheet>
  );
}

function StopButtons({ rounds, minutes, onSave, onDiscard, onClose }) {
  const close = useCloseSheet(onClose);
  return (
    <>
      <p style={{ margin: '0 4px 16px' }}>{rounds ? t('intervals.stopBody', { n: rounds, min: minutes }) : t('intervals.stopNothing')}</p>
      <div className="stack">
        {rounds ? <button type="button" className="btn" onClick={() => { onSave(); close(); }}><Icon name="check" /> {t('intervals.stopSave', { min: minutes })}</button> : null}
        <button type="button" className="btn danger-fill" onClick={() => { onDiscard(); close(); }}>{t('intervals.stopDiscard')}</button>
        <button type="button" className="btn secondary" onClick={close}>{t('common.cancel')}</button>
      </div>
    </>
  );
}
