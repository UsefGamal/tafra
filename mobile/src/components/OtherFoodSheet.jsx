import { useEffect, useRef, useState } from 'react';

import { t, tc } from '../lib/i18n.js';
import { addExtra } from '../lib/foodExtras.js';
import { kcalHidden } from '../lib/safety.js';
import { SIZE_FACTORS, sizedFood, cleanBarcode, cleanFood, foodByBarcode, forgetFood, logCustomMeal, MAX_CARBS_FAT, MAX_FOOD_NAME, MAX_KCAL, MAX_PROTEIN, myFoods, quietKcal, replacesFood } from '../lib/myFoods.js';
import { readBarcode, scanFormats } from '../store/barcode.js';
import { clearCameraPhotos } from '../store/native.js';
import { feedback } from '../store/feedback.js';
import { listen, voiceAvailable } from '../store/voice.js';
import { parseFood } from '../lib/voiceParse.js';
import Icon from './Icon.jsx';
import LabelScan from './LabelScan.jsx';
import Sheet, { useCloseSheet } from './Sheet.jsx';
import Stepper from './Stepper.jsx';
import { westernDigits } from '../lib/digits.js';
import NumField from './NumField.jsx';

function Form({ data, update, date, slot, entry, adding, planned, onDirty }) {
  const close = useCloseSheet();
  // A sized "about" entry (T-30) opens with its numbers but no name, so a
  // typed save is a real entry and its label never lands in My foods.
  const name0 = entry?.about ? '' : entry?.name ?? '';
  const [name, setName] = useState(name0);
  const [heard, setHeard] = useState('');
  // A snack added on top starts smaller than a whole meal (UX-13).
  const kcal0 = entry?.kcal ?? (adding ? 150 : 400);
  const protein0 = entry?.protein ?? (adding ? 10 : 20);
  const [kcal, setKcal] = useState(kcal0);
  const [protein, setProtein] = useState(protein0);
  const [carbs, setCarbs] = useState(entry?.carbs ?? '');
  const [fat, setFat] = useState(entry?.fat ?? '');
  const onCarbs = (e) => setCarbs(e.target.value);
  const onFat = (e) => setFat(e.target.value);
  // A barcode (UX compare): scanned or typed once with a food, found again next time.
  const [barcode, setBarcode] = useState(entry?.barcode ?? '');
  const [scanMsg, setScanMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [canScan, setCanScan] = useState(false);
  // Food label scan: the label's numbers for what was eaten, null without a
  // scan. Calories or protein it missed must be typed before saving.
  const [scan, setScan] = useState(/** @type {any} */ (null));
  const [scanning, setScanning] = useState(false);
  const [codeTouched, setCodeTouched] = useState(false);
  const fileRef = useRef(null);
  // T-09: typed and not saved, so a stray close asks first.
  const dirty = name.trim() !== name0.trim() || kcal !== kcal0 || protein !== protein0 || barcode.trim() !== (entry?.barcode ?? '') || scan !== null || String(carbs) !== String(entry?.carbs ?? '') || String(fat) !== String(entry?.fat ?? '');
  useEffect(() => { onDirty?.(dirty); }, [dirty, onDirty]);
  useEffect(() => {
    let live = true;
    scanFormats().then((list) => live && setCanScan(list.length > 0));
    return () => { live = false; };
  }, []);
  const found = foodByBarcode(data, barcode);
  const code = cleanBarcode(barcode);
  // A typed code shows its error once it is long enough or the field is left.
  const codeBad = Boolean(barcode.trim()) && !code && (codeTouched || westernDigits(barcode).replace(/\D/g, '').length >= 13);
  // A barcode is kept with a named food only (My foods), so it needs a name.
  const needName = Boolean(code) && !found && !name.trim();
  const onPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    const read = await readBarcode(file).catch(() => null);
    clearCameraPhotos();
    setBusy(false);
    if (!read) { setScanMsg(t('barcode.none')); return; }
    setBarcode(read);
    setScanMsg(foodByBarcode(data, read) ? '' : t('barcode.new'));
  };
  // Hide calories on (T-02): no kcal anywhere here; the default is kept
  // quietly so saving still works.
  const hidden = kcalHidden(data);
  const kcalSaved = hidden ? quietKcal(kcal, protein, carbs, fat) : kcal;
  const line = (f) => (hidden ? t('meals.proteinOnly', { protein: f.protein }) : t('meals.kcalProtein', { kcal: f.kcal, protein: f.protein }));
  const food = barcode.trim() && !code ? null : cleanFood({ name, kcal: kcalSaved, protein, carbs, fat, barcode, kcal_guess: hidden });
  const saved = myFoods(data);
  const gap = Boolean(scan) && (scan.protein === null || (!hidden && scan.kcal === null));
  const beforeScan = useRef(/** @type {any} */ (null));
  const onScan = (got) => {
    // Removing the label puts back what was there before it.
    if (!scan && got) beforeScan.current = { kcal, protein, carbs, fat };
    const next = got ? { ...got, kcal: got.kcal ?? (hidden ? beforeScan.current.kcal : 0) } : beforeScan.current;
    setScan(got);
    if (!next) return;
    setKcal(Math.min(MAX_KCAL, next.kcal));
    setProtein(Math.min(MAX_PROTEIN, next.protein ?? 0));
    for (const [k, set] of /** @type {const} */ ([['carbs', setCarbs], ['fat', setFat]])) set(next[k] === null || next[k] === '' ? '' : Math.min(MAX_CARBS_FAT, next[k]));
  };
  // A number typed here instead fills the label's gap too.
  const own = (k, set) => (v) => { set(v); if (scan) setScan({ ...scan, [k]: v }); };
  const log = (f) => {
    update((d) => (adding ? addExtra(d, date, slot, f) : logCustomMeal(d, date, slot, f)));
    feedback('meal');
    close();
  };
  // T-30: no numbers needed, sized against the planned meal.
  const sizes = !adding && sizedFood(planned, 'same', '') ? Object.keys(SIZE_FACTORS) : [];
  return (
    <div className="stack">
      {sizes.length ? (
        <div role="group" aria-labelledby="size-title">
          <div className="field-label" id="size-title">{t('other.sizeTitle')}</div>
          <div className="row" style={{ gap: 8 }}>
            {sizes.map((k) => (
              <button key={k} type="button" className="btn secondary small grow" onClick={() => log(sizedFood(planned, k, t(`other.size.${k}Name`)))}>{t(`other.size.${k}`)}</button>
            ))}
          </div>
          <div className="muted small" style={{ marginTop: 6 }}>{t('other.sizeNote')}</div>
        </div>
      ) : null}
      <label className="field">
        <span>{t('barcode.label')}</span>
        <input type="text" inputMode="numeric" dir="ltr" value={barcode} maxLength={18} placeholder={t('other.optional')} aria-invalid={codeBad || undefined} onBlur={() => setCodeTouched(true)} onChange={(e) => { setBarcode(e.target.value); setScanMsg(''); }} />
      </label>
      {codeBad ? <div className="muted small" role="alert">{t('barcode.check')}</div> : null}
      {canScan ? (
        <>
          <button type="button" className="btn secondary" disabled={busy} onClick={() => fileRef.current?.click()}><Icon name="camera" /> {t(busy ? 'barcode.reading' : 'barcode.scan')}</button>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={onPhoto} />
        </>
      ) : null}
      {found ? (
        <div className="list">
          <button type="button" className="list-row my-food-pick" onClick={() => log(found)}>
            <Icon name="check" className="icon tone-accent" />
            <div className="grow"><div>{t('barcode.found', { name: found.name })}</div><div className="meta small">{line(found)}</div></div>
          </button>
        </div>
      ) : null}
      {scanMsg ? <div className="muted small" role="status">{scanMsg}</div> : null}
      {saved.length ? (
        <div>
          <div className="section-label" style={{ marginTop: 0 }}>{t('other.mine')}</div>
          <div className="list">
            {saved.map((f) => (
              <div key={f.name} className="list-row my-food">
                <button type="button" className="grow my-food-pick" onClick={() => log(f)}>
                  <div>{tc(f.name)}</div>
                  <div className="meta small">{line(f)}</div>
                </button>
                <button type="button" className="icon-btn" aria-label={t('other.forget', { name: f.name })} onClick={() => update((d) => forgetFood(d, f.name))}><Icon name="x" /></button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <LabelScan hideKcal={hidden} busy={scanning} onBusy={setScanning} onChange={onScan} />
      {/* Voice logging (trendy pack): say the food and its numbers; the fields fill, Save still saves. */}
      {voiceAvailable() ? (
        <div className="row voice-row">
          <button type="button" className="btn secondary small" onClick={async () => {
            const words = await listen(t('voice.foodPrompt'));
            if (!words) return;
            const got = parseFood(words);
            if (got.name) setName(got.name.slice(0, MAX_FOOD_NAME));
            if (got.kcal !== undefined && !hidden) setKcal(Math.min(MAX_KCAL, got.kcal));
            if (got.protein !== undefined) setProtein(Math.min(MAX_PROTEIN, got.protein));
            setHeard(t('voice.heardFood', { words }));
          }}><Icon name="mic" /> {t('voice.food')}</button>
          <span className="muted small grow" role="status">{heard}</span>
        </div>
      ) : null}
      <label className="field">
        <span>{t('other.name')}</span>
        <input type="text" value={name} maxLength={MAX_FOOD_NAME} placeholder={t('other.namePlaceholder')} onChange={(e) => setName(e.target.value)} />
      </label>
      {food && replacesFood(data, food) ? <div className="muted small" role="note">{t('other.replaces', { name: replacesFood(data, food).name })}</div> : null}
      {scan ? <div className="section-label" style={{ marginTop: 0 }}>{t('label.result')}</div> : null}
      {hidden ? null : <Stepper label={t('other.kcal')} value={kcal} onChange={own('kcal', setKcal)} step={50} min={0} max={MAX_KCAL} />}
      <Stepper label={t('other.protein')} value={protein} onChange={own('protein', setProtein)} step={5} min={0} max={MAX_PROTEIN} />
      <div className="row">
        <label className="field grow"><span>{t('other.carbs')}</span><NumField inputMode="numeric" value={carbs} placeholder={t('other.optional')} onChange={onCarbs} /></label>
        <label className="field grow"><span>{t('other.fat')}</span><NumField inputMode="numeric" value={fat} placeholder={t('other.optional')} onChange={onFat} /></label>
      </div>
      {needName ? <div className="muted small">{t('barcode.needName')}</div> : null}
      {gap ? <div className="small label-warn" role="note">{t('label.finish')}</div> : null}
      {food || gap ? null : <div className="muted small" role="alert">{t(hidden ? 'other.checkHidden' : 'other.check')}</div>}
      <button type="button" className="btn" disabled={!food || needName || gap || scanning} onClick={() => log(food)}><Icon name="check" /> {t(adding ? 'extra.save' : 'other.save')}</button>
      <div className="muted small">{t(hidden ? 'other.noteHidden' : 'other.note')}</div>
    </div>
  );
}

/** "I ate something else" for one meal (UX-20): a saved food in one tap,
 * or a name with calories and protein. It counts as eaten. With `adding`,
 * the food is added on top of the meal instead (UX-13, lib/foodExtras.js). */
export default function OtherFoodSheet({ data, update, date, slot, mealName, entry, adding, planned = null, onClose }) {
  const [dirty, setDirty] = useState(false);
  return (
    <Sheet title={t(adding ? 'extra.title' : 'other.title', { meal: mealName })} onClose={onClose} dirty={dirty}>
      <Form data={data} update={update} date={date} slot={slot} entry={adding ? null : entry} adding={adding} planned={planned} onDirty={setDirty} />
    </Sheet>
  );
}
