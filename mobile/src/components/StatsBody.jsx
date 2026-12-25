import { useState } from 'react';
import { Link } from 'react-router';

import Icon from './Icon.jsx';
import InfoButton from './InfoButton.jsx';
import LineChart from './LineChart.jsx';
import Sheet from './Sheet.jsx';
import WeighInSheet from './WeighInSheet.jsx';
import WeightChart from './WeightChart.jsx';
import WeightPace from './WeightPace.jsx';
import { TREND_DAYS, watchTrends } from '../lib/activity.js';
import { bodySummary, THIN_WEEK, weeklyAverages } from '../lib/bodyStats.js';
import { dayMonth, formatDate, formatNumber } from '../lib/dates.js';
import { t, tc } from '../lib/i18n.js';
import { weightVs } from '../lib/insights.js';
import { currentGoal, macroTargets, profileOf } from '../lib/macros.js';
import { measuredBurn } from '../lib/measuredBurn.js';
import { milestones } from '../lib/milestones.js';
import { paceStatus } from '../lib/pace.js';
import { adviceKey, goalLeftKey, goalProgress, statusGood } from '../lib/progress.js';
import { celebratesWeightLoss } from '../lib/safety.js';
import { content } from '../store/useData.js';

const flat = (c) => Math.abs(c) < 0.05;
/** "▼ 0.4": the arrow is the sign, and it is read out in words. */
const changeText = (c) => `${flat(c) ? '=' : c > 0 ? '▲' : '▼'} ${Math.abs(c).toFixed(1)}`;
const changeAria = (c) => t(flat(c) ? 'body.same' : c > 0 ? 'body.up' : 'body.down', { kg: Math.abs(c).toFixed(1) });

/** Where the app's estimate sits against the measured range. */
function modelSide(b) {
  if (b.diff == null || (b.model >= b.low && b.model <= b.high)) return 'in';
  return Math.sign(b.diff) === 1 ? 'high' : 'low';
}

/** Measured maintenance (BI-13), its own card under the week: what this
 * month's meals and weight say you burn, as a range, beside the app's own
 * estimate. In a goal's first 2 weeks it says why the scale moves fast
 * instead (Body review: "Early weight change"). Hidden with calories,
 * under 18, with a safety limit on, and in Ramadan. */
function BurnBlock({ data, today }) {
  const model = macroTargets(data, content.nutrition, today)?.tdee ?? null;
  const b = measuredBurn(data, content.nutrition.meal_slots, today, model);
  if (!b.ready && b.reason === 'hidden') return null;
  if (!b.ready && b.reason === 'water') {
    return (
      <section className="card">
        <div className="row info-head"><strong>{t('body.early')}</strong><InfoButton title={t('body.early')}><p>{t('body.earlyNote')}</p></InfoButton></div>
        <p className="muted small" style={{ margin: '4px 0 0' }}>{t('body.earlyShort')}</p>
      </section>
    );
  }
  // Not ready: Overview > More lists what it still needs.
  if (!b.ready) return null;
  const lo = Math.min(b.low, b.model ?? b.low) - 150;
  const hi = Math.max(b.high, b.model ?? b.high) + 150;
  const pos = (v) => `${((v - lo) / (hi - lo)) * 100}%`;
  const off = modelSide(b);
  return (
    <section className="card">
      <div className="row between info-head"><strong>{t('burn.title')}</strong><InfoButton title={t('burn.title')}><p>{t('burn.note', { days: b.days, eaten: formatNumber(b.eaten) })}</p></InfoButton><span className="muted small">{t('burn.window')}</span></div>
      <div className="burn-num">{t('burn.range', { low: formatNumber(b.low), high: formatNumber(b.high) })}</div>
      <div className="burn-bar" role="img" aria-label={t('burn.aria', { low: b.low, high: b.high, model: b.model ?? '' })}>
        <span className="burn-range" style={{ insetInlineStart: pos(b.low), width: `calc(${pos(b.high)} - ${pos(b.low)})` }} />
        {b.model ? <span className="burn-model" style={{ insetInlineStart: pos(b.model) }} /> : null}
      </div>
      {b.model ? <p className="small" style={{ margin: '6px 0 0' }}>{t(`burn.model.${off}`, { model: formatNumber(b.model), n: formatNumber(Math.abs(b.diff)) })}</p> : null}
    </section>
  );
}

/** The newest week's average against the week right before it, when that one
 * has weigh-ins too (one number a week, which a
 * salty day can't swing). Tapped, it lists every week; thin weeks are faint. */
