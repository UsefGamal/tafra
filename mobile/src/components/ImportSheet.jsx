import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import { CSV_MAX_BYTES } from '../lib/csv.js';
import { isAppleFile } from '../lib/appleHealth.js';
import { choicesOf, libraryOf, matchNames, namesIn, withNames } from '../lib/exerciseMatch.js';
import { formatNumber, longDate, monthYear, toISO, todayISO } from '../lib/dates.js';
import { t } from '../lib/i18n.js';
import { errorKey, readImport } from '../lib/importFile.js';
import { applyImport, lastImport, previewImport, removeImport, withImportNames } from '../lib/importHistory.js';
import { readApple } from '../store/readApple.js';
import { offerUndo } from '../store/undo.js';
import { content, useData } from '../store/useData.js';
import Icon from './Icon.jsx';
import ImportNames from './ImportNames.jsx';
import Sheet, { useCloseSheet } from './Sheet.jsx';

/** `key` or, for one, `keyOne`. */
const count = (key, n, vars = {}) => t(n === 1 ? `${key}One` : key, { n: formatNumber(n), ...vars });

/** `key` for an import of workouts, or of workouts and weigh-ins. */
function removeText(key, last) {
  const date = longDate(toISO(new Date(last.at)));
  return last.days ? t(`${key}All`, { n: formatNumber(last.workouts), days: formatNumber(last.days), date }) : count(key, last.workouts, { date });
}

/** The first line of a view. When the view replaces another one in the sheet
 * (`focus`), it takes the focus, so a screen reader reads on from there. */
function Lead({ focus = true, children, ...rest }) {
  const el = useRef(null);
  useEffect(() => { if (focus) el.current?.focus({ preventScroll: true }); }, [focus]);
  return <div ref={el} tabIndex={-1} style={{ margin: '0 4px', outline: 'none' }} {...rest}>{children}</div>;
}

const LIBRARY = libraryOf(content.training);
const lower = (s) => s.toLowerCase();

/** The read file as it would go into `data`: which exercise each name goes to
 * (what they pick now, else picked last time, else matched) and what's added.
 * Our own export keeps its names as they are. */
