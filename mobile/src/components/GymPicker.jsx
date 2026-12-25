import { useState } from 'react';

import ConfirmSheet from './ConfirmSheet.jsx';
import Icon from './Icon.jsx';
import Sheet, { useCloseSheet } from './Sheet.jsx';
import { addGym, currentGymId, DB_STEPS, gymList, MAX_GYMS, parseStack, pickGym, removeGym, renameGym, stackSummary } from '../lib/gyms.js';
import { t, tc, tEn } from '../lib/i18n.js';
import { ALL_PLATES, BARS } from '../lib/plates.js';
import { setTraining, storedTraining, trainingSettings, updateStoredTraining } from '../lib/training.js';
import { useData } from '../store/useData.js';

const gymName = (g) => tc(g.name, 'gym') || (g.main ? t('gym.main') : t('gym.newName', { n: '' }).trim());

/** One chip per gym; tapping one makes it the gym in use. Shown on the
 * workout start screen only when there is more than one gym. */
export function GymChips({ showAdd = false }) {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const stored = storedTraining(data);
  const gyms = gymList(stored);
  const now = currentGymId(stored);
  const add = () => update((d) => updateStoredTraining(d, (tr) => addGym(tr, tEn('gym.newName', { n: gymList(tr).length + 1 }), `g${Date.now().toString(36)}`)));
  return (
    <div className="chip-row gym-chips" role="group" aria-label={t('gym.pickAria')}>
      {gyms.map((g) => (
        <button key={g.id} type="button" className={`chip${g.id === now ? ' accent' : ''}`} aria-pressed={g.id === now}
          onClick={() => update((d) => updateStoredTraining(d, (tr) => pickGym(tr, g.id)))}>{gymName(g)}</button>
      ))}
      {showAdd && gyms.length < MAX_GYMS ? <button type="button" className="chip" onClick={add}><Icon name="plus" /> {t('gym.add')}</button> : null}
    </div>
  );
}

/** Settings > Training > Equipment: the gyms, and the gear of the gym in
 * use (name, bar, plates, dumbbell step, machine weights). */
