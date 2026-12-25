import { Link } from 'react-router';

import { t, tc } from '../lib/i18n.js';
import { fitOption } from '../lib/portions.js';
import { content } from '../store/useData.js';
import Icon from './Icon.jsx';
import { reasonText } from './MealRow.jsx';
import { useMealPhoto } from './useMealPhoto.js';

const N = content.nutrition;

// Meal swap (Dec 2026): "Recommended for you" as cover flow cards. The meal's
// photo fills the card, dimmed toward the bottom with a soft glow, with only
// the reason, the calories and the name on it (Dec 2026); a meal
// with no photo (or one that didn't ship) gets a drawn plate instead.
function FlowCard({ meal, fit, hideKcal, to, reasons }) {
  const { shown, onError } = useMealPhoto(meal.photo);
  const m = fitOption(meal, fit, N);
  const why = reasonText(reasons);
  return (
    <Link to={to} className="flow-card" role="listitem">
      {shown ? <img className="flow-photo" src={shown.file} alt="" loading="lazy" decoding="async" onError={onError} /> : <span className="flow-plate" aria-hidden="true"><Icon name="meals" /></span>}
      {why ? <span className="flow-chip">{why}</span> : null}
      {hideKcal ? null : <span className="flow-kcal">{Math.round(m.kcal)}<small>{t('flow.kcal')}</small></span>}
      <span className="flow-name">{tc(meal.name)}</span>
    </Link>
  );
}

export default function MealFlow({ recs, fit, hideKcal, detail }) {
  return (
    <div className="flow" role="list" aria-label={t('lib.recommended')}>
      {recs.map((r) => <FlowCard key={r.meal.key} meal={r.meal} fit={fit} hideKcal={hideKcal} to={detail(r.meal.key)} reasons={r.reasons} />)}
    </div>
  );
}
