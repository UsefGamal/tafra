import { Link } from 'react-router';

import CountUp from './CountUp.jsx';
import Icon from './Icon.jsx';
import { tc } from '../lib/i18n.js';

/** A quick-stat tile: icon, a number ("0 / 3000 ml") and a label. A link
 * when `to` is set; `children` go under it (the water buttons). */
export default function StatTile({ to, icon, tone, value, of, label, children, ariaLabel, wide = false, glow = false }) {
  const cls = `stat-tile${wide ? ' wide' : ''}${glow ? ' card-glow' : ''}`;
  const inner = (
    <div className="row" style={{ gap: 12, flexWrap: wide ? 'wrap' : undefined }}>
      <Icon name={icon} className={`icon stat-icon tone-${tone}`} />
      <div className="grow">
        {/* Rule 20: a tap that adds water or ticks a meal counts the number up. */}
        <div className="stat-tile-value"><CountUp value={value} />{of ? <span className="of"> / {of}</span> : null}</div>
        <div className="stat-tile-label">{tc(label)}</div>
      </div>
      {children}
    </div>
  );
  return to ? <Link to={to} className={cls} aria-label={ariaLabel}>{inner}</Link> : <div className={cls}>{inner}</div>;
}
