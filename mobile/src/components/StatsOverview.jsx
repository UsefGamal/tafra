import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import BodyScores from './BodyScores.jsx';
import { Readiness } from './DataHealth.jsx';
import Icon from './Icon.jsx';
import MealWeek from './MealWeek.jsx';
import { KeptChart, KeptMini, WeeksChart } from './OverviewCharts.jsx';
import PauseSheet from './PauseSheet.jsx';
import Ring from './Ring.jsx';
import Sheet from './Sheet.jsx';
import Switch from './Switch.jsx';
import useViewState from './useViewState.js';
import YearHeatmap from './YearHeatmap.jsx';
import { bento } from '../lib/bento.js';
import * as D from '../lib/data.js';
import { formatDate, formatNumber, fromISO, dateLocale } from '../lib/dates.js';
import { nextDue } from '../lib/fitnessTest.js';
import { t, tc } from '../lib/i18n.js';
import { weekStreaks, yearGrid } from '../lib/insights.js';
import { macroTargets } from '../lib/macros.js';
import { monthOf, recapMonths } from '../lib/monthRecap.js';
import { keptHeadline, keptWhileCutting, weeklyDays } from '../lib/overview.js';
import { questsOn } from '../lib/quests.js';
import { customTiles, moveTile, resetTiles, tileHidden, tileOrder, toggleTile, wideTile } from '../lib/statsTiles.js';
import { celebratesWeightLoss } from '../lib/safety.js';
import { activeDays } from '../lib/statsView.js';
import { content } from '../store/useData.js';

/** The fitness test's row: when the next one is due (lib/fitnessTest.js). */
function FitnessTestRow({ data, today }) {
  const due = nextDue(data, today, content.training.fitness_test.every_days, content.training.fitness_test.items);
  const meta = due.status === 'never' ? t('ftest.statsMeta') : due.status === 'due' ? t('ftest.statsDue', { date: formatDate(due.last) }) : t('ftest.statsLater', { n: due.days });
  return (
    <Link to="/stats/fitness-test" className="list-row">
      <Icon name="medal" />
      <div className="grow"><div>{t('ftest.title')}</div><div className="meta" style={due.status === 'due' ? { color: 'var(--accent)' } : undefined}>{meta}</div></div>
      <Icon name="chev" className="icon chev" />
    </Link>
  );
}

/** "▼ 1.8": the arrow is the sign, so the number stays short. */
const arrowed = (v) => <>{v ? <><span aria-hidden="true">{v > 0 ? '▲ ' : '▼ '}</span><span className="sr-only">{t(v > 0 ? 'bento.up' : 'bento.down')} </span></> : null}{formatNumber(Math.abs(v))}</>;

/** A small number tile: a link, a button or plain text. */
function Tile({ label, value, unit, sub, tone, wide, to, onClick }) {
  const cls = `bento-tile${wide ? ' wide' : ''}`;
  const inner = (
    <>
      <span className="bento-label">{tc(label)}</span>
      <span className={`bento-value${tone ? ` ${tone}` : ''}`}>{value}{unit ? <span className="of"> {tc(unit)}</span> : null}</span>
      {sub ? <span className="bento-label">{tc(sub)}</span> : null}
    </>
  );
  if (to) return <Link to={to} className={cls}>{inner}</Link>;
  if (onClick) return <button type="button" className={cls} onClick={onClick}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}

/** The week card: the ring, whether the week is kept, and the streak tag.
 * Tapped, it opens the 12 weeks. */
function WeekCard({ s, onOpen }) {
  const kept = Boolean(s.need) && !(s.done < s.need);
  const title = s.paused ? t('week.paused') : kept ? t('week.kept') : t('week.open');
  return (
    <button type="button" className={`bento-tile wide week-card${s.paused ? ' paused' : ''}`} onClick={onOpen}>
      <span className="week-ring">
        <Ring value={s.need ? s.done / s.need : 0} size={68} stroke={11} />
        {kept && !s.paused ? <Icon name="check" className="icon" /> : <span aria-hidden="true">{s.paused ? <Icon name="pause" className="icon" /> : t('bento.ringShort', { done: s.done, need: s.need })}</span>}
      </span>
      <span className="grow">
        <span className="week-title">{tc(title)}</span>
        <span className="bento-label">{kept || s.paused ? t(s.done === 1 ? 'week.dayOne' : 'week.days', { n: s.done }) : t('week.daysOf', { n: s.done, need: s.need })}</span>
      </span>
      {s.weeks > 0 ? <span className="chip accent"><Icon name="bolt" className="icon" /> <span className="sr-only">{t('tiles.streak')} </span>{t(s.weeks === 1 ? 'week.streakOne' : 'week.streak', { n: s.weeks })}</span> : null}
    </button>
  );
}

