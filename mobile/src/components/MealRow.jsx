import { Link } from 'react-router';

import { t, tc } from '../lib/i18n.js';
import { swapDiff } from '../lib/mealLibrary.js';
import { fitOption } from '../lib/portions.js';
import { content } from '../store/useData.js';
import Icon from './Icon.jsx';
import { MealThumb } from './MealPhoto.jsx';

const N = content.nutrition;

/** A recommendation's first reason, as a short line. */
export function reasonText(reasons) {
  const r = reasons?.[0];
  if (!r) return null;
  if (r.kind === 'goal') return t(`lib.why.goal.${r.goal}`);
  if (r.kind === 'like') return t('lib.why.like', { name: r.name });
  if (r.kind === 'list') return t('lib.why.list', { items: r.items.map((k) => N.food_names?.[k] || k).map((x) => tc(x)).join(t('list.sep')) });
  return t(`lib.why.${r.kind}`);
}

const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : '0');

/** "+120 kcal, −8 g protein than now" (T-31); protein only with calories hidden. */
export function diffText(d, hideKcal) {
  if (!d) return null;
  if (hideKcal) return d.protein ? t('lib.diff.protein', { protein: signed(d.protein) }) : t('lib.diff.sameProtein');
  if (!d.kcal && !d.protein) return t('lib.diff.same');
  return t('lib.diff.both', { kcal: signed(d.kcal), protein: signed(d.protein) });
}

/** One meal-library row: name, numbers fitted to the person (FIT-1), time,
 * why it is recommended when it is, and when swapping, how it differs from
 * the meal it would replace (`vs`). */
export default function MealRow({ meal, fit, hideKcal, to, reasons, vs }) {
  const shown = fitOption(meal, fit, N);
  const why = reasonText(reasons);
  const diff = diffText(swapDiff(shown, vs), hideKcal);
  return (
    <Link to={to} className="list-row">
      <MealThumb photo={meal.photo} />
      <div className="grow">
        <div>{tc(meal.name)}</div>
        <div className="tag-row meal-tags">
          <span className="meta">{hideKcal ? t('lib.tagMin', { n: meal.minutes }) : t('lib.kcalMin', { kcal: Math.round(shown.kcal), n: meal.minutes })}</span>
          <span className="chip">{t('lib.tagProtein', { n: Math.round(shown.protein) })}</span>
        </div>
        {diff ? <div className="meta" dir="auto">{diff}</div> : null}
        {why ? <div className="meta accent-line">{why}</div> : null}
      </div>
      <Icon name="chev" className="icon chev" />
    </Link>
  );
}