function ThisWeek({ data, today, good }) {
  const [open, setOpen] = useState(false);
  const weeks = weeklyAverages(data.body_logs, today, data);
  const last = weeks[0];
  if (!last) return null;
  const name = last.current ? t('body.thisWeek') : t('wavg.week', { date: dayMonth(last.week) });
  return (
    <>
      <button type="button" className="card tap-card" onClick={() => setOpen(true)}>
        <span className="grow"><strong>{tc(name)}</strong><span className="muted small">{t('body.average', { kg: last.avg.toFixed(1) })}</span></span>
        {last.change != null ? <span className={`chip wavg-chg${good(last.change) ? ' accent' : ''}`} role="img" aria-label={changeAria(last.change)}>{changeText(last.change)}</span> : null}
        <Icon name="chev" className="icon chev" />
      </button>
      {open ? (
        <Sheet title={t('wavg.title')} onClose={() => setOpen(false)} focusBody>
          <div className="wavg-list">
            {weeks.map((w) => (
              <div key={w.week} className={`wavg-row${w.thin ? ' thin' : ''}`}>
                <div className="grow"><div>{w.current ? t('body.thisWeek') : t('wavg.week', { date: dayMonth(w.week) })}</div><div className="meta">{t(w.n === 1 ? 'wavg.countOne' : 'wavg.count', { n: w.n })}</div></div>
                <strong className="wavg-kg">{t('wchart.kg', { kg: w.avg.toFixed(1) })}</strong>
                {w.change == null ? <span className="chip wavg-chg" aria-label={t('wavg.noChange')}>{t('wavg.dash')}</span> : <span className={`chip wavg-chg${good(w.change) ? ' accent' : ''}`} role="img" aria-label={changeAria(w.change)}>{changeText(w.change)}</span>}
              </div>
            ))}
          </div>
          {weeks.length < 2 ? <p className="muted small">{t('body.oneWeek')}</p> : null}
          {weeks.some((w) => w.thin) ? <p className="muted small" style={{ margin: '8px 0 0' }}>{t('body.thinNote', { n: THIN_WEEK })}</p> : null}
        </Sheet>
      ) : null}
    </>
  );
}

const METRICS = [
  { k: 'steps', icon: 'steps', tone: 'steps', label: 'watch.steps', sub: 'body.stepsSub', small: 'body.stepsUnit', f: (v) => formatNumber(Math.round(v)), unit: 'steps' },
  { k: 'sleep', icon: 'moon', tone: 'sleep', label: 'watch.sleep', sub: 'body.sleepSub', small: 'body.sleepUnit', f: (v) => t('body.hours', { n: v.toFixed(1) }), unit: 'h' },
  { k: 'rhr', icon: 'heart', tone: 'heart', label: 'body.hr', sub: 'body.hrSub', small: 'body.hrUnit', f: (v) => `${Math.round(v)}`, unit: 'bpm' },
];

/** Steps, sleep and resting heart rate from Health Connect as three 7-day
 * averages; each opens its 30-day chart. Hidden when Health Connect is off
 * (watch data is always optional). */
function Activity({ data, today }) {
  const tr = watchTrends(data.health_daily, today);
  const [pick, setPick] = useState(null);
  if (!data.settings?.health?.enabled) return null;
  const m = pick ? METRICS.find((x) => x.k === pick) : null;
  const s = pick ? tr[pick] : null;
  return (
    <>
      <div className="section-head"><h2 className="section-title">{t('body.activity')}</h2><span className="muted small">{t('body.dailyAvg')}</span></div>
      <div className="metric-tiles">
        {METRICS.map((x) => (
          <button key={x.k} type="button" className="bento-tile" onClick={() => setPick(x.k)}>
            <Icon name={x.icon} className={`icon tone-${x.tone}`} />
            <span className="metric-v">{tr[x.k]?.avg != null ? x.f(tr[x.k].avg) : t('wavg.dash')}</span>
            <span className="bento-label">{t(x.small)}</span>
          </button>
        ))}
      </div>
      {m ? (
        <Sheet title={t(m.label)} onClose={() => setPick(null)} focusBody>
          {s ? (
            <>
              <div className="muted small">{t(m.sub)} · {t('watch.window', { n: TREND_DAYS })}</div>
              <LineChart points={s.points} unit={tc(m.unit)} label={t(m.label)} summary={t('watch.days', { n: s.points.length })} />
            </>
          ) : <p className="muted small">{t('body.metricEmpty', { name: t(m.label).toLowerCase() })}</p>}
          <p className="muted small" style={{ margin: '8px 0 0' }}>{t('watch.note')}</p>
        </Sheet>
      ) : null}
    </>
  );
}

/** One row of the list at the end: a name, its last value and the way in. */
function BodyRow({ to, icon, title, value }) {
  return <Link to={to} className="list-row"><Icon name={icon} /><div className="grow">{tc(title)}</div>{value ? <span className="meta">{value}</span> : null}<Icon name="chev" className="icon chev" /></Link>;
}

/** Stats > Body: the weight with three tags (change, to go, pace), then the
 * chart. The sentences about pace sit behind the "i"; only a pace that needs
 * doing something about stays on the page. */
