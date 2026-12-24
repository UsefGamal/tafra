import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import { CSV_MAX_BYTES } from '../lib/csv.js';
import { formatNumber, longDate, monthYear, toISO, todayISO } from '../lib/dates.js';
import { t } from '../lib/i18n.js';
import { errorKey, readImport } from '../lib/importFile.js';
import { applyImport, lastImport, previewImport, removeImport } from '../lib/importHistory.js';
import { offerUndo } from '../store/undo.js';
import { useData } from '../store/useData.js';
import Icon from './Icon.jsx';
import Sheet, { useCloseSheet } from './Sheet.jsx';

/** `key` or, for one, `keyOne`. */
const count = (key, n, vars = {}) => t(n === 1 ? `${key}One` : key, { n: formatNumber(n), ...vars });

/** The first line of a view. When the view replaces another one in the sheet
 * (`focus`), it takes the focus, so a screen reader reads on from there. */
function Lead({ focus = true, children, ...rest }) {
  const el = useRef(null);
  useEffect(() => { if (focus) el.current?.focus({ preventScroll: true }); }, [focus]);
  return <div ref={el} tabIndex={-1} style={{ margin: '0 4px', outline: 'none' }} {...rest}>{children}</div>;
}

/** Import from another app: pick the file, see what it adds, add it. The
 * last import can be taken out here again. */
export default function ImportSheet({ onClose, onMsg }) {
  const [back, setBack] = useState(false); // from Remove to the first view
  const [asking, setAsking] = useState(null); // the import to take out
  return (
    <Sheet title={asking ? t('import.remove') : t('import.title')} onClose={onClose}>
      {asking ? <Remove last={asking} onBack={() => { setBack(true); setAsking(null); }} onClose={onClose} onMsg={onMsg} /> : <Pick back={back} onRemove={setAsking} onClose={onClose} />}
    </Sheet>
  );
}

function Pick({ back, onRemove, onClose }) {
  const close = useCloseSheet(onClose);
  const navigate = useNavigate();
  const data = useData((s) => s.data);
  const activeWorkoutId = useData((s) => s.activeWorkoutId);
  const change = useData((s) => s.changeWithSnapshot);
  const file = useRef(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState(null); // { text, unit, parsed, preview }

  if (activeWorkoutId != null) {
    return (
      <div className="stack">
        <p style={{ margin: '0 4px' }}>{t('import.busy')}</p>
        <button type="button" className="btn" onClick={() => { close(); navigate('/workout'); }}>{t('import.goWorkout')}</button>
      </div>
    );
  }

  const read = (text, unit) => {
    const parsed = readImport(text, { unit, today: todayISO() });
    setFound({ text, unit, parsed, preview: previewImport(data, parsed) });
  };
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setError(null);
    setFound(null);
    if (f.size > CSV_MAX_BYTES) { setError('import.err.big'); return; }
    try {
      read(await f.text(), null);
    } catch (err) {
      setError(errorKey(err));
    }
  };
  const add = async () => {
    if (busy) return;
    setBusy(true);
    const importId = `${found.parsed.key}-${Date.now()}`;
    let n = 0;
    let done;
    try {
      done = await change((d) => {
        const preview = previewImport(d, found.parsed);
        n = preview.workouts.length;
        return applyImport(d, preview, { importId, today: todayISO() });
      });
    } finally {
      setBusy(false);
    }
    if (!done) { setError('snap.noRoom'); return; }
    offerUndo(count('import.added', n), (d) => removeImport(d, importId));
    close();
  };

  const last = lastImport(data);
  return (
    <div className="stack">
      {/* No `accept`: phones label a CSV in many ways, and the reader says what a file is. */}
      <input ref={file} type="file" hidden data-import onChange={pick} />
      {error ? <div className="warn" role="alert">{t(error)}</div> : null}
      {found ? <Preview found={found} busy={busy} onUnit={(u) => read(found.text, u)} onAdd={add} onOther={() => file.current?.click()} /> : (
        <>
          <Lead focus={back}>{t('import.intro')}</Lead>
          <button type="button" className="btn" onClick={() => file.current?.click()}>{t('import.choose')}</button>
          <details className="ex-more">
            <summary>{t('import.how')}<Icon name="chev" className="icon chev" /></summary>
            <p className="muted small">{t('import.howStrong')}</p>
          </details>
          {last ? (
            <div className="list">
              <button type="button" className="list-row" onClick={() => onRemove(last)}>
                <Icon name="trash" />
                <div className="grow"><div>{t('import.remove')}</div><div className="meta">{count('import.removeNote', last.workouts, { date: longDate(toISO(new Date(last.at))) })}</div></div>
                <Icon name="chev" className="icon chev" />
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function Preview({ found, busy, onUnit, onAdd, onOther }) {
  const { parsed, preview: p, unit } = found;
  const n = p.workouts.length;
  const needsUnit = parsed.asksUnit && !unit;
  return (
    <>
      <Lead>
        <strong>{n ? count('import.found', n, { app: parsed.source }) : t(p.tooMany ? 'import.noFit' : 'import.nothing')}</strong>
        {n ? <div className="muted"><bdi>{t('import.days', { from: monthYear(p.from), to: monthYear(p.to) })}</bdi></div> : null}
        {p.duplicates ? <div className="muted">{t('import.dup', { n: formatNumber(p.duplicates) })}</div> : null}
        {n && p.tooMany ? <div className="warn">{t('import.fit', { date: monthYear(p.from), n: formatNumber(p.tooMany) })}</div> : null}
      </Lead>
      {parsed.asksUnit ? (
        <div className="stack" style={{ gap: 6 }}>
          <div id="import-unit" style={{ margin: '0 4px' }}>{t('import.unit')}</div>
          <div className="seg" role="group" aria-labelledby="import-unit">
            {['kg', 'lb'].map((u) => <button key={u} type="button" aria-pressed={unit === u} className={unit === u ? 'on' : ''} onClick={() => onUnit(u)}>{u}</button>)}
          </div>
        </div>
      ) : null}
      {n || parsed.skipped ? (
        <details className="ex-more">
          <summary>{t('import.details')}<Icon name="chev" className="icon chev" /></summary>
          <div className="muted small stack" style={{ gap: 4 }}>
            {n ? <div>{t('import.sets', { n: formatNumber(p.sets) })}</div> : null}
            {p.newExercises.length ? <div>{t('import.newEx', { n: formatNumber(p.newExercises.length) })}<div className="preview-list">{p.newExercises.join(', ')}</div></div> : null}
            {parsed.skipped ? <div>{t('import.skipped', { n: formatNumber(parsed.skipped) })}</div> : null}
          </div>
        </details>
      ) : null}
      {n ? <button type="button" className="btn" disabled={busy || needsUnit} onClick={onAdd}>{count('import.add', n)}</button> : <button type="button" className="btn secondary" onClick={onOther}>{t('import.other')}</button>}
    </>
  );
}

function Remove({ last, onBack, onClose, onMsg }) {
  const close = useCloseSheet(onClose);
  const change = useData((s) => s.changeWithSnapshot);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (await change((d) => removeImport(d, last.id))) {
        onMsg(count('import.removed', last.workouts));
        close();
      } else setError(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack">
      <Lead>{count('import.removeAsk', last.workouts, { date: longDate(toISO(new Date(last.at))) })}</Lead>
      {error ? <div className="warn" role="alert">{t('snap.noRoom')}</div> : null}
      <button type="button" className="btn danger-fill" disabled={busy} onClick={go}>{t('import.removeGo')}</button>
      <button type="button" className="btn secondary" onClick={onBack}>{t('common.cancel')}</button>
    </div>
  );
}
