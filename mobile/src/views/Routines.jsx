import { useState } from 'react';
import { Link, useNavigate } from 'react-router';

import ConfirmSheet from '../components/ConfirmSheet.jsx';
import Icon from '../components/Icon.jsx';
import InfoButton from '../components/InfoButton.jsx';
import Sheet from '../components/Sheet.jsx';
import { formatDate, todayISO } from '../lib/dates.js';
import { t, tc } from '../lib/i18n.js';
import { activeBlock } from '../lib/plan.js';
import { routineById, routinesOf, startRoutine, trainingDays } from '../lib/routines.js';
import { bestWhy, byShelf, carouselPicks, routineMinutes, shelfOf } from '../lib/routineCards.js';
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
  const [open, setOpen] = useState(null);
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
  const shelves = byShelf(list);
  const shelfKeys = shelves.map((g) => g.shelf);
  const [keptShelf, setShelf] = useViewState('shelf', shelfOf(routineById(content, best)));
  const shelf = shelfKeys.includes(keptShelf) ? keptShelf : shelfKeys[0];
  const shown = [...list, ...saved].find((r) => r.id === open) || null;
  const level = (r) => (r.level ? <span className="chip">{t(`routines.level.${r.level}`)}</span> : null);
  const mins = (r) => (routineMinutes(r) ? <span className="chip">{t('routines.min', { n: routineMinutes(r) })}</span> : null);
  // The plan you run and the one that fits best say so; both can be the same plan.
  const flags = (r) => [r.id === running && 'routines.running', isBestFit(r.id, best) && 'split.best'].filter(Boolean)
    .map((key) => <span key={key} className="chip accent">{t(key)}</span>);
  // A row is a name and two tags; the days, the sessions and the switch are in its sheet.
  const row = (r) => (
    <button key={r.id} type="button" className="list-row routine-row" onClick={() => setOpen(r.id)}>
      <span className="grow">
        <span className="routine-name">{tc(r.name)}</span>
        <span className="tag-row">
          {flags(r).length ? flags(r) : level(r)}
          {/* Two saved copies can share a name: the date tells them apart. */}
          {r.saved ? <span className="chip">{t('routines.savedOn', { date: formatDate(r.saved_on) })}</span> : null}
          {mins(r)}
        </span>
      </span>
      <Icon name="chev" className="icon chev" />
    </button>
  );
  const use = (r) => {
    update((d) => startRoutine(d, content, r.id, todayISO()));
    navigate('/plan');
  };

  return (
    <div className="page">
      <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate('/plan')}><Icon name="back" /> {t('routines.back')}</button>
      <div className="row info-head"><h1 className="page-title">{t('routines.title')}</h1><InfoButton title={t('routines.title')}><p>{t('routines.sub')}</p><p>{t('routines.swapNote')}</p></InfoButton></div>
      <div className="section-label">{t('split.daysLabel')}</div>
      <div className="chip-row" role="group" aria-label={t('split.daysLabel')} style={{ flexWrap: 'wrap', marginBottom: 8 }}>
        {DAY_CHOICES.map((n) => (
          <button key={n} type="button" className={`chip-btn${days === n ? ' on' : ''}`} aria-pressed={days === n} onClick={() => update((d) => setTrainingDays(d, n))}>
            {n === DAY_CHOICES[DAY_CHOICES.length - 1] ? t('split.daysValueMax') : t('split.daysValue', { n })}
          </button>
        ))}
      </div>
      {/* A safety answer that narrows the choice always says so on the page. */}
      {why === 'safety' ? <p className="small" role="note" style={{ margin: '0 4px 12px' }}>{t('split.why.safety')}</p> : null}
      {isExperienced(data, today) ? null : <p className="muted small" style={{ margin: '0 4px 12px' }}>{t('split.newNote')}</p>}
      {picks.length ? (
        <>
          <div className="section-label">{t('routines.carousel')}</div>
          {/* Routine carousel (Dec 2026): swipe big cards, the middle one grows (scroll-driven CSS). */}
          <div className="r-carousel" onScroll={onCarousel}>
            {picks.map((r, i) => (
              <button key={r.id} type="button" className="r-card" style={{ '--tone': TONES[i % TONES.length] }} onClick={() => setOpen(r.id)}>
                {isBestFit(r.id, best) ? <span className="chip small r-best">{t('split.best')}</span> : null}
                <span className="r-card-name">{tc(r.name)}</span>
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
          <div className="list">{saved.map(row)}</div>
        </>
      ) : null}
      <div className="section-label">{t('routines.all')}</div>
      <div className="seg routine-shelves" role="group" aria-label={t('routines.all')}>
        {shelfKeys.map((k) => <button key={k} type="button" className={shelf === k ? 'on' : ''} aria-pressed={shelf === k} onClick={() => setShelf(k)}>{t(`routines.shelf.${k}`)}</button>)}
      </div>
      <div className="list">{(shelves.find((g) => g.shelf === shelf)?.list || []).map(row)}</div>
      <div className="list">
        <Link to="/plan/build" className="list-row"><Icon name="bolt" /><div className="grow">{t('build.open')}</div><Icon name="chev" className="icon chev" /></Link>
      </div>
      {shown ? (
        <Sheet title={tc(shown.name)} onClose={() => setOpen(null)} focusBody>
          <div className="tag-row" style={{ marginBottom: 12 }}>
            {isBestFit(shown.id, best) ? <span className="chip accent">{t('split.best')}</span> : null}
            <span className="chip">{t('routines.days', { n: shown.days })}</span>
            {shown.saved ? null : <span className="chip">{t(shown.place === 'home' ? 'routines.home' : 'routines.gym')}</span>}
            {level(shown)}{mins(shown)}
          </div>
          {isBestFit(shown.id, best) ? <p className="small">{t(`split.why.${why}`, { n: days })}</p> : null}
          {shown.about ? <p className="small">{tc(shown.about)}</p> : null}
          {shown.saved ? <p className="muted small">{t('routines.savedOn', { date: formatDate(shown.saved_on) })}</p> : null}
          <p className="muted small">{trainingDays(shown).map((d) => t(SHORT[d])).join(' · ')}</p>
          <ul className="small routine-days">
            {shown.program.map((s) => (
              <li key={s.key}><strong>{tc(s.label)}</strong>{s.focus ? `: ${tc(s.focus)}` : ''} {t('routines.moves', { n: s.exercises.length })}</li>
            ))}
          </ul>
          {shown.id === running ? <p className="muted small" style={{ margin: 0 }}>{t('routines.isRunning')}</p> : (
            // The question replaces this sheet, so two never stack.
            <button type="button" className="btn" onClick={() => { setOpen(null); setConfirm(shown); }}>{t('routines.use')}</button>
          )}
          {shown.saved && shown.id !== running ? <button type="button" className="btn ghost small" style={{ marginTop: 8 }} onClick={() => { setOpen(null); setDrop(shown); }}>{t('routines.deleteSaved')}</button> : null}
        </Sheet>
      ) : null}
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
          title={t('routines.deleteTitle', { name: `${drop.name} (${formatDate(drop.saved_on)})` })}
          body={t('routines.deleteBody')}
          action={t('routines.deleteSaved')}
          onConfirm={() => update((d) => deleteSaved(d, drop.id))}
          onClose={() => setDrop(null)}
        />
      ) : null}
    </div>
  );
}
