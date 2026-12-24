import { useState } from 'react';

import ConfirmSheet from './ConfirmSheet.jsx';
import Icon from './Icon.jsx';
import Sheet, { useCloseSheet } from './Sheet.jsx';
import { announce } from '../lib/announce.js';
import { ANCHORS, HABIT_ANCHOR, MAX_HABITS, addHabit, fromLog, habitChoices, habitDone, habitWeek, missNote, pickedHabits, removeHabit, trainingHabit } from '../lib/habits.js';
import { t } from '../lib/i18n.js';
import { toggleDaily } from '../lib/quests.js';
import { feedback } from '../store/feedback.js';

const nameOf = (key) => t(`habit.name.${key}`);

/** Seven thin bars, one per day of the week: done, missed, or not yet. */
function WeekBars({ days }) {
  return (
    <span className="habit-week" aria-hidden="true">
      {days.map((d, i) => <i key={i} className={d === true ? 'on' : d === false ? 'off' : ''} />)}
    </span>
  );
}

/** Tick a habit (the Quest tick, with its points) and say it out loud. */
export function tickHabit(update, today, key, quests, wasOn) {
  update((d) => toggleDaily(d, today, key, quests));
  if (!wasOn) feedback('tick');
  announce(t(wasOn ? 'habit.unticked' : 'habit.ticked', { name: nameOf(key) }));
}

/** "Your habits" on Quests: training first, then the picked ones. */
export function HabitsSection({ data, today, training, quests, update }) {
  const [adding, setAdding] = useState(false);
  const [stopping, setStopping] = useState(null);
  const picked = pickedHabits(data);
  const tr = trainingHabit(data, today, training);
  const trWeek = tr.planned ? t(tr.done === 1 ? 'habit.trainingWeekOne' : 'habit.trainingWeek', { done: tr.done, planned: tr.planned }) : null;
  const trSub = [trWeek, tr.weeks > 0 ? t('habit.trainingWeeks', { n: tr.weeks }) : null].filter(Boolean).join(' · ');
  let trMark = null;
  if (tr.doneToday) trMark = 'check';
  else if (tr.restToday) trMark = 'moon';
  const trState = t(tr.doneToday ? 'habit.stateDone' : tr.restToday ? 'habit.stateRest' : 'habit.stateOpen');
  return (
    <>
      <div className="section-label">{t('habit.section')}</div>
      {picked.length ? null : <p className="muted small" style={{ margin: '-2px 16px 10px' }}>{t('habit.intro')}</p>}
      <div className="list habits">
        <div className="list-row habit-row" role="group" aria-label={t('habit.trainingAria', { state: trState, week: trSub })}>
          <div className="grow">
            <div className="habit-name">{t('habit.training')}</div>
            <div className="muted small">{tr.restToday ? t('habit.trainingRest') : t('habit.trainingAuto')}</div>
            {trSub ? <div className="small tone-accent habit-count">{trSub}</div> : null}
          </div>
          <span className={`check big-check auto${tr.doneToday ? ' on' : ''}`} aria-hidden="true">{trMark ? <Icon name={trMark} /> : null}</span>
        </div>
        {picked.map((h) => {
          const on = habitDone(data, h.key, today);
          const auto = fromLog(data, h.key, today);
          const week = habitWeek(data, h, today);
          const miss = missNote(data, h, today);
          const weekText = t('habit.week', { done: Math.min(week.done, week.need), need: week.need });
          return (
            <div key={h.key} className="list-row habit-row">
              <button type="button" className="icon-btn habit-remove" aria-label={t('habit.remove', { name: nameOf(h.key) })} onClick={() => setStopping(h.key)}><Icon name="x" /></button>
              <div className="grow">
                <div className="habit-name">{nameOf(h.key)}</div>
                <div className="muted small">{auto ? t('habit.fromLog') : t(`habit.anchor.${h.anchor}`)}</div>
                <WeekBars days={week.days} />
                <div className={`small habit-count${week.done >= week.need ? ' tone-accent' : ' muted'}`}>{weekText}</div>
                {miss ? <div className="small habit-miss">{t(`habit.miss.${miss}`)}</div> : null}
              </div>
              <button
                type="button"
                className={`check big-check${auto ? ' auto' : ''}${on ? ' on' : ''}`}
                aria-pressed={on}
                disabled={auto}
                aria-label={t('habit.tickAria', { name: nameOf(h.key), state: t(on ? 'habit.stateDone' : 'habit.stateOpen'), week: weekText })}
                onClick={() => tickHabit(update, today, h.key, quests, on)}
              >{on ? <Icon name="check" /> : null}</button>
            </div>
          );
        })}
      </div>
      {picked.length < MAX_HABITS ? (
        <button type="button" className="btn secondary" style={{ margin: '4px 0 8px' }} onClick={() => setAdding(true)}><Icon name="plus" /> {t('habit.add')}</button>
      ) : null}
      {stopping ? (
        <ConfirmSheet
          title={t('habit.remove', { name: nameOf(stopping) })}
          body={t('habit.stopBody')}
          action={t('habit.stop')}
          danger={false}
          onConfirm={() => { update((d) => removeHabit(d, stopping)); announce(t('habit.removed', { name: nameOf(stopping) })); setStopping(null); }}
          onClose={() => setStopping(null)}
        />
      ) : null}
      {adding ? <AddHabitSheet data={data} onAdd={(key, anchor) => update((d) => addHabit(d, key, anchor, today))} onClose={() => setAdding(false)} /> : null}
    </>
  );
}

