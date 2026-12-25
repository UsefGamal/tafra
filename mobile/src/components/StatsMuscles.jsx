import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';

import BodyMap from './BodyMap.jsx';
import Icon from './Icon.jsx';
import InfoButton from './InfoButton.jsx';
import Sheet from './Sheet.jsx';
import useViewState from './useViewState.js';
import { readiness, recoveryExtraDays } from '../lib/activity.js';
import { entryFor } from '../lib/catalogue.js';
import { addDays, formatDate, weekStart } from '../lib/dates.js';
import { t, tc } from '../lib/i18n.js';
import { GROUP16, GROUPS16, groupsOfTarget, groupStats, recoverDays, recoveryOf, trainedGroups } from '../lib/muscleGroups.js';
import { AVG_WEEKS, muscleVolume, plannedVolume } from '../lib/muscleVolume.js';
import { activePlan } from '../lib/plan.js';
import { CARDIO_GUIDE_MIN, cardioMinutes, sessionLoads, WORKED_LOAD } from '../lib/sessionLoad.js';
import { cardioKm } from '../lib/setPlan.js';
import { daysSince, groupStatus, recoveryTag, sixOf, volumeRows } from '../lib/statsView.js';
import { GUIDE } from '../lib/weeklySets.js';
import { useCatalogue } from '../store/catalogue.js';
import { content } from '../store/useData.js';

// Loaded on the first tap: nothing 3D is read before that.
const Body3DSheet = lazy(() => import('./Body3DSheet.jsx'));

// Body map volume shades, matched to the 10-20 guide (BI-17): fainter is
// fewer sets; the legend names each step, so shade is never the only cue.
const BAND_FILL = { none: null, low: 'color-mix(in srgb, var(--accent) 30%, transparent)', good: 'color-mix(in srgb, var(--accent) 65%, transparent)', high: 'var(--accent)' };
const MODES = ['volume', 'recovery'];
// Colour roles (LF-3, LF-6): blue = recovering, green = ready, amber = needs work; never red, so ready and untrained don't hinge on red-green vision.
const STATUS_FILL = { recovering: 'var(--blue)', ready: 'var(--accent)', untrained: 'var(--orange)', none: null };
const LEGEND = {
  volume: [['high', BAND_FILL.high, 'mvol.lg.high'], ['good', BAND_FILL.good, 'mvol.lg.good'], ['low', BAND_FILL.low, 'mvol.lg.low'], ['none', null, 'stats.lg.none']],
  recovery: [['ready', STATUS_FILL.ready, 'stats.st.ready'], ['recovering', STATUS_FILL.recovering, 'stats.st.recovering'], ['untrained', STATUS_FILL.untrained, 'stats.st.untrained'], ['none', null, 'stats.st.none']],
};
const STATUS_ICON = { ready: 'check', recovering: 'timer', untrained: 'alert', none: 'minus' };
const VOL_SCALE = 25; // a bar's full width, in sets a week
const pct = (n) => `${Math.min(100, (n / VOL_SCALE) * 100)}%`;

function Legend({ mode }) {
  return (
    <div className="legend" role="list">
      {LEGEND[mode].map(([k, c, label]) => (
        <span key={k} className="legend-item" role="listitem"><i style={{ background: c || 'var(--surface3)' }} />{t(label)}</span>
      ))}
    </div>
  );
}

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

/** Stats > Muscles: the map, then six groups with a dot per muscle. A group
 * (or a tap on the map) opens its muscles, and a muscle its exercises. */
