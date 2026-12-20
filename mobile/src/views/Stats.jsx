import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import BodyMap from '../components/BodyMap.jsx';
import BodyScores from '../components/BodyScores.jsx';
import WeighInSheet from '../components/WeighInSheet.jsx';
import WeightPace from '../components/WeightPace.jsx';
import { goalProgress } from '../lib/progress.js';
import { milestones } from '../lib/milestones.js';
import { celebratesWeightLoss, swapLimits } from '../lib/safety.js';
import EmptyState from '../components/EmptyState.jsx';
import Sheet from '../components/Sheet.jsx';
import { customTiles, moveTile, resetTiles, tileHidden, tileOrder, toggleTile } from '../lib/statsTiles.js';
import PauseSheet from '../components/PauseSheet.jsx';
import HoloCard from '../components/HoloCard.jsx';
import Icon from '../components/Icon.jsx';
import LineChart from '../components/LineChart.jsx';
import MealWeek from '../components/MealWeek.jsx';
import { KeptChart, WeeksChart } from '../components/OverviewCharts.jsx';
import { Readiness } from '../components/DataHealth.jsx';
import WeightChart from '../components/WeightChart.jsx';
import YearHeatmap from '../components/YearHeatmap.jsx';
import { badges } from '../lib/achievements.js';
import { nextDue } from '../lib/fitnessTest.js';
import { addDays, dayMonth, formatDate, formatNumber, fromISO, LOCALE, weekStart } from '../lib/dates.js';
import { currentGoal, macroTargets, profileOf } from '../lib/macros.js';
import { measuredBurn } from '../lib/measuredBurn.js';
import { sparkLine, strengthMovers } from '../lib/movers.js';
import { lastTwoWeeks, THIN_WEEK, weeklyAverages, weightSummary } from '../lib/bodyStats.js';
import { AVG_WEEKS, muscleVolume } from '../lib/muscleVolume.js';
import { keptWhileCutting, weeklyDays } from '../lib/overview.js';
import { bento } from '../lib/bento.js';
import { bodyBests, bodyMovers, bodyRecordSummary, bodySeries, bodyTracked, totalBodyReps } from '../lib/bodyStrength.js';
import * as D from '../lib/data.js';
import { monthOf, recapMonths } from '../lib/monthRecap.js';
import { e1rmSeries, totalVolume, trackedExercises, weekStreaks, weightVs, yearGrid } from '../lib/insights.js';
import { liftBalance, liftsForSize } from '../lib/liftBalance.js';
import { entryFor } from '../lib/catalogue.js';
import { trainedGroups, GROUP16, GROUPS16, groupsOfTarget, groupStats, recoverDays, recoveryOf } from '../lib/muscleGroups.js';
import { CARDIO_GUIDE_MIN, cardioMinutes, sessionLoads, WORKED_LOAD } from '../lib/sessionLoad.js';
import { cardioKm } from '../lib/setPlan.js';
import { readiness, recoveryExtraDays, TREND_DAYS, watchTrends } from '../lib/activity.js';
import { useCatalogue } from '../store/catalogue.js';
import { t } from '../lib/i18n.js';
import { activePlan } from '../lib/plan.js';
import { doneThisWeek, GUIDE, muscleRows, plannedThisWeek } from '../lib/weeklySets.js';
import { activeDays, BADGE_FILTERS, badgeCounts, badgeSections, badgeState, daysSince, firstLoadDates, groupStatus, groupVolume, latestBadge, recordSummary, seriesChange, SPECIAL_BADGES, statsTabs } from '../lib/statsView.js';
import { questsOn } from '../lib/quests.js';
import { content, useData } from '../store/useData.js';
import PullRefresh from '../components/PullRefresh.jsx';
import { healthSettings, syncHealth } from '../store/phoneSync.js';
import { isNative } from '../store/native.js';
import { useToday } from '../store/today.js';
import useViewState from '../components/useViewState.js';

// Body map volume shades, matched to the 10-20 guide (BI-17): fainter is
// fewer sets; the legend names each step, so shade is never the only cue.
const BAND_FILL = { none: null, low: 'color-mix(in srgb, var(--accent) 30%, transparent)', good: 'color-mix(in srgb, var(--accent) 65%, transparent)', high: 'var(--accent)' };
const MODES = [['volume', 'Volume'], ['recovery', 'Recovery']];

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

/** +0.4 / −1.3 / 0: a real minus sign, and a plus so a gain reads as one. */
const signed = (v) => `${v > 0 ? '+' : v < 0 ? '\u2212' : ''}${formatNumber(Math.abs(v))}`;

/** Bento (Dec 2026, trendy round 2): Overview opens on one grid of flat
 * tiles of mixed sizes: kg lifted this week by day, the week streak ring,
 * the heaviest set, sleep and weight change. Tiles with nothing to show
 * step aside; each that has more opens it. */
