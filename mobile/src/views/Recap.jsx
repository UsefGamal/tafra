import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import Icon from '../components/Icon.jsx';
import { fromISO, dateLocale } from '../lib/dates.js';
import { t, tc } from '../lib/i18n.js';
import { monthRecap } from '../lib/monthRecap.js';
import { feedback } from '../store/feedback.js';
import { reducedMotion } from '../store/motionFx.js';
import { content, useData } from '../store/useData.js';

const STEP_MS = 5000;

/** The month's cards: what each says big, and the line under it. */
function cardsOf(r, monthName) {
  const cards = [
    { big: monthName, line: t('recap.open') },
    { big: String(r.days), line: t(r.days === 1 ? 'recap.dayOne' : 'recap.days') },
    { big: String(r.sessions), line: r.minutes ? t('recap.sessionsMin', { min: r.minutes }) : t(r.sessions === 1 ? 'recap.sessionOne' : 'recap.sessions') },
  ];
  if (r.workSets) cards.push({ big: String(r.workSets), line: t('recap.sets') });
  if (r.topGroup) cards.push({ big: r.topGroup.name, line: r.topMove ? t('recap.topMove', { name: r.topMove.name, n: r.topMove.sets }) : t('recap.topGroup') });
  if (r.mealDays) cards.push({ big: String(r.mealDays), line: t('recap.meals') });
  cards.push({ big: t('recap.endBig'), line: t('recap.end'), end: true });
  return cards;
}

/** Monthly recap (trendy pack): story cards, tap the sides or wait. */
export default function Recap() {
  const { month } = useParams();
  const navigate = useNavigate();
  const data = useData((s) => s.data);
  const r = useMemo(() => monthRecap(data, month, content.nutrition.meal_slots.length), [data, month]);
  const [i, setI] = useState(0);
  const monthName = r ? fromISO(`${r.month}-01`).toLocaleDateString(dateLocale(), { month: 'long' }) : '';
  const cards = r ? cardsOf(r, monthName) : [];
  const last = cards.length - 1;
  // Auto-advance stops for good once the person taps, or with reduced motion.
  const [held, setHeld] = useState(false);
  const still = reducedMotion() || held;
  const closeRef = useRef(null);
  useEffect(() => {
    document.documentElement.classList.add('recap-open');
    closeRef.current?.focus({ preventScroll: true });
    return () => document.documentElement.classList.remove('recap-open');
  }, []);
  useEffect(() => {
    if (!r || still || i >= last) return undefined;
    const id = setTimeout(() => setI((n) => Math.min(last, n + 1)), STEP_MS);
    return () => clearTimeout(id);
  }, [i, last, r, still]);
  const close = () => navigate(-1);
  if (!r) {
    return (
      <div className="page">
        <p className="muted">{t('recap.none')}</p>
        <button type="button" className="btn secondary" onClick={() => navigate('/stats')}>{t('common.back')}</button>
      </div>
    );
  }
  const go = (dir) => { setHeld(true); setI((n) => Math.max(0, Math.min(last, n + dir))); feedback('tap'); };
  const card = cards[i];
  return (
    <section className="recap" aria-label={t('recap.title', { month: monthName })}>
      <div className="story-bar recap-bar" aria-hidden="true">
        {cards.map((c, k) => <span key={k} className={k < i ? 'done' : k === i ? (still ? 'done' : 'now recap-now') : ''} />)}
      </div>
      <button ref={closeRef} type="button" className="icon-btn recap-close" aria-label={t('common.close')} onClick={close}><Icon name="x" /></button>
      {/* One live region that stays, so TalkBack reads each new card. */}
      <p className="sr-only" aria-live="polite">{`${card.big}. ${tc(card.line)}`}</p>
      <div key={i} className={`recap-card${card.end ? ' end' : ''}`}>
        <div className="recap-big" aria-hidden="true">{card.big}</div>
        <p className="recap-line" aria-hidden="true">{tc(card.line)}</p>
        {card.end ? <button type="button" className="btn primary recap-done" onClick={close}>{t('common.done')}</button> : null}
      </div>
      <div className="recap-taps">
        <button type="button" className="recap-tap" aria-label={t('recap.back')} disabled={i === 0} onClick={() => go(-1)} />
        <button type="button" className="recap-tap" aria-label={t('recap.next')} disabled={i === last} onClick={() => go(1)} />
      </div>
      <p className="muted small recap-count">{t('recap.count', { n: i + 1, of: cards.length })}</p>
    </section>
  );
}