export default function StatsMuscles({ data, today }) {
  const [kept, setMode] = useViewState('muscle-mode', 'volume');
  // "Untrained" was its own mode; Recovery marks those groups too.
  const mode = kept === 'recovery' || kept === 'untrained' ? 'recovery' : 'volume';
  // { group, muscle } = the open group sheet; 'plan' = the plan's low muscles; '3d' = the body to turn.
  // Kept, so Back from an exercise returns to the open group.
  const [sheet, setSheet] = useViewState('muscle-sheet', /** @type {any} */ (null));
  const groupsOf = useGroupsOf(data);
  const { catalogue } = useCatalogue();
  // Intervals, home workouts, cardio and padel count as light sets (sessionLoad.js).
  const { stats, vol, planned } = useMemo(() => {
    const T = activePlan(data, content);
    const entryOf = catalogue ? (name) => entryFor(name, T, catalogue.byId) : undefined;
    const loadsOf = (w) => sessionLoads(w, T, entryOf).map((l) => ({ groups: groupsOfTarget(l.target), sets: l.sets }));
    return {
      stats: groupStats(data, groupsOf, today, 7, loadsOf, WORKED_LOAD),
      vol: muscleVolume(data, T, today, entryOf),
      planned: plannedVolume(data, T, today, entryOf),
    };
  }, [data, groupsOf, today, catalogue]);
  // A short night or a raised resting heart rate (watch, when worn) keeps
  // muscles recovering a day longer.
  const ready = data.settings?.health?.enabled ? readiness(data.health_daily, today) : null;
  const extra = recoveryExtraDays(ready);
  const status = Object.fromEntries(GROUPS16.map(({ key: g }) => [g, groupStatus(recoveryOf(stats[g].last, today, extra, stats[g].lastSets), stats[g].last)]));
  const fill = Object.fromEntries(GROUPS16.map(({ key: g }) => [g, mode === 'volume' ? BAND_FILL[vol.groups[g].band] : STATUS_FILL[status[g]]]));
  const rows = volumeRows(vol.groups, planned);
  const low = rows.flatMap((r) => r.keys).filter((k) => planned[k] < GUIDE.low);
  const hasPlan = Object.values(planned).some(Boolean);
  const open = sheet?.group ? rows.find((r) => r.group === sheet.group) : null;
  // The muscle tapped on the map leads, so its exercises are in view.
  const openMuscles = open ? [...new Set([sheet.muscle, ...open.keys].filter(Boolean))] : [];
  const openMuscle = (g) => setSheet({ group: sixOf(g), muscle: g });
  // One muscle in a few words, under the 3D body.
  const fact = (g) => {
    if (mode === 'recovery') return status[g] === 'none' ? { tag: null, line: t('body3d.never') } : { tag: t(`stats.st.${status[g]}`), line: recoveryLine(stats[g], status[g], extra, today) };
    const v = vol.groups[g];
    return vol.ready ? { tag: t(`mvol.band.${v.band}`), line: t('body3d.avg', { n: v.avg }) } : { tag: t('wavg.dash'), line: t('mvol.weekDone', { done: v.soFar }) };
  };
  // The 3D sheet closes first, so focus is back on the page before the next step.
  const after3d = (next) => { setSheet(null); setTimeout(next, 0); };
  const list = useRef(null);
  const showList = () => {
    list.current?.scrollIntoView({ block: 'center' });
    list.current?.querySelector('button')?.focus({ preventScroll: true });
  };
  const modes = (
    <div className="seg muscle-mode">
      {MODES.map((k) => <button key={k} type="button" className={mode === k ? 'on' : ''} aria-pressed={mode === k} onClick={() => setMode(k)}>{t(`stats.mode.${k}`)}</button>)}
    </div>
  );
  return (
    <>
      {modes}
      <section className="card map-card">
        <button type="button" className="btn-3d" aria-haspopup="dialog" aria-label={t('body3d.open')} onClick={() => setSheet('3d')}>{t('body3d.button')}</button>
        <BodyMap fine groupFill={fill} label={t(`stats.cap.${mode}`)} onPick={openMuscle} />
        <Legend mode={mode} />
      </section>

      <div className="row between info-head sec-head">
        <h2 className="section-title">{t(mode === 'volume' ? 'mvol.title' : 'stats.recoveryTitle')}</h2>
        <InfoButton title={t('stats.howCounted')}>
          {mode === 'volume' ? (
            <>
              <p>{t('mvol.sub', { low: GUIDE.low, high: GUIDE.high })}</p>
              <p>{t('mvol.dots')}</p>
              <p>{t('stats.countNote')}</p>
              {vol.skipped ? <p>{t('mvol.skipped', { n: vol.skipped })}</p> : null}
              {vol.unknown + vol.unknownNow ? <p>{t('wsets.unknown', { n: vol.unknown + vol.unknownNow })}</p> : null}
            </>
          ) : <p>{t('stats.recoveryInfo')}</p>}
        </InfoButton>
        <span className="muted small">{mode === 'volume' ? vol.weeks === 1 ? t('mvol.window1') : t('mvol.window', { n: vol.weeks || AVG_WEEKS }) : null}</span>
      </div>
      {mode === 'volume' && !vol.ready ? <p className="muted small sec-note">{t('mvol.notReady')}</p> : null}
      {mode === 'recovery' && extra ? <p className="small sec-note"><Icon name="moon" className="icon inline" /> {t('stats.recoveryLonger', { why: ready.reasons.join(' + ') })}</p> : null}
      <div ref={list} className="list six-list">
        {rows.map((r) => {
          const rest = recoveryTag(r.keys.map((k) => status[k]));
          return (
            <button key={r.group} type="button" className="list-row" data-group={r.group} onClick={() => setSheet({ group: r.group })}>
              <span className="six-name">{tc(r.group)}</span>
              <span className="grow six-dots" aria-hidden="true">
                {r.keys.map((k) => <i key={k} className={mode === 'volume' && vol.ready ? `d-${vol.groups[k].band}` : undefined} style={mode === 'recovery' && STATUS_FILL[status[k]] ? { background: STATUS_FILL[status[k]], borderColor: 'transparent' } : undefined} />)}
              </span>
              {mode === 'volume'
                ? <span className={`chip${r.inRange === r.keys.length ? ' accent' : ''}`}>{vol.ready ? t('mvol.inRange', { n: r.inRange, all: r.keys.length }) : t('wavg.dash')}<span className="sr-only"> {t('mvol.inRangeAria')}. {r.keys.map((k) => `${tc(GROUP16[k].label)}: ${t(`mvol.band.${vol.groups[k].band}`)}`).join(t('list.sep'))}</span></span>
                : (
                  <span className={`chip${rest.state === 'ready' ? ' accent' : ''}`}>
                    {rest.state === 'recovering' ? <><Icon name="timer" className="icon" /> {rest.n}</> : rest.state === 'part' ? t('mvol.inRange', { n: rest.n, all: r.keys.length }) : t(`stats.st.${rest.state}`)}
                    <span className="sr-only"> {r.keys.map((k) => `${tc(GROUP16[k].label)}: ${t(`stats.st.${status[k]}`)}`).join(t('list.sep'))}</span>
                  </span>
                )}
              <Icon name="chev" className="icon chev" />
            </button>
          );
        })}
      </div>

      {mode === 'volume' ? (
        <>
          {hasPlan && low.length ? (
            <div className="list">
              <button type="button" className="list-row" data-row="plan-low" onClick={() => setSheet('plan')}>
                <Icon name="calendar" /><span className="grow">{t('mvol.planLow', { low: GUIDE.low })}</span>
                <span className="chip">{low.length}</span><Icon name="chev" className="icon chev" />
              </button>
            </div>
          ) : null}
          <CardioWeek data={data} today={today} />
        </>
      ) : null}

      {open ? (
        <Sheet title={tc(open.group)} onClose={() => setSheet(null)} focusBody>
          <GroupMuscles key={`${open.group}-${sheet.muscle || ''}`} muscles={openMuscles} first={sheet.muscle || (open.keys.length === 1 ? open.keys[0] : null)} data={data} today={today} groupsOf={groupsOf}
            row={(k) => (mode === 'volume' ? <VolumeRow k={k} vol={vol} planned={hasPlan ? planned[k] : null} /> : <RecoveryRow k={k} stats={stats[k]} status={status[k]} extra={extra} today={today} />)} />
          {mode === 'volume' ? (
            <div className="chart-key" style={{ marginTop: 10 }}>
              <span><i className="key-line" aria-hidden="true" />{t('mvol.keyAvg')}</span>
              <span><i className="key-tick" aria-hidden="true" />{t('mvol.keyNow')}</span>
              <span><i className="key-band" aria-hidden="true" />{t('mvol.keyGuide', { low: GUIDE.low, high: GUIDE.high })}</span>
            </div>
          ) : null}
        </Sheet>
      ) : null}
      {sheet === '3d' ? (
        <Suspense fallback={null}>
          <Body3DSheet modes={modes} legend={<Legend mode={mode} />} fill={fill} empty={!Object.values(fill).some(Boolean)} fact={fact} onExercises={(g) => after3d(() => openMuscle(g))} onList={() => after3d(showList)} onClose={() => setSheet(null)} />
        </Suspense>
      ) : null}
      {sheet === 'plan' ? (
        <Sheet title={t('mvol.planLow', { low: GUIDE.low })} onClose={() => setSheet(null)} focusBody>
          <p className="small" style={{ margin: '0 0 8px' }}>{t('mvol.planLowNote')}</p>
          <div className="list inset">
            {low.map((k) => <div key={k} className="list-row"><span className="grow">{tc(GROUP16[k].label)}</span><span className="meta">{planned[k] === 1 ? t('mvol.sets1') : t('mvol.setsN', { n: planned[k] })}</span></div>)}
          </div>
          <Link to="/plan" className="btn block" style={{ marginTop: 12 }}>{t('mvol.openPlan')}</Link>
        </Sheet>
      ) : null}
    </>
  );
}

