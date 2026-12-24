import { useState } from 'react';
import { Link, useNavigate } from 'react-router';

import ConfirmSheet from '../components/ConfirmSheet.jsx';
import Icon from '../components/Icon.jsx';
import { formatDate, todayISO } from '../lib/dates.js';
import { t } from '../lib/i18n.js';
import { activeBlock } from '../lib/plan.js';
import { routineById, routinesOf, startRoutine, trainingDays } from '../lib/routines.js';
import { bestWhy, byShelf, carouselPicks, routineMinutes } from '../lib/routineCards.js';
import { deleteSaved, savedAsRoutine, savedRoutines } from '../lib/savedRoutines.js';
import { DAY_CHOICES } from '../lib/setup.js';
import { bestFit, daysAWeek, isBestFit, isExperienced, setTrainingDays } from '../lib/splitFit.js';
import { content, useData } from '../store/useData.js';
import useViewState from '../components/useViewState.js';

/** Card tints, from the muscle-tag colours (never red). */
const TONES = ['var(--violet)', 'var(--sun)', 'var(--coral)'];
const SHORT = { sunday: 'short.sun', monday: 'short.mon', tuesday: 'short.tue', wednesday: 'short.wed', thursday: 'short.thu', friday: 'short.fri', saturday: 'short.sat' };