function Bento({ data, update, today, onTab }) {
  const weightOn = D.moduleOn(data, 'weight') && data.safety?.hide_weight !== true;
  const b = useMemo(() => bento(data, today, { weightOn }), [data, today, weightOn]);
  // A week with no kg (bodyweight, holds) counts work sets instead of saying "No sets yet".
  const bySets = !b.week.total && b.week.sets > 0;
  const perDay = bySets ? b.week.setsPerDay : b.week.perDay;
  const max = Math.max(...perDay, 1);
  const bestOf = b.best || b.bodyBest;
  const ring = b.streak.need ? Math.min(1, b.streak.done / b.streak.need) : 0;
  const C = 2 * Math.PI * 40;
  const quests = questsOn(data);
  const shown = (k) => !tileHidden(data, k);
  // A reps or hold best is short: only the heaviest set's tile stands tall.
  const tall = !customTiles(data) && quests && b.best && b.sleepH != null;
  // A lone half tile would leave a hole: it takes the full row.
  const halves = [quests && shown('streak'), Boolean(bestOf) && shown('best'), b.sleepH != null && shown('sleep')].filter(Boolean).length;
  const lone = halves === 1 ? ' wide' : '';
  const tiles = {
    week: (
      <Link to="/history" className="bento-tile wide">
        <span className="bento-label">{t(bySets ? 'bento.weekSets' : 'bento.week')}</span>
        {bySets ? (
          <>
            <span className="bento-value">{formatNumber(b.week.sets)}<span className="of"> {t(b.week.sets === 1 ? 'bento.unitSet' : 'bento.unitSets')}</span></span>
            <span className="bento-label">{b.week.reps ? t(b.week.sessions === 1 ? 'bento.setsRepsOne' : 'bento.setsReps', { n: b.week.sessions, reps: formatNumber(b.week.reps) }) : t(b.week.sessions === 1 ? 'bento.setsSubOne' : 'bento.setsSub', { n: b.week.sessions })}</span>
          </>
        ) : <span className="bento-value">{b.week.total ? t('bento.kg', { n: b.week.total.toLocaleString(LOCALE) }) : t('bento.none')}</span>}
        <span className="bento-bars" aria-hidden="true">
          {perDay.map((v, i) => <i key={b.week.days[i]} className={b.week.days[i] === today ? 'today' : undefined} style={{ '--h': `${Math.max(v || b.week.setsPerDay[i] ? 12 : 4, Math.round((v / max) * 100))}%`, '--i': i }} />)}
        </span>
      </Link>
    ),
    streak: quests ? (
        <div className={`bento-tile${tall ? ' tall' : ''}${lone}${b.streak.paused ? ' paused' : ''}`}>
          <span className="bento-label">{t('bento.streak')}</span>
          <span className="bento-value">{b.streak.weeks}</span>
          <span className="bento-label">{t(b.streak.weeks === 1 ? 'bento.weekOne' : 'bento.weeks')}</span>
          <svg className="bento-ring" viewBox="0 0 100 100" role="img" aria-label={b.streak.paused ? t('pause.pausedNow') : t('bento.ring', { done: b.streak.done, need: b.streak.need })}>
            <circle cx="50" cy="50" r="40" fill="none" stroke="var(--surface3)" strokeWidth="10" />
            <circle cx="50" cy="50" r="40" fill="none" stroke="var(--accent-stroke)" strokeWidth="10" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - ring)} transform="rotate(-90 50 50)" />
            <text x="50" y="57" textAnchor="middle" className="bento-ring-t">{b.streak.paused ? t('bento.paused') : b.streak.need && b.streak.done >= b.streak.need ? t('bento.kept') : t('bento.ringShort', { done: b.streak.done, need: b.streak.need })}</text>
          </svg>
        </div>
      ) : null,
    best: b.best ? (
        <div className={`bento-tile${lone}`}>
          <span className="bento-label">{t('bento.best')}</span>
          <span className="bento-value">{formatNumber(b.best.kg)}<span className="of"> {t('bento.unitKg')}</span></span>
          {b.best.name ? <span className="bento-label">{b.best.name}</span> : null}
        </div>
      ) : b.bodyBest ? (
        <div className={`bento-tile${lone}`}>
          <span className="bento-label">{t(b.bodyBest.reps ? 'bento.bestReps' : 'bento.bestHold')}</span>
          <span className="bento-value">{formatNumber(b.bodyBest.reps ?? b.bodyBest.hold)}<span className="of"> {t(b.bodyBest.reps ? 'bento.unitReps' : 'bento.unitS')}</span></span>
          {b.bodyBest.name ? <span className="bento-label">{b.bodyBest.name}</span> : null}
        </div>
      ) : null,
    sleep: b.sleepH != null ? (
        <div className={`bento-tile${lone}`}>
          <span className="bento-label">{t('bento.sleep')}</span>
          <span className="bento-value sleep">{formatNumber(b.sleepH)}<span className="of"> {t('bento.unitH')}</span></span>
          <span className="bento-label">{t('bento.sleepSub')}</span>
        </div>
      ) : null,
    weight: (b.weight != null || b.sinceStart != null) && onTab ? (
        <button type="button" className="bento-tile wide" onClick={() => onTab('body')}>
          {b.weight != null ? (
            <>
              <span className="bento-label">{t('bento.weight')}</span>
              <span className="bento-value">{signed(b.weight)}<span className="of"> {t('bento.unitKg')}</span></span>
              {b.sinceStart != null ? <span className="bento-label">{t('bento.sinceStart', { kg: signed(b.sinceStart) })}</span> : null}
            </>
          ) : (
            <>
              <span className="bento-label">{t('bento.sinceStartTitle')}</span>
              <span className="bento-value">{signed(b.sinceStart)}<span className="of"> {t('bento.unitKg')}</span></span>
            </>
          )}
        </button>
      ) : null,
  };
  // Choose your tiles (lib/statsTiles.js): hold the tiles, or Edit tiles.
  const [editing, setEditing] = useState(false);
  const hold = useRef(0);
  const from = useRef(null);
  const held = useRef(false);
  const startHold = (e) => { clearTimeout(hold.current); held.current = false; from.current = { x: e.clientX, y: e.clientY }; hold.current = window.setTimeout(() => { held.current = true; setEditing(true); }, 550); };
  const stopHold = () => clearTimeout(hold.current);
  // The click after a hold must not open the tile under the sheet.
  const eatClick = (e) => { if (held.current) { e.preventDefault(); e.stopPropagation(); held.current = false; } };
  useEffect(() => () => clearTimeout(hold.current), []);
  return (
    <>
      <div className="bento" role="group" aria-label={t('bento.title')} onPointerDown={startHold} onPointerUp={stopHold} onPointerLeave={stopHold} onPointerCancel={stopHold} onPointerMove={(e) => { if (from.current && Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) > 8) stopHold(); }} onClickCapture={eatClick} onContextMenu={(e) => e.preventDefault()}>
        {tileOrder(data).filter(shown).map((k) => <Fragment key={k}>{tiles[k]}</Fragment>)}
      </div>
      {update ? <button type="button" className="btn ghost small bento-edit" onClick={() => setEditing(true)}><Icon name="gear" /> {t('tiles.edit')}</button> : null}
      {editing && update ? <TilesSheet data={data} update={update} empty={Object.keys(tiles).filter((k) => !tiles[k])} onClose={() => setEditing(false)} /> : null}
    </>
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
              <button type="button" className="grow layout-show" aria-pressed={on} disabled={k === 'week'} onClick={() => update((d) => toggleTile(d, k))}>
                <span className={`check${on ? ' on' : ''}`}>{on ? <Icon name="check" /> : null}</span>
                <span>{name}{empty.includes(k) ? <span className="meta" style={{ display: 'block' }}>{t('tiles.empty')}</span> : null}</span>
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

/** The shared header: the four body scores, consistency with the calendar folded
 * away, and the two links. */
function Summary({ data, update, today, onTab }) {
  const [pausing, setPausing] = useState(false);
  const grid = useMemo(() => yearGrid(data, today), [data, today]);
  const weeks = weekStreaks(data, today);
  const days = activeDays(data.workouts, today);
  const byWeek = useMemo(() => weeklyDays(data, today), [data, today]);
  const kept = useMemo(() => keptWhileCutting(data, today), [data, today]);
  // The meals' last 7 days, moved here from Meals (red-team 3b); a day opens it on Meals.
  const navigate = useNavigate();
  const mealsOn = D.moduleOn(data, 'meals');
  const protein = mealsOn ? macroTargets(data, content.nutrition, today)?.protein : null;
  const recaps = useMemo(() => recapMonths(data, today, content.nutrition.meal_slots.length), [data, today]);
  return (
    <>
      <Bento data={data} update={update} today={today} onTab={onTab} />
      <BodyScores data={data} today={today} />
      {/* Monthly recap (trendy pack): story cards for last month and this month so far. */}
      {recaps.length ? (
        <div className="recap-links">
          {recaps.map((m) => (
            <Link key={m} to={`/recap/${m}`} className="list-row recap-link">
              <Icon name="star" className="icon" />
              <span className="grow">{t(m === monthOf(today) ? 'recap.entrySoFar' : 'recap.entry', { month: fromISO(`${m}-01`).toLocaleDateString(LOCALE, { month: 'long' }) })}</span>
              <Icon name="chev" className="icon chev" />
            </Link>
          ))}
        </div>
      ) : null}
      {questsOn(data) && (weeks.current > 0 || weeks.week.paused) ? (
        <div className="row between pause-row">
          <span className="muted small">{t(!weeks.week.paused ? 'pause.hint' : weeks.week.done >= weeks.week.need ? 'pause.keptNow' : 'pause.pausedNow')}</span>
          <button type="button" className="btn ghost small" onClick={() => setPausing(true)}>{t('pause.open')}</button>
        </div>
      ) : null}
      {pausing ? <PauseSheet data={data} update={update} today={today} onClose={() => setPausing(false)} /> : null}
      <Readiness data={data} today={today} />
      <section className="card">
        <div className="row between"><strong>{t('ov.weeksTitle')}</strong><span className="muted small">{t('ov.weeksSub')}</span></div>
        <WeeksChart weeks={byWeek} />
      </section>
      {kept ? (
        <section className="card">
          <div className="row between"><strong>{t('ov.keptTitle')}</strong><span className="muted small">{t('ov.keptSub')}</span></div>
          <p className="small" style={{ margin: '4px 0 8px' }}>{t('ov.keptLine', { kg: kept.weight.change, up: kept.counts.up, held: kept.counts.held, down: kept.counts.down })}</p>
          <KeptChart kept={kept} />
          <p className="muted small" style={{ margin: '6px 0 0' }}>{t('ov.keptNote')}</p>
        </section>
      ) : null}
      {mealsOn ? <MealWeek data={data} slots={content.nutrition.meal_slots} today={today} protein={protein} date={null} onPick={(d) => navigate(`/meals?date=${d}`)} /> : null}
      <details className="card consistency">
        <summary>
          <div className="grow">
            <div className="row between"><strong>{t('stats.consistency')}</strong><span className="muted small">{t('stats.last6')}</span></div>
            <div className="row between" style={{ alignItems: 'baseline', marginTop: 4 }}>
              <span className="macro-value" style={{ fontSize: 'calc(var(--fs-t1) * var(--ts))' }}>{t('stats.days', { n: days })}</span>
              {questsOn(data) ? <span className="muted small">{t('stats.best', { n: weeks.longest })}</span> : null}
            </div>
            <div className="small" style={{ color: 'var(--accent)', marginTop: 2 }}>{t('stats.showCalendar')} <Icon name="chev" className="icon inline chev" /></div>
          </div>
        </summary>
        <div style={{ marginTop: 12 }}><YearHeatmap grid={grid} /></div>
      </details>
      <div className="list">
        <Link to="/history" className="list-row"><Icon name="calendar" /><div className="grow"><div>{t('stats.history')}</div><div className="meta">{t('stats.historyMeta', { n: data.workouts.length })}</div></div><Icon name="chev" className="icon chev" /></Link>
        <FitnessTestRow data={data} today={today} />
      </div>
    </>
  );
}

