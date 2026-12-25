import { useState } from 'react';

import { t, tc } from '../lib/i18n.js';
import { activeBlock, isWeekEdited, planRule, resetWeek, setPlanRule, setWeekday, WEEKDAYS } from '../lib/plan.js';
import { hiddenMade } from '../lib/madeWorkout.js';
import { RULES } from '../lib/progression.js';
import { planMode, setPlanMode } from '../lib/rotation.js';

/** Choose which session goes on each weekday, every week. */
export default function MyWeek({ data, update, content, training, open = false }) {
  const [refused, setRefused] = useState(false);
  if (!activeBlock(data)) return null;
  const schedule = training.trainer_plan.schedule;
  const sessionOf = (day) => schedule.find((e) => e.day === day)?.session ?? 'rest';
  const trainingDays = WEEKDAYS.filter((d) => sessionOf(d) !== 'rest').length;
  const set = (day, session) => {
    if (session === 'rest' && sessionOf(day) !== 'rest' && trainingDays === 1) { setRefused(true); return; }
    setRefused(false);
    update((d) => setWeekday(d, content, day, session));
  };
  // Start the list on the person's week start.
  const order = data.profile?.week_start === 'mon' ? [...WEEKDAYS.slice(1), WEEKDAYS[0]] : WEEKDAYS;
  const mode = planMode(data);
  const rotation = training.rotation || null;
  const labelOf = (key) => training.program.find((p) => p.key === key)?.label || key;
  const rule = planRule(data);
  return (
    <details className="card more" open={open || undefined}>
      <summary>{t(mode === 'rotation' ? 'week.myWeekRotation' : 'week.myWeek')}</summary>
      <div className="seg" role="group" aria-label={t('week.mode')} style={{ marginTop: 8 }}>
        {['weekdays', 'rotation'].map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} className={mode === m ? 'on' : ''} onClick={() => update((d) => setPlanMode(d, m))}>{t(m === 'rotation' ? 'week.modeRotation' : 'week.modeWeekdays')}</button>
        ))}
      </div>
      <p className="muted small" style={{ margin: '8px 0' }}>{t(mode === 'rotation' ? 'week.modeRotationNote' : 'week.modeWeekdaysNote')}</p>
      {rotation ? (
        <>
          <p className="small" style={{ margin: '0 0 4px' }}>{t('week.rotationNext', { label: labelOf(rotation.order[rotation.anchor]) })}</p>
          <p className="muted small" style={{ margin: '0 0 8px' }}>{t('week.rotationOrder', { order: rotation.order.map(labelOf).join(' · ') })}</p>
        </>
      ) : null}
      <p className="muted small" style={{ margin: '8px 0' }}>{t(mode === 'rotation' ? 'week.rotationWeekNote' : 'week.myWeekNote')}</p>
      <div className="stack" style={{ gap: 8 }}>
        {order.map((day) => (
          <label key={day} className="field" style={{ margin: 0 }}>
            <span>{t(`day.${day}`)}</span>
            <select value={sessionOf(day)} onChange={(e) => set(day, e.target.value)}>
              {training.program.filter((p) => !hiddenMade(p)).map((p) => <option key={p.key} value={p.key}>{tc(p.label)}</option>)}
              <option value="rest">{t('week.rest')}</option>
            </select>
          </label>
        ))}
      </div>
      {refused ? <p className="small" role="alert" style={{ margin: '8px 0 0', color: 'var(--warn)' }}>{t('week.needOneDay')}</p> : null}
      <label className="field" style={{ margin: '12px 0 0' }}>
        <span>{t('prog.planRule')}</span>
        <select value={rule} onChange={(e) => update((d) => setPlanRule(d, e.target.value))}>
          {RULES.filter((r) => r !== 'time').map((r) => <option key={r} value={r}>{t(`prog.${r}`)}</option>)}
        </select>
      </label>
      <p className="muted small" style={{ margin: '6px 0 0' }}>{t('prog.planRuleNote')}</p>
      {isWeekEdited(data, content) ? (
        <button type="button" className="btn ghost small" style={{ marginTop: 10 }} onClick={() => update((d) => resetWeek(d, content))}>{t('week.reset')}</button>
      ) : null}
    </details>
  );
}
