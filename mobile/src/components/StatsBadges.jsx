import { useState } from 'react';

import Sheet from './Sheet.jsx';
import HoloCard from './HoloCard.jsx';
import Icon from './Icon.jsx';
import Ring from './Ring.jsx';
import { badges } from '../lib/achievements.js';
import { formatDate, formatNumber } from '../lib/dates.js';
import { t, tc } from '../lib/i18n.js';
import { BADGE_FILTERS, badgeCounts, badgeSections, badgeState, SPECIAL_BADGES } from '../lib/statsView.js';
import useViewState from './useViewState.js';

/** "3 / 10", "0.8 / 1 × BW", "2.5 / 5 kg" */
function progressText(b) {
  const round = (v) => (b.goal >= 1000 ? formatNumber(Math.round(v)) : Math.round(v * 10) / 10);
  const goal = b.goal >= 1000 ? formatNumber(b.goal) : b.goal;
  return `${round(Math.max(0, b.value || 0))} / ${goal}${b.unit ? ` ${tc(b.unit)}` : b.goal >= 1000 ? ` ${t('history.kg')}` : ''}`;
}

export default function StatsBadges({ data, today }) {
  const all = badges(data, today);
  const counts = badgeCounts(all);
  const [filter, setFilter] = useViewState('badge-filter', 'all');
  const [openBy, setOpenBy] = useViewState('badge-open', {}); // category -> open, once tapped
  const [info, setInfo] = useState(null); // the badge whose sheet is open
  const sections = badgeSections(all, filter);
  const next = all.filter((b) => badgeState(b) === 'progress').sort((a, b) => b.fraction - a.fraction)[0];
  return (
    <>
      {next ? (
        <button type="button" className="card next-badge" onClick={() => setInfo(next)}>
          <Ring value={next.fraction} size={64} stroke={9} />
          <span className="grow">
            <span className="muted small">{t('badge.next')}</span>
            <strong>{tc(next.label)}</strong>
            <span className="small">{progressText(next)}</span>
          </span>
          <Icon name="chev" className="icon chev" />
        </button>
      ) : null}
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
                      <span className="name">{tc(b.label)}</span>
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
      {info ? <BadgeSheet b={info} onClose={() => setInfo(null)} /> : null}
    </>
  );
}

/** A badge's criteria, progress and date, on a tap. */
function BadgeSheet({ b, onClose }) {
  const st = badgeState(b);
  return (
    <Sheet title={tc(b.label)} onClose={onClose}>
      <div className="stack">
        {b.earned ? <HoloCard big={<Icon name={b.icon} />} label={tc(b.label)} sub={b.date ? formatDate(b.date) : null} share={{ icon: b.icon, label: b.label, sub: b.date ? formatDate(b.date) : '', file: `tafra-badge-${b.id}.png` }} /> : null}
        <p style={{ margin: 0 }}>{tc(b.note)}</p>
        <div className="progress" role="progressbar" aria-label={tc(b.label)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(b.fraction * 100)}><span style={{ transform: `scaleX(${b.fraction})` }} /></div>
        <div className="row between small"><span className="muted">{t(`badge.state.${st}`)}{SPECIAL_BADGES.has(b.id) ? ` · ${t('badge.special')}` : ''}</span><strong>{progressText(b)}</strong></div>
        {b.earned && b.date ? <div className="muted small">{t('badge.earnedOn', { date: formatDate(b.date) })}</div> : null}
      </div>
    </Sheet>
  );
}

