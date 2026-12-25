import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import AddToWorkout from '../components/AddToWorkout.jsx';
import Alternatives from '../components/Alternatives.jsx';
import BodyMap from '../components/BodyMap.jsx';
import ExercisePicture from '../components/ExercisePicture.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Icon from '../components/Icon.jsx';
import InfoButton from '../components/InfoButton.jsx';
import Sheet from '../components/Sheet.jsx';
import Ladder from '../components/Ladder.jsx';
import LineChart from '../components/LineChart.jsx';
import { formatDate } from '../lib/dates.js';
import { safeVideo } from '../lib/links.js';
import { entryFor } from '../lib/catalogue.js';
import { exercisePicture } from '../lib/movePicture.js';
import OwnMediaEditor from '../components/OwnMediaEditor.jsx';
import { hasFiles } from '../lib/exerciseMedia.js';
import { useMediaFiles } from '../store/exerciseMedia.js';
import * as D from '../lib/data.js';
import { CHART_METRICS, CHART_RANGES, exerciseSeries, inRange } from '../lib/insights.js';
import { useToday } from '../store/today.js';
import useViewState from '../components/useViewState.js';
import { bodyRecords, records } from '../lib/records.js';
import { LEVELS, strengthLevel } from '../lib/strengthLevel.js';
import { hiddenMade } from '../lib/madeWorkout.js';
import { effectiveDay } from '../lib/planEdit.js';
import { activePlan } from '../lib/plan.js';
import { useCatalogue } from '../store/catalogue.js';
import { content, useData } from '../store/useData.js';
import { t, tc, nums } from '../lib/i18n.js';
import { targetFor } from '../lib/muscles.js';
import { repsLeft } from '../lib/repsLeft.js';
import { ExerciseTabs, labels } from './CatalogueDetail.jsx';
import MoveName from '../components/MoveName.jsx';

const RECENT = 5; // sessions listed before "See all"