/** The top of Overview: the week, then four numbers. Tiles with nothing to
 * show step aside; hold them, or More > Edit tiles, to choose. */
function Tiles({ data, b, tabs, onTab, onWeek, onEdit }) {
  const go = (tab) => (tabs.includes(tab) ? () => onTab(tab) : undefined);
  const bySets = !b.week.total && b.week.sets > 0;
  const body = b.bodyBest;
  const tile = {
    streak: questsOn(data) ? () => <WeekCard s={b.streak} onOpen={onWeek} /> : null,
    week: (wide) => (bySets
      ? <Tile wide={wide} to="/history" label={t('bento.weekSets')} value={formatNumber(b.week.sets)} unit={t(b.week.sets === 1 ? 'bento.unitSet' : 'bento.unitSets')} sub={b.week.reps ? t('bento.reps', { reps: formatNumber(b.week.reps) }) : null} />
      : <Tile wide={wide} to="/history" label={t('bento.week')} value={formatNumber(b.week.total)} unit={t('bento.unitKg')} sub={t('bento.thisWeek')} />),
    weight: b.weight != null || b.sinceStart != null
      ? (wide) => <Tile wide={wide} onClick={go('body')} label={t('bento.weight')} value={arrowed(b.weight ?? b.sinceStart)} unit={t('bento.unitKg')} sub={t(b.weight != null ? 'bento.days30' : 'bento.sinceStart')} />
      : null,
    sleep: b.sleepH != null ? (wide) => <Tile wide={wide} onClick={go('body')} label={t('bento.sleep')} value={formatNumber(b.sleepH)} unit={t('bento.unitH')} sub={t('bento.sleepSub')} tone="sleep" /> : null,
    best: b.best
      ? (wide) => <Tile wide={wide} onClick={go('strength')} label={t('bento.best')} value={formatNumber(b.best.kg)} unit={t('bento.unitKg')} sub={tc(b.best.name)} />
      : body ? (wide) => <Tile wide={wide} onClick={go('strength')} label={t(body.reps ? 'bento.bestReps' : 'bento.bestHold')} value={formatNumber(body.reps ?? body.hold)} unit={t(body.reps ? 'bento.unitReps' : 'bento.unitS')} sub={tc(body.name)} /> : null,
  };
  const keys = tileOrder(data).filter((k) => !tileHidden(data, k) && tile[k]);
  const wide = wideTile(keys);
  // Choose your tiles (lib/statsTiles.js): hold the tiles.
  const hold = useRef(0);
  const from = useRef(null);
  const held = useRef(false);
  const startHold = (e) => { clearTimeout(hold.current); held.current = false; from.current = { x: e.clientX, y: e.clientY }; hold.current = window.setTimeout(() => { held.current = true; onEdit(); }, 550); };
  const stopHold = () => clearTimeout(hold.current);
  // The click after a hold must not open the tile under the sheet.
  const eatClick = (e) => { if (held.current) { e.preventDefault(); e.stopPropagation(); held.current = false; } };
  useEffect(() => () => clearTimeout(hold.current), []);
  return (
    <div className="bento" role="group" aria-label={t('bento.title')} onPointerDown={startHold} onPointerUp={stopHold} onPointerLeave={stopHold} onPointerCancel={stopHold} onPointerMove={(e) => { if (from.current && Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) > 8) stopHold(); }} onClickCapture={eatClick} onContextMenu={(e) => e.preventDefault()}>
      {keys.map((k) => <Fragment key={k}>{tile[k](k === wide)}</Fragment>)}
    </div>
  );
}

