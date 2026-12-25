import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import Icon from '../components/Icon.jsx';
import Sheet, { useCloseSheet } from '../components/Sheet.jsx';
import * as D from '../lib/data.js';
import { syncHealth } from '../store/phoneSync.js';
import { content, useData } from '../store/useData.js';
import { useToday } from '../store/today.js';
import { recoveryLengths, recoveryPlan, topGroups, weekMuscles } from '../lib/recoverySession.js';
import { t, tc } from '../lib/i18n.js';
import { HOME_REST_S, minutesOf, nextItem, nextRested, restAfter } from '../lib/liveSession.js';
import { useLiveSession } from '../store/liveSession.js';
import { useTimer } from '../store/useTimer.js';
import { useSessionClock } from '../components/SessionRunner.jsx';
import { GUIDED_KEYS, guidedLow, guidedPlan, guidedSrc, hasJumps, isMatchSport, isRest } from '../lib/guidedSessions.js';
import { cleanCardio, distanceFrom } from '../lib/setPlan.js';
import NumField from '../components/NumField.jsx';

const T = content.training;

export const SESSIONS = {
  home: { label: 'Home workout', note: 'Bodyweight, no gym needed', minutes: 40 },
  recovery: { label: 'Recovery', note: 'Walk, stretch, breathe', minutes: T.recovery.default },
  cardio: { label: 'Cardio', note: T.cardio_session.label, minutes: 25 },
  padel: { label: 'Padel', note: 'Match or practice', minutes: 90 },
  // Guided sessions (content/guided_sessions.py): the first drill set's minutes on the card.
  ...Object.fromEntries(GUIDED_KEYS.filter((k) => T.guided?.[k]).map((k) => [k, { label: T.guided[k].label, note: T.guided[k].note, minutes: guidedPlan(T.guided, k, 0).minutes, guided: true }])),
  sport: { label: t('guided.anotherSport'), note: t('guided.anotherNote'), minutes: 60 },
};
const SPORTS = T.other_sports || [];

const RESULTS = [['win', 'Win'], ['draw', 'Draw'], ['loss', 'Loss']];