/** Ready-made routines (E4-S18): pick a plan, see its week, switch to it. */
export default function Routines() {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const navigate = useNavigate();
  const [open, setOpen] = useViewState('open', null);
  // Which carousel card is centred, for the page dots under it (RTL scrolls negative).
  const [slide, setSlide] = useState(0);
  const onCarousel = (e) => {
    const el = e.currentTarget;
    const step = (el.firstElementChild?.offsetWidth || 1) + 10;
    setSlide(Math.round(Math.abs(el.scrollLeft) / step));
  };
  const [confirm, setConfirm] = useState(null);
  const [drop, setDrop] = useState(null);
  const running = activeBlock(data)?.template_id;
  const list = routinesOf(content);
  const saved = savedRoutines(data).map((r) => savedAsRoutine(data, r.id));
  const today = todayISO();
  const days = daysAWeek(data, content);
  const best = bestFit(data, content, today, days);
  const why = bestWhy(data, today, routineById(content, best), days);
  const picks = carouselPicks(list, best, days);
  // A card opens its routine in the list below and scrolls to it.
  const openFromCarousel = (id) => {
    setOpen(id);
    requestAnimationFrame(() => document.getElementById(`routine-${id}`)?.scrollIntoView({ block: 'center', behavior: document.documentElement.dataset.motion === 'reduce' ? 'auto' : 'smooth' }));
  };
  const row = (r) => {
    const isOpen = open === r.id;
    const weekDays = trainingDays(r);
    const fits = isBestFit(r.id, best);
    const mins = routineMinutes(r);
    return (
      <section key={r.id} id={`routine-${r.id}`} className="list" style={{ margin: 0 }}>
        <button type="button" className="list-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}>
          <div className="grow">
            <div>{r.name}{r.saved ? <span className="chip small" style={{ marginInlineStart: 8 }}>{t('addTo.yours')}</span> : null}{r.id === running ? <span className="chip small" style={{ marginInlineStart: 8 }}>{t('routines.running')}</span> : null}{fits ? <span className="chip accent small" style={{ marginInlineStart: 8 }}>{t('split.best')}</span> : null}</div>
            <div className="meta small">
              {t('routines.days', { n: r.days })}
              {r.saved ? ` · ${t('routines.savedOn', { date: formatDate(r.saved_on) })}` : r.place === 'home' ? ` · ${t('routines.home')}` : ` · ${t('routines.gym')}`}
              {r.level ? ` · ${t(`routines.level.${r.level}`)}` : ''}
              {mins ? ` · ${t('routines.minutes', { n: mins })}` : ''}
            </div>
            {fits ? <div className="meta small">{t(`split.why.${why}`, { n: days })}</div> : null}
          </div>
          <span className="chev" style={{ display: 'inline-flex', transform: isOpen ? 'rotate(-90deg)' : 'rotate(90deg)' }}><Icon name="chev" /></span>
        </button>
        {isOpen ? (
          <div style={{ padding: '4px 16px 14px' }}>
            {r.about ? <p className="small" style={{ margin: '0 0 8px' }}>{r.about}</p> : null}
            <p className="muted small" style={{ margin: '0 0 8px' }}>{weekDays.map((d) => t(SHORT[d])).join(' · ')}</p>
            <ul className="small" style={{ margin: '0 0 12px', paddingInlineStart: 18 }}>
              {r.program.map((s) => (
                <li key={s.key}><strong>{s.label}</strong>{s.focus ? `: ${s.focus}` : ''} {t('routines.moves', { n: s.exercises.length })}</li>
              ))}
            </ul>
            {r.id === running ? (
              <p className="muted small" style={{ margin: 0 }}>{t('routines.isRunning')}</p>
            ) : (
              <button type="button" className="btn" onClick={() => setConfirm(r)}>{t('routines.use')}</button>
            )}
            {r.saved && r.id !== running ? <button type="button" className="btn ghost small" style={{ marginTop: 8 }} onClick={() => setDrop(r)}>{t('routines.deleteSaved')}</button> : null}
          </div>
        ) : null}
      </section>
    );
  };
  const use = (r) => {
    update((d) => startRoutine(d, content, r.id, todayISO()));
    navigate('/plan');
  };

  return (
    <div className="page">
      <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate('/plan')}><Icon name="back" /> {t('routines.back')}</button>
      <h1 className="page-title">{t('routines.title')}</h1>
      <p className="page-sub">{t('routines.sub')}</p>
      <div className="section-label">{t('split.daysLabel')}</div>
      <div className="chip-row" role="group" aria-label={t('split.daysLabel')} style={{ flexWrap: 'wrap', marginBottom: 8 }}>
        {DAY_CHOICES.map((n) => (
          <button key={n} type="button" className={`chip-btn${days === n ? ' on' : ''}`} aria-pressed={days === n} onClick={() => update((d) => setTrainingDays(d, n))}>
            {n === DAY_CHOICES[DAY_CHOICES.length - 1] ? t('split.daysValueMax') : t('split.daysValue', { n })}
          </button>
        ))}
      </div>
      {isExperienced(data, today) ? null : <p className="muted small" style={{ margin: '0 4px 12px' }}>{t('split.newNote')}</p>}
      {picks.length ? (
        <>
          <div className="section-label">{t('routines.carousel')}</div>
          {/* Routine carousel (Dec 2026): swipe big cards, the middle one grows (scroll-driven CSS). */}
          <div className="r-carousel" onScroll={onCarousel}>
            {picks.map((r, i) => (
              <button key={r.id} type="button" className="r-card" style={{ '--tone': TONES[i % TONES.length] }} onClick={() => openFromCarousel(r.id)}>
                {isBestFit(r.id, best) ? <span className="chip small r-best">{t('split.best')}</span> : null}
                <span className="r-card-name">{r.name}</span>
                <span className="r-card-meta">{t('routines.days', { n: r.days })}{routineMinutes(r) ? ` · ${t('routines.minutes', { n: routineMinutes(r) })}` : ''}</span>
              </button>
            ))}
          </div>
          {picks.length > 1 ? <div className="r-dots" aria-hidden="true">{picks.map((r, i) => <i key={r.id} className={i === slide ? 'on' : undefined} />)}</div> : null}
        </>
      ) : null}
      {saved.length ? (
        <>
          <div className="section-label">{t('routines.savedLabel')}</div>
          <p className="muted small" style={{ margin: '0 4px 8px' }}>{t('routines.savedNote')}</p>
          <div className="stack" style={{ gap: 10, marginBottom: 12 }}>
            {saved.map(row)}
          </div>
        </>
      ) : null}
      {byShelf(list).map((g) => (
        <div key={g.shelf}>
          <div className="section-label">{t(`routines.shelf.${g.shelf}`)}</div>
          <div className="stack" style={{ gap: 10, marginBottom: 12 }}>
            {g.list.map(row)}
          </div>
        </div>
      ))}
      <div className="list">
        <Link to="/plan/build" className="list-row"><Icon name="bolt" /><div className="grow"><div>{t('build.open')}</div><div className="meta">{t('build.openNote')}</div></div><Icon name="chev" className="icon chev" /></Link>
      </div>
      <p className="muted small" style={{ margin: '12px 4px' }}>{t('routines.swapNote')}</p>
      {confirm ? (
        <ConfirmSheet
          title={t('routines.confirmTitle', { name: confirm.name })}
          body={t('routines.confirmBody')}
          action={t('routines.use')}
          danger={false}
          onConfirm={() => use(confirm)}
          onClose={() => setConfirm(null)}
        />
      ) : null}
      {drop ? (
        <ConfirmSheet
          title={t('routines.deleteTitle', { name: drop.name })}
          body={t('routines.deleteBody')}
          action={t('routines.deleteSaved')}
          onConfirm={() => update((d) => deleteSaved(d, drop.id))}
          onClose={() => setDrop(null)}
        />
      ) : null}
    </div>
  );
}