/** Show, hide and reorder the Stats tiles (the week tile always stays). */
function TilesSheet({ data, update, empty = [], onClose }) {
  return (
    <Sheet title={t('tiles.title')} onClose={onClose}>
      <div className="list">
        {tileOrder(data).map((k, i, all) => {
          const on = !tileHidden(data, k);
          const name = t(`tiles.${k}`);
          return (
            <div key={k} className="list-row layout-row">
              <button type="button" className="grow layout-show" role="switch" aria-checked={on} disabled={k === 'week'} onClick={() => update((d) => toggleTile(d, k))}>
                <Switch on={on} />
                <span>{tc(name)}{empty.includes(k) ? <span className="meta" style={{ display: 'block' }}>{t('tiles.empty')}</span> : null}</span>
              </button>
              <button type="button" className="icon-btn" disabled={i === 0} aria-label={t('layout.up', { name })} onClick={() => update((d) => moveTile(d, k, -1))}><Icon name="chev" className="icon layout-up" /></button>
              <button type="button" className="icon-btn" disabled={i === all.length - 1} aria-label={t('layout.down', { name })} onClick={() => update((d) => moveTile(d, k, 1))}><Icon name="chev" className="icon layout-down" /></button>
            </div>
          );
        })}
      </div>
      <p className="muted small" style={{ margin: '8px 4px 0' }}>{t('tiles.note')}</p>
      {customTiles(data) ? <button type="button" className="btn ghost small" onClick={() => update(resetTiles)}>{t('tiles.reset')}</button> : null}
    </Sheet>
  );
}

/** The count behind the title, or both sides when neither wins and nothing just held. */
const keptTag = (c, outcome) => (c[outcome] ? t(`ov.keptTag.${outcome}`, { n: c[outcome] }) : t('ov.keptTag.mixed', { up: c.up, down: c.down }));

/** Training days a week, with the pause under it when there is a streak to keep. */
function Weeks({ data, today, weeks, onPause }) {
  const byWeek = useMemo(() => weeklyDays(data, today), [data, today]);
  const pausable = questsOn(data) && (weeks.current > 0 || weeks.week.paused);
  return (
    <>
      <WeeksChart weeks={byWeek} />
      {pausable ? (
        <div className="row between pause-row">
          <span className="muted small">{t(!weeks.week.paused ? 'pause.hint' : weeks.week.done >= weeks.week.need ? 'pause.keptNow' : 'pause.pausedNow')}</span>
          <button type="button" className="btn ghost small" onClick={onPause}>{t('pause.open')}</button>
        </div>
      ) : null}
    </>
  );
}

/** Stats > Overview: the week, four numbers, four scores and one chart; each
 * opens its detail. Everything else waits under More. */
