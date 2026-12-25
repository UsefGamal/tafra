import { useState } from 'react';

import { extrasTotals, repeatChoices, repeatDay } from '../lib/foodExtras.js';
import { t, tc } from '../lib/i18n.js';
import { feedback } from '../store/feedback.js';
import Icon from './Icon.jsx';
import Sheet, { useCloseSheet } from './Sheet.jsx';

function Body({ data, update, from, to, slots, label, nameOf, hideKcal }) {
  const close = useCloseSheet();
  const choices = repeatChoices(data, from, to, slots).filter((c) => c.open);
  const [picked, setPicked] = useState(() => new Set(choices.map((c) => c.slot)));
  const flip = (slot) => setPicked((p) => { const n = new Set(p); if (n.has(slot)) n.delete(slot); else n.add(slot); return n; });
  const sum = (c) => {
    const x = extrasTotals(c.extras);
    const m = c.meal?.custom || c.meal?.eaten || {};
    return { kcal: Math.round((Number(m.kcal) || 0) + x.kcal), protein: Math.round((Number(m.protein) || 0) + x.protein) };
  };
  return (
    <div className="stack">
      <div className="list">
        {choices.map((c) => {
          const n = sum(c);
          const on = picked.has(c.slot);
          return (
            <button key={c.slot} type="button" className="list-row" aria-pressed={on} onClick={() => flip(c.slot)}>
              <span className={`check${on ? ' on' : ''}`} aria-hidden="true">{on ? <Icon name="check" /> : null}</span>
              <div className="grow" style={{ textAlign: 'start' }}>
                <div>{label(c.slot)}</div>
                <div className="meta">{[c.meal ? nameOf(c.meal) : null, ...c.extras.map((e) => tc(e.name) || t('other.unnamed'))].filter(Boolean).join(t('list.sep'))}</div>
                <div className="meta">{t(hideKcal ? 'meals.proteinOnly' : 'meals.kcalProtein', n)}</div>
              </div>
            </button>
          );
        })}
      </div>
      <button type="button" className="btn" disabled={!picked.size} onClick={() => { update((d) => repeatDay(d, from, to, slots, [...picked])); feedback('meal'); close(); }}>
        <Icon name="copy" /> {t(picked.size === 1 ? 'repeat.saveOne' : 'repeat.save', { n: picked.size })}
      </button>
      <div className="muted small">{t('repeat.note')}</div>
    </div>
  );
}

/** Repeat yesterday (UX-13): copy the meals and extras logged the day
 * before onto this day, all or the ones picked. Slots already logged here
 * are not offered, so nothing is overwritten. */
export default function RepeatDaySheet({ onClose, title, ...props }) {
  return (
    <Sheet title={tc(title)} onClose={onClose}>
      <Body {...props} />
    </Sheet>
  );
}