// Colour roles (LF-3, LF-6): blue = recovering, green = ready, amber = needs work; never red, so ready and untrained don't hinge on red-green vision.
const STATUS_FILL = { recovering: 'var(--blue)', ready: 'var(--accent)', untrained: 'var(--orange)', none: null };
const LEGEND = {
  volume: [['high', BAND_FILL.high, 'mvol.lg.high'], ['good', BAND_FILL.good, 'mvol.lg.good'], ['low', BAND_FILL.low, 'mvol.lg.low'], ['none', null, 'stats.lg.none']],
  recovery: [['ready', STATUS_FILL.ready, 'stats.st.ready'], ['recovering', STATUS_FILL.recovering, 'stats.st.recovering'], ['untrained', STATUS_FILL.untrained, 'stats.st.untrained'], ['none', null, 'stats.st.none']],
};
const STATUS_ICON = { ready: 'check', recovering: 'timer', untrained: 'alert', none: 'minus' };

function Legend({ mode }) {
  return (
    <div className="legend" role="list">
      {LEGEND[mode].map(([k, c, label]) => (
        <span key={k} className="legend-item" role="listitem"><i style={{ background: c || 'var(--surface3)' }} />{t(label)}</span>
      ))}
    </div>
  );
}

function Muscles({ data, today }) {
  const [kept, setMode] = useViewState('muscle-mode', 'volume');
  // "Untrained" was its own mode; the Recovery list marks those groups too.
  const mode = kept === 'recovery' || kept === 'untrained' ? 'recovery' : 'volume';
  const [group, setGroup] = useViewState('muscle-group', null);
  // The 16 groups (BeFit item 17), read from every set logged: an
  // exercise's main muscles count in full, its helpers by half.
  const groupsOf = useGroupsOf(data);
  const { catalogue } = useCatalogue();
  // Intervals, home workouts, cardio and padel count as light sets (sessionLoad.js).
  const stats = useMemo(() => {
    const T = activePlan(data, content);
    const entryOf = catalogue ? (name) => entryFor(name, T, catalogue.byId) : undefined;
    const loadsOf = (w) => sessionLoads(w, T, entryOf).map((l) => ({ groups: groupsOfTarget(l.target), sets: l.sets }));
    return groupStats(data, groupsOf, today, 7, loadsOf, WORKED_LOAD);
  }, [data, groupsOf, today, catalogue]);
  // A short night or a raised resting heart rate (watch, when worn) keeps
  // muscles recovering a day longer.
  const ready = data.settings?.health?.enabled ? readiness(data.health_daily, today) : null;
  const extra = recoveryExtraDays(ready);
  const vol = useMemo(() => {
    const T = activePlan(data, content);
    return muscleVolume(data, T, today, catalogue ? (name) => entryFor(name, T, catalogue.byId) : undefined);
  }, [data, today, catalogue]);
  const GROUPS = GROUPS16.map((g) => g.key);
  const last = Object.fromEntries(GROUPS.map((g) => [g, stats[g].last]));
  const status = Object.fromEntries(GROUPS.map((g) => [g, groupStatus(recoveryOf(last[g], today, extra, stats[g].lastSets), last[g])]));
  const fill = Object.fromEntries(GROUPS.map((g) => [g, mode === 'volume' ? BAND_FILL[vol.groups[g].band] : STATUS_FILL[status[g]]]));
  const pick = (g) => setGroup(group === g ? null : g);
  return (
    <>
      <section className="card">
        <div className="seg" style={{ marginBottom: 12 }}>
          {MODES.map(([k]) => <button key={k} type="button" className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{t(`stats.mode.${k}`)}</button>)}
        </div>
        <BodyMap fine groupFill={fill} label={t(`stats.cap.${mode}`)} onPick={pick} />
        <Legend mode={mode} />
        <p className="muted small" style={{ textAlign: 'center', margin: '8px 0 0' }}>{t(`stats.cap.${mode}`)}</p>
      </section>

      {mode === 'volume' ? <><MuscleWeeks vol={vol} group={group} onPick={pick} /><CardioWeek data={data} today={today} />{group ? <section className="card"><GroupExercises data={data} group={group} groupsOf={groupsOf} /></section> : null}<WeeklySets data={data} today={today} /></> : null}

      {mode === 'recovery' ? (
        <section className="card">
          <h2 className="section-title" style={{ margin: '0 0 8px' }}>{t('stats.recoveryTitle')}</h2>
          {extra ? <p className="small" style={{ margin: '0 0 8px' }}><Icon name="moon" className="icon inline" /> {t('stats.recoveryLonger', { why: ready.reasons.join(' and ') })}</p> : null}
          <div className="list inset">
            {GROUPS.map((g) => {
              const ago = daysSince(last[g], today);
              return (
                <button key={g} type="button" className={`list-row${group === g ? ' on' : ''}`} onClick={() => pick(g)} aria-expanded={group === g}>
                  <span className={`status-dot st-${status[g]}`}><Icon name={STATUS_ICON[status[g]]} className="icon" /></span>
                  <div className="grow"><div>{GROUP16[g].label}</div><div className="meta">{status[g] === 'recovering' ? t(Math.round(stats[g].lastSets) === 1 ? 'stats.recoveringSet' : 'stats.recoveringSets', { n: Math.round(stats[g].lastSets), d: Math.max(1, recoverDays(stats[g].lastSets) + extra - (daysSince(last[g], today) || 0)) }) : t(`stats.st.${status[g]}`)}</div></div>
                  <span className="muted small">{ago == null ? t('stats.never') : ago === 0 ? t('stats.todayShort') : t('stats.daysAgo', { n: ago })}</span>
                </button>
              );
            })}
          </div>
          {group ? <GroupExercises data={data} group={group} groupsOf={groupsOf} /> : <p className="muted small" style={{ margin: '10px 4px 0' }}>{t('stats.tapGroup')}</p>}
        </section>
      ) : null}

    </>
  );
}

/** Cardio and sport minutes this week (cardio, padel, intervals) against
 * the 150-minute guide. They also count on the map as light sets. */