/** A group's muscles; tapping one shows its exercises under it. */
function GroupMuscles({ muscles, first, data, row, groupsOf }) {
  const [on, setOn] = useState(first);
  return (
    <div className="mvol-list">
      {muscles.map((k) => (
        <div key={k} className="mvol-item">
          <button type="button" className={`mvol-row${on === k ? ' on' : ''}`} aria-expanded={on === k} onClick={() => setOn(on === k ? null : k)}>{row(k)}</button>
          {on === k ? <GroupExercises data={data} group={k} groupsOf={groupsOf} /> : null}
        </div>
      ))}
    </div>
  );
}

/** Sets a week of one muscle (BI-17): the 4-week average as the bar, this
 * week so far as a tick, the 10-20 guide as the shaded band. */
function VolumeRow({ k, vol, planned }) {
  const v = vol.groups[k];
  return (
    <>
      <span className="mvol-name">{tc(GROUP16[k].label)}</span>
      <span className="mvol-bar" aria-hidden="true">
        <span className="wset-guide" style={{ insetInlineStart: pct(GUIDE.low), width: pct(GUIDE.high - GUIDE.low) }} />
        {vol.ready ? <span className={`mvol-avg b-${v.band}`} style={{ width: pct(v.avg) }} /> : null}
        {v.soFar ? <span className="mvol-now" style={{ insetInlineStart: `calc(${pct(v.soFar)} - 1px)` }} /> : null}
      </span>
      <span className="mvol-num">{vol.ready ? v.avg : t('wavg.dash')}{vol.ready ? <small>{t(`mvol.band.${v.band}`)}</small> : null}</span>
      <span className="mvol-week">{planned == null ? t('mvol.weekDone', { done: v.soFar }) : t('mvol.weekOf', { done: v.soFar, planned })}</span>
    </>
  );
}