export default function ExerciseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const data = useData((s) => s.data);
  const { catalogue } = useCatalogue();
  const today = useToday();
  const { files, read } = useMediaFiles();
  const [all, setAll] = useViewState('ex-all', false);
  const ex = data.exercises.find((e) => e.id === Number(id));
  if (!ex) return <div className="page"><div className="card empty">{t('catalogueDetail.exerciseNotFound')}</div></div>;
  const history = D.exerciseHistory(data, ex.id);
  const best = D.personalBests(data).get(ex.id);
  const plan = activePlan(data, content);
  const inPlan = plan.program.filter((d) => !hiddenMade(d))
    .map((d) => ({ d, x: effectiveDay(d.key, plan, data).exercises.find((e) => e.name === ex.name) }))
    .filter((r) => r.x);
  const photo = ex && catalogue ? entryFor(ex.name, content.training, catalogue.byId) : null;
  const target = targetFor(ex.name, plan, photo);
  const video = inPlan.map((r) => safeVideo(r.x.video)).find(Boolean);

  const here = Boolean(ex.media) && hasFiles(ex.media, files);
  const picture = exercisePicture({ name: ex.name, entry: photo, media: here ? ex.media : null, training: content.training });

  return (
    <div className="page">
      <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> {t('nav.back')}</button>
      <h1 className="page-title" style={{ marginTop: 4 }}><MoveName name={ex.name} /></h1>
      <p className="page-sub">{tc(ex.muscle_group)}{ex.equipment ? ` · ${tc(ex.equipment)}` : ''}</p>
      <ExercisePicture picture={picture} name={ex.name} />
      {/* What you did with it comes first; what it is comes after. */}
      {best && best.weight_kg > 0 ? (
        <div className="stat-grid">
          <div className="stat"><div className="label">{t('ex.bestSet')}</div><div className="value">{nums(`${best.weight_kg}×${best.reps}`)}</div></div>
          <div className="stat"><div className="label">{t('ex.oneRm')}</div><div className="value">{D.oneRm(best.score)}<span className="unit">{t('home.kg')}</span></div></div>
        </div>
      ) : null}
      <StrengthLevel level={strengthLevel(data, ex, today)} />
      {history.length > 1 ? <ExerciseChart data={data} ex={ex} /> : null}
      <Records rec={records(data, ex.id)} />
      <BodyRecords rec={bodyRecords(data, ex.id)} />
      <AddToWorkout name={ex.name} group={ex.muscle_group} equipment={ex.equipment} />
      <ExerciseTabs
        entry={photo}
        target={target}
        map={target ? <BodyMap primary={target.main} secondary={target.helpers} focus={target.angle} label={t('muscles.mapLabel', { muscles: labels(target.main) })} /> : <BodyMap hit={new Set([ex.muscle_group])} label={t('muscles.mapLabel', { muscles: ex.muscle_group })} />}
        others={<Alternatives key={ex.id} entry={photo} group={ex.muscle_group} catalogue={catalogue} />}
      />
      <OwnMediaEditor key={ex.id} ex={ex} missing={read && Boolean(ex.media) && !here} />
      {inPlan.length ? (
        <div className="card small">
          <div className="muted">{t('exerciseDetail.inYourPlan')}</div>
          {inPlan.map(({ d, x }) => <div key={d.key}>{tc(d.label)}: {nums(`${x.sets} × ${tc(x.reps)}`)}{x.rir ? `, ${repsLeft(x.rir)}` : ''}</div>)}
          {video ? <a href={video} target="_blank" rel="noreferrer" style={{ display: 'inline-block', marginTop: 8 }}><Icon name="video" className="icon" /> {t('exerciseDetail.formVideo')}</a> : null}
        </div>
      ) : null}
      <Ladder name={ex.name} ladders={content.training.progressions} exercises={data.exercises} />
      <div className="section-label">{t('exerciseDetail.history')}</div>
      {history.length ? (
        <div className="list">
          {(all ? history : history.slice(0, RECENT)).map((h) => (
            <Link key={h.workoutId} to={`/history/${h.workoutId}`} className="list-row">
              <div className="grow"><div>{formatDate(h.log_date)}</div><div className="meta">{h.sets.map((s) => nums(`${s.weight_kg}×${s.reps}`)).join(' · ')}</div></div>
              <Icon name="chev" className="icon chev" />
            </Link>
          ))}
          {!all && history.length > RECENT ? <button type="button" className="list-row see-more" onClick={() => setAll(true)}>{t('ex.allSessions', { n: history.length })}</button> : null}
        </div>
      ) : <EmptyState art="chart" title={t('empty.notLogged')} note={t('empty.notLoggedNote')} />}
    </div>
  );
}

/** Strength level vs bodyweight (main barbell lifts only): five steps,
 * the level reached, and how much more lifts the next one. */
function StrengthLevel({ level: s }) {
  if (!s) return null;
  const name = LEVELS[s.level];
  return (
    <div className="card strength-level">
      <div className="row info-head"><span className="muted small">{t('strength.title')}</span><InfoButton title={t('strength.title')}><p>{t('strength.from')}</p></InfoButton></div>
      <div className="row strength-head">
        <strong>{t(`strength.level.${name}`)}</strong>
        <span>{t('strength.ratio', { ratio: s.ratio.toFixed(2) })}</span>
      </div>
      <div className="strength-steps" role="img" aria-label={t('strength.aria', { level: t(`strength.level.${name}`), step: s.level + 1, of: LEVELS.length })}>
        {LEVELS.map((l, i) => <span key={l} className={i <= s.level ? 'on' : ''} />)}
      </div>
      <p className="muted small strength-note">
        {s.next ? t('strength.next', { level: t(`strength.level.${LEVELS[s.next.level]}`), ratio: s.next.ratio, kg: s.next.kg }) : t('strength.top')}
      </p>
    </div>
  );
}

/** Bodyweight and hold bests (T-46): most reps, longest hold. */
function BodyRecords({ rec }) {
  if (!rec) return null;
  const rows = [
    rec.reps ? [t('records.mostReps'), t('records.repsN', { n: rec.reps.n }), rec.reps.date] : null,
    rec.hold ? [t('records.longestHold'), rec.hold.s >= 60 ? `${Math.floor(rec.hold.s / 60)}:${String(rec.hold.s % 60).padStart(2, '0')}` : t('records.holdS', { s: rec.hold.s }), rec.hold.date] : null,
  ].filter(Boolean);
  return (
    <>
      <div className="section-label">{t('records.bodyTitle')}</div>
      <div className="list">
        {rows.map(([label, value, date]) => (
          <div key={label} className="list-row">
            <div className="grow"><div>{tc(label)}</div><div className="meta">{formatDate(date)}</div></div>
            <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{value}</strong>
          </div>
        ))}
      </div>
    </>
  );
}

