import { useMemo } from 'react';
import { Link } from 'react-router';

import EmptyState from '../components/EmptyState.jsx';
import Icon from '../components/Icon.jsx';
import { t, tc } from '../lib/i18n.js';
import { cleanCardio } from '../lib/setPlan.js';
import { formatDate, monthLabel } from '../lib/dates.js';
import { recordWorkouts } from '../lib/summary.js';
import { useData } from '../store/useData.js';

const TYPE = { gym: 'Gym', home: 'Home session', recovery: 'Recovery', cardio: 'Cardio', padel: 'Padel', yoga: 'Yoga', boxing: 'Shadow boxing', core: 'Core', rope: 'Jump rope', sweat: 'Sweat 20', wake: 'Wake-up', sport: 'Sport' };

// One icon per kind of session, so the list can be scanned without reading.
const ICON = { gym: 'dumbbell', home: 'home', recovery: 'moon', cardio: 'heart', padel: 'racket', yoga: 'person', boxing: 'bolt', core: 'kettlebell', rope: 'timer', sweat: 'flame', wake: 'flame', sport: 'racket' };

/** A row's title: its label, else the plan session it came from ("Pull"),
 * else its type (CHART-1: an unlabelled plan session no longer reads "Gym"). */
function titleOf(w) {
  if (w.notes) return w.notes;
  if (w.workout_type === 'gym' && /^made_\d+$/.test(w.session_key || '')) return t('make.history');
  if (w.session_key && w.workout_type === 'gym') return w.session_key[0].toUpperCase() + w.session_key.slice(1).replace(/_/g, ' ');
  return TYPE[w.workout_type] || w.workout_type;
}

export default function HistoryList() {
  const data = useData((s) => s.data);
  const workouts = [...data.workouts].sort((a, b) => (a.log_date === b.log_date ? b.id - a.id : a.log_date < b.log_date ? 1 : -1));
  const records = useMemo(() => recordWorkouts(data), [data]);
  const months = [];
  for (const w of workouts) {
    const key = w.log_date.slice(0, 7);
    let m = months.find((x) => x.key === key);
    if (!m) months.push((m = { key, label: monthLabel(key), items: [] }));
    m.items.push(w);
  }
  return (
    <div className="page">
      <h1 className="page-title">{t('stats.history')}</h1>
      {months.length ? months.map((m) => (
        <div key={m.key}>
          <div className="section-label">{tc(m.label)} · {m.items.length}</div>
          <div className="list">
            {m.items.map((w) => (
              <Link key={w.id} to={`/history/${w.id}`} className="list-row">
                <Icon name={ICON[w.workout_type] || 'dumbbell'} className="icon hist-icon" />
                <div className="grow">
                  <div>{tc(titleOf(w))}</div>
                  {/* The type only when the title isn't already it (rule 2: "Padel · Padel"). */}
                  <div className="meta">{[formatDate(w.log_date), w.sets.length ? (w.duration_min ? null : t(w.sets.length === 1 ? 'count.set' : 'count.sets', { n: w.sets.length })) : (titleOf(w) !== TYPE[w.workout_type] ? tc(TYPE[w.workout_type]) : null), w.duration_min ? t('unit.minutes', { n: w.duration_min }) : null, cleanCardio(w.cardio)?.distance_km ? t('cardioLog.distanceVal', { n: cleanCardio(w.cardio).distance_km }) : null].filter(Boolean).join(' · ')}</div>
                </div>
                {records.has(w.id) && !(w.started_at && !w.finished_at) ? <span className="chip accent"><Icon name="trophy" className="icon" /> {t('history.pb')}</span> : null}
                {w.started_at && !w.finished_at ? <span className="chip accent">{t('historyList.inProgress')}</span> : null}
                <Icon name="chev" className="icon chev" />
              </Link>
            ))}
          </div>
        </div>
      )) : (
        <EmptyState art="history" title={t('empty.historyTitle')} note={t('empty.historyNote')}>
          <Link to="/workout" className="btn"><Icon name="play" /> {t('empty.historyCta')}</Link>
        </EmptyState>
      )}
    </div>
  );
}
