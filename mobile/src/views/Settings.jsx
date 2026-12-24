import { Capacitor } from '@capacitor/core';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { EquipmentPicker } from '../components/EquipmentPicker.jsx';
import { GymSettings } from '../components/GymPicker.jsx';
import { blockOrder, customLayout, isHidden, moveBlock, resetLayout, toggleBlock } from '../lib/homeLayout.js';
import Icon from '../components/Icon.jsx';
import { pageOf, searchSettings, SETTINGS_GROUPS } from '../lib/settingsPages.js';
import Sheet from '../components/Sheet.jsx';
import { fromPlay, PEXELS_URL, safeOutside, shareAppText, updateUrl } from '../lib/links.js';
import InstallGuide from '../components/InstallGuide.jsx';
import HelpPage from '../components/HelpPage.jsx';
import PrivacyPage from '../components/PrivacyPage.jsx';
import AutoBackup from '../components/AutoBackup.jsx';
import { DataHealth } from '../components/DataHealth.jsx';
import { dateRange } from '../lib/autoBackup.js';
import { recordKeyFor } from '../lib/health.js';
import { longDate, todayISO } from '../lib/dates.js';
import * as D from '../lib/data.js';
import { MODULES } from '../lib/data.js';
import Stepper from '../components/Stepper.jsx';
import { HAPTIC_LEVELS, hapticLevel, REWARD_LEVELS } from '../lib/rewards.js';
import { clock, REST_CHOICES, setTraining, SOUND_SETS, TARGET_CHOICES, trainingSettings, VOLUMES, WORKOUT_LAYOUTS } from '../lib/training.js';
import { LEVELS } from '../lib/levels.js';
import { feedback, unlockAudio } from '../store/feedback.js';
import { applyImport, bodyCsv, cardioCsv, CSV_MAX_BYTES, mealsCsv, previewImport, readWorkoutCsv, toCsv } from '../lib/csv.js';
import { checkLine } from '../lib/dataCheck.js';
import { widgetPrivate } from '../lib/widget.js';
import { isEncrypted } from '../lib/backupCrypto.js';
import { unlockBackup } from '../store/autoBackup.js';
import { SendPassphraseSheet, UnlockSheet } from '../components/PassphraseSheets.jsx';
import { ImportError, keepSafety, loosenedGates, MAX_FILE_BYTES, parseDataFile, summarize, TOO_BIG } from '../lib/dataFile.js';
import { saveExport } from '../store/mirror.js';
import { exportBackup, sendBackup } from '../store/sendBackup.js';
import { exportOffer, exportWithFallback, offPhoneDays, onceAtATime } from '../lib/sendBackup.js';
import { slotLabel } from '../lib/meals.js';
import { isTime, leadText, REMIND_CHOICES, sessionTimeOn, setDayTime, setTimes, shiftTime, timesOf, WEEKDAYS } from '../lib/times.js';
import { BEDTIME_LEAD } from '../lib/reminders.js';
import { Health, RestTimer, installer, isNative, signingCode } from '../store/native.js';
import { deviceLine, liveUpdateState } from '../lib/liveUpdate.js';
import { healthSettings, readSetHeartRate, syncHealth } from '../store/phoneSync.js';
import { enableReminders, scheduleReminders } from '../store/notify.js';
import { content, flushSave, useData } from '../store/useData.js';
import { gatesOn, isMinorNow, lowImpact, screeningState, setHide, setLowImpact } from '../lib/safety.js';
import Screening from './Screening.jsx';
import RamadanSettings from '../components/RamadanSettings.jsx';
import ReminderCheck from '../components/ReminderCheck.jsx';
import { t, t as tr } from '../lib/i18n.js';
import { PALETTES, paletteChoice, reduceMotion, setPalette, setReduceMotion, setTextSize, setTheme, TEXT_SIZES, textSize, themeChoice, THEMES } from '../lib/theme.js';
import { APP } from '../lib/version.js';
import { flagOn } from '../lib/flags.js';
import { activePlan } from '../lib/plan.js';
import { notesUpTo } from '../lib/whatsNew.js';
import { WHATS_NEW } from '../lib/whatsNewNotes.js';
import WhatsNewSheet from '../components/WhatsNewSheet.jsx';
import { shareText, shareTextFiles } from '../store/share.js';
import ReportSheet from '../components/ReportSheet.jsx';
import { useFontScale } from '../store/fontScale.js';

const n = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const EXTRA_NAMES = { steps: 'steps', active_kcal: 'active calories', sleep: 'sleep', resting_hr: 'resting heart rate' };
function extrasText(list) {
  const names = list.map((k) => EXTRA_NAMES[k] || k);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
}

/** Q175: when the last copy left the phone (sent, or automatic backup). */
function lastSentText(data) {
  const days = offPhoneDays(data);
  if (days == null) return t('send.never');
  return days === 0 ? t('send.lastToday') : days === 1 ? t('send.lastYesterday') : t('send.lastDays', { days });
}

