import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';

import { askName, DoneRing } from '../components/ChallengeBits.jsx';
import ConfirmSheet from '../components/ConfirmSheet.jsx';
import { tickHabit } from '../components/Habits.jsx';
import Icon from '../components/Icon.jsx';
import { announce } from '../lib/announce.js';
import { activeChallenge, askDone, asksOn, challengeState, endChallenge, keepableHabits, noteFor } from '../lib/challenges.js';
import { formatDate } from '../lib/dates.js';
import { addHabit, fromLog, MAX_HABITS, pickedHabits } from '../lib/habits.js';
import { t, tc } from '../lib/i18n.js';
import { activePlan } from '../lib/plan.js';
import { content, useData } from '../store/useData.js';
import { useToday } from '../store/today.js';

/** The running challenge: day n of days, a dot per day, today's asks,
 * the note on the first, middle and last day, and the finish. */
export default function Challenge() {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const navigate = useNavigate();
  const today = useToday();
  const [stopping, setStopping] = useState(false);
  const ch = activeChallenge(data, content);
  if (!ch) return <Navigate to="/challenges" replace />;
  const training = activePlan(data, content);
  const st = challengeState(data, ch, today, training);
  const waiting = today < ch.start;
  const back = <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> {t('common.back')}</button>;

  if (st.ended) return <Finished data={data} ch={ch} st={st} today={today} training={training} update={update} navigate={navigate} back={back} />;

  const asks = waiting ? [] : asksOn(ch, today);
  const note = waiting ? null : noteFor(ch, st.dayNumber);
  const freeThisWeek = st.statuses.slice(Math.floor((st.dayNumber - 1) / 7) * 7, st.dayNumber).includes('free');
  const sofar = st.statuses.filter((s) => s !== 'future' && s !== 'open').length;
  return (
    <div className="page">
      {back}
      <h1 className="page-title" style={{ marginTop: 4 }}>{tc(ch.def.name)}</h1>
      <div className="chal-day">{waiting ? t('chal.notYet', { date: formatDate(ch.start) }) : t('chal.dayOf', { n: st.dayNumber, days: st.days })}</div>
      {!waiting && sofar ? <div className="muted small">{t('chal.keptSoFar', { kept: st.kept, n: sofar })}{freeThisWeek ? ` · ${t('chal.freeUsed')}` : ''}</div> : null}
      <ol className="chal-dots" aria-label={t('chal.dayOf', { n: st.dayNumber, days: st.days })}>
        {st.statuses.map((s, i) => <li key={i} className={`d-${s}`}><span className="sr-only">{t(`chal.day.${s}`, { n: i + 1 })}</span></li>)}
      </ol>
      <p className="muted small" style={{ margin: '0 4px 8px' }}>{t('chal.legend')}</p>
      {asks.length ? (
        <>
          <div className="section-label">{t('chal.todayAsks')}</div>
          <div className="list">
            {asks.map((a) => {
              const done = askDone(data, a, today, training);
              const auto = a === 'training' || fromLog(data, a, today);
              const sub = a === 'training' ? t(done === null ? 'chal.ask.trainingRest' : 'chal.ask.trainingAuto') : auto ? t('habit.fromLog') : t('chal.hand');
              const on = done === true;
              return (
                <div key={a} className="list-row habit-row">
                  <div className="grow">
                    <div className="habit-name">{askName(a)}</div>
                    <div className="muted small">{tc(sub)}</div>
                  </div>
                  {auto ? (
                    <span className={`check big-check auto${on ? ' on' : ''}`} aria-hidden="true">{on || done === null ? <Icon name={on ? 'check' : 'moon'} /> : null}</span>
                  ) : (
                    <button type="button" className={`check big-check${on ? ' on' : ''}`} aria-pressed={on} aria-label={t('habit.tickAria', { name: askName(a), state: t(on ? 'habit.stateDone' : 'habit.stateOpen'), week: '' })} onClick={() => tickHabit(update, today, a, content.quests, on)}>{on ? <Icon name="check" /> : null}</button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : null}
      {note ? (
        <>
          <div className="section-label">{t('chal.note')}</div>
          <p className="chal-note">{tc(note)}</p>
        </>
      ) : null}
      <button type="button" className="btn ghost" style={{ marginTop: 16 }} onClick={() => setStopping(true)}>{t('chal.stop')}</button>
      {stopping ? (
        <ConfirmSheet
          title={t('chal.stop')}
          body={t('chal.stopBody')}
          action={t('chal.stop')}
          danger={false}
          onConfirm={() => { update((d) => endChallenge(d, content, today, training)); announce(t('chal.stopped', { name: ch.def.name })); navigate('/challenges', { replace: true }); }}
          onClose={() => setStopping(false)}
        />
      ) : null}
    </div>
  );
}

function Finished({ data, ch, st, today, training, update, navigate, back }) {
  const picked = pickedHabits(data);
  const room = picked.length < MAX_HABITS;
  const keep = keepableHabits(ch).filter((k) => !picked.some((h) => h.key === k));
  const finish = (next) => { update((d) => endChallenge(d, content, today, training)); navigate(next, { replace: true }); };
  return (
    <div className="page">
      {back}
      <div className="chal-done">
        <DoneRing kept={st.kept} days={st.days} />
        <h1 className="page-title" style={{ margin: '8px 0 4px' }}>{t('chal.doneTitle')}</h1>
        <div className="muted">{t('chal.doneCount', { kept: st.kept, days: st.days })} · {tc(ch.def.name)}</div>
        <p style={{ margin: '10px 0 0' }}>{t('chal.doneLine')}</p>
      </div>
      {room && keep.length ? (
        <div className="list">
          {keep.slice(0, MAX_HABITS - picked.length).map((k) => (
            <div key={k} className="list-row habit-row">
              <div className="grow">
                <div className="habit-name">{t('chal.keep', { name: askName(k) })}</div>
                <div className="muted small">{t('chal.keepNote')}</div>
              </div>
              <button type="button" className="btn small" style={{ width: 'auto', alignSelf: 'center' }} onClick={() => { update((d) => addHabit(d, k, null, today)); announce(t('chal.kept', { name: askName(k) })); }}>{t('chal.keepYes')}</button>
            </div>
          ))}
        </div>
      ) : null}
      <div className="stack" style={{ marginTop: 12 }}>
        <button type="button" className="btn" onClick={() => finish('/challenges')}>{t('chal.pickNext')}</button>
        <button type="button" className="btn secondary" onClick={() => finish('/quests')}>{t('chal.finish')}</button>
      </div>
    </div>
  );
}
