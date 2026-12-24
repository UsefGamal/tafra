import Icon from './Icon.jsx';
import { t } from '../lib/i18n.js';

/** Home's week as seven circles: a tick when trained, a dot when a session
 * is planned, empty on a rest day, an outline for today. A day opens on Plan. */
export default function WeekDots({ week, doneDates, onPick }) {
  return (
    <div className="week-dots">
      {week.map((d) => {
        const done = doneDates.has(d.date);
        const rest = d.key === 'rest';
        return (
          <button key={d.date} type="button" className={`wdot${done ? ' done' : rest ? '' : ' plan'}${d.isToday ? ' today' : ''}`} aria-current={d.isToday ? 'date' : undefined} onClick={() => onPick(d)}>
            <span className="wdot-c">{done ? <Icon name="check" className="icon" /> : null}{done || rest ? null : <i />}</span>
            <span aria-hidden="true">{d.short}</span>
            <span className="sr-only">{t(done ? 'home.dayDone' : 'home.dayPlan', { day: d.short, label: d.label })}</span>
          </button>
        );
      })}
    </div>
  );
}