export default function Settings() {
  const data = useData((s) => s.data);
  const fontScale = useFontScale((s) => s.scale);
  const update = useData((s) => s.update);
  const replaceAll = useData((s) => s.replaceAll);
  const navigate = useNavigate();
  const { section } = useParams();
  // P14-08: the code the release notes list, read from Android itself.
  const [signing, setSigning] = useState(null);
  useEffect(() => { signingCode().then(setSigning); }, []);
  // PLAY-1: a copy from Google Play updates and shares through Play.
  const [from, setFrom] = useState(null);
  useEffect(() => { installer().then(setFrom); }, []);
  const page = pageOf(section);
  // The root lists the pages; each page shows only its own part (E5-S1).
  const show = (key) => page?.key === key;
  const fileRef = useRef(null);
  const [msg, setMsg] = useState('');
  const [report, setReport] = useState(false);
  const [news, setNews] = useState(false);
  const [screening, setScreening] = useState(false);
  const [pendingImport, setPendingImport] = useState(null);
  const csvRef = useRef(null);
  const [csv, setCsv] = useState(null); // { text, unit, parsed, preview }
  const s = summarize(data);
  const health = healthSettings(data);
  const [hcStatus, setHcStatus] = useState(isNative() ? 'checking' : 'unavailable');
  const [hcExtras, setHcExtras] = useState([]); // allowed optional reads: steps, active_kcal, sleep, resting_hr
  // The two needed permissions, read again here: removed in Health Connect, they would look on (audit AND-1).
  const [hcGranted, setHcGranted] = useState(null);
  const [hcHeart, setHcHeart] = useState(null); // read heart rate allowed (heart rate for each set)
  useEffect(() => {
    if (!isNative()) return;
    Health.status().then((r) => { setHcStatus(r.status); setHcExtras(r.extras || []); setHcGranted(r.granted !== false); setHcHeart(r.heart === true); }, () => setHcStatus('unavailable'));
  }, []);

  const setHealth = (changes) => update((d) => ({ ...d, settings: { ...d.settings, health: { ...healthSettings(d), ...changes } } }));
  const toggleHealth = async () => {
    if (health.enabled) {
      setHealth({ enabled: false });
      setMsg('Health Connect off. Nothing already shared is deleted; remove it in Health Connect if you want.');
      return;
    }
    try {
      const { granted, extras } = await Health.connect({ extras: false });
      setHcExtras(extras || []);
      setHcGranted(Boolean(granted));
      if (!granted) {
        setMsg('Health Connect needs both permissions: read weight and write exercise.');
        return;
      }
      // Its key is picked before workouts_since is reset (lib/health.js, AND-3).
      setHealth({ enabled: true, record_key: recordKeyFor(health), weights_since: 0, workouts_since: 0 });
      flushSave(); // the key is on the phone before any record uses it
      const r = await syncHealth({ all: true });
      setMsg(r ? `Health Connect on. Added ${n(r.weighIns, 'weigh-in')} and shared ${n(r.workouts, 'workout')}.` : 'Health Connect on.');
    } catch (err) {
      setMsg(err?.message || 'Could not connect to Health Connect.');
    }
  };
  const allowAgain = async () => {
    try {
      const { granted, extras } = await Health.connect({ extras: false });
      setHcExtras(extras || []);
      setHcGranted(Boolean(granted));
      if (!granted) {
        setMsg(t('health.stillOff'));
        return;
      }
      const r = await syncHealth();
      setMsg(r ? `Synced: ${n(r.weighIns, 'new weigh-in')}, ${n(r.workouts, 'workout')} shared.` : t('health.back'));
    } catch (err) {
      setMsg(err?.message || 'Could not open Health Connect.');
    }
  };
  const allowActivity = async () => {
    try {
      const { extras } = await Health.connect({ extras: true });
      setHcExtras(extras || []);
      const r = await syncHealth({ all: true });
      setMsg(extras?.length ? `Reading ${extrasText(extras)}. ${n(r?.days || 0, 'day')} found.` : 'Nothing extra allowed. You can change this in Health Connect any time.');
    } catch (err) {
      setMsg(err?.message || 'Could not open Health Connect.');
    }
  };
  // Heart rate for each set (lib/heartRate.js): its own switch, asking only
  // for heart rate, and only when it is turned on.
  const toggleSetHr = async () => {
    if (health.set_hr === true && hcHeart !== false) {
      setHealth({ set_hr: false });
      setMsg(t('health.setHrOff'));
      return;
    }
    try {
      const { heart } = await Health.connect({ extras: false, heart: true });
      setHcHeart(heart === true);
      if (heart !== true) {
        setMsg(t('health.setHrRefused'));
        return;
      }
      setHealth({ set_hr: true });
      const found = await readSetHeartRate();
      setMsg(found ? t('health.setHrFound', { n: found }) : t('health.setHrOn'));
    } catch (err) {
      setMsg(err?.message || 'Could not open Health Connect.');
    }
  };
  const syncNow = async () => {
    try {
      const r = await syncHealth();
      setMsg(r ? `Synced: ${n(r.weighIns, 'new weigh-in')}, ${n(r.workouts, 'workout')} shared.` : 'Health Connect is off.');
    } catch (err) {
      setMsg(err?.message || 'Sync failed.');
    }
  };

  // BAK-1: an encrypted backup opens with this phone's key, or asks for
  // the recovery passphrase; then the same checks and preview as any file.
  const [locked, setLocked] = useState(null);
  const [sending, setSending] = useState(false);
  const openText = async (text) => {
    if (isEncrypted(text)) {
      try {
        const plain = await unlockBackup(text);
        if (plain == null) {
          setLocked(text);
          setMsg('');
          return;
        }
        text = plain;
      } catch (err) {
        setMsg(t(err?.code === 'newer' ? 'unlock.newer' : 'unlock.damaged'));
        return;
      }
    }
    restoreText(text);
  };

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setMsg(TOO_BIG);
      return;
    }
    let text;
    try {
      text = await file.text();
    } catch {
      setMsg('Could not read that file.');
      return;
    }
    await openText(text);
  };

  // BAK-1: the newest automatic backup goes through the same checks and
  // the same preview as a file the person picked.
  const restoreText = (text) => {
    try {
      setPendingImport(parseDataFile(text, content));
      setMsg('');
    } catch (err) {
      setMsg(err instanceof ImportError ? err.message : 'Could not read that file.');
    }
  };

  // P14-10: a file that would switch off a safety limit this phone has on
  // asks first, with this phone's answers kept by default.
  const loosened = pendingImport ? loosenedGates(data, pendingImport) : [];
  const confirmImport = async (keep = false) => {
    const c = summarize(pendingImport);
    const done = await replaceAll(keep ? keepSafety(data, pendingImport) : pendingImport, 'import');
    setPendingImport(null);
    if (!done) { setMsg(t('snap.noRoom')); return; }
    setMsg(`Imported ${n(c.workouts, 'workout')}, ${n(c.sets, 'set')}, ${n(c.weighIns, 'weigh-in')} and ${n(c.meals, 'meal')}. What was here before is kept in Snapshots.`);
  };

  const readCsv = (text, unit) => {
    const parsed = readWorkoutCsv(text, { unit });
    setCsv({ text, unit, parsed, preview: previewImport(data, parsed) });
  };

  const pickCsv = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > CSV_MAX_BYTES) {
      setMsg('That file is too big (over 10 MB), so nothing was changed.');
      return;
    }
    try {
      readCsv(await file.text(), 'kg');
      setMsg('');
    } catch (err) {
      setMsg(err.message || 'Could not read that file.');
    }
  };

  const confirmCsv = () => {
    const p = csv.preview;
    update((d) => applyImport(d, previewImport(d, csv.parsed)));
    setCsv(null);
    setMsg(`Added ${n(p.workouts.length, 'workout')} and ${n(p.sets, 'set')} from ${csv.parsed.source}.`);
  };

  // The CSVs picked in the sheet: workouts (one row per set), body, meals.
  const [csvOut, setCsvOut] = useState(false);
  const exportCsv = onceAtATime(async (kinds) => {
    const day = todayISO();
    const files = { workouts: () => toCsv(data), body: () => bodyCsv(data), meals: () => mealsCsv(data), cardio: () => cardioCsv(data) };
    const list = kinds.map((k) => ({ name: `fitness-os-${k}-${day}.csv`, text: files[k]() }));
    // Android 8-10 can't save to Documents without a storage permission we
    // don't ask for: then all the files go in one share sheet (T-35).
    const out = await exportWithFallback({
      save: async () => {
        let where = null;
        for (const f of list) where = (await saveExport(f.name, f.text, 'text/csv')) || where;
        return where;
      },
      send: () => shareTextFiles(t('set.csvTitle'), list),
      native: Capacitor.isNativePlatform(),
    });
    if (out.saved) setMsg(t(out.saved === 'documents' ? 'set.csvSaved' : 'set.csvDownloaded'));
    else setMsg(out.sent === 'shared' ? t('set.csvShared') : out.sent === 'cancelled' ? '' : t('set.csvFailed'));
  });

  // UPD-1: one fixed sentence and the download link; nothing about the person.
  const shareApp = async () => {
    const r = await shareText(t('settings.share'), shareAppText(from));
    if (r === 'copied') setMsg(t('settings.shareCopied'));
  };

  // Q175: Export backup saves to Documents on this phone, so the card
  // under the Backups rows then points at Send backup. When Documents
  // refuses (Android 8-10), the share sheet opens straight away instead.
  const [offer, setOffer] = useState(null);
  const offerRef = useRef(null);
  // The Backups group from its label down, so the Send backup row the card
  // points at is in view with the card under it.
  const backupsRef = useRef(null);
  useEffect(() => { if (offer) (backupsRef.current || offerRef.current)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }); }, [offer]);
  // T-06: a sent backup is a plain file unless this build has automatic
  // backup on, whose keys then encrypt it too (store/autoBackup.js).
  const sendIsPlain = !(flagOn('auto_backup', APP) && data.settings?.auto_backup?.on === true);
  // T-23: without automatic backup's keys, Send asks for a passphrase first.
  const askPassphrase = sendIsPlain && flagOn('send_passphrase', APP);
  const sendWith = async (opts) => {
    const r = await sendBackup(opts);
    // Share sheet closed without a pick: the passphrase sheet stays, typed text kept.
    if (r !== 'shared' && r !== 'failed' && opts) return;
    setSending(false);
    const extra = opts?.passphrase != null && r === 'shared' ? ` ${t('send.encrypted')}` : '';
    if (r === 'shared') setOffer({ text: t('send.done') + extra, ok: true });
    else if (r === 'failed') setOffer({ text: t('send.failed'), ok: true });
  };
  const sendNow = () => (askPassphrase ? setSending(true) : sendWith());
  const exportNow = async () => {
    const o = exportOffer(await exportBackup(), { native: isNative() });
    setMsg('');
    setOffer({ text: o.keys.map((k) => t(k)).join(' '), ok: o.done });
  };
  // Delete everything's "Export a backup first": the words go in the
  // sheet, not in a card behind it.
  // T-06: it sends the backup off the phone, not to Documents on it.
  const exportInSheet = async () => {
    const r = await sendBackup();
    return r === 'shared' ? t('send.done') : r === 'downloaded' ? t('send.offerDownloaded') : r === 'failed' ? t('send.failed') : '';
  };

  const toggleReminders = async () => {
    const on = !data.settings.notifications;
    if (on && !(await enableReminders())) {
      setMsg('Notifications are blocked. Allow them for Tafra in Android settings.');
      return;
    }
    update((d) => ({ ...d, settings: { ...d.settings, notifications: on } }));
    await scheduleReminders(content, on);
    const t = timesOf(data, content);
    setMsg(on ? `Reminders on: ${leadText(t.remind_before)} each ${t.session_time} session and at meal times.` : 'Reminders off.');
  };

  const offerCard = offer ? (
    <section ref={offerRef} className="card stack send-offer" role="status" aria-label={t('send.title')}>
      <div className="small">{offer.text}</div>
      <button type="button" className="btn ghost" onClick={() => setOffer(null)}>{t(offer.ok ? 'send.ok' : 'send.notNow')}</button>
    </section>
  ) : null;

  if (screening) return <Screening onDone={() => setScreening(false)} onCancel={() => setScreening(false)} />;
  return (
    <div className="page">
      <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> Back</button>
      <h1 className="page-title" style={{ marginTop: 4 }}>{page ? t(page.title) : t('settings.title')}</h1>
      {msg ? <div className="card small" role="status">{msg}</div> : null}
      {report ? <ReportSheet onClose={() => setReport(false)} /> : null}
      {news ? <WhatsNewSheet notes={notesUpTo(APP.version, WHATS_NEW)} max={Infinity} onClose={() => setNews(false)} /> : null}

      {!page ? <Hub navigate={navigate} /> : null}

      {show('install') ? <InstallGuide /> : null}
      {show('help') ? <HelpPage /> : null}
      {show('privacy') ? <PrivacyPage data={data} onExport={exportInSheet} /> : null}

      {show('data') ? (<>
      <section className="card data-summary" aria-label={t('settings.data')}>
        <strong>{t('set.summary', { workouts: n(s.workouts, 'workout'), weighIns: n(s.weighIns, 'weigh-in') })}</strong>
        <div className="meta"><Icon name="lock" /> {t('set.stored')}</div>
      </section>
      <DataHealth data={data} today={todayISO()} />
      <div ref={backupsRef} className="section-label send-anchor">{t('set.groupBackup')}</div>
      <div className="list">
        <button type="button" className="list-row" onClick={sendNow}><Icon name="share" /><div className="grow"><div>{t('send.title')}</div><div className="meta">{lastSentText(data)}</div>{sendIsPlain && !askPassphrase ? <div className="meta">{t('send.plain')}</div> : null}</div><Icon name="chev" className="icon chev" /></button>
        <button type="button" className="list-row" onClick={exportNow}><Icon name="download" /><div className="grow"><div>{t('set.exportBackup')}</div><div className="meta">{t('set.exportNote')}</div>{askPassphrase ? <div className="meta">{t('send.plain')}</div> : null}</div><Icon name="chev" className="icon chev" /></button>
        <button type="button" className="list-row" onClick={() => fileRef.current?.click()}><Icon name="upload" /><div className="grow">{t('set.importBackup')}</div><Icon name="chev" className="icon chev" /></button>
        <button type="button" className="list-row" onClick={() => navigate('/snapshots')}><Icon name="undo" /><div className="grow"><div>{t('set.snapshots')}</div><div className="meta">{t('set.snapshotsNote')}</div></div><Icon name="chev" className="icon chev" /></button>
      </div>
      {/* Q175: under the row that was tapped, so it is seen. */}
      {offerCard}
      <div className="section-label">{t('set.groupImport')}</div>
      <div className="list">
        <button type="button" className="list-row" onClick={() => setCsvOut(true)}><Icon name="download" /><div className="grow"><div>{t('set.exportCsv')}</div><div className="meta">{t('set.exportCsvNote')}</div><div className="meta">{t('send.plain')}</div></div><Icon name="chev" className="icon chev" /></button>
        <button type="button" className="list-row" onClick={() => csvRef.current?.click()}><Icon name="upload" /><div className="grow"><div>{t('set.importStrong')}</div><div className="meta">{t('set.importStrongNote')}</div></div><Icon name="chev" className="icon chev" /></button>
      </div>
      <input ref={fileRef} type="file" accept="application/json,.json,.enc,application/octet-stream" hidden onChange={pick} />
      <input ref={csvRef} type="file" accept="text/csv,.csv,text/plain" hidden onChange={pickCsv} />
      <p className="muted small" style={{ margin: '-4px 16px 12px' }}>{t('set.privacyLine')}</p>
      {csvOut ? <CsvSheet onClose={() => setCsvOut(false)} onExport={exportCsv} /> : null}

      <AutoBackup onRestore={openText} onMsg={setMsg} />
      {sending ? <SendPassphraseSheet onSend={sendWith} onClose={() => setSending(false)} /> : null}
      {locked ? <UnlockSheet text={locked} onClose={() => setLocked(null)} onOpen={(plain) => { setLocked(null); restoreText(plain); }} /> : null}

      {pendingImport ? (
        <section className="card stack">
          <strong>Replace what's on this phone?</strong>
          <div className="muted small">
            The file has {n(summarize(pendingImport).workouts, 'workout')}, {n(summarize(pendingImport).sets, 'set')}, {n(summarize(pendingImport).weighIns, 'weigh-in')} and {n(summarize(pendingImport).meals, 'meal')}. What's in the app now ({n(s.workouts, 'workout')}) will be replaced.{dateRange(pendingImport) ? ` ${t('import.range', { first: longDate(dateRange(pendingImport).first), last: longDate(dateRange(pendingImport).last) })}` : ''}
          </div>
          {loosened.length ? (
            <div className="stack" style={{ gap: 6 }} role="group" aria-labelledby="still-true">
              <strong id="still-true">{t('import.stillTrue')}</strong>
              <div className="muted small">{t('import.stillTrueNote')}</div>
              <ul className="small" style={{ margin: 0, paddingInlineStart: 18 }}>
                {loosened.map((g) => <li key={g}>{t(`import.gate.${g}`)}</li>)}
              </ul>
              <button type="button" className="btn" onClick={() => confirmImport(true)}>{t('import.keepSafety')}</button>
              <button type="button" className="btn ghost" onClick={() => confirmImport(false)}>{t('import.useFileSafety')}</button>
            </div>
          ) : (
            <button type="button" className="btn" onClick={() => confirmImport(false)}>Import and replace</button>
          )}
          <button type="button" className="btn ghost" onClick={() => setPendingImport(null)}>Cancel</button>
        </section>
      ) : null}

      {csv ? (
        <section className="card stack">
          <strong>Add these workouts from {csv.parsed.source}?</strong>
          {csv.parsed.source === 'Strong' ? (
            <div className="seg" role="group" aria-label={t('aria.csvUnit')}>
              {['kg', 'lb'].map((u) => <button key={u} type="button" className={csv.unit === u ? 'on' : ''} onClick={() => readCsv(csv.text, u)}>Weights in {u}</button>)}
            </div>
          ) : null}
          <div className="muted small">
            {csv.preview.workouts.length
              ? `${n(csv.preview.workouts.length, 'workout')} and ${n(csv.preview.sets, 'set')}, ${csv.preview.from} to ${csv.preview.to}.`
              : 'Nothing new in this file.'}
            {csv.preview.duplicates ? ` ${n(csv.preview.duplicates, 'workout')} already here, skipped.` : ''}
            {csv.parsed.skipped ? ` ${n(csv.parsed.skipped, 'row')} left out (warm-ups, rest timers, empty sets).` : ''}
            {' '}Nothing already on this phone changes.
          </div>
          {csv.preview.newExercises.length ? (
            <div className="small preview-list"><div className="muted">New exercises ({csv.preview.newExercises.length}):</div>{csv.preview.newExercises.join(', ')}</div>
          ) : null}
          {csv.preview.workouts.length ? <div className="small muted">First: {csv.preview.workouts[0].label}, {csv.preview.workouts[0].sets[0].exercise} {csv.preview.workouts[0].sets[0].weightKg} kg × {csv.preview.workouts[0].sets[0].reps}</div> : null}
          <button type="button" className="btn" onClick={confirmCsv} disabled={!csv.preview.workouts.length}>Add {n(csv.preview.workouts.length, 'workout')}</button>
          <button type="button" className="btn ghost" onClick={() => setCsv(null)}>Cancel</button>
        </section>
      ) : null}

      </>) : null}

      {show('training') ? <TrainingSettings data={data} update={update} /> : null}

      {show('times') ? <TimesSettings data={data} update={update} toggleReminders={toggleReminders} /> : null}
      {show('times') && D.moduleOn(data, 'quests') ? (
        <div className="list" style={{ marginTop: 16 }}>
          <button type="button" className="list-row" onClick={() => navigate('/quests')}><Icon name="star" /><div className="grow">{t('settings.quests')}</div><Icon name="chev" className="icon chev" /></button>
        </div>
      ) : null}
      {show('times') ? <RamadanSettings data={data} update={update} /> : null}

      {show('health') ? (<>
      <div className="section-label">Health Connect</div>
      <div className="list">
        {hcStatus === 'available' ? (
          <>
            <button type="button" className="list-row" onClick={toggleHealth} aria-pressed={health.enabled}>
              <Icon name="scale" />
              <div className="grow"><div>Sync with Health Connect</div><div className="meta">Read weigh-ins from your scale, share finished workouts</div></div>
              <span className={`check${health.enabled ? ' on' : ''}`}>{health.enabled ? <Icon name="check" /> : null}</span>
            </button>
            {health.enabled && hcGranted === false ? (
              <button type="button" className="list-row" onClick={allowAgain}>
                <Icon name="alert" className="icon" style={{ color: 'var(--warn)' }} />
                <div className="grow"><div>{t('health.removed')}</div><div className="meta">{t('health.removedNote')}</div></div>
                <Icon name="chev" className="icon chev" />
              </button>
            ) : null}
            {health.enabled ? (
              <>
                <button type="button" className="list-row" onClick={allowActivity}>
                  <Icon name="heart" />
                  <div className="grow"><div>Steps, sleep and heart rate</div><div className="meta">{hcExtras.length ? `Reading ${extrasText(hcExtras)}. Tap to change.` : 'Optional, from your phone or watch. Tap to allow.'}</div></div>
                  <Icon name="chev" className="icon chev" />
                </button>
                <button type="button" className="list-row" aria-pressed={health.set_hr === true && hcHeart !== false} onClick={toggleSetHr}>
                  <Icon name="heart" />
                  <div className="grow"><div>{t('health.setHr')}</div><div className="meta">{health.set_hr === true && hcHeart === false ? t('health.setHrRemoved') : t('health.setHrNote')}</div></div>
                  <span className={`check${health.set_hr === true && hcHeart !== false ? ' on' : ''}`}>{health.set_hr === true && hcHeart !== false ? <Icon name="check" /> : null}</span>
                </button>
                <button type="button" className="list-row" aria-pressed={health.adaptive === true} onClick={() => setHealth({ adaptive: health.adaptive !== true })}>
                  <Icon name="flame" />
                  <div className="grow"><div>Calorie target follows activity</div><div className="meta">Uses the last week's active calories, only on days with 2,000+ steps. Off: the activity level in Profile.</div></div>
                  <span className={`check${health.adaptive === true ? ' on' : ''}`}>{health.adaptive === true ? <Icon name="check" /> : null}</span>
                </button>
                <button type="button" className="list-row" onClick={syncNow}><Icon name="download" /><div className="grow">Sync now</div><Icon name="chev" className="icon chev" /></button>
              </>
            ) : null}
          </>
        ) : (
          <div className="list-row"><div className="grow"><div>Sync with Health Connect</div><div className="meta">{
            hcStatus === 'update_required' ? 'Update the Health Connect app from the Play Store first.'
              : hcStatus === 'checking' ? 'Checking…' : 'Available in the phone app on Android 9 and newer with Health Connect installed.'
          }</div></div></div>
        )}
      </div>
      <p className="muted small" style={{ margin: '-4px 16px 12px' }}>Health Connect is Android's on-phone health store. Nothing goes to a server.</p>
      </>) : null}

      {show('prefs') ? (<>
      <div className="section-label">{tr('theme.title')}</div>
      <div className="list">
        <Choice label={tr('theme.label')} value={themeChoice(data)} onChange={(v) => update((d) => setTheme(d, v))} options={THEMES.map((k) => [k, tr(`theme.${k}`)])} />
        <Choice label={tr('theme.palette')} value={paletteChoice(data)} onChange={(v) => update((d) => setPalette(d, v))} options={PALETTES.map((k) => [k, tr(`palette.${k}`)])} />
        <Choice label={tr('theme.textSize')} value={textSize(data, fontScale)} onChange={(v) => update((d) => setTextSize(d, Number(v)))} options={TEXT_SIZES.map((k) => [k, tr('theme.textPct', { n: k })])} />
        <Toggle on={reduceMotion(data)} onClick={() => update((d) => setReduceMotion(d, !reduceMotion(d)))} title={tr('theme.reduceMotion')} note={tr('theme.reduceMotionNote')} />
      </div>
      <p className="muted small" style={{ margin: '8px 16px 0' }}>{tr('theme.paletteNote')}</p>
      <div className="list" style={{ marginTop: 16 }}>
        {['modules', 'safety', 'health'].map((k) => (
          <button key={k} type="button" className="list-row" onClick={() => navigate(`/settings/${k}`)}>
            <Icon name={pageOf(k).icon} /><div className="grow"><div>{t(pageOf(k).title)}</div><div className="meta">{t(pageOf(k).note)}</div></div><Icon name="chev" className="icon chev" />
          </button>
        ))}
      </div>
      </>) : null}

      {show('modules') ? (<>
      {/* Home layout (trendy pack): move Home's three blocks or hide them.
          Dec 2026: on one page with the modules, both decide what Home shows. */}
      <div className="section-label">{t('layout.title')}</div>
      <div className="list">
        {blockOrder(data).map((k, i, all) => {
          const shown = !isHidden(data, k);
          return (
            <div key={k} className="list-row layout-row">
              <button type="button" className="grow layout-show" aria-pressed={shown} onClick={() => update((d) => toggleBlock(d, k))}>
                <span className={`check${shown ? ' on' : ''}`}>{shown ? <Icon name="check" /> : null}</span>
                <span>{t(`layout.${k}`)}</span>
              </button>
              <button type="button" className="icon-btn" disabled={i === 0} aria-label={t('layout.up', { name: t(`layout.${k}`) })} onClick={() => update((d) => moveBlock(d, k, -1))}><Icon name="chev" className="icon layout-up" /></button>
              <button type="button" className="icon-btn" disabled={i === all.length - 1} aria-label={t('layout.down', { name: t(`layout.${k}`) })} onClick={() => update((d) => moveBlock(d, k, 1))}><Icon name="chev" className="icon layout-down" /></button>
            </div>
          );
        })}
      </div>
      <p className="muted small" style={{ margin: '8px 16px 0' }}>{t(customLayout(data) ? 'layout.noteOwn' : 'layout.noteAuto')}</p>
      {customLayout(data) ? <button type="button" className="btn ghost small" style={{ margin: '4px 8px 0' }} onClick={() => update(resetLayout)}>{t('layout.reset')}</button> : null}
      <div className="section-label" style={{ marginTop: 16 }}>{t('settings.modulesList')}</div>
      <div className="list">
        {MODULES.filter((m) => m.key !== 'activity' || data.settings?.health?.enabled).map((m) => {
          const on = data.settings?.modules?.[m.key] !== false;
          return (
            <button key={m.key} type="button" className="list-row" aria-pressed={on}
              onClick={() => update((d) => ({ ...d, settings: { ...d.settings, modules: { ...(d.settings?.modules || {}), [m.key]: !on } } }))}>
              <div className="grow"><div>{m.label}</div><div className="meta">{m.note}</div></div>
              <span className={`check${on ? ' on' : ''}`}>{on ? <Icon name="check" /> : null}</span>
            </button>
          );
        })}
      </div>
      <p className="muted small" style={{ margin: '-4px 16px 12px' }}>Switching a module off only hides it. Nothing is deleted.</p>
      {D.moduleOn(data, 'water') ? (
        <div className="card">
          <Stepper label={t('settings.waterGoal')} value={D.waterGoal(data)} onChange={(ml) => update((d) => D.setWaterGoal(d, ml))} step={D.WATER_GOAL.step} min={D.WATER_GOAL.min} max={D.WATER_GOAL.max} />
          <div className="muted small" style={{ marginTop: 8 }}>{t('settings.waterGoalNote')}</div>
        </div>
      ) : null}
      <div className="list">
        <Toggle on={widgetPrivate(data)} title={t('widget.private')} note={t('widget.privateNote')}
          onClick={() => update((d) => ({ ...d, settings: { ...d.settings, widget_private: !widgetPrivate(d) } }))} />
      </div>
      </>) : null}

      {show('safety') ? (<>
      <div className="section-label">{t('safety.section')}</div>
      <div className="list">
        <button type="button" className="list-row" onClick={() => setScreening(true)}><div className="grow"><div>{t('safety.title')}</div><div className="meta">{t(`safety.state.${screeningState(data, todayISO())}`)}</div></div><Icon name="chev" className="icon chev" /></button>
        <Toggle on={lowImpact(data)} title={t('safety.lowImpact')} note={t('safety.lowImpactNote')} onClick={() => update((d) => setLowImpact(d, !lowImpact(d)))} />
      </div>
      {gatesOn(data, todayISO()).length || data.safety?.injury_areas?.length ? (
        <section className="card">
          <div className="muted small" style={{ marginBottom: 6 }}>{t('safety.limitsOn')}</div>
          <ul className="safety-gates">
            {gatesOn(data, todayISO()).map((g) => <li key={g}>{t(`safety.gate.${g}`)}</li>)}
            {data.safety?.injury_areas?.length ? <li>{t('safety.areasOn', { areas: data.safety.injury_areas.map((x) => t(`safety.area.${x}`)).join(', ') })}</li> : null}
          </ul>
          {isMinorNow(data, todayISO()) ? <div className="muted small" style={{ marginTop: 6 }}>{t('safety.minor')}</div> : null}
        </section>
      ) : null}
      <div className="section-label">{t('safety.hideSection')}</div>
      <div className="list">
        <Toggle on={data.safety?.hide_weight === true} title={t('safety.hideWeight')} note={t('safety.hideWeightNote')} onClick={() => update((d) => setHide(d, 'hide_weight', d.safety?.hide_weight !== true))} />
        <Toggle on={data.safety?.hide_kcal === true} title={t('safety.hideKcal')} note={t('safety.hideKcalNote')} onClick={() => update((d) => setHide(d, 'hide_kcal', d.safety?.hide_kcal !== true))} />
      </div>
      <p className="muted small" style={{ margin: '-4px 16px 12px' }}>{t('safety.calm')}</p>
      </>) : null}

      {show('about') ? (<>
      <div className="section-label">{t('set.groupHelp')}</div>
      <div className="list">
        <button type="button" className="list-row" onClick={() => navigate('/settings/help')}><Icon name="info" /><div className="grow"><div>{t('settings.help')}</div><div className="meta">{t('settings.helpNote')}</div></div><Icon name="chev" className="icon chev" /></button>
        <button type="button" className="list-row" onClick={() => navigate('/settings/privacy')}><Icon name="lock" /><div className="grow"><div>{t('settings.privacy')}</div><div className="meta">{t('settings.privacyNote')}</div></div><Icon name="chev" className="icon chev" /></button>
        <button type="button" className="list-row" onClick={() => navigate('/settings/install')}><Icon name="info" /><div className="grow"><div>{t('about.help')}</div><div className="meta">{t('about.helpNote')}</div></div><Icon name="chev" className="icon chev" /></button>
      </div>
      <div className="section-label">{t('set.groupUpdates')}</div>
      <div className="list">
        <div className="list-row"><div className="grow"><div>Version</div><div className="meta">{APP.version} ({APP.build}) · {t('about.data', { schema: data.schemaVersion })}</div></div></div>
        <a className="list-row" href={safeOutside(updateUrl(from))} target="_blank" rel="noreferrer"><Icon name="upload" /><div className="grow"><div>{t('about.update')}</div><div className="meta">{t(fromPlay(from) ? 'about.updateNotePlay' : 'about.updateNote')} {t('about.updateHave', { version: APP.version })}</div></div><Icon name="chev" className="icon chev" /></a>
        {notesUpTo(APP.version, WHATS_NEW).length ? <button type="button" className="list-row" onClick={() => setNews(true)}><Icon name="star" /><div className="grow"><div>{t('whatsNew.title')}</div><div className="meta">{t('whatsNew.note')}</div></div><Icon name="chev" className="icon chev" /></button> : null}
        <div className="list-row"><div className="grow">Plan</div><span className="meta">{activePlan(data, content).trainer_plan.name}</span></div>
        <div className="list-row"><div className="grow"><div>{t('about.signing')}</div><div className="meta">{t('about.signingNote')} {t('about.signingSame')}</div></div><span className="meta code">{signing || '-'}</span></div>
        <div className="list-row"><div className="grow"><div>{t('about.check')}</div><div className="meta">{t('about.checkNote')}</div><div className="meta code" data-testid="data-check" aria-label={t('about.checkAria', { line: checkLine(data) })} style={{ marginTop: 4 }}>{checkLine(data).split(' · ').map((part, i) => <span key={i}>{i ? ' · ' : ''}<span style={{ whiteSpace: 'nowrap' }}>{part}</span></span>)}</div></div></div>
      </div>
      <p className="muted small" style={{ margin: '-4px 16px 12px' }}>{t('about.notInstalled')}</p>
      <div className="section-label">{t('set.groupFeedback')}</div>
      <div className="list">
        <button type="button" className="list-row" onClick={() => setReport(true)}><Icon name="upload" /><div className="grow"><div>{t('about.report')}</div><div className="meta">{t('about.reportNote')}</div></div><Icon name="chev" className="icon chev" /></button>
        <button type="button" className="list-row" onClick={shareApp}><Icon name="upload" /><div className="grow"><div>{t('settings.share')}</div><div className="meta">{t('settings.shareNote')}</div></div><Icon name="chev" className="icon chev" /></button>
      </div>
      <div className="section-label">{t('about.pictures')}</div>
      <div className="list">
        <div className="list-row"><div className="grow"><div>{t('about.photos')}</div><div className="meta">{t('about.photosNote')}</div></div></div>
        <a className="list-row" href={safeOutside(PEXELS_URL)} target="_blank" rel="noreferrer"><div className="grow"><div>{t('about.movePhotos')}</div><div className="meta">{t('about.movePhotosNote', { names: [...new Set([...(content.training.move_photographers || []), ...(content.training.move_videographers || [])])].sort().join(', ') })}</div></div><Icon name="chev" className="icon chev" /></a>
      </div>
      </>) : null}
    </div>
  );
}

