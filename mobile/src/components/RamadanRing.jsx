import { useEffect, useState } from 'react';

import Ring from './Ring.jsx';
import { t, tc } from '../lib/i18n.js';
import { fastCountdown, ramadanOf } from '../lib/ramadan.js';

const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Home's Ramadan card (UX compare item 14): a ring that fills through the
 * fast towards iftar, then through the night towards suhoor. Ticks each
 * half minute while the screen is open. */
export default function RamadanRing({ data, today, note }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  const r = ramadanOf(data);
  const c = fastCountdown(r, hhmm(now), today === r.to);
  if (!c) return note ? <div className="card small banner" role="note"><span className="chip accent">{t('ramadan.chip')}</span> <span className="muted">{tc(note)}</span></div> : null;
  const h = Math.floor(c.left / 60);
  const m = c.left % 60;
  const left = h ? t('ramadan.leftHm', { h, m }) : t('ramadan.leftM', { m });
  return (
    <section className="card ramadan-ring" role="timer">
      <Ring value={c.progress} size={56} stroke={11} />
      <div className="grow">
        <div className="row" style={{ gap: 8, alignItems: 'center' }}><span className="chip accent">{t('ramadan.chip')}</span><span className="muted small">{t(`ramadan.at.${c.to}`, { at: c.at })}</span></div>
        <div className="rr-left">{t(`ramadan.to.${c.to}`, { left, at: c.at })}</div>
        {note ? <div className="muted small">{tc(note)}</div> : null}
      </div>
    </section>
  );
}