function AddHabitSheet({ data, onAdd, onClose }) {
  return (
    <Sheet title={t('habit.addTitle')} onClose={onClose}>
      <AddHabitForm choices={habitChoices(data)} onAdd={onAdd} onClose={onClose} />
    </Sheet>
  );
}

function AddHabitForm({ choices, onAdd, onClose }) {
  const close = useCloseSheet(onClose);
  const [key, setKey] = useState(choices[0] || null);
  const [anchor, setAnchor] = useState(choices[0] ? HABIT_ANCHOR[choices[0]] : ANCHORS[0]);
  const pick = (k) => { setKey(k); setAnchor(HABIT_ANCHOR[k]); };
  return (
    <div className="habit-sheet">
      <div className="section-label" id="habit-what">{t('habit.what')}</div>
      <div className="chip-row wrap" role="group" aria-labelledby="habit-what">
        {choices.map((k) => <button key={k} type="button" className="chip" aria-pressed={k === key} onClick={() => pick(k)}>{nameOf(k)}</button>)}
      </div>
      <div className="section-label" id="habit-when">{t('habit.when')}</div>
      <div className="chip-row wrap" role="group" aria-labelledby="habit-when">
        {ANCHORS.map((a) => <button key={a} type="button" className="chip" aria-pressed={a === anchor} onClick={() => setAnchor(a)}>{t(`habit.anchor.${a}`)}</button>)}
      </div>
      {key ? <p className="habit-plan">{t('habit.plan', { when: t(`habit.anchor.${anchor}`), what: nameOf(key) })}</p> : null}
      <p className="muted small" style={{ margin: '0 0 14px' }}>{t('habit.rule')}</p>
      <button type="button" className="btn" disabled={!key} onClick={() => { onAdd(key, anchor); close(); }}>{t('habit.addBtn')}</button>
    </div>
  );
}

/** Home: one line under the workout card for the next habit not done. */
export function HabitLine({ habit, today, quests, update }) {
  const name = nameOf(habit.key);
  const week = t('habit.week', { done: Math.min(habit.week.done, habit.week.need), need: habit.week.need });
  return (
    <div className="backup-line habit-line" role="group" aria-label={t('habit.home', { name })}>
      <span className="grow habit-line-text">
        <strong>{t('habit.home', { name })}</strong>
        <span className="muted small">{t(`habit.anchor.${habit.anchor}`)} · {week}</span>
      </span>
      <button type="button" className="check big-check" aria-pressed={false} aria-label={t('habit.homeTick', { name })} onClick={() => tickHabit(update, today, habit.key, quests, false)} />
    </div>
  );
}
