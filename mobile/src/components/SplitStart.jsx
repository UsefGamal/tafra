import { useEffect, useRef } from 'react';

import { t, tc } from '../lib/i18n.js';
import Icon from './Icon.jsx';

/** Split Start (Dec 2026, Material 3 Expressive): the big half starts, the
 * arrow half opens the other ways to start. Home, Start and Plan share it, so
 * nothing about starting sits as small links under the button. `items`:
 * { key, icon, label, sub?, onClick }. Closes on a pick, an outside tap or
 * Escape; focus moves into it. `noMain`: the arrow only (Home's card opens Start itself). `compact`: Home's one-row card, the menu
 * drops under the whole row (the box is display: contents). */
export default function SplitStart({ id, label, open, setOpen, onStart, items, tour, compact = false, noMain = false }) {
  const box = useRef(null);
  const first = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    first.current?.focus();
    const out = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', out);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
  }, [open, setOpen]);
  const pick = (f) => () => { setOpen(false); f?.(); };
  return (
    <div ref={box} className={compact ? 'split-box compact' : 'split-box'}>
      <div className={`split-start${open ? ' open' : ''}`}>
        {noMain ? null : <button type="button" className="btn hero split-main" onClick={onStart} data-tour={tour}>{compact ? null : <Icon name="play" />} {tc(label)}</button>}
        <button type="button" className="btn hero split-more" aria-label={t('home.startMore')} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><Icon name="chev" className="icon chev" /></button>
      </div>
      <div id={id} className="split-menu" role="group" aria-label={t('home.startMore')} hidden={!open}>
        {items.map((it, i) => (
          <button key={it.key} ref={i === 0 ? first : undefined} type="button" className="split-item" onClick={pick(it.onClick)}>
            <Icon name={it.icon} />
            {it.sub ? <span className="grow">{tc(it.label)}<span className="split-sub"><bdi>{tc(it.sub)}</bdi></span></span> : <span className="grow">{tc(it.label)}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
