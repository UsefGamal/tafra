import { useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { longWeekday } from '../lib/dates.js';
import { t, tc } from '../lib/i18n.js';
import Icon from './Icon.jsx';
import SplitStart from './SplitStart.jsx';

const READY = { good: 'home.ready', easy: 'home.easy', caution: 'home.steady' };


/** Home's main card (Home and Plan simplify, Nov 2026): one purpose, one
 * action. Today's session with its size and time and the Start button; on a
 * rest day, the next session and "Train today instead". The muscles and
 * the warm-up live on Plan; last time folds away under the session. */
export default function WorkoutCard({ next, time, todays, changed, ready, readyText, glow, again, size, still, onChange, onStart, onStartShort }) {
  const [menu, setMenu] = useState(false);
  const navigate = useNavigate();
  const readyChip = ready && READY[ready] ? (
    <span className={`chip${ready === 'good' ? ' accent' : ' warn'}`}><Icon name={ready === 'good' ? 'check' : 'heart'} className="icon" /> {t(READY[ready])}</span>
  ) : null;
  // Dec 2026: only a caution needs the line under the chip; "ready" says it all.
  const why = ready && ready !== 'good' ? readyText : null;

  if (!next || next.isRestToday) {
    return (
      <section className="card workout-card" data-tour="workout">
        <div className="card-head">
          <h2 className="card-title">{t(next ? 'home.today' : 'home.planNext')}</h2>
          {readyChip}
        </div>
        <div className="session-row">
          <div className="session-icon rest"><Icon name="moon" /></div>
          <div className="grow">
            <div className="session-name">{t(next ? 'home.restDay' : 'week.noSession')}</div>
            <div className="session-sub">{next ? <>{t('home.restNext', { label: next.label })} · <span className="nowrap">{time ? t('home.nextOn', { day: longWeekday(next.onDate), time }) : longWeekday(next.onDate)}</span></> : t('week.noSessionNote')}</div>
          </div>
        </div>
        {why ? <div className="muted small ready-text">{why}</div> : null}
        {/* Trained anyway on a rest day: show it, or let it go on (audit UX-2). */}
        {todays?.finished_at ? (
          <Link className="btn secondary" to={`/history/${todays.id}`}><Icon name="check" /> {t(todays.sets.length === 1 ? 'home.doneSetOne' : 'home.doneSets', { n: todays.sets.length })}</Link>
        ) : todays ? (
          <button type="button" className="btn hero" onClick={onStart}><Icon name="play" /> {t('home.resume')}</button>
        ) : null}
        {/* Rest is the plan today: training is a quiet link, not the biggest button. */}
        {!todays ? <div className="card-links"><button type="button" className="card-link" onClick={onChange}>{t('home.trainToday')}</button></div> : null}
      </section>
    );
  }
  // Dec 2026 (Home Start card, option A): one row, when and what on the
  // left, its options on the right, its size as two tags.
  const name = todays?.finished_at && todays.session_key && todays.session_key !== next.key ? todays.notes || next.label : next.label;
  return (
    <section className={`card workout-card today-card${glow ? ' card-glow' : ''}`} data-tour="workout">
      <h2 className="sr-only">{t('home.planToday')}</h2>
      <div className="today-line">
        {/* The whole card opens Start (or the finished session); only the
            options arrow sits above it. */}
        <Link className="grow today-what today-open" to={todays?.finished_at ? `/history/${todays.id}` : '/workout'}>
          <span className="today-when">{todays?.finished_at ? t('home.done') : todays ? t('home.resume') : time ? t('home.todayAt', { time }) : t('home.today')}{changed ? ` · ${t('week.changed')}` : ''}</span>
          <span className="today-name">{tc(name)}</span>
        </Link>
        {todays ? <Icon name="chev" className="icon chev today-chev" /> : (
          <SplitStart compact noMain id="start-more" open={menu} setOpen={setMenu} items={[
            { key: 'short', icon: 'timer', label: t('home.startShortTime'), onClick: onStartShort },
            ...(again ? [{ key: 'again', icon: 'copy', label: t('home.startAgain'), sub: again.label, onClick: again.go }] : []),
            { key: 'change', icon: 'swap', label: t('home.changeWorkout'), onClick: onChange },
            ...(still ? [{ key: 'skip', icon: 'x', label: t('still.skip'), onClick: still.skip }] : []),
            { key: 'plan', icon: 'calendar', label: t('home.viewPlan'), onClick: () => navigate('/plan') },
          ]} />
        )}
      </div>
      {/* Size at a glance; well past the session time, one tap moves it on. */}
      {!todays && !menu && (size || still?.move) ? (
        <div className="today-tags">
          {size ? <><span className="chip"><Icon name="dumbbell" className="icon" /> {t('home.moves', { n: size.moves })}</span><span className="chip"><Icon name="timer" className="icon" /> {t('home.mins', { n: size.minutes })}</span></> : null}
          {still?.move ? <button type="button" className="chip today-move" aria-label={tc(still.move.label)} onClick={still.move.go}><Icon name="calendar" className="icon" /> {still.move.short}</button> : null}
        </div>
      ) : null}
      {why ? <div className="muted small ready-text">{why}</div> : null}
    </section>
  );
}
