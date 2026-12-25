import { monthLabels } from '../lib/insights.js';
import { t, tc } from '../lib/i18n.js';

const LEVEL = ['var(--surface2)', 'color-mix(in srgb, var(--accent) 45%, transparent)', 'color-mix(in srgb, var(--accent) 75%, transparent)', 'var(--accent)'];

/** A year of training days, GitHub style: one column per Sunday-start week.
 * Scrolls sideways on a phone, starting at this week. */
export default function YearHeatmap({ grid, onPick }) {
  const C = 12; // cell + gap
  const W = grid.length * C + 36; // room for the last month label
  const H = 7 * C + 16;
  const months = monthLabels(grid);
  return (
    <div className="heatmap" tabIndex={0} ref={(el) => { if (el) el.scrollLeft = el.scrollWidth; }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('aria.yearHeatmap')}>
        {months.map((m) => <text key={m.col} x={20 + m.col * C} y={9} fontSize="12" fill="var(--chart-label)">{tc(m.label)}</text>)}
        {['M', 'W', 'F'].map((l, i) => <text key={l} x={0} y={16 + (i * 2 + 1) * C + 9} fontSize="12" fill="var(--chart-label)">{l}</text>)}
        {grid.map((col, wi) => col.map((day, di) => (day.future ? null : (
          <rect key={day.date} x={20 + wi * C} y={16 + di * C} width={C - 2} height={C - 2} rx={2.5}
            fill={LEVEL[Math.min(3, day.count)]} onClick={onPick ? () => onPick(day) : undefined}>
            <title>{`${day.date}: ${day.count ? t(day.count === 1 ? 'yearHeatmap.sessionsOne' : 'yearHeatmap.sessions', { n: day.count }) : t('yearHeatmap.rest')}`}</title>
          </rect>
        ))))}
      </svg>
    </div>
  );
}
