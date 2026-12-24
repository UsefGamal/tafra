import { useEffect, useRef, useState } from 'react';

import { eatenFrom, labelAddsUp, LABEL_KEYS } from '../lib/foodLabel.js';
import { t } from '../lib/i18n.js';
import { labelScanAvailable, readLabel } from '../store/labelScan.js';
import Icon from './Icon.jsx';

const text = (v) => (v === null || v === undefined ? '' : String(v));
const BASES = ['per100', 'serving'];

/** One form per column, so corrections in one survive a look at the other.
 * Per 100 g asks for grams; a serving starts at one. A column with no
 * heading (label.unsure) could be either. */
const formsOf = (label) => Object.fromEntries(BASES.map((b) => {
  const from = label[b] || label.unsure;
  if (!from) return [b, null];
  const values = Object.fromEntries(LABEL_KEYS.map((k) => [k, text(from[k])]));
  return [b, { values, amount: b === 'per100' ? text(label.servingSize ?? 100) : '1' }];
}));

/** Scan a food label: the numbers read stand here as they are on the pack,
 * to check and correct, with how much was eaten. Every change goes to the
 * sheet's own fields through `onChange` (null while there is no scan);
 * kcal or protein the reader missed comes through as null, and the sheet
 * can't save until it is typed. */
export default function LabelScan({ hideKcal, busy, onBusy, onChange }) {
  const fileRef = useRef(null);
  const buttonRef = useRef(null);
  const panelRef = useRef(null);
  const titleRef = useRef(null);
  const live = useRef(true);
  const [msg, setMsg] = useState('');
  const [label, setLabel] = useState(null);
  const [basis, setBasis] = useState('');
  const [forms, setForms] = useState(null);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  // A new reading opens below the button, often under the fold.
  useEffect(() => {
    if (!label) return;
    titleRef.current?.focus({ preventScroll: true });
    panelRef.current?.scrollIntoView({ block: 'start' });
  }, [label]);
  if (!labelScanAvailable()) return null;

  const apply = (b, next) => {
    setBasis(b);
    setForms(next);
    const form = next[b];
    onChange(form ? eatenFrom(form.values, Number(form.amount) / (b === 'per100' ? 100 : 1)) : eatenFrom(null, 0));
  };
  const onPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onBusy(true);
    setMsg(t('label.reading'));
    const read = await readLabel(file).catch(() => null);
    if (!live.current) return;
    onBusy(false);
    setMsg(read ? '' : t('label.none'));
    if (!read) { buttonRef.current?.focus(); return; }
    setLabel(read);
    apply(read.per100 ? 'per100' : read.serving ? 'serving' : '', formsOf(read));
  };
  const remove = () => { setLabel(null); setForms(null); setBasis(''); onChange(null); buttonRef.current?.focus(); };

  const form = forms?.[basis] || null;
  const keys = LABEL_KEYS.filter((k) => k !== 'kcal' || !hideKcal);
  const missing = form ? keys.filter((k) => form.values[k] === '') : [];
  const ate = Number(form?.amount) > 0;
  const edit = (change) => apply(basis, { ...forms, [basis]: { ...form, ...change } });
  const choices = forms ? BASES.filter((b) => forms[b]) : [];
  return (
    <>
      <button ref={buttonRef} type="button" className="btn secondary" disabled={busy} onClick={() => fileRef.current?.click()}><Icon name="camera" /> {t(busy ? 'label.reading' : label ? 'label.again' : 'label.scan')}</button>
      <input ref={fileRef} className="label-photo" type="file" accept="image/*" capture="environment" hidden onChange={onPhoto} />
      <div className={msg && !busy ? 'muted small' : 'sr-only'} role="status">{msg}</div>
      {label ? (
        <div ref={panelRef} className="stack label-scan" role="group" aria-labelledby="label-title">
          <div className="row">
            <div className="grow">
              <div ref={titleRef} className="field-label" id="label-title" tabIndex={-1}>{t('label.title')}</div>
              <div className="muted small">{t(form ? 'label.check' : 'label.which')}</div>
            </div>
            <button type="button" className="icon-btn" aria-label={t('label.close')} disabled={busy} onClick={remove}><Icon name="x" /></button>
          </div>
          {choices.length === 2 ? (
            <div className="seg" role="group" aria-label={t('label.basis')}>
              {choices.map((b) => (
                <button key={b} type="button" className={basis === b ? 'on' : ''} aria-pressed={basis === b} disabled={busy} onClick={() => apply(b, forms)}>{t(`label.${b}`, { unit: label.unit })}</button>
              ))}
            </div>
          ) : <div className="small">{t(`label.${basis}`, { unit: label.unit })}</div>}
          {form ? (
            <>
              <div className="label-grid">
                {keys.map((k) => (
                  <label key={k} className="field">
                    <span>{t(`other.${k}`)}</span>
                    <input type="number" inputMode="decimal" min="0" step="any" disabled={busy} value={form.values[k]} placeholder={t('label.missing')} onChange={(e) => edit({ values: { ...form.values, [k]: e.target.value } })} />
                  </label>
                ))}
              </div>
              {missing.length ? <div className="small label-warn" role="note">{t('label.gap')}</div> : null}
              {label.odd || !labelAddsUp(form.values) ? <div className="small label-warn" role="note">{t('label.odd')}</div> : null}
              <label className="field">
                <span>{basis === 'per100' ? t('label.ate', { unit: label.unit }) : t(label.servingSize ? 'label.ateServingsOf' : 'label.ateServings', { size: label.servingSize, unit: label.unit })}</span>
                <input type="number" inputMode="decimal" min="0" step="any" disabled={busy} value={form.amount} onChange={(e) => edit({ amount: e.target.value })} />
              </label>
              {ate ? null : <div className="small label-warn" role="note">{t('label.needAmount')}</div>}
            </>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
