import { useEffect, useRef, useState } from 'react';

import { closeNames } from '../lib/exerciseMatch.js';
import { t, tc } from '../lib/i18n.js';
import { pushOverlay } from '../lib/overlays.js';
import { findsMove } from '../lib/arabicMoves.js';
import Icon from './Icon.jsx';

/** "Check 6 exercise names": where each name of the file goes that isn't one
 * of the person's exercises already, new ones first. Tapping one picks an
 * exercise for it, or keeps it as a new one. */
export default function ImportNames({ rows, exercises, onPick, onDone }) {
  const [open, setOpen] = useState(null); // the name being changed
  const [last, setLast] = useState(null);
  const done = useRef(onDone);
  useEffect(() => pushOverlay(() => done.current()), []); // Android back: to the preview
  const row = open && rows.find((r) => r.from === open);
  if (row) return <PickOne row={row} exercises={exercises} onBack={() => setOpen(null)} onPick={(to) => { onPick(row.from, to); setOpen(null); }} />;
  const sorted = [...rows.filter((r) => r.how === 'new'), ...rows.filter((r) => r.how !== 'new')];
  return (
    <>
      <Intro focus={!last}>{t('import.namesNote')}</Intro>
      <div className="list">
        {sorted.map((r) => (
          <NameRow key={r.from} row={r} focus={last === r.from} onClick={() => { setOpen(r.from); setLast(r.from); }} />
        ))}
      </div>
      <button type="button" className="btn" onClick={onDone}>{t('common.done')}</button>
    </>
  );
}

function Intro({ focus = true, children }) {
  const el = useRef(null);
  useEffect(() => { if (focus) el.current?.focus(); }, [focus]);
  return <div ref={el} tabIndex={-1} style={{ margin: '0 4px', outline: 'none' }}>{children}</div>;
}

function NameRow({ row, focus, onClick }) {
  const el = useRef(null);
  // Back from picking: the row that was tapped is where they were.
  useEffect(() => { if (focus) el.current?.focus(); }, [focus]);
  return (
    <button ref={el} type="button" className="list-row" onClick={onClick}>
      <div className="grow">
        <div><bdi>{row.from}</bdi></div>
        <div className="meta">{row.how === 'new' ? t('import.nameNew') : t('import.nameTo', { name: row.to })}</div>
      </div>
      <Icon name="chev" className="icon chev" />
    </button>
  );
}

function PickOne({ row, exercises, onBack, onPick }) {
  const [q, setQ] = useState('');
  const back = useRef(onBack);
  useEffect(() => pushOverlay(() => back.current()), []); // Android back: to the names
  const asked = q.trim() !== '';
  const now = row.how === 'new' ? null : exercises.find((e) => e.name === row.to);
  const shown = asked
    ? exercises.filter((e) => findsMove(q, `${e.name} ${tc(e.name)}`)).sort((x, y) => x.name.localeCompare(y.name))
    : [...(now ? [now] : []), ...closeNames(row.from, exercises).filter((e) => e !== now)];
  const option = (e) => (
    <button key={e.name} type="button" className="list-row" aria-pressed={row.how !== 'new' && row.to === e.name} onClick={() => onPick(e.name)}>
      <div className="grow"><bdi>{tc(e.name)}</bdi></div>
      {row.how !== 'new' && row.to === e.name ? <Icon name="check" className="icon tone-accent" /> : null}
    </button>
  );
  return (
    <>
      <Intro><strong><bdi>{row.from}</bdi></strong><div className="muted">{t('import.nameAsk')}</div></Intro>
      <div className="list">
        <button type="button" className="list-row" aria-pressed={row.how === 'new'} onClick={() => onPick(row.from)}>
          <div className="grow">{t('import.nameKeep')}</div>
          {row.how === 'new' ? <Icon name="check" className="icon tone-accent" /> : null}
        </button>
      </div>
      <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('import.nameSearch')} aria-label={t('import.nameSearch')} />
      {shown.length ? <><div className="section-label">{t(asked ? 'import.nameAll' : 'import.nameClose')}</div><div className="list">{shown.map(option)}</div></> : null}
      {asked && !shown.length ? <p className="muted" style={{ margin: '0 4px' }}>{t('import.nameNone')}</p> : null}
      <button type="button" className="btn secondary" onClick={onBack}>{t('common.cancel')}</button>
    </>
  );
}
