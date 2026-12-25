import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';

import { swapLimits } from '../lib/safety.js';
import EmptyState from './EmptyState.jsx';
import Sheet from './Sheet.jsx';
import Icon from './Icon.jsx';
import InfoButton from './InfoButton.jsx';
import LineChart from './LineChart.jsx';
import { formatDate, formatNumber, dateLocale } from '../lib/dates.js';
import { currentGoal } from '../lib/macros.js';
import { sparkLine, strengthMovers } from '../lib/movers.js';
import { bodyBests, bodyMovers, bodyRecordSummary, bodySeries, bodyTracked, totalBodyReps } from '../lib/bodyStrength.js';
import * as D from '../lib/data.js';
import { e1rmSeries, totalVolume, trackedExercises } from '../lib/insights.js';
import { liftBalance, liftsForSize } from '../lib/liftBalance.js';
import { t, tc, nums } from '../lib/i18n.js';
import { firstLoadDates, recordSummary, seriesChange } from '../lib/statsView.js';
import useViewState from './useViewState.js';

/** Stats > Strength: which lifts moved, one lift's chart, then the main
 * lifts and the records behind a tap. */
export default function StatsStrength({ data, today, weightOn }) {
  const tracked = useMemo(() => trackedExercises(data), [data]);
  const [pick, setPick] = useViewState('strength', null);
  const id = (tracked.some((x) => x.id === pick) ? pick : null) ?? tracked[0]?.id;
  const [sheet, setSheet] = useState(/** @type {string | null} */ (null));
  const chart = useRef(/** @type {HTMLElement | null} */ (null));
  const balance = useMemo(() => liftBalance(data, swapLimits(data, today)), [data, today]);
  const size = useMemo(() => (weightOn ? liftsForSize(data, today) : null), [data, today, weightOn]);
  const behind = new Set(balance.pairs.filter((p) => p.advise).map((p) => p.behind)).size;
  const series = id ? e1rmSeries(data, id) : [];
  const bests = [...D.personalBests(data).values()].filter((b) => b.weight_kg > 0)
    .map((b) => ({ ...b, name: data.exercises.find((e) => e.id === b.exercise_id)?.name || 'Exercise' }))
    // Newest first (T-45): what just moved is on top.
    .sort((a, b) => (a.log_date === b.log_date ? a.name.localeCompare(b.name) : a.log_date < b.log_date ? 1 : -1));
  // Nothing lifted with weight yet: bodyweight reps and holds take its place.
  if (!tracked.length && bodyTracked(data).length) return <BodyStrength data={data} today={today} />;
  if (!tracked.length) {
    return (
      <EmptyState art="strength" title={t('stats.strEmptyTitle')} note={t('stats.strEmptyNote')}>
        <Link to="/workout" className="btn"><Icon name="play" /> {t('stats.strEmptyCta')}</Link>
      </EmptyState>
    );
  }
  const noWeight = bodyBests(data);
  const rec = recordSummary(D.personalBests(data).values(), today, 30, firstLoadDates(data.workouts));
  const change = seriesChange(series);
  const movers = strengthMovers(data, today);
  const lifted = Math.round(totalVolume(data));
  const lift = (n) => { setPick(n); setSheet(null); requestAnimationFrame(() => chart.current?.scrollIntoView({ block: 'center' })); };
  return (
    <>
      <Movers movers={movers} onPick={lift} lifting={['gain', 'recomp'].includes(currentGoal(data)?.direction)} />
      <section className="card stack" ref={chart}>
        <label className="field"><span className="sr-only">{t('stats.exercise')}</span>
          <select value={id} onChange={(e) => setPick(Number(e.target.value))}>
            {tracked.map((x) => <option key={x.id} value={x.id}>{tc(x.name)} ({x.sessions})</option>)}
          </select>
        </label>
        {change ? (
          <div>
            <div className="row between" style={{ alignItems: 'baseline' }}><span className="macro-value">{t('stats.totalKg', { kg: D.oneRm(change.now) })}</span>{change.change ? <span className={`chip${change.change > 0 ? ' accent' : ''}`}>{t(change.change > 0 ? 'str.plusKg' : 'str.minusKg', { kg: Math.abs(change.change) })}</span> : null}</div>
            <div className="muted small">{t('stats.e1rm')}</div>
          </div>
        ) : null}
        <LineChart points={series} label={t('str.chartLabel')} />
      </section>
      <div className="list">
        {balance.have.length || size ? (
          <button type="button" className="list-row" data-row="balance" onClick={() => setSheet('balance')}>
            <Icon name="dumbbell" /><span className="grow">{t('str.mainLifts')}</span>
            {behind ? <span className="chip effort">{t('str.behind', { n: behind })}</span> : balance.ready && balance.pairs.every((p) => p.status === 'ok') ? <span className="chip accent">{t('balance.ok')}</span> : null}
            <Icon name="chev" className="icon chev" />
          </button>
        ) : null}
        <button type="button" className="list-row" data-row="records" onClick={() => setSheet('records')}>
          <Icon name="star" /><span className="grow">{t('stats.prs')}</span>
          <span className="meta">{bests.length + noWeight.length}</span>{rec.recent ? <span className="chip accent">{t('str.new', { n: rec.recent })}</span> : null}
          <Icon name="chev" className="icon chev" />
        </button>
      </div>
      {sheet === 'balance' ? (
        <Sheet title={t('str.mainLifts')} onClose={() => setSheet(null)} focusBody>
          <LiftBalance b={balance} />
          {size ? <LiftsForSize s={size} /> : null}
        </Sheet>
      ) : null}
      {sheet === 'records' ? (
        <Sheet title={t('stats.prs')} onClose={() => setSheet(null)} focusBody>
          <p className="small" style={{ margin: '0 0 8px' }}>{[lifted > 0 ? t('str.lifted', { kg: formatNumber(lifted) }) : null, rec.recent ? t('str.newMeans') : null].filter(Boolean).join(' ')}</p>
          <div className="list inset">
            {bests.map((b) => (
              <button key={b.exercise_id} type="button" className="list-row" onClick={() => lift(b.exercise_id)}>
                <div className="grow"><div>{tc(b.name)}</div><div className="meta">{t('str.recMeta', { date: formatDate(b.log_date), kg: D.oneRm(b.score) })}</div></div>
                <strong>{nums(`${b.weight_kg} × ${b.reps}`)}</strong>
              </button>
            ))}
            {/* No-weight moves have no one-rep max to chart here, so they open their own page. */}
            {noWeight.map((b) => (
              <Link key={b.key} to={`/library/${b.id}`} className="list-row">
                <div className="grow"><div>{tc(b.name)}</div><div className="meta">{formatDate(b.date)}</div></div>
                <strong>{amountText(b.measure, b.amount)}</strong>
              </Link>
            ))}
          </div>
        </Sheet>
      ) : null}
    </>
  );
}