export default function StatsOverview({ data, update, today, tabs, onTab }) {
  const [sheet, setSheet] = useState(null);
  const close = () => setSheet(null);
  const [more, setMore] = useViewState('ov-more', false);
  const weightOn = D.moduleOn(data, 'weight') && data.safety?.hide_weight !== true;
  const b = useMemo(() => bento(data, today, { weightOn }), [data, today, weightOn]);
  const weeks = weekStreaks(data, today);
  const grid = useMemo(() => yearGrid(data, today), [data, today]);
  // Hidden weight stays hidden here too: this chart is about losing it.
  const kept = useMemo(() => (weightOn ? keptWhileCutting(data, today) : null), [data, today, weightOn]);
  const navigate = useNavigate();
  const mealsOn = D.moduleOn(data, 'meals');
  const protein = mealsOn ? macroTargets(data, content.nutrition, today)?.protein : null;
  const recaps = useMemo(() => recapMonths(data, today, content.nutrition.meal_slots.length), [data, today]);
  const weekCard = questsOn(data) && !tileHidden(data, 'streak');
  const weeksEl = <Weeks data={data} today={today} weeks={weeks} onPause={() => setSheet('pause')} />;
  const weeksCard = (
    <section className="card">
      <div className="row between"><strong>{t('ov.weeksTitle')}</strong><span className="muted small">{t('ov.weeksSub')}</span></div>
      {weeksEl}
    </section>
  );
  // Praise for losing only where losing is the plan and safe (lib/safety.js).
  const cheer = celebratesWeightLoss(data, today);
  const head = kept ? keptHeadline(kept) : null;
  const empty = [!questsOn(data) && 'streak', b.weight == null && b.sinceStart == null && 'weight', b.sleepH == null && 'sleep', !b.best && !b.bodyBest && 'best'].filter(Boolean);
  return (
    <>
      <Tiles data={data} b={b} tabs={tabs} onTab={onTab} onWeek={() => setSheet('week')} onEdit={() => setSheet('tiles')} />
      <BodyScores data={data} today={today} />
      {kept ? (
        <button type="button" className="card kept-card" onClick={() => setSheet('kept')}>
          <span className="row between"><strong>{t(`ov.kept.${head.outcome}${head.losing && cheer ? '' : 'Only'}`)}</strong><span className={`chip${head.outcome === 'up' ? ' accent' : head.outcome === 'down' ? ' effort' : ''}`}>{keptTag(kept.counts, head.outcome)}</span></span>
          <KeptMini kept={kept} outcome={head.outcome} />
        </button>
      ) : weeksCard}
      <button type="button" className="list-row more-row" aria-expanded={more} aria-controls="ov-more" onClick={() => setMore((v) => !v)}>
        <span className="grow">{t('ov.more')}</span><Icon name="chev" className={`icon chev${more ? ' open' : ''}`} />
      </button>
      {more ? (
        <div id="ov-more">
          <div className="list">
            <Link to="/history" className="list-row"><Icon name="calendar" /><div className="grow">{t('stats.history')}</div><span className="meta">{formatNumber(data.workouts.length)}</span><Icon name="chev" className="icon chev" /></Link>
            <FitnessTestRow data={data} today={today} />
            {/* Monthly recap (trendy pack): story cards for last month and this month so far. */}
            {recaps.map((m) => (
              <Link key={m} to={`/recap/${m}`} className="list-row recap-link">
                <Icon name="star" className="icon" />
                <span className="grow">{t(m === monthOf(today) ? 'recap.entrySoFar' : 'recap.entry', { month: fromISO(`${m}-01`).toLocaleDateString(dateLocale(), { month: 'long' }) })}</span>
                <Icon name="chev" className="icon chev" />
              </Link>
            ))}
            {update ? <button type="button" className="list-row" onClick={() => setSheet('tiles')}><Icon name="gear" /><span className="grow">{t('tiles.edit')}</span><Icon name="chev" className="icon chev" /></button> : null}
          </div>
          {kept && !weekCard ? weeksCard : null}
          <section className="card">
            <div className="row between"><strong>{t('stats.consistency')}</strong><span className="muted small">{t('stats.last6')}</span></div>
            <div className="row between" style={{ alignItems: 'baseline', margin: '4px 0 12px' }}>
              <span className="macro-value" style={{ fontSize: 'calc(var(--fs-t1) * var(--ts))' }}>{t('stats.days', { n: activeDays(data.workouts, today) })}</span>
              {questsOn(data) ? <span className="muted small">{t('stats.best', { n: weeks.longest })}</span> : null}
            </div>
            <YearHeatmap grid={grid} />
          </section>
          {/* The meals' last 7 days, moved here from Meals (red-team 3b); a day opens it on Meals. */}
          {mealsOn ? <MealWeek data={data} slots={content.nutrition.meal_slots} today={today} protein={protein} date={null} onPick={(d) => navigate(`/meals?date=${d}`)} /> : null}
          <Readiness data={data} today={today} />
        </div>
      ) : null}
      {sheet === 'week' ? <Sheet title={t('ov.weeksTitle')} onClose={close}>{weeksEl}</Sheet> : null}
      {sheet === 'pause' ? <PauseSheet data={data} update={update} today={today} onClose={close} /> : null}
      {sheet === 'tiles' && update ? <TilesSheet data={data} update={update} empty={empty} onClose={close} /> : null}
      {sheet === 'kept' && kept ? (
        <Sheet title={t('ov.keptTitle')} onClose={close} focusBody>
          <p className="small" style={{ margin: '0 0 8px' }}>{t('ov.keptLine', { kg: kept.weight.change, up: kept.counts.up, held: kept.counts.held, down: kept.counts.down })}</p>
          <KeptChart kept={kept} />
          <p className="muted small" style={{ margin: '6px 0 0' }}>{t('ov.keptNote')}</p>
        </Sheet>
      ) : null}
    </>
  );
}