export function GymSettings() {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const stored = storedTraining(data);
  const gear = trainingSettings(data);
  const gyms = gymList(stored);
  const now = gyms.find((g) => g.id === currentGymId(stored));
  const set = (changes) => update((d) => setTraining(d, changes));
  const [removing, setRemoving] = useState(false);
  const [editing, setEditing] = useState(null);
  const stacks = Object.entries(gear.stacks && typeof gear.stacks === 'object' ? gear.stacks : {}).filter(([, s]) => Array.isArray(s) && s.length);
  return (
    <>
      <div className="section-label">{t('gym.list')}</div>
      <GymChips showAdd />
      <div className="list">
        <label className="list-row gym-name-row">
          <div className="gym-name-label">{t('gym.name')}</div>
          <input type="text" className="gym-name" value={now.name} placeholder={now.main ? t('gym.main') : ''} maxLength={30} autoComplete="off"
            onChange={(e) => update((d) => updateStoredTraining(d, (tr) => renameGym(tr, now.id, e.target.value)))} />
        </label>
      </div>
      {gyms.length > 1 ? <p className="muted small" style={{ margin: '4px 16px 8px' }}>{t('gym.inUse', { name: gymName(now) })}</p> : null}
      <div className="list">
        <label className="list-row">
          <div className="grow">{t('set.bar')}</div>
          <select style={{ width: 'auto' }} value={gear.bar} onChange={(e) => set({ bar: e.target.value })}>
            {Object.entries(BARS).map(([k, b]) => <option key={k} value={k}>{t('gymPicker.kg', { label: tc(b.label), kg: b.kg })}</option>)}
          </select>
        </label>
        <div className="list-row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div style={{ width: '100%' }}>{t('set.plates')}</div>
          {ALL_PLATES.map((p) => {
            const on = gear.plates.includes(p);
            return (
              <button key={p} type="button" className={`chip${on ? ' accent' : ''}`} aria-pressed={on}
                onClick={() => set({ plates: on ? gear.plates.filter((x) => x !== p) : [...gear.plates, p].sort((a, b) => b - a) })}>{t('unit.kg', { n: p })}</button>
            );
          })}
        </div>
        <div className="list-row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div style={{ width: '100%' }}>{t('gym.dbStep')}</div>
          {[null, ...DB_STEPS].map((v) => {
            const on = (gear.db_step ?? null) === v;
            return <button key={String(v)} type="button" className={`chip${on ? ' accent' : ''}`} aria-pressed={on} onClick={() => set({ db_step: v })}>{v == null ? t('gym.dbUsual') : t('gym.kg', { kg: v })}</button>;
          })}
        </div>
      </div>
      <div className="section-label">{t('gym.machines')}</div>
      {stacks.length ? (
        <div className="list">
          {stacks.map(([key, s]) => (
            <div key={key} className="list-row">
              <button type="button" className="grow gym-stack-open" onClick={() => setEditing(key)}>
                <div className="gym-stack-name">{key}</div>
                <div className="meta">{t('gym.stackLine', stackSummary(s))}</div>
              </button>
              <button type="button" className="icon-btn" aria-label={t('gym.removeStackAria', { name: key })}
                onClick={() => set({ stacks: Object.fromEntries(stacks.filter(([k]) => k !== key)) })}><Icon name="trash" /></button>
            </div>
          ))}
        </div>
      ) : <p className="muted small" style={{ margin: '4px 16px 12px' }}>{t('gym.noMachines')}</p>}
      {!now.main ? (
        <div className="list">
          <button type="button" className="list-row" onClick={() => setRemoving(true)}><Icon name="trash" /><div className="grow">{t('gym.remove')}</div></button>
        </div>
      ) : null}
      {editing ? (
        <StackSheet name={editing} stack={gear.stacks?.[editing] || null} onClose={() => setEditing(null)}
          onSave={(s) => set({ stacks: s ? { ...gear.stacks, [editing]: s } : Object.fromEntries(stacks.filter(([k]) => k !== editing)) })} />
      ) : null}
      {removing ? (
        <ConfirmSheet title={t('gym.removeTitle', { name: gymName(now) })} body={t('gym.removeBody')} action={t('gym.remove')}
          onConfirm={() => { update((d) => updateStoredTraining(d, (tr) => removeGym(tr, now.id))); setRemoving(false); }} onClose={() => setRemoving(false)} />
      ) : null}
    </>
  );
}

/** Type a machine's weights: a range or a list, with a live preview. */
export function StackSheet({ name, stack, onSave, onClose }) {
  const first = stack?.length ? stack.join(', ') : '';
  const [text, setText] = useState(first);
  return (
    <Sheet title={t('stack.title')} onClose={onClose} dirty={text !== first}>
      <StackBody name={name} stack={stack} text={text} setText={setText} onSave={onSave} onClose={onClose} />
    </Sheet>
  );
}

function StackBody({ name, stack, text, setText, onSave, onClose }) {
  const close = useCloseSheet(onClose);
  const parsed = parseStack(text);
  const shown = parsed ? (8 < parsed.length ? [...parsed.slice(0, 4), '…', ...parsed.slice(-3)] : parsed).join(', ') : '';
  return (
    <div className="stack" style={{ gap: 12 }}>
      <p className="muted small gym-stack-name" style={{ margin: 0 }}>{tc(name)}</p>
      <label className="stack" style={{ gap: 6 }}>
        <span className="field-label">{t('stack.label')}</span>
        <input type="text" value={text} placeholder={t('stack.placeholder')} autoComplete="off" onChange={(e) => setText(e.target.value)} />
      </label>
      <p className="muted small" style={{ margin: 0 }}>{t('stack.hint')}</p>
      <p className="small" role="status" style={{ margin: 0 }}>{parsed ? t('stack.preview', { n: parsed.length, list: shown }) : t('stack.none')}</p>
      <button type="button" className="btn" disabled={!parsed} onClick={() => { onSave(parsed); close(); }}>{t('stack.save')}</button>
      {stack?.length ? <button type="button" className="btn ghost" onClick={() => { onSave(null); close(); }}>{t('stack.clear')}</button> : null}
    </div>
  );
}