/** "3 sets, ready in 1 d" while recovering, else when it was last trained. */
function recoveryLine(stats, status, extra, today) {
  const ago = daysSince(stats.last, today);
  if (status === 'recovering') return recoveringText(stats, extra, ago);
  return ago == null ? t('stats.never') : ago === 0 ? t('stats.todayShort') : t('stats.daysAgo', { n: ago });
}

function recoveringText(stats, extra, ago) {
  const n = Math.round(stats.lastSets);
  return t(n === 1 ? 'stats.recoveringSet' : 'stats.recoveringSets', { n, d: Math.max(1, recoverDays(stats.lastSets) + extra - (ago || 0)) });
}

function RecoveryRow({ k, stats, status, extra, today }) {
  const ago = daysSince(stats.last, today);
  return (
    <span className="rec-row">
      <span className={`status-dot st-${status}`}><Icon name={STATUS_ICON[status]} className="icon" /></span>
      <span className="grow">{tc(GROUP16[k].label)}<small>{status === 'recovering' ? recoveringText(stats, extra, ago) : t(`stats.st.${status}`)}</small></span>
      <span className="muted small">{ago == null ? t('stats.never') : ago === 0 ? t('stats.todayShort') : t('stats.daysAgo', { n: ago })}</span>
    </span>
  );
}

