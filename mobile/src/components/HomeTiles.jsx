import { Link } from 'react-router';

import CountUp from './CountUp.jsx';
import Icon from './Icon.jsx';
import Ring from './Ring.jsx';
import { formatNumber } from '../lib/dates.js';
import { t, tc } from '../lib/i18n.js';

/** A small ring; full, it shows a tick unless it has a count to show. */
function HomeRing({ tone, value, children }) {
  return (
    <span className="home-ring">
      <Ring className={String(children ?? '').length > 3 ? 'long' : ''} tone={tone} value={value}>{children}</Ring>
      {children == null ? <Icon name="check" className={`icon tone-${tone === 'nile' ? 'water' : tone}`} /> : null}
    </span>
  );
}

/** Home's water: the ring, the number and the buttons in one row. */
export function WaterTile({ ml, goal, glow, onAdd }) {
  const share = goal ? ml / goal : 0;
  return (
    <div className={`stat-tile wide water-tile${glow ? ' card-glow' : ''}`} data-tile="water">
      <HomeRing tone="nile" value={share}>{share < 1 ? t('home.pct', { n: Math.round(share * 100) }) : null}</HomeRing>
      <div className="grow">
        <div className="stat-tile-value"><span className="sr-only">{t('home.water')} </span><CountUp value={ml} /><span className="of"> {t('home.ml')}</span></div>
        <div className="stat-tile-label">{t('home.ofMl', { goal: formatNumber(goal) })}</div>
      </div>
      <div className="water-btns">
        {ml > 0 ? <button type="button" className="mini-btn" aria-label={t('home.undoWater')} onClick={(e) => { if (ml <= 250) e.currentTarget.closest('.water-btns')?.querySelector('.water-add')?.focus(); onAdd(-250); }}><Icon name="undo" className="icon" /></button> : null}
        <button type="button" className="mini-btn water-add" aria-label={t('home.addWater', { ml: 250 })} onClick={() => onAdd(250)}>{t('home.add250')}</button>
        <button type="button" className="mini-btn" aria-label={t('home.addWater', { ml: 500 })} onClick={() => onAdd(500)}>{t('home.add500')}</button>
      </div>
    </div>
  );
}

/** A count for today (meals, habits) as a ring with its name. */
export function CountTile({ to, tone, done, of, name, sub, wide, glow, tile }) {
  return (
    <Link to={to} className={`stat-tile count-tile${wide ? ' wide' : ''}${glow ? ' card-glow' : ''}`} data-tile={tile}>
      <HomeRing tone={tone} value={of ? done / of : 0}>{t('bento.ringShort', { done, need: of })}</HomeRing>
      <span className="grow">
        <span className="count-name">{tc(name)}<span className="sr-only"> {t('home.countOf', { done, of })}</span></span>
        {sub ? <span className="stat-tile-label">{tc(sub)}</span> : null}
      </span>
    </Link>
  );
}

const WATCH_ICON = { steps: 'steps', sleep: 'moon', kcal: 'flame' };

/** Steps, sleep and active calories from Health Connect as one icon row. */
export function WatchRow({ tiles }) {
  if (!tiles.length) return null;
  return (
    <Link to="/stats?tab=body" className="watch-line" data-tile="watch">
      {['steps', 'sleep', 'kcal'].map((k) => tiles.find((x) => x.key === k)).filter(Boolean).map((x) => (
        <span key={x.key} className="watch-item">
          <Icon name={WATCH_ICON[x.key]} className={`icon tone-${x.key}`} />
          <span>{x.key === 'kcal' ? t('home.kcalN', { n: x.value }) : x.value}</span>
          <span className="sr-only">{t(`home.tile.${x.key}`)}</span>
        </span>
      ))}
    </Link>
  );
}