function CardioWeek({ data, today }) {
  const from = weekStart(today, data);
  const mins = cardioMinutes(data.workouts, from, today);
  const last = cardioMinutes(data.workouts, addDays(from, -7), addDays(from, -1));
  if (!mins && !last) return null;
  return (
    <section className="card">
      <div className="row between"><h2 className="section-title" style={{ margin: 0 }}>{t('cardio.title')}</h2><span className="muted small" style={{ whiteSpace: 'nowrap' }}>{t('stats.thisWeek')}</span></div>
      <div className="row between" style={{ alignItems: 'baseline', marginTop: 6 }}>
        <span className="macro-value" style={{ fontSize: 'calc(var(--fs-t1) * var(--ts))' }}>{t('cardio.min', { n: mins })}</span>
        <span className="muted small">{t('cardio.guide', { n: CARDIO_GUIDE_MIN })}</span>
      </div>
      <div className="progress" style={{ marginTop: 8 }} role="img" aria-label={t('cardio.aria', { n: mins, guide: CARDIO_GUIDE_MIN })}><span style={{ transform: `scaleX(${Math.min(1, mins / CARDIO_GUIDE_MIN)})` }} /></div>
      <p className="muted small" style={{ margin: '6px 0 0' }}>{t('cardio.note', { last })}</p>
      {cardioKm(data.workouts, from, today) > 0 ? <p className="muted small" style={{ margin: '2px 0 0' }}>{t('cardioLog.weekKm', { n: cardioKm(data.workouts, from, today) })}</p> : null}
    </section>
  );
}

const VOL_SCALE = 25; // the bar's full width, in sets a week

/** Sets a week per group (BI-17): the 4-week average as the bar, this
 * week so far as a hollow tick, the 10-20 guide as the shaded band. */
function MuscleWeeks({ vol, group, onPick }) {
  const rows = GROUPS16.filter((g) => vol.groups[g.key].avg || vol.groups[g.key].soFar);
  const idle = GROUPS16.filter((g) => !vol.groups[g.key].avg && !vol.groups[g.key].soFar);
  const pct = (n) => `${Math.min(100, (n / VOL_SCALE) * 100)}%`;
  return (
    <section className="card">
      <div className="row between"><h2 className="section-title" style={{ margin: 0 }}>{t('mvol.title')}</h2><span className="muted small" style={{ whiteSpace: 'nowrap' }}>{t('mvol.window', { n: vol.weeks || AVG_WEEKS })}</span></div>
      <p className="muted small" style={{ margin: '4px 0 10px' }}>{vol.ready ? t('mvol.sub', { low: GUIDE.low, high: GUIDE.high }) : t('mvol.notReady')}</p>
      <div className="mvol-list">
        {rows.map((g) => {
          const v = vol.groups[g.key];
          return (
            <button key={g.key} type="button" className={`mvol-row${group === g.key ? ' on' : ''}`} onClick={() => onPick(g.key)}
              aria-label={t('mvol.rowAria', { group: g.label, avg: v.avg, now: v.soFar, state: t(`mvol.band.${v.band}`) })}>
              <span className="mvol-name">{g.label}</span>
              <span className="mvol-bar" aria-hidden="true">
                <span className="wset-guide" style={{ insetInlineStart: pct(GUIDE.low), width: `${((GUIDE.high - GUIDE.low) / VOL_SCALE) * 100}%` }} />
                {vol.ready ? <span className={`mvol-avg b-${v.band}`} style={{ width: pct(v.avg) }} /> : null}
                {v.soFar ? <span className="mvol-now" style={{ insetInlineStart: `calc(${pct(v.soFar)} - 1px)` }} /> : null}
              </span>
              <span className="mvol-num" aria-hidden="true">{vol.ready ? v.avg : t('wavg.dash')}<small>{t(`mvol.band.${v.band}`)}</small></span>
            </button>
          );
        })}
      </div>
      <div className="chart-key" style={{ marginTop: 8 }}>
        <span><i className="key-line" aria-hidden="true" />{t('mvol.keyAvg')}</span>
        <span><i className="key-tick" aria-hidden="true" />{t('mvol.keyNow')}</span>
        <span><i className="key-band" aria-hidden="true" />{t('mvol.keyGuide', { low: GUIDE.low, high: GUIDE.high })}</span>
      </div>
      {idle.length ? <p className="muted small" style={{ margin: '6px 0 0' }}>{t('mvol.idle', { list: idle.map((g) => g.label).join(', ') })}</p> : null}
      {vol.skipped ? <p className="muted small" style={{ margin: '6px 0 0' }}>{t('mvol.skipped', { n: vol.skipped })}</p> : null}
    </section>
  );
}

const SCALE = 25; // the bar's full width, in sets
const BAND_TONE = { none: 'var(--faint)', low: 'var(--warn)', good: 'var(--accent)', high: 'var(--warn)' };

/** Hard sets this week (E4-S19), as six groups that open to their muscles
 * with the 10-20 guide. The set-counting rules are weeklySets.js's. */
function WeeklySets({ data, today }) {
  const T = activePlan(data, content);
  const done = doneThisWeek(data, T, today);
  const planned = plannedThisWeek(data, T, today);
  const rows = muscleRows(done.muscles, planned.muscles);
  const groups = groupVolume(rows, GUIDE);
  const low = rows.filter((r) => r.band === 'low' || r.band === 'none').map((r) => r.label);
  const pct = (n) => `${Math.min(100, (n / SCALE) * 100)}%`;
  return (
    <section className="card">
      <div className="row between"><h2 className="section-title" style={{ margin: 0 }}>{t('stats.volTitle')}</h2><span className="muted small" style={{ whiteSpace: 'nowrap' }}>{t('stats.thisWeek')}</span></div>
      <p className="muted small" style={{ margin: '4px 0 12px' }}>{t('stats.volSub')}</p>
      {groups.map((g) => (
        <details key={g.group} className="vol-group">
          <summary>
            <div className="grow">
              <div className="row between"><strong>{g.group}</strong><span className={`chip${g.state === 'on_track' ? ' accent' : ' warn'}`}>{t('stats.planChip', { state: t(`stats.state.${g.state}`) })}</span></div>
              <div className="progress" style={{ marginTop: 8 }}><span style={{ transform: `scaleX(${g.planned ? Math.min(1, g.done / g.planned) : g.done ? 1 : 0})` }} /></div>
              <div className="muted small" style={{ marginTop: 4 }}>{t('stats.groupDone', { done: g.done, planned: g.planned })}</div>
            </div>
            <Icon name="chev" className="icon chev" />
          </summary>
          <div className="wsets">
            {g.muscles.map((r) => (
              <div key={r.key} className="wset-row">
                <span>{r.label}</span>
                <div role="img" className="wset-bar" aria-label={t('wsets.rowLabel', { muscle: r.label, done: r.done, planned: r.planned })}>
                  <span className="wset-guide" style={{ insetInlineStart: pct(GUIDE.low), width: `${((GUIDE.high - GUIDE.low) / SCALE) * 100}%` }} />
                  <span className="wset-plan" style={{ width: pct(r.planned), borderColor: BAND_TONE[r.band] }} />
                  <span className="wset-done" style={{ width: pct(r.done) }} />
                </div>
                <span aria-hidden="true" className="muted small" style={{ textAlign: 'end' }}>{t('wsets.count', { done: r.done, planned: r.planned })}</span>
              </div>
            ))}
          </div>
        </details>
      ))}
      <details className="how-counted">
        <summary>{t('stats.howCounted')}</summary>
        <p className="muted small">{t('stats.guide', { low: GUIDE.low, high: GUIDE.high })}</p>
        <p className="muted small">{t('stats.countNote')}</p>
        <p className="muted small">{t('wsets.legend')}</p>
      </details>
      {low.length ? <p className="small" style={{ margin: '6px 0 0' }}>{t('wsets.lowPlan', { list: low.join(', '), low: GUIDE.low })}</p> : null}
      {done.unknown ? <p className="muted small" style={{ margin: '6px 0 0' }}>{t('wsets.unknown', { n: done.unknown })}</p> : null}
    </section>
  );
}

/** A group's exercises, most recently trained first; each opens its page
 * with the same-muscle replacements. */
/** An exercise id -> its main and helper groups, looked up once each. */
function useGroupsOf(data) {
  const { catalogue } = useCatalogue();
  return useMemo(() => {
    const byId = new Map(data.exercises.map((e) => [e.id, e]));
    const memo = new Map();
    return (id) => {
      if (!memo.has(id)) {
        const e = byId.get(id);
        memo.set(id, trainedGroups(e, content.training, e && catalogue ? entryFor(e.name, content.training, catalogue.byId) : null));
      }
      return memo.get(id);
    };
  }, [data.exercises, catalogue]);
}

