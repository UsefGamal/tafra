import { formatDate, fromISO, dateLocale } from '../lib/dates.js';
import { t } from '../lib/i18n.js';
import { mealWeek } from '../lib/mealWeek.js';

const dayLetter = (iso) => fromISO(iso).toLocaleDateString(dateLocale(), { weekday: 'narrow' });

/** The last 7 days (DV-13 + BI-11): how much of each day was logged, and
 * protein at 90% of the target on logged days. No calorie dots: ticked
 * meals copy the plan, so they'd be on target by construction. Each day
 * opens that day on Meals. Lives on Stats since the Meals list (red-team 3b). */
export default function MealWeek({ data, slots, today, protein, date, onPick }) {
  const w = mealWeek(data, slots, today, protein);
  return (
    <section className="card meal-week">
      <div className="row between"><strong>{t('mweek.title')}</strong><span className="muted small">{t('mweek.logged', { n: w.full })}</span></div>
      <div className="mweek-grid" role="list">
        {w.days.map((d) => (
          <button key={d.date} type="button" role="listitem" className={`mweek-day${d.date === date ? ' on' : ''}`} onClick={() => onPick(d.date)}
            aria-label={t('mweek.dayAria', { date: formatDate(d.date), logged: t(`mweek.l.${d.logged}`), protein: w.showProtein && d.hit != null ? t(d.hit ? 'mweek.p.hit' : 'mweek.p.short', { g: d.protein }) : '' })}>
            <span className="mweek-letter" aria-hidden="true">{dayLetter(d.date)}</span>
            <span className={`mdot log-${d.logged}`} aria-hidden="true" />
            {w.showProtein ? <span className={`mdot p-${d.hit == null ? 'none' : d.hit ? 'hit' : 'short'}`} aria-hidden="true" /> : null}
          </button>
        ))}
      </div>
      <div className="chart-key" style={{ marginBottom: 0 }}>
        <span><i className="mdot log-full" aria-hidden="true" />{t('mweek.keyFull')}</span>
        <span><i className="mdot log-part" aria-hidden="true" />{t('mweek.keyPart')}</span>
        {w.showProtein ? <span><i className="mdot p-hit" aria-hidden="true" />{t('mweek.keyProtein')}</span> : null}
      </div>
      {w.showProtein && w.proteinDays ? <p className="small" style={{ margin: '6px 0 0' }}>{t('mweek.proteinLine', { hit: w.proteinHit, n: w.proteinDays })}</p> : null}
    </section>
  );
}
