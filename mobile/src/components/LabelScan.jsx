import { useEffect, useRef, useState } from 'react';

import { eatenFrom, labelAddsUp, LABEL_KEYS } from '../lib/foodLabel.js';
import { t } from '../lib/i18n.js';
import { labelScanAvailable, readLabel } from '../store/labelScan.js';
import Icon from './Icon.jsx';

const text = (v) => (v === null || v === undefined ? '' : String(v));
const startOf = (label, basis) => {
  const values = Object.fromEntries(LABEL_KEYS.map((k) => [k, text(label[basis]?.[k])]));
  // Per 100 g asks for grams; a serving starts at one.
  return { basis, values, amount: basis === 'per100' ? text(label.servingSize ?? 100) : '1' };
};

/** Scan a food label: the numbers read stand here as they are on the pack,
 * to check and correct, with how much was eaten. Every change goes to the
 * sheet's own fields through `onChange` (null while there is no scan);
 * kcal or protein the reader missed comes through as null, and the sheet
 * can't save until it is typed. */
export default function LabelScan({ hideKcal, onChange }) {
  const fileRef = useRef(null);
  const panelRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [label, setLabel] = useState(null);
  const [form, setForm] = useState(null);
  // A new reading opens below the button, often under the fold.
  useEffect(() => { if (label) panelRef.current?.scrollIntoView({ block: 'start' }); }, [label]);
  if (!labelScanAvailable()) return null;

  const apply = (next) => {
    setForm(next);
    onChange(next && eatenFrom(next.values, Number(next.amount) / (next.basis === 'per100' ? 100 : 1)));
  };
  const onPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setMsg('');
    const read = await readLabel(file).catch(() => null);
    setBusy(false);
    if (!read) { setMsg(t('label.none')); return; }
    setLabel(read);
    apply(startOf(read, read.per100 ? 'per100' : 'serving'));
  };
  const ate = Number(form?.amount) > 0;
  const keys = LABEL_KEYS.filter((k) => k !== 'kcal' || !hideKcal);
  const missing = form ? keys.filter((k) => form.values[k] === '') : [];
  return (
    <>
      <button type="button" className="btn secondary" disabled={busy} onClick={() => fileRef.current?.click()}><Icon name="camera" /> {t(busy ? 'label.reading' : form ? 'label.again' : 'label.scan')}</button>
      <input ref={fileRef} className="label-photo" type="file" accept="image/*" capture="environment" hidden onChange={onPhoto} />
      {msg ? <div className="muted small" role="status">{msg}</div> : null}
      {form ? (
        <div ref={panelRef} className="stack label-scan" role="group" aria-labelledby="label-title">
          <div className="row">
            <div className="grow">
              <div className="field-label" id="label-title" role="status">{t('label.title')}</div>
              <div className="muted small">{t('label.check')}</div>
            </div>
            <button type="button" className="icon-btn" aria-label={t('label.close')} onClick={() => { setLabel(null); apply(null); }}><Icon name="x" /></button>
          </div>
          {label.per100 && label.serving ? (
            <div className="seg" role="group" aria-label={t('label.basis')}>
              {['per100', 'serving'].map((b) => (
                <button key={b} type="button" className={form.basis === b ? 'on' : ''} aria-pressed={form.basis === b} onClick={() => apply(startOf(label, b))}>{t(`label.${b}`, { unit: label.unit })}</button>
              ))}
            </div>
          ) : <div className="small">{t(`label.${form.basis}`, { unit: label.unit })}</div>}
          <div className="label-grid">
            {keys.map((k) => (
              <label key={k} className="field">
                <span>{t(`other.${k}`)}</span>
                <input type="number" inputMode="decimal" min="0" step="any" value={form.values[k]} placeholder={t('label.missing')} onChange={(e) => apply({ ...form, values: { ...form.values, [k]: e.target.value } })} />
              </label>
            ))}
          </div>
          {missing.length ? <div className="small label-warn" role="note">{t('label.gap')}</div> : null}
          {!hideKcal && !labelAddsUp(form.values) ? <div className="small label-warn" role="note">{t('label.odd')}</div> : null}
          <label className="field">
            <span>{form.basis === 'per100' ? t('label.ate', { unit: label.unit }) : t(label.servingSize ? 'label.ateServingsOf' : 'label.ateServings', { size: label.servingSize, unit: label.unit })}</span>
            <input type="number" inputMode="decimal" min="0" step="any" value={form.amount} onChange={(e) => apply({ ...form, amount: e.target.value })} />
          </label>
          {ate ? null : <div className="small label-warn" role="note">{t('label.needAmount')}</div>}
        </div>
      ) : null}
    </>
  );
}