function GroupExercises({ data, group, groupsOf }) {
  const last = new Map();
  for (const w of data.workouts) for (const st of w.sets) if (!last.has(st.exercise_id) || w.log_date > last.get(st.exercise_id)) last.set(st.exercise_id, w.log_date);
  const list = data.exercises.filter((e) => groupsOf(e.id).main.includes(group))
    .sort((a, b) => (last.get(b.id) || '').localeCompare(last.get(a.id) || '') || a.name.localeCompare(b.name)).slice(0, 12);
  return (
    <div className="list" style={{ marginTop: 12, background: 'var(--surface2)' }}>
      {list.map((e) => (
        <Link key={e.id} to={`/library/${e.id}`} className="list-row">
          <div className="grow"><div>{e.name}</div><div className="meta">{last.get(e.id) ? t('stats.lastOn', { date: formatDate(last.get(e.id)) }) : t('stats.notDoneYet')}</div></div>
          <Icon name="chev" className="icon chev" />
        </Link>
      ))}
    </div>
  );
}

function Strength({ data, today, weightOn }) {
  const tracked = useMemo(() => trackedExercises(data), [data]);
  const [pick, setPick] = useViewState('strength', null);
  const id = (tracked.some((x) => x.id === pick) ? pick : null) ?? tracked[0]?.id;
  const series = id ? e1rmSeries(data, id) : [];
  const bests = [...D.personalBests(data).values()]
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
  const rec = recordSummary(D.personalBests(data).values(), today, 30, firstLoadDates(data.workouts));
  const change = seriesChange(series);
  const movers = strengthMovers(data, today);
  const lifted = Math.round(totalVolume(data));
  return (
    <>
      <div className="tile-grid">
        <div className="stat-tile macro"><div className="stat-tile-label">{t('stats.prs')}</div><div className="macro-value">{rec.total}</div></div>
        <div className="stat-tile macro"><div className="stat-tile-label">{t('stats.newPrs')}</div><div className="macro-value" style={{ color: rec.recent ? 'var(--accent)' : undefined }}>{rec.recent}</div></div>
        {lifted > 0 ? <div className="stat-tile macro wide"><div className="stat-tile-label">{t('stats.totalLifted')}</div><div className="macro-value">{t('stats.totalKg', { kg: formatNumber(lifted) })}</div></div> : null}
      </div>
      <Movers movers={movers} onPick={setPick} lifting={['gain', 'recomp'].includes(currentGoal(data)?.direction)} />
      <section className="card stack">
        {change ? (
          <div>
            <div className="row between"><strong>{tracked.find((x) => x.id === id)?.name}</strong>{change.change ? <span className="small" style={{ color: change.change > 0 ? 'var(--accent)' : 'var(--muted)' }}>{change.change > 0 ? '+' : ''}{change.change} kg</span> : null}</div>
            <div className="macro-value">{Math.round(change.now)} kg</div>
            <div className="muted small">{t('stats.e1rm')}</div>
          </div>
        ) : null}
        <label className="field"><span>{t('stats.exercise')}</span>
          <select value={id} onChange={(e) => setPick(Number(e.target.value))}>
            {tracked.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.sessions})</option>)}
          </select>
        </label>
        <LineChart points={series} label="Estimated one-rep max" />
      </section>
      <LiftBalance data={data} today={today} />
      {weightOn ? <LiftsForSize data={data} /> : null}
      {/* The full A-Z list is one tap away (charts step 3): the movers above answer "what's changing". */}
      <details className="records-all">
        <summary><h2 className="section-title" style={{ margin: 0 }}>{t('movers.allRecords', { n: bests.length })}</h2><Icon name="chev" className="icon chev" /></summary>
        <div className="list">
          {bests.map((b) => (
            <button key={b.exercise_id} type="button" className="list-row" onClick={() => setPick(b.exercise_id)}>
              <div className="grow"><div>{b.name}</div><div className="meta">{formatDate(b.log_date)} · est. 1RM {Math.round(b.score)} kg</div></div>
              <strong>{b.weight_kg} × {b.reps}</strong>
            </button>
          ))}
        </div>
      </details>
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
  const show = (r) => { setKind(r.measure); setPick(r.key); };
  const { counts, rows, waiting } = movers;
  const judged = counts.up + counts.held + counts.down;
  return (
    <>
      <div className="tile-grid">
        <div className="stat-tile macro"><div className="stat-tile-label">{t('bstr.bests')}</div><div className="macro-value">{rec.total}</div></div>
        <div className="stat-tile macro"><div className="stat-tile-label">{t('stats.newPrs')}</div><div className="macro-value" style={{ color: rec.recent ? 'var(--accent)' : undefined }}>{rec.recent}</div></div>
        {reps > 0 ? <div className="stat-tile macro wide"><div className="stat-tile-label">{t('bstr.totalReps')}</div><div className="macro-value">{formatNumber(reps)}</div></div> : null}
      </div>
      <section className="card movers" data-card="body-movers">
        <h2 className="section-title" style={{ margin: 0 }}>{t('movers.title')}</h2>
        {!judged ? <p className="muted small" style={{ margin: '6px 0 0' }}>{t('bstr.moversEmpty')}</p> : (
          <>
            <div className="movers-counts" role="group" aria-label={t('bstr.aria', counts)}>
              <div className="up"><strong>{counts.up}</strong><span>{t('movers.up')}</span></div>
              <div><strong>{counts.held}</strong><span>{t('movers.held')}</span></div>
              <div className="down"><strong>{counts.down}</strong><span>{t('movers.down')}</span></div>
            </div>
            <p className="muted small" style={{ margin: '0 0 4px' }}>{[t('bstr.moversNote'), waiting ? t(waiting === 1 ? 'bstr.waitingOne' : 'bstr.waiting', { n: waiting }) : null].filter(Boolean).join(' ')}</p>
            <div className="movers-list">
              {rows.slice(0, 5).map((r) => {
                const d = sparkLine(r.spark);
                const by = amountText(r.measure, Math.abs(r.change));
                return (
                  <button key={r.key} type="button" className="mover-row" onClick={() => show(r)}>
                    <span className="grow"><span className="mover-name">{r.name}</span><span className="meta">{t('bstr.best', { amount: amountText(r.measure, r.now) })}</span></span>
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
        {change ? (
          <div>
            <div className="row between"><strong>{cur.name}</strong>{change.change ? <span className="small" style={{ color: change.change > 0 ? 'var(--accent)' : 'var(--muted)' }}>{t(change.change > 0 ? 'bstr.plus' : 'bstr.minus', { amount: amountText(cur.measure, Math.abs(change.change)) })}</span> : null}</div>
            <div className="macro-value">{amountText(cur.measure, change.now)}</div>
            <div className="muted small">{t(cur.measure === 'hold' ? 'bstr.chartHold' : 'bstr.chartReps')}</div>
          </div>
        ) : null}
        {measures.length > 1 ? (
          <div className="seg">
            {measures.map((m) => <button key={m} type="button" className={measure === m ? 'on' : ''} aria-pressed={measure === m} onClick={() => setKind(m)}>{t(`bstr.mode.${m}`)}</button>)}
          </div>
        ) : null}
        <label className="field"><span>{t('stats.exercise')}</span>
          <select value={cur.key} onChange={(e) => setPick(e.target.value)}>
            {list.map((x) => <option key={x.key} value={x.key}>{t('bstr.option', { name: x.name, n: x.sessions })}</option>)}
          </select>
        </label>
        <LineChart points={series} unit={cur.measure === 'hold' ? t('bstr.unitS') : t('bstr.unitReps')} label={t(cur.measure === 'hold' ? 'bstr.chartHold' : 'bstr.chartReps')} />
      </section>
      <details className="records-all">
        <summary><h2 className="section-title" style={{ margin: 0 }}>{t('bstr.allBests', { n: bests.length })}</h2><Icon name="chev" className="icon chev" /></summary>
        <div className="list">
          {bests.map((b) => (
            <button key={b.key} type="button" className="list-row" onClick={() => show(b)}>
              <div className="grow"><div>{b.name}</div><div className="meta">{t('bstr.meta', { date: formatDate(b.date), kind: t(b.measure === 'hold' ? 'bstr.mode.hold' : 'bstr.mode.reps') })}</div></div>
              <strong>{amountText(b.measure, b.amount)}</strong>
            </button>
          ))}
        </div>
      </details>
    </>
  );
}

const liftName = (k) => t(`lift.${k}`);
const liftList = (keys) => new Intl.ListFormat(LOCALE, { type: 'conjunction' }).format(keys.map(liftName));
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Locale digits with a fixed number of decimals. */
const fixed = (n, d = 0) => Number(n).toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });

/** Structural balance (openGym gap 10): main lifts against each other.
 * Never says "do more" of a lift that loads an area the safety check limits. */
function LiftBalance({ data, today }) {
  const b = useMemo(() => liftBalance(data, swapLimits(data, today)), [data, today]);
  // Nothing to say before any main lift is logged; the e1RM chart covers it.
  if (!b.have.length) return null;
  const pct = (n) => fixed(Math.round(n * 100));
  return (
    <section className="card balance" data-card="balance">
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
function LiftsForSize({ data }) {
  const s = useMemo(() => liftsForSize(data), [data]);
  if (!s) return null;
  return (
    <section className="card" data-card="size">
      <h2 className="section-title" style={{ margin: 0 }}>{t('size.title')}</h2>
      <div className="movers-list" style={{ marginTop: 6 }}>
        {s.rows.map((r) => (
          <div key={r.key} className="mover-row size-row">
            <span className="grow"><span className="mover-name">{r.name}</span><span className="meta">{t('size.meta', { kg: fixed(Math.round(r.kg)) })}</span></span>
            <strong>{t('size.times', { n: fixed(r.times, 2) })}</strong>
          </div>
        ))}
      </div>
      <p className="muted small" style={{ margin: '6px 0 0' }}>{t('size.note', { kg: fixed(s.bw, 1) })}</p>
    </section>
  );
}

const OUTCOME_ICON = { up: '▲', held: '=', down: '▼' };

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
      <h2 className="section-title" style={{ margin: 0 }}>{t('movers.title')}</h2>
      <div className="movers-counts" role="group" aria-label={t('movers.aria', counts)}>
        <div className="up"><strong>{counts.up}</strong><span>{t('movers.up')}</span></div>
        <div><strong>{counts.held}</strong><span>{t('movers.held')}</span></div>
        <div className="down"><strong>{counts.down}</strong><span>{t('movers.down')}</span></div>
      </div>
      <p className="muted small" style={{ margin: '0 0 4px' }}>{[lifting ? null : t('movers.cutNote'), waiting ? t('movers.waiting', { n: waiting }) : null].filter(Boolean).join(' ')}</p>
      <div className="movers-list">
        {top.map((r) => {
          const d = sparkLine(r.spark);
          return (
            <button key={r.exercise_id} type="button" className="mover-row" onClick={() => onPick(r.exercise_id)} aria-label={t(`movers.rowAria.${r.outcome}`, { name: r.name, kg: Math.abs(r.kg), now: Math.round(r.now) })}>
              <span className="grow"><span className="mover-name">{r.name}</span><span className="meta">{t('movers.e1rm', { kg: Math.round(r.now) })}</span></span>
              {d ? <svg className={`mover-spark ${r.outcome}`} width="60" height="20" viewBox="0 0 60 20" aria-hidden="true"><path d={d} fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg> : null}
              <span className={`chip${r.outcome === 'up' ? ' accent' : r.outcome === 'down' ? ' effort' : ''}`}>{OUTCOME_ICON[r.outcome]} {r.outcome === 'held' ? t('movers.held') : t('movers.kg', { kg: Math.abs(r.kg) })}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** "3 / 10", "0.8 / 1 × BW", "2.5 / 5 kg" */
function progressText(b) {
  const round = (v) => (b.goal >= 1000 ? formatNumber(Math.round(v)) : Math.round(v * 10) / 10);
  const goal = b.goal >= 1000 ? formatNumber(b.goal) : b.goal;
  return `${round(Math.max(0, b.value || 0))} / ${goal}${b.unit ? ` ${b.unit}` : b.goal >= 1000 ? ' kg' : ''}`;
}

function Badges({ data, today }) {
  const all = badges(data, today);
  const counts = badgeCounts(all);
  const latest = latestBadge(all);
  const [filter, setFilter] = useViewState('badge-filter', 'all');
  const [openBy, setOpenBy] = useViewState('badge-open', {}); // category -> open, once tapped
  const [info, setInfo] = useState(null); // the badge whose sheet is open
  const sections = badgeSections(all, filter);
  const next = all.filter((b) => badgeState(b) === 'progress').sort((a, b) => b.fraction - a.fraction)[0];
  return (
    <>
      <section className="card">
        <h2 className="section-title" style={{ margin: 0 }}>{t('stats.achievements')}</h2>
        <div className="ach-head">
          <div className="ach-num"><strong>{counts.earned}</strong><span>/{counts.all}</span></div>
          <div className="ach-split">
            <span><b className="dot earned" aria-hidden="true" />{t('badge.nEarned', { n: counts.earned })}</span>
            <span><b className="dot progress" aria-hidden="true" />{t('badge.nProgress', { n: counts.progress })}</span>
          </div>
        </div>
        <div className="progress" style={{ margin: '10px 0 8px' }} role="progressbar" aria-label={t('stats.achievements')} aria-valuemin={0} aria-valuemax={all.length} aria-valuenow={counts.earned}><span style={{ transform: `scaleX(${all.length ? counts.earned / all.length : 0})` }} /></div>
        <div className="muted small">{latest ? t('stats.latestBadge', { name: latest.label, date: formatDate(latest.date) }) : t('badge.intro')}</div>
        {next ? <div className="small" style={{ marginTop: 2 }}>{t('badge.closest', { name: next.label, left: progressText(next) })}</div> : null}
      </section>
      <div className="seg badge-filter" role="group" aria-label={t('badge.filter')}>
        {BADGE_FILTERS.map((k) => (
          <button key={k} type="button" className={filter === k ? 'on' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>{t(`badge.f.${k}`, { n: counts[k] })}</button>
        ))}
      </div>
      {sections.length ? sections.map((g) => {
        const open = openBy[`${filter}:${g.key}`] ?? g.open;
        return (
          <div key={g.key} className="badge-cat">
            <button type="button" className="badge-cat-head" aria-expanded={open} onClick={() => setOpenBy((o) => ({ ...o, [`${filter}:${g.key}`]: !open }))}>
              <span className="section-title">{t(`stats.cat.${g.key}`)}</span>
              <span className="muted small">{t('badge.catCount', { n: g.earned, all: g.total })}</span>
              <Icon name="chev" className={`icon chev${open ? ' open' : ''}`} />
            </button>
            {open ? (
              <div className="badges">
                {g.badges.map((b) => {
                  const st = badgeState(b);
                  const special = SPECIAL_BADGES.has(b.id);
                  return (
                    <button key={b.id} type="button" className={`badge b-${st}${special ? ' special' : ''}`} style={{ '--p': `${Math.round(b.fraction * 360)}deg` }} onClick={() => setInfo(b)}>
                      <span className="medal" aria-hidden="true">
                        <span className="medal-in"><Icon name={st === 'locked' ? 'lock' : b.icon} /></span>
                        {st === 'earned' ? <span className="tick"><Icon name="check" /></span> : null}
                      </span>
                      <span className="name">{b.label}</span>
                      <span className="sr-only">{t(`badge.state.${st}`)}</span>
                      <span className="count">{st === 'earned' ? (b.date ? formatDate(b.date) : t('stats.earned')) : progressText(b)}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      }) : <p className="muted small badge-empty">{t(`badge.empty.${filter}`)}</p>}
      <p className="muted small" style={{ margin: '12px 4px 0' }}>{t('badge.tapHint')}</p>
      {info ? <BadgeSheet b={info} onClose={() => setInfo(null)} /> : null}
    </>
  );
}

/** A badge's criteria, progress and date, on a tap. */
function BadgeSheet({ b, onClose }) {
  const st = badgeState(b);
  return (
    <Sheet title={b.label} onClose={onClose}>
      <div className="stack">
        {b.earned ? <HoloCard big={<Icon name={b.icon} />} label={b.label} sub={b.date ? formatDate(b.date) : null} share={{ icon: b.icon, label: b.label, sub: b.date ? formatDate(b.date) : '', file: `tafra-badge-${b.id}.png` }} /> : null}
        <p style={{ margin: 0 }}>{b.note}</p>
        <div className="progress" role="progressbar" aria-label={b.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(b.fraction * 100)}><span style={{ transform: `scaleX(${b.fraction})` }} /></div>
        <div className="row between small"><span className="muted">{t(`badge.state.${st}`)}{SPECIAL_BADGES.has(b.id) ? ` · ${t('badge.special')}` : ''}</span><strong>{progressText(b)}</strong></div>
        {b.earned && b.date ? <div className="muted small">{t('badge.earnedOn', { date: formatDate(b.date) })}</div> : null}
      </div>
    </Sheet>
  );
}

const flat = (c) => Math.abs(c) < 0.05;
/** "▼ -0.4": an arrow and a sign, so the colour is never the only cue. */
function changeText(c) {
  const arrow = flat(c) ? '=' : c > 0 ? '▲' : '▼';
  return `${arrow} ${c > 0 ? '+' : ''}${c.toFixed(1)}`;
}

/** Where the app's estimate sits against the measured range. */
function modelSide(b) {
  if (b.diff == null || (b.model >= b.low && b.model <= b.high)) return 'in';
  return Math.sign(b.diff) === 1 ? 'high' : 'low';
}

/** Measured maintenance (BI-13), inside the consistency card: what this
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
      <div className="sub-block">
        <strong>{t('body.early')}</strong>
        <p className="muted small" style={{ margin: '4px 0 0' }}>{t('body.earlyNote')}</p>
      </div>
    );
  }
  if (!b.ready) {
    return (
      <div className="sub-block">
        <div className="row between"><strong>{t('burn.title')}</strong><span className="muted small">{t('burn.window')}</span></div>
        <p className="muted small" style={{ margin: '4px 0 0' }}>{t(`burn.need.${b.reason}`, { n: b.need })}</p>
      </div>
    );
  }
  const lo = Math.min(b.low, b.model ?? b.low) - 150;
  const hi = Math.max(b.high, b.model ?? b.high) + 150;
  const pos = (v) => `${((v - lo) / (hi - lo)) * 100}%`;
  const off = modelSide(b);
  return (
    <div className="sub-block">
      <div className="row between"><strong>{t('burn.title')}</strong><span className="muted small">{t('burn.window')}</span></div>
      <div className="burn-num">{t('burn.range', { low: formatNumber(b.low), high: formatNumber(b.high) })}</div>
      <div className="burn-bar" role="img" aria-label={t('burn.aria', { low: b.low, high: b.high, model: b.model ?? '' })}>
        <span className="burn-range" style={{ insetInlineStart: pos(b.low), width: `calc(${pos(b.high)} - ${pos(b.low)})` }} />
        {b.model ? <span className="burn-model" style={{ insetInlineStart: pos(b.model) }} /> : null}
      </div>
      {b.model ? <p className="small" style={{ margin: '6px 0 0' }}>{t(`burn.model.${off}`, { model: formatNumber(b.model), n: formatNumber(Math.abs(b.diff)) })}</p> : null}
      <p className="muted small" style={{ margin: '6px 0 0' }}>{t('burn.note', { days: b.days, eaten: formatNumber(b.eaten) })}</p>
    </div>
  );
}

/** 2. Weight consistency: the last two weekly averages side by side (one
 * number a week, which a salty day can't swing), the older weeks one tap
 * away, then measured burn. Thin weeks are faint. */
function Consistency({ data, today, good }) {
  const [all, setAll] = useViewState('weeks-all', false);
  const weeks = weeklyAverages(data.body_logs, today, data);
  const pair = lastTwoWeeks(weeks);
  return (
    <section className="card">
      <h2 className="section-title" style={{ margin: 0 }}>{t('body.consistency')}</h2>
      <div className="muted small">{t('body.weeklyAvg')}</div>
      {pair ? (
        <div className="wk-pair">
          {pair.weeks.map((w) => (
            <div key={w.week} className={`wk${w.thin ? ' thin' : ''}`}>
              <div className="meta">{w.current ? t('body.thisWeek') : t('wavg.week', { date: dayMonth(w.week) })}</div>
              <strong className="wk-kg">{t('wchart.kg', { kg: w.avg.toFixed(1) })}</strong>
              <div className="meta">{t('wavg.count', { n: w.n })}</div>
            </div>
          ))}
          <span className={`chip wavg-chg${good(pair.change) ? ' accent' : ''}`}>{changeText(pair.change)}</span>
        </div>
      ) : (
        <p className="muted small" style={{ margin: '6px 0 0' }}>{t(weeks.length ? 'body.oneWeek' : 'body.noWeeks')}</p>
      )}
      {all && weeks.length > 2 ? (
        <div className="wavg-list">
          {weeks.slice(2).map((w) => (
            <div key={w.week} className={`wavg-row${w.thin ? ' thin' : ''}`}>
              <div className="grow"><div>{t('wavg.week', { date: dayMonth(w.week) })}</div><div className="meta">{t('wavg.count', { n: w.n })}</div></div>
              <strong className="wavg-kg">{t('wchart.kg', { kg: w.avg.toFixed(1) })}</strong>
              {w.change == null ? <span className="chip wavg-chg" aria-label={t('wavg.noChange')}>{t('wavg.dash')}</span> : <span className={`chip wavg-chg${good(w.change) ? ' accent' : ''}`}>{changeText(w.change)}</span>}
            </div>
          ))}
        </div>
      ) : null}
      {weeks.length > 2 ? <button type="button" className="btn ghost small" aria-expanded={all} onClick={() => setAll((v) => !v)}>{t(all ? 'body.fewerWeeks' : 'body.allWeeks', { n: weeks.length })}</button> : null}
      {pair && weeks.slice(0, all ? weeks.length : 2).some((w) => w.thin) ? <p className="muted small" style={{ margin: '8px 0 0' }}>{t('body.thinNote', { n: THIN_WEEK })}</p> : null}
      <BurnBlock data={data} today={today} />
    </section>
  );
}

const METRICS = [
  ['steps', 'watch.steps', 'body.stepsSub', (v) => formatNumber(Math.round(v)), 'steps'],
  ['sleep', 'watch.sleep', 'body.sleepSub', (v) => `${v.toFixed(1)} h`, 'h'],
  ['rhr', 'body.hr', 'body.hrSub', (v) => `${Math.round(v)}`, 'bpm'],
];

/** 3. Daily activity: steps, sleep and resting heart rate from Health
 * Connect behind one selector, so the card shows the one chart it names.
 * A metric with no days says so instead of drawing an empty chart. Hidden
 * when Health Connect is off (watch data is always optional). */
function Activity({ data, today }) {
  const tr = watchTrends(data.health_daily, today);
  const [pick, setPick] = useViewState('activity', () => (METRICS.find(([k]) => tr[k]) || METRICS[0])[0]);
  if (!data.settings?.health?.enabled) return null;
  const [, labelKey, subKey, , unit] = METRICS.find(([k]) => k === pick);
  const s = tr[pick];
  return (
    <section className="card">
      <div className="row between"><h2 className="section-title" style={{ margin: 0 }}>{t('body.activity')}</h2><span className="muted small">{t('watch.window', { n: TREND_DAYS })}</span></div>
      <div className="metric-pick" role="group" aria-label={t('body.activity')}>
        {METRICS.map(([k, lk, , f]) => (
          <button key={k} type="button" className={pick === k ? 'on' : ''} aria-pressed={pick === k} onClick={() => setPick(k)}>
            <span className="label">{t(lk)}</span>
            <span className="v">{tr[k] ? f(tr[k].avg) : '—'}</span>
            <span className="meta">{tr[k] ? t('body.dailyAvg') : t('body.noData')}</span>
          </button>
        ))}
      </div>
      {s ? (
        <>
          <div className="muted small" style={{ marginTop: 10 }}>{t(subKey)} · {t('watch.days', { n: s.points.length })}</div>
          <LineChart points={s.points} unit={unit} label={t(labelKey)} summary={t('watch.days', { n: s.points.length })} />
        </>
      ) : (
        <p className="muted small" style={{ margin: '10px 0 0' }}>{t('body.metricEmpty', { name: t(labelKey).toLowerCase() })}</p>
      )}
      <p className="muted small" style={{ margin: '8px 0 0' }}>{t('watch.note')}</p>
    </section>
  );
}

function Body({ data, update, today }) {
  const [logging, setLogging] = useState(false);
  const p = profileOf(data);
  const goalLow = p.goal_weight_low_kg;
  const goalHigh = p.goal_weight_high_kg;
  const s = weightSummary(data.body_logs, goalLow && goalHigh ? { low: goalLow, high: goalHigh } : null);
  const sign = { gain: 1, lose: -1 }[currentGoal(data)?.direction || 'lose'] || 0;
  const good = (c) => !flat(c) && Math.sign(c) === sign;
  const vs = weightVs(data, today);
  const n = data.body_logs.length;
  const lastWaist = [...data.body_logs].reverse().find((b) => b.waist_cm != null);
  const photos = (data.progress_photos || []).length;
  // The pace in words, moved here from Home's weight card (Home simplify).
  const goal = currentGoal(data);
  const prog = goalProgress(data.body_logs, goal, today);

  return (
    <>
      {logging ? <WeighInSheet data={data} update={update} today={today} measures onClose={() => setLogging(false)} /> : null}
      <section className="card">
        <div className="row between">
          <h2 className="section-title" style={{ margin: 0 }}>{t('body.progress')}</h2>
          <button type="button" className="btn small log-btn" onClick={() => setLogging(true)}><Icon name="plus" /> {t('body.log')}</button>
        </div>
        {s.current == null ? (
          <p className="muted small" style={{ margin: '10px 0 0' }}>{t('body.firstLog')}</p>
        ) : (
          <>
            <div className="body-sum">
              <div>
                <div className="label">{t('body.current')}</div>
                <div className="body-num">{s.current}<span className="unit">{t('home.kg')}</span></div>
                <div className="meta">{formatDate(s.currentDate)}</div>
              </div>
              <div>
                <div className="label">{t('body.total')}</div>
                <div className={`body-num sm${s.change != null && good(s.change) ? ' good' : ''}`}>{s.change == null ? '–' : changeText(s.change)}<span className="unit">{t('home.kg')}</span></div>
                <div className="meta">{s.change == null ? t('body.needTwo') : t('body.fromStart', { kg: s.start })}</div>
              </div>
            </div>
            <div className="body-goal">
              {goalLow ? <span className="chip">{t('body.goal', { low: goalLow, high: goalHigh })}</span> : null}
              {s.toGoal != null ? <span className={`chip${s.toGoal === 0 ? ' accent' : ''}`}>{s.toGoal === 0 ? t('body.inGoal') : t('body.toGo', { kg: s.toGoal })}</span> : null}
            </div>
            {vs ? <p className="vs-line" style={{ margin: '10px 0 0' }}><Icon name="trend" className="icon" /> {t(vs.kg < 0 ? 'stats.vsWeightDown' : vs.kg > 0 ? 'stats.vsWeightUp' : 'stats.vsWeightSame', { kg: Math.abs(vs.kg), date: formatDate(vs.date), from: vs.from, now: vs.now })}</p> : null}
            {prog ? <WeightPace data={data} goal={goal} p={prog} today={today} /> : null}
            <WeightChart logs={data.body_logs} today={today} goalLow={goalLow} goalHigh={goalHigh} marks={milestones(prog, today, { since: goal?.set_on, celebrate: celebratesWeightLoss(data, today) })?.marks} />
          </>
        )}
      </section>
      {n ? <Consistency data={data} today={today} good={good} /> : null}
      <Activity data={data} today={today} />
      <div className="section-label">{t('body.more')}</div>
      <div className="list">
        <Link to="/photos" className="list-row"><Icon name="user" /><div className="grow"><div>{t('body.photos')}</div><div className="meta">{photos ? t('body.photosN', { n: photos }) : t('body.photosSub')}</div></div><Icon name="chev" className="icon chev" /></Link>
        <Link to="/stats/body/measurements" className="list-row"><Icon name="tape" /><div className="grow"><div>{t('body.measTitle')}</div><div className="meta">{lastWaist ? t('body.waistLast', { cm: lastWaist.waist_cm, date: formatDate(lastWaist.log_date) }) : t('body.measSub')}</div></div><Icon name="chev" className="icon chev" /></Link>
        <Link to="/stats/body/weigh-ins" className="list-row"><Icon name="scale" /><div className="grow"><div>{t('body.histTitle')}</div><div className="meta">{n ? t('body.histMeta', { n, date: formatDate(s.currentDate) }) : t('body.histNone')}</div></div><Icon name="chev" className="icon chev" /></Link>
      </div>
    </>
  );
}

export default function Stats() {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const today = useToday();
  const weightOn = D.moduleOn(data, 'weight') && data.safety?.hide_weight !== true;
  // The tabs come first and stay pinned, so picking one changes what is on
  // screen (UX-21). ?tab=body opens straight on the weigh-ins (UX-03).
  const [params, setParams] = useSearchParams();
  const tabs = statsTabs(weightOn, questsOn(data));
  // Opened from the tab bar (no ?tab): the tab you were on last (Yusuf, 27 Nov).
  const [lastTab, setLastTab] = useViewState('tab', tabs[0]);
  const tab = tabs.includes(params.get('tab')) ? params.get('tab') : tabs.includes(lastTab) ? lastTab : tabs[0];
  const setTab = (k) => { setLastTab(k); setParams(k === tabs[0] ? {} : { tab: k }, { replace: true }); };
  // Pull to refresh reads Health Connect again, so only on the phone with it on.
  const pullOn = useData((s) => isNative() && healthSettings(s.data).enabled);
  const refresh = useCallback(() => syncHealth().catch(() => null), []);

  return (
    <div className="page">
      <PullRefresh enabled={pullOn} onRefresh={refresh} label={t('stats.refreshing')} />
      <h1 className="page-title tab-title">{t('tab.stats')}</h1>
      <div className="seg stats-tabs" data-tour="stats-tabs" role="tablist" aria-label={t('tab.stats')}>
        {tabs.map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(`stats.tab.${k}`)}</button>)}
      </div>
      {tab === 'overview' ? <Summary data={data} update={update} today={today} onTab={weightOn ? setTab : null} /> : null}
      {tab === 'muscles' ? <Muscles data={data} today={today} /> : null}
      {tab === 'strength' ? <Strength data={data} today={today} weightOn={weightOn} /> : null}
      {tab === 'body' && weightOn ? <Body data={data} update={update} today={today} /> : null}
      {tab === 'badges' ? <Badges data={data} today={today} /> : null}
    </div>
  );
}