/** "32 reps", "1 rep", "75 s". */
const amountText = (measure, n) => t(measure === 'hold' ? 'bstr.s' : n === 1 ? 'bstr.rep' : 'bstr.reps', { n: formatNumber(n) });

/** The Strength tab with no weighted sets yet: bodyweight reps and holds
 * (lib/bodyStrength.js) take the place of the one-rep max. */
function BodyStrength({ data, today }) {
  const tracks = useMemo(() => bodyTracked(data), [data]);
  const [kind, setKind] = useViewState('body-measure', 'reps');
  const [pick, setPick] = useViewState('body-strength', null);
  const measures = ['reps', 'hold'].filter((m) => tracks.some((x) => x.measure === m));
  const measure = measures.includes(kind) ? kind : measures[0];
  const list = tracks.filter((x) => x.measure === measure);
  const cur = list.find((x) => x.key === pick) ?? list[0];
  const series = useMemo(() => bodySeries(data, cur.id, cur.measure), [data, cur.id, cur.measure]);
  const change = seriesChange(series);
  const rec = useMemo(() => bodyRecordSummary(data, today), [data, today]);
  const movers = useMemo(() => bodyMovers(data, today), [data, today]);
  const bests = useMemo(() => bodyBests(data), [data]);
  const reps = useMemo(() => totalBodyReps(data), [data]);
  const [open, setOpen] = useState(false);
  const show = (r) => { setKind(r.measure); setPick(r.key); setOpen(false); };
  const { counts, rows, waiting } = movers;
  const judged = counts.up + counts.held + counts.down;
  return (
    <>
      <section className="card movers" data-card="body-movers">
        <MoversHead>
          <p>{t('movers.how')}</p><p>{t('bstr.moversNote')}</p>
          {waiting ? <p>{t(waiting === 1 ? 'bstr.waitingOne' : 'bstr.waiting', { n: waiting })}</p> : null}
        </MoversHead>
        {!judged ? <p className="muted small" style={{ margin: '6px 0 0' }}>{t('bstr.moversEmpty')}</p> : (
          <>
            <div className="movers-counts" role="group" aria-label={t('bstr.aria', counts)}>
              <div className={counts.up ? 'up' : ''}><strong>{counts.up}</strong><span>{t('movers.up')}</span></div>
              <div><strong>{counts.held}</strong><span>{t('movers.held')}</span></div>
              <div className={counts.down ? 'down' : ''}><strong>{counts.down}</strong><span>{t('movers.down')}</span></div>
            </div>
            <div className="movers-list">
              {rows.slice(0, 5).map((r) => {
                const d = sparkLine(r.spark);
                const by = amountText(r.measure, Math.abs(r.change));
                return (
                  <button key={r.key} type="button" className="mover-row" onClick={() => show(r)}>
                    <span className="grow"><span className="mover-name">{tc(r.name)}</span><span className="meta">{t('bstr.best', { amount: amountText(r.measure, r.now) })}</span></span>
                    {d ? <svg className={`mover-spark ${r.outcome}`} width="60" height="20" viewBox="0 0 60 20" aria-hidden="true"><path d={d} fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg> : null}
                    <span className={`chip${r.outcome === 'up' ? ' accent' : r.outcome === 'down' ? ' effort' : ''}`}><span aria-hidden="true">{OUTCOME_ICON[r.outcome]} </span>{r.outcome === 'held' ? t('movers.held') : <><span className="sr-only">{t(`bstr.sr.${r.outcome}`)} </span>{by}</>}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>
      <section className="card stack" data-card="body-chart">
        {measures.length > 1 ? (
          <div className="seg">
            {measures.map((m) => <button key={m} type="button" className={measure === m ? 'on' : ''} aria-pressed={measure === m} onClick={() => setKind(m)}>{t(`bstr.mode.${m}`)}</button>)}
          </div>
        ) : null}
        <label className="field"><span className="sr-only">{t('stats.exercise')}</span>
          <select value={cur.key} onChange={(e) => setPick(e.target.value)}>
            {list.map((x) => <option key={x.key} value={x.key}>{t('bstr.option', { name: x.name, n: x.sessions })}</option>)}
          </select>
        </label>
        {change ? (
          <div>
            <div className="row between" style={{ alignItems: 'baseline' }}><span className="macro-value">{amountText(cur.measure, change.now)}</span>{change.change ? <span className={`chip${change.change > 0 ? ' accent' : ''}`}>{t(change.change > 0 ? 'bstr.plus' : 'bstr.minus', { amount: amountText(cur.measure, Math.abs(change.change)) })}</span> : null}</div>
            <div className="muted small">{t(cur.measure === 'hold' ? 'bstr.chartHold' : 'bstr.chartReps')}</div>
          </div>
        ) : null}
        <LineChart points={series} unit={cur.measure === 'hold' ? t('bstr.unitS') : t('bstr.unitReps')} label={t(cur.measure === 'hold' ? 'bstr.chartHold' : 'bstr.chartReps')} />
      </section>
      <div className="list">
        <button type="button" className="list-row" data-row="records" onClick={() => setOpen(true)}>
          <Icon name="star" /><span className="grow">{t('bstr.bests')}</span>
          <span className="meta">{rec.total}</span>{rec.recent ? <span className="chip accent">{t('str.new', { n: rec.recent })}</span> : null}
          <Icon name="chev" className="icon chev" />
        </button>
      </div>
      {open ? (
        <Sheet title={t('bstr.bests')} onClose={() => setOpen(false)} focusBody>
          <p className="small" style={{ margin: '0 0 8px' }}>{[reps > 0 ? t('str.repsTotal', { n: formatNumber(reps) }) : null, rec.recent ? t('str.newMeans') : null].filter(Boolean).join(' ')}</p>
          <div className="list inset">
            {bests.map((b) => (
              <button key={b.key} type="button" className="list-row" onClick={() => show(b)}>
                <div className="grow"><div>{tc(b.name)}</div><div className="meta">{t('bstr.meta', { date: formatDate(b.date), kind: t(b.measure === 'hold' ? 'bstr.mode.hold' : 'bstr.mode.reps') })}</div></div>
                <strong>{amountText(b.measure, b.amount)}</strong>
              </button>
            ))}
          </div>
        </Sheet>
      ) : null}
    </>
  );
}

const liftName = (k) => t(`lift.${k}`);
const liftList = (keys) => new Intl.ListFormat(dateLocale(), { type: 'conjunction' }).format(keys.map(liftName));
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Locale digits with a fixed number of decimals. */
const fixed = (n, d = 0) => Number(n).toLocaleString(dateLocale(), { minimumFractionDigits: d, maximumFractionDigits: d });

/** Structural balance (openGym gap 10): main lifts against each other.
 * Never says "do more" of a lift that loads an area the safety check limits. */
function LiftBalance({ b }) {
  // Nothing to say before any main lift is logged; the e1RM chart covers it.
  if (!b.have.length) return null;
  const pct = (n) => fixed(Math.round(n * 100));
  return (
    <section className="balance" data-card="balance">
      <h2 className="section-title" style={{ margin: 0 }}>{t('balance.title')}</h2>
      {!b.ready ? <p className="muted small" style={{ margin: '6px 0 0' }}>{t('balance.waiting', { lifts: liftList(b.missing.slice(0, 2)) })}</p> : (
        <>
          <p className="muted small" style={{ margin: '6px 0 4px' }}>{t('balance.note')}</p>
          <div className="movers-list">
            {b.pairs.map((p, i) => {
              // One plain line per lift that is behind, on its first pair.
              const said = b.pairs.slice(0, i).some((q) => q.advise && q.behind === p.behind);
              const status = p.status === 'apart' ? t('balance.apart')
                : p.advise ? t('balance.behind', { lift: capital(liftName(p.behind)) })
                  : p.behind ? t(p.status === 'low' ? 'balance.below' : 'balance.above') : t('balance.ok');
              const span = Number.isFinite(p.high) ? t('balance.span', { low: pct(p.low), high: pct(p.high) }) : t('balance.spanMin', { low: pct(p.low) });
              return (
                <div key={p.key} className="balance-row">
                  <div className="row between">
                    <span className="grow"><span className="mover-name">{t(`balance.pair.${p.key}`)}</span><span className="meta">{t('balance.range', { span })}</span></span>
                    <strong className="balance-pct">{pct(p.ratio)}%</strong>
                    <span className={`chip${p.advise ? ' effort' : ''}`}>{status}</span>
                  </div>
                  {p.advise && !said ? <p className="small balance-line">{t('balance.line', { a: liftName(p.a), b: liftName(p.b), pct: pct(p.ratio), span, lift: liftName(p.behind) })}</p> : null}
                </div>
              );
            })}
          </div>
          {b.missing.length ? <p className="muted small" style={{ margin: '6px 0 0' }}>{t('balance.more', { lifts: liftList(b.missing) })}</p> : null}
        </>
      )}
    </section>
  );
}

/** Lifts as a share of body weight (openGym gap 11), from the latest weigh-in. */
function LiftsForSize({ s }) {
  return (
    <section className="balance" data-card="size">
      <h2 className="section-title" style={{ margin: 0 }}>{t('size.title')}</h2>
      <div className="movers-list" style={{ marginTop: 6 }}>
        {s.rows.map((r) => (
          <div key={r.key} className="mover-row size-row">
            <span className="grow"><span className="mover-name">{tc(r.name)}</span><span className="meta">{t('size.meta', { kg: D.oneRm(r.kg) })}</span></span>
            <strong>{t('size.times', { n: fixed(r.times, 2) })}</strong>
          </div>
        ))}
      </div>
      <p className="muted small" style={{ margin: '6px 0 0' }}>{t('size.note', { kg: fixed(s.bw, 1) })}</p>
    </section>
  );
}

const OUTCOME_ICON = { up: '▲', held: '=', down: '▼' };

/** The movers' title, its window, and an "i" for how it is counted. */
function MoversHead({ children }) {
  return (
    <div className="row between info-head"><h2 className="section-title" style={{ margin: 0 }}>{t('movers.title')}</h2>
      <InfoButton title={t('stats.howCounted')}>{children}</InfoButton>
      <span className="muted small">{t('movers.window')}</span></div>
  );
}

/** Lifts that moved: the last 4 weeks against the 4 before (charts step 3).
 * On a cut, holding strength is the win, so "held" is said kindly. */
function Movers({ movers, onPick, lifting }) {
  const { counts, rows, waiting } = movers;
  const judged = counts.up + counts.held + counts.down;
  if (!judged) {
    return <section className="card"><h2 className="section-title" style={{ margin: 0 }}>{t('movers.title')}</h2><p className="muted small" style={{ margin: '6px 0 0' }}>{t('movers.empty')}</p></section>;
  }
  const top = rows.slice(0, 5);
  return (
    <section className="card movers">
      <MoversHead>
        <p>{t('movers.how')}</p><p>{t('movers.e1rmIs')}</p>
        {lifting ? null : <p>{t('movers.cutNote')}</p>}
        {waiting ? <p>{t('movers.waiting', { n: waiting })}</p> : null}
      </MoversHead>
      <div className="movers-counts" role="group" aria-label={t('movers.aria', counts)}>
        <div className={counts.up ? 'up' : ''}><strong>{counts.up}</strong><span>{t('movers.up')}</span></div>
        <div><strong>{counts.held}</strong><span>{t('movers.held')}</span></div>
        <div className={counts.down ? 'down' : ''}><strong>{counts.down}</strong><span>{t('movers.down')}</span></div>
      </div>
      <div className="movers-list">
        {top.map((r) => {
          const d = sparkLine(r.spark);
          return (
            <button key={r.exercise_id} type="button" className="mover-row" onClick={() => onPick(r.exercise_id)} aria-label={t(`movers.rowAria.${r.outcome}`, { name: r.name, kg: Math.abs(r.kg), now: D.oneRm(r.now) })}>
              <span className="grow"><span className="mover-name">{tc(r.name)}</span><span className="meta">{t('movers.e1rm', { kg: D.oneRm(r.now) })}</span></span>
              {d ? <svg className={`mover-spark ${r.outcome}`} width="60" height="20" viewBox="0 0 60 20" aria-hidden="true"><path d={d} fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg> : null}
              <span className={`chip${r.outcome === 'up' ? ' accent' : r.outcome === 'down' ? ' effort' : ''}`}>{OUTCOME_ICON[r.outcome]} {r.outcome === 'held' ? t('movers.held') : t('movers.kg', { kg: Math.abs(r.kg) })}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