function Toggle({ on, onClick, title, note, icon }) {
  return (
    <button type="button" className="list-row" onClick={onClick} aria-pressed={on}>
      {icon ? <Icon name={icon} /> : null}
      <div className="grow"><div>{title}</div>{note ? <div className="meta">{note}</div> : null}</div>
      <span className={`check${on ? ' on' : ''}`}>{on ? <Icon name="check" /> : null}</span>
    </button>
  );
}

function Choice({ label, value, onChange, options }) {
  return (
    <label className="list-row">
      <div className="grow">{label}</div>
      <select style={{ width: 'auto' }} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );
}

/** The Settings hub: a search, then six categories in two groups. */
function Hub({ navigate }) {
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const hits = searchSettings(q, tr);
  return (
    <>
      {searching ? (
        <div className="settings-search" data-tour="settings-search">
          <Icon name="search" />
          <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('settings.search')} aria-label={tr('settings.search')} />
          <button type="button" className="icon-btn" aria-label={tr('settings.searchClose')} onClick={() => { setSearching(false); setQ(''); }}><Icon name="x" /></button>
        </div>
      ) : (
        <button type="button" className="settings-search-btn" data-tour="settings-search" onClick={() => setSearching(true)}><Icon name="search" /><span>{tr('settings.search')}</span></button>
      )}
      {q.trim() ? (
        hits.length ? (
          <div className="list">
            {hits.map((h) => (
              <button key={h.label} type="button" className="list-row" onClick={() => navigate(h.to)}>
                <div className="grow">{tr(h.label)}</div><Icon name="chev" className="icon chev" />
              </button>
            ))}
          </div>
        ) : <p className="muted small" role="status" style={{ margin: '12px 16px' }}>{tr('settings.noMatch', { q: q.trim() })}</p>
      ) : SETTINGS_GROUPS.map((g) => (
        <section key={g.label} aria-label={tr(g.label)}>
          <div className="section-label">{tr(g.label)}</div>
          <div className="list">
            {g.rows.map((r) => (
              <button key={r.key} type="button" className="list-row" onClick={() => navigate(r.to)}>
                <Icon name={r.icon} /><div className="grow"><div>{tr(r.title)}</div><div className="meta">{tr(r.note)}</div></div><Icon name="chev" className="icon chev" />
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

/** Pick which CSVs to export (Data & backups). */
function CsvSheet({ onClose, onExport }) {
  const [kinds, setKinds] = useState(['workouts', 'body', 'meals']);
  const flip = (k) => setKinds((ks) => (ks.includes(k) ? ks.filter((x) => x !== k) : [...ks, k]));
  return (
    <Sheet title={tr('set.csvTitle')} onClose={onClose}>
      <div className="list">
        {['workouts', 'body', 'meals', 'cardio'].map((k) => {
          const cap = k[0].toUpperCase() + k.slice(1);
          return <Toggle key={k} on={kinds.includes(k)} onClick={() => flip(k)} title={tr(`set.csv${cap}`)} note={tr(`set.csv${cap}Note`)} />;
        })}
      </div>
      <button type="button" className="btn" style={{ marginTop: 12 }} disabled={!kinds.length}
        onClick={() => { onExport(['workouts', 'body', 'meals', 'cardio'].filter((k) => kinds.includes(k))); onClose(); }}>
        {kinds.length === 1 ? tr('set.csvSaveOne') : tr('set.csvSave', { n: kinds.length })}
      </button>
    </Sheet>
  );
}

/** A section that folds open and shut, with its state for TalkBack. */
function Fold({ id, title, open, onToggle, children }) {
  return (
    <section className="fold">
      <h2 className="fold-head">
        <button type="button" className="list-row" aria-expanded={open} aria-controls={`fold-${id}`} onClick={onToggle}>
          <div className="grow">{title}</div><Icon name="chev" className={`icon chev${open ? ' open' : ''}`} />
        </button>
      </h2>
      {open ? <div id={`fold-${id}`}>{children}</div> : null}
    </section>
  );
}

/** A value row that opens a sheet to pick from a list (rest times). */
function PickRow({ label, value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const shown = options.find(([v]) => String(v) === String(value))?.[1] ?? String(value);
  return (
    <>
      <button type="button" className="list-row" onClick={() => setOpen(true)}>
        <div className="grow">{label}</div><span className="meta">{shown}</span><Icon name="chev" className="icon chev" />
      </button>
      {open ? (
        <Sheet title={label} onClose={() => setOpen(false)}>
          <div className="list" role="radiogroup" aria-label={label}>
            {options.map(([v, text]) => {
              const on = String(v) === String(value);
              return (
                <button key={v} type="button" role="radio" aria-checked={on} className="list-row" onClick={() => { onChange(v); setOpen(false); }}>
                  <div className="grow">{text}</div>{on ? <Icon name="check" /> : null}
                </button>
              );
            })}
          </div>
        </Sheet>
      ) : null}
    </>
  );
}

/** Settings → Training, in five sections that fold: Rest & workout (open),
 * Training times, Equipment & experience, Sounds & vibration, Advanced. */
function TrainingSettings({ data, update }) {
  const navigate = useNavigate();
  const t = trainingSettings(data);
  const set = (changes) => update((d) => setTraining(d, changes));
  const rest = REST_CHOICES.map((sec) => [sec, clock(sec)]);
  const [open, setOpen] = useState({ rest: true });
  const fold = (id) => ({ id, open: Boolean(open[id]), onToggle: () => setOpen((o) => ({ ...o, [id]: !o[id] })) });
  return (
    <div className="folds">
      <Fold title={tr('set.restWorkout')} {...fold('rest')}>
        <div className="list">
          <PickRow label={tr('set.restBig')} value={t.rest_compound} options={rest} onChange={(v) => set({ rest_compound: Number(v) })} />
          <PickRow label={tr('set.restSmall')} value={t.rest_isolation} options={rest} onChange={(v) => set({ rest_isolation: Number(v) })} />
          <Toggle on={t.auto_rest} onClick={() => set({ auto_rest: !t.auto_rest })} title={tr('set.autoRest')} />
          <Toggle on={t.flash_rest === true} onClick={() => set({ flash_rest: t.flash_rest !== true })} title={tr('set.flashRest')} note={tr('set.flashRestNote')} />
          <PickRow label={tr('set.workoutLayout')} value={t.workout_layout === 'list' ? 'list' : 'cards'} onChange={(v) => set({ workout_layout: v })}
            options={WORKOUT_LAYOUTS.map((k) => [k, tr(`set.layout.${k}`)])} />
          <PickRow label={tr('set.targetLength')} value={t.target_min} onChange={(v) => set({ target_min: Number(v) })}
            options={TARGET_CHOICES.map((m) => [m, m ? tr('set.minutes', { n: m }) : tr('set.off')])} />
        </div>
        <p className="muted small" style={{ margin: '-4px 16px 12px' }}>{tr('set.restNote')}</p>
        <LiveUpdateRow />
      </Fold>

      <Fold title={tr('set.trainingTimes')} {...fold('times')}><SessionTimes data={data} update={update} /></Fold>

      <Fold title={tr('set.equipExp')} {...fold('equip')}>
        <div className="section-label">{tr('levels.title')}</div>
        <div className="seg" role="group" aria-label={tr('levels.title')} style={{ margin: '0 0 8px' }}>
          {LEVELS.map((l) => <button key={l} type="button" className={t.level === l ? 'on' : ''} aria-pressed={t.level === l} onClick={() => set({ level: t.level === l ? null : l })}>{tr(`levels.short.${l}`)}</button>)}
        </div>
        <div className="list">
          <button type="button" className="list-row" onClick={() => navigate('/stats/fitness-test')}><Icon name="timer" /><div className="grow"><div>{tr('ftest.settingsRow')}</div><div className="meta">{tr('ftest.settingsNote')}</div></div><Icon name="chev" className="icon chev" /></button>
        </div>
        <GymSettings />
        <EquipmentPicker />
      </Fold>

      <Fold title={tr('set.soundsVib')} {...fold('sound')}>
        <div className="list">
          <Toggle icon="sound" on={t.sounds} onClick={() => set({ sounds: !t.sounds })} title={tr('set.sounds')} />
          {t.sounds ? (
            <>
              <Toggle icon="waves" on={t.voice !== false} onClick={() => set({ voice: t.voice === false })} title={tr('set.voice')} note={tr('set.voiceSub')} />
              <Choice label={tr('set.volume')} value={t.volume} onChange={(v) => set({ volume: v })} options={Object.keys(VOLUMES).map((k) => [k, k[0].toUpperCase() + k.slice(1)])} />
              <Choice label={tr('set.soundSet')} value={t.sound_set} onChange={(v) => set({ sound_set: v })} options={Object.entries(SOUND_SETS)} />
              <button type="button" className="list-row" onClick={() => { unlockAudio(); feedback('test', { force: true }); }}><Icon name="play" /><div className="grow">{tr('set.testSound')}</div></button>
            </>
          ) : null}
          <Choice label={tr('settings.touchSounds')} value={t.reward_sounds} onChange={(v) => set({ reward_sounds: v })} options={Object.entries(REWARD_LEVELS)} />
          {/* The old Vibrate switch stays in step, for an older app reading this backup. */}
          <Choice label={tr('settings.vibration')} value={hapticLevel(t)} onChange={(v) => set({ haptics: v, vibrate: v !== 'off' })} options={Object.entries(HAPTIC_LEVELS)} />
        </div>
      </Fold>

      <Fold title={tr('set.advanced')} {...fold('adv')}>
        <div className="list">
          <Toggle on={t.gym_mode !== false} onClick={() => set({ gym_mode: t.gym_mode === false })} title={tr('gym.title')} note={tr('gym.note')} />
        </div>
      </Fold>
    </div>
  );
}

/** The workout notification's tier on this phone (native only; nothing on the web or an older app). */
function LiveUpdateRow() {
  const [status, setStatus] = useState(null);
  useEffect(() => {
    if (!isNative()) return undefined;
    let live = true;
    const read = () => RestTimer.liveStatus().then((s) => { if (live) setStatus(s); }, () => {});
    read();
    // Back from Android's settings: read it again.
    const onShow = () => { if (document.visibilityState === 'visible') read(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { live = false; document.removeEventListener('visibilitychange', onShow); };
  }, []);
  const view = liveUpdateState(status);
  if (!view) return null;
  const open = () => (view.button === 'live' ? RestTimer.openLiveSettings() : RestTimer.openSettings()).catch(() => {});
  return (
    <>
      <div className="list">
        <div className="list-row"><Icon name="timer" /><div className="grow"><div>{tr('live.title')}</div><div className="meta">{tr(`live.state.${view.state}`)}</div><div className="meta">{deviceLine(status)}</div></div></div>
        {view.button ? <button type="button" className="list-row" onClick={open}><div className="grow">{tr(`live.button.${view.button}`)}</div><Icon name="chev" className="icon chev" /></button> : null}
      </div>
      {view.state === 'notPromoted' ? <p className="muted small" style={{ margin: '-4px 16px 12px' }}>{tr('live.note.notPromoted')}</p> : null}
    </>
  );
}

function TimeRow({ label, value, onChange, note }) {
  return (
    <label className="list-row">
      <div className="grow"><div>{label}</div>{note ? <div className="meta">{note}</div> : null}</div>
      <input type="time" step="300" style={{ width: 'auto', minWidth: 112 }} value={value} onChange={(e) => isTime(e.target.value) && onChange(e.target.value)} />
    </label>
  );
}

/** Each weekday's session time (BeFit item 7): the usual time, its own
 * time, or no reminder that day. Setting the usual time again clears the
 * day's own time. */
function DayTimes({ t, update }) {
  const set = (day, v) => update((d) => setDayTime(d, day, v));
  return (
    <details className="card small day-times">
      <summary>{tr('times.perDay')}</summary>
      <div className="list" style={{ marginTop: 8 }}>
        {WEEKDAYS.map((day) => {
          const own = t.day_times?.[day];
          const time = sessionTimeOn(t, day);
          const name = tr(`times.day.${day}`);
          return (
            <div key={day} className="list-row">
              <div className="grow"><div>{name}</div><div className="meta">{tr(own === 'off' ? 'times.dayOff' : own ? 'times.dayOwn' : 'times.dayUsual')}</div></div>
              {own === 'off' ? null : (
                <input type="time" step="300" aria-label={tr('times.dayAria', { day: name })} style={{ width: 'auto', minWidth: 112 }} value={time || t.session_time} onChange={(e) => isTime(e.target.value) && set(day, e.target.value === t.session_time && !t.session_varies ? null : e.target.value)} />
              )}
              <button type="button" className="mini-btn" aria-pressed={own === 'off'} aria-label={tr(own === 'off' ? 'times.dayOnAria' : 'times.dayOffAria', { day: name })} onClick={() => set(day, own === 'off' ? null : 'off')}>
                <Icon name={own === 'off' ? 'bell' : 'x'} />
              </button>
            </div>
          );
        })}
      </div>
    </details>
  );
}

/** Settings → Training → Training times: the week's first day and when you
 * train. Reminders reschedule themselves after a change. */
function SessionTimes({ data, update }) {
  const t = timesOf(data, content);
  const set = (changes) => update((d) => setTimes(d, changes));
  return (
    <>
      <div className="list">
        <Choice label={tr('week.startsOn')} value={data.profile?.week_start === 'mon' ? 'mon' : 'sun'} onChange={(v) => update((d) => ({ ...d, profile: { ...d.profile, week_start: v } }))} options={[['sun', tr('week.sunday')], ['mon', tr('week.monday')]]} />
        <Toggle on={t.session_varies} onClick={() => set({ session_varies: !t.session_varies })} title={tr('times.varies')} note={tr(t.session_varies ? 'times.variesOn' : 'times.variesOff')} />
        {t.session_varies ? null : <TimeRow label={tr('times.morning')} note={tr('times.morningNote')} value={t.session_time} onChange={(v) => set({ session_time: v })} />}
        <TimeRow label={tr('times.evening')} note={tr('times.eveningNote')} value={t.evening_time} onChange={(v) => set({ evening_time: v })} />
      </div>
      <DayTimes t={t} update={update} />
    </>
  );
}

/** Settings → Meals & reminders: when you eat, and how early
 * the reminders come. Reminders reschedule themselves after a change. */
function TimesSettings({ data, update, toggleReminders }) {
  const t = timesOf(data, content);
  const set = (changes) => update((d) => setTimes(d, changes));
  const on = Boolean(data.settings.notifications);
  return (
    <>
      <div className="section-label">{tr('set.mealTimes')}</div>
      <div className="list">
        {Object.entries(t.meal_times).map(([slot, v]) => <TimeRow key={slot} label={slotLabel(slot)} value={v} onChange={(x) => set({ meal_times: { [slot]: x } })} />)}
      </div>
      <div className="section-label">Reminders</div>
      <div className="list">
        <Toggle icon="bell" on={on} onClick={toggleReminders} title="Reminders" note={on ? 'On for the next two weeks, kept up to date' : 'Off: nothing is scheduled'} />
        {on ? (
          <>
            <Choice label="Before a session" value={t.remind_before} onChange={(v) => set({ remind_before: Number(v) })} options={REMIND_CHOICES.map((m) => [m, m ? `${m} min` : 'At start time'])} />
            {t.session_varies && !Object.values(t.day_times).some(isTime) ? null : <Toggle on={t.remind_workouts !== false} onClick={() => set({ remind_workouts: t.remind_workouts === false })} title="Morning session" note={Object.keys(t.day_times).length ? tr('times.remindPerDay', { lead: leadText(t.remind_before) }) : `${leadText(t.remind_before)} ${t.session_time} on training days`} />}
            <Toggle on={t.remind_evening !== false} onClick={() => set({ remind_evening: t.remind_evening === false })} title="Evening session" note={`${leadText(t.remind_before)} ${t.evening_time} when one is planned`} />
            <Toggle on={t.remind_bedtime === true} onClick={() => set({ remind_bedtime: t.remind_bedtime !== true })} title={tr('times.bedtime')} note={t.session_varies || Object.keys(t.day_times).length ? tr('times.bedtimeNoteDays') : tr('times.bedtimeNote', { at: shiftTime(t.session_time, -BEDTIME_LEAD).time, time: t.session_time })} />
            <Toggle on={t.remind_meals === true} onClick={() => set({ remind_meals: t.remind_meals !== true })} title="Meals" note="At each meal time above" />
            <ReminderCheck />
          </>
        ) : null}
      </div>
      <Link to="/settings/training" className="muted small" style={{ display: 'flex', alignItems: 'center', minHeight: 44, margin: '0 16px' }}>{tr('settings.timesLink')}</Link>

    </>
  );
}
