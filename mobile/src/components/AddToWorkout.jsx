import { useState } from 'react';
import { useNavigate } from 'react-router';

import Icon from './Icon.jsx';
import Sheet from './Sheet.jsx';
import { t, tc } from '../lib/i18n.js';
import * as M from '../lib/myRoutine.js';
import { content, useData } from '../store/useData.js';

const SHORT = { sunday: 'my.sun', monday: 'my.mon', tuesday: 'my.tue', wednesday: 'my.wed', thursday: 'my.thu', friday: 'my.fri', saturday: 'my.sat' };

/** "Add to a workout" on an exercise's page (friend feedback, Dec 2026):
 * look at the exercise first, then put it in one or more workouts of the
 * running plan, or start a new workout with it. */
export default function AddToWorkout({ name, group = 'Other', equipment = null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn" style={{ marginBottom: 12 }} onClick={() => setOpen(true)}><Icon name="plus" /> {t('addTo.button')}</button>
      {open ? <AddSheet name={name} group={group} equipment={equipment} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function AddSheet({ name, group, equipment, onClose }) {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const navigate = useNavigate();
  const [newName, setNewName] = useState('');
  const rows = M.workoutsFor(data, content, name);
  const ex = { name, group, equipment };
  const create = () => {
    let made = null;
    update((d) => {
      const r = M.createSession(d, newName);
      made = r.key;
      return made ? M.addExercise(r.data, made, ex) : d;
    });
    if (made) navigate(`/plan/mine/${made}`);
  };
  return (
    <Sheet title={t('addTo.title', { name })} onClose={onClose}>
      <p className="muted small" style={{ margin: '0 4px 10px' }}>{t('addTo.note')}</p>
      {rows.length ? (
        <div className="list">
          {rows.map((r) => {
            const days = r.days.map((d) => t(SHORT[d])).join(' · ') || t('my.noDays');
            return (
              <button key={r.key} type="button" className="list-row" disabled={r.has} onClick={() => update((d) => M.addToWorkout(d, content, r.key, ex))}>
                <div className="grow">
                  <div>{tc(r.label)}{r.custom ? <span className="chip small" style={{ marginInlineStart: 8 }}>{t('addTo.yours')}</span> : null}</div>
                  <div className="meta small">{days}</div>
                </div>
                {r.has ? <span className="accent-line small"><Icon name="check" /> {t('addTo.added')}</span> : <Icon name="plus" className="icon" />}
              </button>
            );
          })}
        </div>
      ) : null}
      <section className="card" style={{ marginTop: 12 }}>
        <label className="field" style={{ margin: 0 }}>
          <span>{t('addTo.newLabel')}</span>
          <input type="text" value={newName} maxLength={M.MAX_NAME} placeholder={t('my.namePlaceholder')} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') create(); }} />
        </label>
        <button type="button" className="btn secondary" style={{ marginTop: 10 }} disabled={!newName.trim()} onClick={create}><Icon name="plus" /> {t('addTo.create')}</button>
      </section>
    </Sheet>
  );
}