/** A muscle's exercises, most recently trained first; each opens its page
 * with the same-muscle replacements. */
function GroupExercises({ data, group, groupsOf }) {
  const last = new Map();
  for (const w of data.workouts) for (const st of w.sets) if (!last.has(st.exercise_id) || w.log_date > last.get(st.exercise_id)) last.set(st.exercise_id, w.log_date);
  const list = data.exercises.filter((e) => groupsOf(e.id).main.includes(group))
    .sort((a, b) => (last.get(b.id) || '').localeCompare(last.get(a.id) || '') || a.name.localeCompare(b.name)).slice(0, 12);
  if (!list.length) return <p className="muted small" style={{ margin: '4px 0 12px' }}>{t('mvol.noExercises')}</p>;
  return (
    <div className="list inset mvol-ex">
      {list.map((e) => (
        <Link key={e.id} to={`/library/${e.id}`} className="list-row">
          <div className="grow"><div>{tc(e.name)}</div><div className="meta">{last.get(e.id) ? t('stats.lastOn', { date: formatDate(last.get(e.id)) }) : t('stats.notDoneYet')}</div></div>
          <Icon name="chev" className="icon chev" />
        </Link>
      ))}
    </div>
  );
}

/** Cardio and sport minutes this week (cardio, padel, intervals) against
 * the 150-minute guide. They also count on the map as light sets. */
function CardioWeek({ data, today }) {
  const from = weekStart(today, data);
  const mins = cardioMinutes(data.workouts, from, today);
  const last = cardioMinutes(data.workouts, addDays(from, -7), addDays(from, -1));
  if (!mins && !last) return null;
  const km = cardioKm(data.workouts, from, today);
  return (
    <section className="card">
      <div className="row between info-head"><h2 className="section-title" style={{ margin: 0 }}>{t('cardio.title')}</h2>
        <InfoButton title={t('cardio.title')}><p>{t('cardio.note')}</p><p>{t('cardio.last', { last })}</p></InfoButton>
        <span className="muted small">{t('stats.thisWeek')}</span></div>
      <div className="row between" style={{ alignItems: 'baseline', marginTop: 2 }}>
        <span><span className="macro-value">{mins}</span> <span className="muted small">{t('cardio.ofMin', { guide: CARDIO_GUIDE_MIN })}</span></span>
        {km > 0 ? <span className="chip">{t('cardio.km', { n: km })}</span> : null}
      </div>
      <div className="progress" style={{ marginTop: 8 }} role="img" aria-label={t('cardio.aria', { n: mins, guide: CARDIO_GUIDE_MIN })}><span style={{ transform: `scaleX(${Math.min(1, mins / CARDIO_GUIDE_MIN)})` }} /></div>
    </section>
  );
}