function Checklist({ title, items, ticked, onTick }) {
  if (!items?.length) return null;
  return (
    <>
      <div className="section-label">{tc(title)}</div>
      <div className="list">
        {items.map((name) => {
          const on = ticked.has(name);
          return (
            <button key={name} type="button" className="list-row" aria-pressed={on} onClick={() => onTick(name)}>
              <span className={`check${on ? ' on' : ''}`}>{on ? <Icon name="check" /> : null}</span>
              <div className="grow">{tc(name)}</div>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** The session page (/session/:type), opened from a reminder or a link. */
export default function Session() {
  const { type } = useParams();
  const meta = SESSIONS[type];
  const navigate = useNavigate();
  if (!meta) return <div className="page"><div className="card empty">{t('session.unknownSession')}</div></div>;
  return (
    <div className="page">
      <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> {t('nav.back')}</button>
      <h1 className="page-title" style={{ marginTop: 4 }}>{tc(meta.label)}</h1>
      <SessionForm type={type} onSaved={() => navigate('/history')} />
    </div>
  );
}

/** The same form as a sheet over Home (MOVE-2): log a padel match or a
 * recovery walk without leaving the page. */
export function SessionSheet({ type, onClose }) {
  const meta = SESSIONS[type];
  if (!meta) return null;
  return (
    <Sheet title={tc(meta.label)} onClose={onClose}>
      <SessionSheetBody type={type} onClose={onClose} />
    </Sheet>
  );
}

function SessionSheetBody({ type, onClose }) {
  const close = useCloseSheet(onClose);
  return <SessionForm type={type} onSaved={close} />;
}

/** "Built from your week: legs and back did the most work." */
function recoveryNote(week) {
  const groups = topGroups(week).map((g) => t(`recovery.group.${g}`));
  if (!groups.length) return t('recovery.allOver');
  return t('recovery.fromWeek', { groups: groups.join(t('recovery.and')) });
}

/** Everything you fill in for a session; `onSaved` runs after it is logged. */
/** Timing the session live: the clock and one pause; Save session below
 * logs the time. Before it starts: a Start button. */
function LivePanel({ live, other, gymOn, onStart, quiet = false }) {
  const time = useSessionClock(live);
  if (live) {
    const paused = Boolean(live.pausedAt);
    return (
      <section className="card stack live-session" aria-label={tc(live.label)}>
        <div className="row" style={{ alignItems: 'baseline', gap: 10 }}>
          <span className="live-clock" role="timer" aria-live="off">{time}</span>
          <span className={paused ? 'muted small' : 'accent-line small'}>{paused ? t('session.paused') : t('session.timing')}</span>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn secondary grow" onClick={() => useLiveSession.getState().setPaused(!paused)}>
            <Icon name={paused ? 'play' : 'pause'} /> {paused ? t('shade.resume') : t('shade.pause')}
          </button>
          <button type="button" className="btn ghost grow" onClick={() => useLiveSession.getState().clear()}>{t('session.stop')}</button>
        </div>
      </section>
    );
  }
  if (gymOn) return <p className="muted small" style={{ margin: '0 4px 12px' }}>{t('session.gymOn')}</p>;
  if (other) {
    return (
      <p className="muted small" style={{ margin: '0 4px 12px' }}>
        {t('session.other', { label: other.label })} <Link to={`/session/${other.type}`}>{t('session.openOther')}</Link>
      </p>
    );
  }
  return (
    <button type="button" className={quiet ? 'btn ghost' : 'btn'} style={{ marginBottom: 12 }} onClick={onStart}><Icon name="play" /> {t('session.start')}</button>
  );
}

export function SessionForm({ type, onSaved }) {
  const meta = SESSIONS[type];
  const update = useData((s) => s.update);
  const today = useToday();
  const [date, setDate] = useState(today);
  const [homeDay, setHomeDay] = useState(0);
  const [drill, setDrill] = useState(0);
  const [sport, setSport] = useState(SPORTS[0]?.name || '');
  const data = useData((s) => s.data);
  const low = meta?.guided ? guidedLow(data, today) : false;
  const plan = meta?.guided ? guidedPlan(T.guided, type, drill, { low }) : null;
  const [length, setLength] = useState(T.recovery.default);
  const workouts = useData((s) => s.data.workouts);
  const exercises = useData((s) => s.data.exercises);
  const week = useMemo(() => (type === 'recovery' ? weekMuscles(workouts, exercises, T, today) : null), [type, workouts, exercises, today]);
  const rest = useMemo(() => (week ? recoveryPlan(T.recovery, T.cooldown, week, length) : null), [week, length]);
  const [machine, setMachine] = useState(T.cardio_session.label);
  const [minutes, setMinutes] = useState(rest ? rest.minutes : plan ? plan.minutes : meta?.minutes ?? 30);
  const [rpe, setRpe] = useState('');
  const [speed, setSpeed] = useState('');
  const [incline, setIncline] = useState('');
  const [km, setKm] = useState('');
  const [result, setResult] = useState(null);
  const [notes, setNotes] = useState('');
  const [ticked, setTicked] = useState(new Set());
  const running = useLiveSession((s) => s.session);
  const live = running?.type === type ? running : null;
  const gymOn = useData((s) => (s.data.workouts || []).some((w) => w.id === s.activeWorkoutId && !w.finished_at));

  // The week can change while the sheet is open (a new log, midnight):
  // keep the minutes and ticks in step with the lines shown.
  const restMinutes = rest?.minutes;
  useEffect(() => {
    if (restMinutes == null) return;
    setMinutes(restMinutes);
    setTicked(new Set());
  }, [restMinutes, rest?.lines.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const tickLocal = (name) => setTicked((s) => { const n = new Set(s); if (n.has(name)) n.delete(name); else n.add(name); return n; });
  // While timed, the ticks live with the session (and its card in the shade);
  // ticking a home exercise starts the rest before the next one.
  const tick = (name) => {
    if (!live) { tickLocal(name); return; }
    useLiveSession.getState().toggle(name);
    const after = useLiveSession.getState().session;
    const restS = restAfter(after, name);
    if (restS > 0) {
      const next = nextRested(after) || nextItem(after);
      useTimer.getState().start(restS, next.split(' · ')[0], { detail: next.split(' · ')[1] || '', progress: after.label });
    }
  };
  const home = T.home_program[homeDay];
  let sections = [];
  if (type === 'home') {
    sections = [['Warm-up', home.warmup], ['Exercises', home.exercises.map((e) => `${e.name} · ${e.reps}`)], ['Cool-down', home.cooldown]];
  } else if (type === 'recovery') {
    sections = [[t('recovery.steps'), rest.lines]];
  } else if (type === 'cardio') {
    sections = [['Warm-up', T.cardio_session.warmup], ['Cool-down', T.cardio_session.cooldown]];
  } else if (plan) {
    const noRest = (list) => list.filter((l) => !isRest(l));
    sections = [[t('guided.warmup'), noRest(plan.warmup)], [t('guided.main'), noRest(plan.main)], [t('guided.cooldown'), noRest(plan.cooldown)]];
  }
  const items = live ? live.items : sections.flatMap(([, list]) => list || []);
  const label = live ? live.label : type === 'home' ? home.label : type === 'cardio' ? machine : plan ? plan.label : type === 'sport' ? sport || meta.label : meta.label;
  const showResult = type === 'padel' || (type === 'sport' && isMatchSport(SPORTS, live ? live.label : sport));
  const shownTicks = live ? new Set(live.ticked) : ticked;
  const start = () => {
    const rest = type === 'home' ? Object.fromEntries(home.exercises.map((e) => [`${e.name} · ${e.reps}`, e.rest_s ?? HOME_REST_S])) : {};
    useLiveSession.getState().start({ type, label, groups: sections.filter(([, l]) => l?.length), rest, plannedMin: Number(minutes) || 0 });
  };
  const mins = live ? minutesOf(live) : Number(minutes);
  const rpeN = rpe === '' ? null : Number(rpe);
  const valid = mins >= 1 && mins <= 600 && (rpeN == null || (rpeN >= 1 && rpeN <= 10)) && date <= today;

  const save = () => {
    // Timed: the minutes as they are now, not as the page last drew them.
    const durationMin = live ? minutesOf(useLiveSession.getState().session || live) : mins;
    update((d) => D.logSession(d, {
      date, type, label, durationMin, sessionRpe: rpeN, cardio: type === 'cardio' ? cleanCardio({ speed_kmh: speed, incline_pct: incline, distance_km: km }, durationMin) : null, result: showResult ? result : null, notes: notes.trim() || null,
      checklist: items.map((name) => ({ item_name: name, completed: shownTicks.has(name) })),
    }));
    if (live) useLiveSession.getState().clear();
    syncHealth().catch(() => {});
    onSaved();
  };

  // Recovery and the guided sessions have one main button, Follow along;
  // timing by hand comes under it, quieter, until it runs.
  const guide = !live && (type === 'recovery' || Boolean(plan));
  const panel = <LivePanel live={live} other={running && !live ? running : null} gymOn={gymOn} onStart={start} quiet={guide} />;

  return (
    <>
      {guide ? null : panel}
      {type === 'home' && !live ? (
        <div className="seg" style={{ marginBottom: 12 }}>
          {T.home_program.map((d, i) => (
            <button key={d.day_letter} type="button" className={i === homeDay ? 'on' : ''} onClick={() => { setHomeDay(i); setTicked(new Set()); }}>{tc(d.label.replace(' (Home)', ''))}</button>
          ))}
        </div>
      ) : null}
      {type === 'home' && !live ? <p className="muted small" style={{ margin: '0 4px 12px' }}>{tc(home.focus)}</p> : null}
      {type === 'cardio' && !live ? (
        <section className="card stack">
          <div className="tag-row">{T.cardio_session.tags.map((x) => <span key={x} className="chip">{tc(x)}</span>)}</div>
          {/* Opens in place: this form is also shown inside a sheet. */}
          <details className="explain"><summary>{t('cardioLog.about')}</summary><p className="small">{tc(T.cardio_session.target)}</p><p className="small">{tc(T.cardio_session.frequency_note)}</p></details>
          <label className="field"><span>{t('session.machine')}</span>
            <select value={machine} onChange={(e) => setMachine(e.target.value)}>
              {[T.cardio_session.label, ...T.cardio_alternatives.map((a) => a.split(',')[0])].map((m) => <option key={m} value={m}>{tc(m)}</option>)}
            </select>
          </label>
        </section>
      ) : null}

      {plan && !live ? (
        <>
          <div className="section-label" id="drill-sets">{t('guided.drills')}</div>
          <div className="chip-row" role="group" aria-labelledby="drill-sets">
            {T.guided[type].drills.map((d, i) => (
              <button key={d.key} type="button" className={`chip-btn${i === drill ? ' on' : ''}`} aria-pressed={i === drill} onClick={() => { setDrill(i); setMinutes(guidedPlan(T.guided, type, i, { low }).minutes); setTicked(new Set()); }}>{tc(d.label)}</button>
            ))}
          </div>
          <p className="muted small" style={{ margin: '0 4px 8px' }}>{tc(plan.focus)}</p>
          {low && hasJumps(T.guided[type], T.guided[type].drills[drill]) ? <p className="muted small" style={{ margin: '0 4px 8px' }}>{t('guided.low')}</p> : null}
          {(data.safety?.injury_areas || []).length ? <p className="muted small" style={{ margin: '0 4px 8px' }}>{t('guided.sore')}</p> : null}
          <Link className="btn" to={`/follow?src=${guidedSrc(type, drill)}`} style={{ marginBottom: 8 }}><Icon name="play" /> {t('recovery.follow', { n: plan.minutes })}</Link>
          {panel}
        </>
      ) : null}
      {type === 'sport' && !live ? (
        <>
          <div className="section-label" id="sport-pick">{t('guided.sport')}</div>
          <div className="chip-row" role="group" aria-labelledby="sport-pick">
            {SPORTS.map((x) => (
              <button key={x.name} type="button" className={`chip-btn${x.name === sport ? ' on' : ''}`} aria-pressed={x.name === sport} onClick={() => { setSport(x.name); setResult(null); }}>{tc(x.name)}</button>
            ))}
          </div>
        </>
      ) : null}
      {type === 'recovery' ? (
        <>
          <p className="muted small" style={{ margin: '0 4px 12px' }}>{recoveryNote(week)}</p>
          {live ? null : <div className="seg" role="group" aria-label={t('recovery.length')} style={{ marginBottom: 12 }}>
            {recoveryLengths(T.recovery).map((n) => (
              <button key={n} type="button" className={n === length ? 'on' : ''} aria-pressed={n === length} onClick={() => setLength(n)}>{t('recovery.min', { n })}</button>
            ))}
          </div>}
          <Link className={live ? 'btn secondary' : 'btn'} to={`/follow?src=recovery:${length}`} style={{ marginBottom: live ? 12 : 8 }}><Icon name="play" /> {t('recovery.follow', { n: rest.minutes })}</Link>
          {guide ? panel : null}
        </>
      ) : null}
      {type === 'home' ? (
        <div className="row" style={{ gap: 8, marginBottom: 12 }}>
          <Link className="btn secondary small grow" to={`/follow?src=home-warmup:${homeDay}`}><Icon name="play" /> {t('intervals.warmup')}</Link>
          <Link className="btn secondary small grow" to={`/follow?src=home-cooldown:${homeDay}`}><Icon name="play" /> {t('intervals.cooldown')}</Link>
        </div>
      ) : null}
      {(live ? live.groups : sections).map(([title, list]) => <Checklist key={title} title={tc(title)} items={list} ticked={shownTicks} onTick={tick} />)}

      <section className="card stack">
        <div className="row">
          {live ? null : <label className="field grow"><span>{t('session.minutes')}</span><NumField inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>}
          <label className="field grow"><span>{t('session.effort110')}</span><NumField inputMode="numeric" value={rpe} onChange={(e) => setRpe(e.target.value)} /></label>
        </div>
        {type === 'cardio' ? (
          <>
            <div className="row">
              <label className="field grow"><span>{t('cardioLog.speed')}</span><NumField value={speed} placeholder="6.5" onChange={(e) => setSpeed(e.target.value)} /></label>
              <label className="field grow"><span>{t('cardioLog.incline')}</span><NumField value={incline} placeholder="0" onChange={(e) => setIncline(e.target.value)} /></label>
            </div>
            <label className="field"><span>{t('cardioLog.distance')}</span><NumField value={km} placeholder={distanceFrom(speed, mins) != null ? String(distanceFrom(speed, mins)) : t('cardioLog.optional')} onChange={(e) => setKm(e.target.value)} /></label>
            <p className="muted small" style={{ margin: 0 }}>{t('cardioLog.note')}</p>
          </>
        ) : null}
        {showResult ? (
          <div className="seg">
            {RESULTS.map(([k, l]) => <button key={k} type="button" className={result === k ? 'on' : ''} aria-pressed={result === k} onClick={() => setResult(result === k ? null : k)}>{tc(l)}</button>)}
          </div>
        ) : null}
        <label className="field"><span>{t('session.date')}</span><input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field"><span>{t('session.notes')}</span><input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('session.optional')} /></label>
        <button type="button" className="btn" disabled={!valid} onClick={save}><Icon name="check" /> {t('session.saveSession')}</button>
      </section>
    </>
  );
}