function plan(data, parsed, picked) {
  const rows = parsed.key === 'fitness-os' ? [] : matchNames(namesIn(parsed), { exercises: data.exercises, library: LIBRARY, groups: parsed.groups, picked: { ...data.settings?.import_names, ...picked } });
  return { rows, preview: previewImport(data, withNames(parsed, rows)) };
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
  const [found, setFound] = useState(null); // { text, unit, parsed }
  const [picked, setPicked] = useState({}); // names they sent to an exercise, by lower-case name
  const [reading, setReading] = useState(null); // percent of a big file read
  const job = useRef(null);
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; job.current?.stop(); }; }, []); // the sheet closed while reading
  const [view, setView] = useState('preview'); // or 'names'
  const planned = useMemo(() => (found ? plan(data, found.parsed, picked) : null), [data, found, picked]);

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
    setFound({ text, unit, parsed });
  };
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setError(null);
    setFound(null);
    setPicked({});
    setView('preview');
    try {
      if (isAppleFile(new Uint8Array(await f.slice(0, 64).arrayBuffer()))) {
        if (gone.current) return;
        setReading(0);
        job.current = readApple(f, { today: todayISO(), onPart: (part) => setReading(Math.floor(part * 100)) });
        try {
          setFound({ text: null, unit: null, parsed: await job.current.done });
        } finally {
          job.current = null;
          setReading(null);
        }
        return;
      }
      if (f.size > CSV_MAX_BYTES) {
        // A FitNotes backup is called that whatever its size.
        setError((await f.slice(0, 64).text()).startsWith('SQLite') ? 'import.err.fitnotes' : 'import.err.big');
        return;
      }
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
    let days = 0;
    const before = data.settings?.import_names;
    let done;
    try {
      done = await change((d) => {
        const { preview } = plan(d, found.parsed, picked);
        n = preview.workouts.length;
        days = preview.body.length;
        return applyImport(d, preview, { importId, today: todayISO(), picked });
      });
    } finally {
      setBusy(false);
    }
    if (!done) { setError('snap.noRoom'); return; }
    // The names picked just now go too.
    offerUndo(days ? t('import.addedAll') : count('import.added', n), (d) => withImportNames(removeImport(d, importId), before));
    close();
  };

  const last = lastImport(data);
  return (
    <div className="stack">
      {/* No `accept`: phones label a CSV in many ways, and the reader says what a file is. */}
      <input ref={file} type="file" hidden data-import onChange={pick} />
      {error ? <div className="warn" role="alert">{t(error)}</div> : null}
      {reading != null ? (
        <>
          <Lead>{t('import.reading', { n: reading })}</Lead>
          <div className="progress" role="progressbar" aria-label={t('import.readingBar')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={reading}><span style={{ transform: `scaleX(${reading / 100})` }} /></div>
          <button type="button" className="btn secondary" onClick={() => { job.current?.stop(); job.current = null; setReading(null); }}>{t('common.cancel')}</button>
        </>
      ) : found && view === 'names' ? (
        <ImportNames rows={toCheck(planned)} exercises={choicesOf(data.exercises, LIBRARY)} onPick={(from, to) => setPicked((p) => ({ ...p, [lower(from)]: to }))} onDone={() => setView('preview')} />
      ) : found ? <Preview found={found} planned={planned} busy={busy} onNames={() => setView('names')} onUnit={(u) => read(found.text, u)} onAdd={add} onOther={() => file.current?.click()} /> : (
        <>
          <Lead focus={back}>{t('import.intro')}</Lead>
          <button type="button" className="btn" onClick={() => file.current?.click()}>{t('import.choose')}</button>
          <details className="ex-more">
            <summary>{t('import.how')}<Icon name="chev" className="icon chev" /></summary>
            <p className="muted small">{t('import.howFitnotes')}</p>
            <p className="muted small">{t('import.howStrong')}</p>
            <p className="muted small">{t('import.howApple')}</p>
          </details>
          {last ? (
            <div className="list">
              <button type="button" className="list-row" onClick={() => onRemove(last)}>
                <Icon name="trash" />
                <div className="grow"><div>{t('import.remove')}</div><div className="meta">{removeText('import.removeNote', last)}</div></div>
                <Icon name="chev" className="icon chev" />
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/** The names worth a look: used by what's added, and not one we have. */
function toCheck({ rows, preview }) {
  const used = new Set(preview.workouts.flatMap((w) => w.sets.map((s) => lower(s.exercise))));
  return rows.filter((r) => r.how !== 'same' && used.has(lower(r.to)));
}

function Preview({ found, planned, busy, onNames, onUnit, onAdd, onOther }) {
  const { parsed, unit } = found;
  const p = planned.preview;
  const names = toCheck(planned).length;
  const n = p.workouts.length;
  const days = p.body.length;
  const needsUnit = parsed.asksUnit && !unit;
  return (
    <>
      <Lead>
        <strong><bdi>{n ? count('import.found', n, { app: parsed.source }) : days ? t('import.fromApp', { app: parsed.source }) : t(p.tooMany ? 'import.noFit' : 'import.nothing')}</bdi></strong>
        {days ? <div><bdi>{t('import.bodyDays', { n: formatNumber(days) })}</bdi></div> : null}
        {n || days ? <div className="muted"><bdi>{t('import.days', { from: monthYear(p.from), to: monthYear(p.to) })}</bdi></div> : null}
        {p.duplicates ? <div className="muted">{t('import.dup', { n: formatNumber(p.duplicates) })}</div> : null}
        {n && p.tooMany ? <div className="warn">{t('import.fit', { date: monthYear(p.from), n: formatNumber(p.tooMany) })}</div> : null}
      </Lead>
      {parsed.asksUnit ? (
        <div className="stack" style={{ gap: 6 }}>
          <div id="import-unit" style={{ margin: '0 4px' }}>{t('import.unit')}</div>
          <div className="seg" role="group" aria-labelledby="import-unit">
            {['kg', 'lb'].map((u) => <button key={u} type="button" aria-pressed={unit === u} className={unit === u ? 'on' : ''} onClick={() => onUnit(u)}>{t(u === 'kg' ? 'history.kg' : 'importSheet.lb')}</button>)}
          </div>
        </div>
      ) : null}
      {names ? (
        <div className="list">
          <button type="button" className="list-row" onClick={onNames}>
            <div className="grow">{count('import.names', names)}</div>
            <Icon name="chev" className="icon chev" />
          </button>
        </div>
      ) : null}
      {n || parsed.skipped ? (
        <details className="ex-more">
          <summary>{t('import.details')}<Icon name="chev" className="icon chev" /></summary>
          <div className="muted small stack" style={{ gap: 4 }}>
            {p.sets ? <div>{t('import.sets', { n: formatNumber(p.sets) })}</div> : null}
            {p.newExercises.length ? <div>{t('import.newEx', { n: formatNumber(p.newExercises.length) })}<div className="preview-list">{p.newExercises.join(', ')}</div></div> : null}
            {parsed.skipped ? <div>{t(parsed.key === 'apple' ? 'import.skippedApple' : 'import.skipped', { n: formatNumber(parsed.skipped) })}</div> : null}
          </div>
        </details>
      ) : null}
      {n || days ? <button type="button" className="btn" disabled={busy || needsUnit} onClick={onAdd}>{days ? t('import.addAll') : count('import.add', n)}</button> : <button type="button" className="btn secondary" onClick={onOther}>{t('import.other')}</button>}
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
        onMsg(last.days ? t('import.removedAll') : count('import.removed', last.workouts));
        close();
      } else setError(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack">
      <Lead>{removeText('import.removeAsk', last)}</Lead>
      {error ? <div className="warn" role="alert">{t('snap.noRoom')}</div> : null}
      <button type="button" className="btn danger-fill" disabled={busy} onClick={go}>{t('import.removeGo')}</button>
      <button type="button" className="btn secondary" onClick={onBack}>{t('common.cancel')}</button>
    </div>
  );
}