/** The Records card (F-03): this exercise's bests, from work sets only. */
function Records({ rec }) {
  const [open, setOpen] = useState(false);
  if (!rec) return null;
  const rows = [
    [t('records.heaviest'), t('workout.kg2', { kg: rec.heaviest.kg, reps: rec.heaviest.reps }), rec.heaviest.date],
    rec.e1rm ? [t('records.e1rm'), t('unit.kg', { n: D.oneRm(rec.e1rm.kg) }), rec.e1rm.date, nums(`${rec.e1rm.from.kg} × ${rec.e1rm.from.reps}`)] : null,
    [t('records.bestSet'), t('unit.kg', { n: rec.setVolume.kg }), rec.setVolume.date, nums(`${rec.setVolume.from.kg} × ${rec.setVolume.from.reps}`)],
    [t('records.bestSession'), t('unit.kg', { n: rec.session.kg }), rec.session.date],
  ].filter(Boolean);
  return (
    <>
      <button type="button" className="card tap-card" data-row="records" onClick={() => setOpen(true)}>
        <Icon name="star" className="icon" /><span className="grow"><strong>{t('records.title')}</strong></span>
        <span className="chip">{t('records.heaviestN', { kg: rec.heaviest.kg })}</span><Icon name="chev" className="icon chev" />
      </button>
      {open ? (
      <Sheet title={t('records.title')} onClose={() => setOpen(false)} focusBody>
      <div className="list inset">
        {rows.map(([label, value, date, from]) => (
          <div key={label} className="list-row">
            <div className="grow"><div>{tc(label)}</div><div className="meta">{formatDate(date)}{from ? ` · ${from}` : ''}</div></div>
            <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{value}</strong>
          </div>
        ))}
      </div>
      <details className="card small records-table">
        <summary>{t('records.repMax')}</summary>
        <table>
          <thead><tr><th>{t('records.reps')}</th><th>{t('records.done')}</th><th>{t('records.estimated')}</th></tr></thead>
          <tbody>
            {rec.repMax.map((r) => (
              <tr key={r.reps}><td>{r.reps}</td><td>{r.actual ? t('unit.kg', { n: r.actual.kg }) : '–'}</td><td className="muted">{r.estimated != null ? t('unit.kg', { n: r.estimated }) : '–'}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="muted" style={{ margin: '8px 0 0' }}>{t('records.note')}</p>
      </details>
      </Sheet>
      ) : null}
    </>
  );
}

/** The exercise's chart (UX compare item 15): pick what it shows and how far back. */
function ExerciseChart({ data, ex }) {
  const today = useToday();
  const [metric, setMetric] = useViewState('ex-metric', 'e1rm');
  const [range, setRange] = useViewState('ex-range', 'all');
  const m = CHART_METRICS.includes(metric) ? metric : 'e1rm';
  const r = CHART_RANGES.includes(range) ? range : 'all';
  const points = inRange(exerciseSeries(data, ex.id, m), today, r);
  return (
    <section className="card stack">
      <div className="seg" role="group" aria-label={t('chart.metric')}>
        {CHART_METRICS.map((k) => <button key={k} type="button" className={m === k ? 'on' : ''} aria-pressed={m === k} onClick={() => setMetric(k)}>{t(`chart.m.${k}`)}</button>)}
      </div>
      {points.length < 2 ? <div className="empty small">{t('chart.fewInRange')}</div> : <LineChart points={points} unit={m === 'reps' ? t('chart.reps') : 'kg'} label={t('chart.label', { name: ex.name, what: t(`chart.long.${m}`) })} />}
      <div className="seg" role="group" aria-label={t('chart.range')}>
        {CHART_RANGES.map((k) => <button key={k} type="button" className={r === k ? 'on' : ''} aria-pressed={r === k} onClick={() => setRange(k)}>{t(`chart.r.${k}`)}</button>)}
      </div>
    </section>
  );
}