export default function StatsBody({ data, update, today }) {
  const [logging, setLogging] = useState(false);
  const p = profileOf(data);
  const goalLow = p.goal_weight_low_kg;
  const goalHigh = p.goal_weight_high_kg;
  const s = bodySummary(data);
  const goal = currentGoal(data);
  const sign = { gain: 1, lose: -1 }[goal?.direction || 'lose'] || 0;
  const vs = weightVs(data, today);
  const n = data.body_logs.length;
  const lastWaist = [...data.body_logs].reverse().find((b) => b.waist_cm != null);
  const photos = (data.progress_photos || []).length;
  const prog = goalProgress(data.body_logs, goal, today);
  const pace = prog ? paceStatus(data.body_logs, goal, prog, today) : null;
  // Losing or gaining too fast is never green (progress.js changeGood).
  const good = (c) => !flat(c) && Math.sign(c) === sign && pace?.status !== 'fast';
  const paceOk = pace ? statusGood(prog.mode, pace.status) : false;
  // Reached says the same as the "to go" tag, so it adds no third one.
  const paceTag = pace && pace.status !== 'reached';
  const act = pace && ['fast', 'drifting'].includes(pace.status);

  return (
    <>
      {logging ? <WeighInSheet data={data} update={update} today={today} measures onClose={() => setLogging(false)} /> : null}
      <section className="card">
        <div className="row between">
          {s.current == null ? <h2 className="section-title" style={{ margin: 0 }}>{t('body.progress')}</h2> : (
            <div>
              <h2 className="sr-only">{t('body.progress')}</h2>
              <div className="body-num">{s.current}<span className="unit">{t('home.kg')}</span></div>
              <div className="row info-head"><span className="muted small">{s.currentDate === today ? t('home.today') : formatDate(s.currentDate)}</span>
              {prog || vs ? (
                <InfoButton title={t('body.paceTitle')}>
                  {s.change != null ? <p>{t('body.fromStart', { kg: s.start })}</p> : null}
                  {vs ? <p>{t(vs.kg < 0 ? 'stats.vsWeightDown' : vs.kg > 0 ? 'stats.vsWeightUp' : 'stats.vsWeightSame', { kg: Math.abs(vs.kg), date: formatDate(vs.date), from: vs.from, now: vs.now })}</p> : null}
                  {prog ? <WeightPace data={data} goal={goal} p={prog} today={today} /> : null}
                </InfoButton>
              ) : null}
              </div>
            </div>
          )}
          <button type="button" className="btn small log-btn" onClick={() => setLogging(true)}><Icon name="plus" /> {t('body.log')}</button>
        </div>
        {s.current == null ? (
          <p className="muted small" style={{ margin: '10px 0 0' }}>{t('body.firstLog')}</p>
        ) : (
          <>
            <div className="body-goal">
              {s.change != null ? <span className={`chip${good(s.change) ? ' accent' : ''}`}><span aria-hidden="true">{t('body.totalTag', { change: changeText(s.change) })}</span><span className="sr-only">{t('body.totalAria', { change: changeAria(s.change), kg: s.start })}</span></span> : null}
              {s.toGoal != null ? <span className={`chip${s.toGoal === 0 && !s.past ? ' accent' : ''}`}>{t(goalLeftKey({ left_kg: s.toGoal, past: s.past }), { kg: s.toGoal })}</span> : null}
              {paceTag ? <span className={`chip${paceOk ? ' accent' : act ? ' effort' : ''}`}>{t(`goal.tag.${pace.status}`)}</span> : null}
            </div>
            {act ? <p className="small" style={{ margin: '10px 0 0' }}>{pace.range.high != null ? <strong>{t('pace.range', { low: Math.max(0, pace.range.low), high: pace.range.high })}. </strong> : null}{t(adviceKey(prog.mode, pace.status), { n: 1 })}</p> : null}
            <WeightChart logs={data.body_logs} today={today} goalLow={goalLow} goalHigh={goalHigh} marks={milestones(prog, today, { since: goal?.set_on, celebrate: celebratesWeightLoss(data, today) })?.marks} />
          </>
        )}
      </section>
      {n ? <ThisWeek data={data} today={today} good={good} /> : null}
      <BurnBlock data={data} today={today} />
      <Activity data={data} today={today} />
      <div className="list body-more">
        <BodyRow to="/photos" icon="camera" title={t('body.photos')} value={photos ? formatNumber(photos) : null} />
        <BodyRow to="/stats/body/measurements" icon="tape" title={t('body.measTitle')} value={lastWaist ? t('body.waistLast', { cm: lastWaist.waist_cm }) : null} />
        <BodyRow to="/stats/body/weigh-ins" icon="scale" title={t('body.histTitle')} value={n ? formatNumber(n) : null} />
      </div>
    </>
  );
}
