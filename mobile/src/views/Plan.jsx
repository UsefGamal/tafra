import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import BodyMap from '../components/BodyMap.jsx';
import ConfirmSheet from '../components/ConfirmSheet.jsx';
import DayPicker from '../components/DayPicker.jsx';
import Icon from '../components/Icon.jsx';
import Switch from '../components/Switch.jsx';
import ExerciseRow from '../components/ExerciseRow.jsx';
import MoreMenu from '../components/MoreMenu.jsx';
import MyWeek from '../components/MyWeek.jsx';
import Sheet from '../components/Sheet.jsx';
import SplitStart from '../components/SplitStart.jsx';
import WeekStrip from '../components/WeekStrip.jsx';
import { entryFor, groupOf, photoSrc, thumbOf } from '../lib/catalogue.js';
import * as D from '../lib/data.js';
import { longWeekday, todayISO, weekdayName } from '../lib/dates.js';
import { EVENING_OPTIONS, eveningOn, setEvening } from '../lib/evening.js';
import { weekHtml, weekText } from '../lib/planShare.js';
import { dayGroups } from '../lib/insights.js';
import { effectiveTimes } from '../lib/ramadan.js';
import { sessionAt } from '../lib/times.js';
import { t, tc } from '../lib/i18n.js';
import * as P from '../lib/planEdit.js';
import { offerUndo } from '../store/undo.js';
import { pairedWithNext } from '../lib/superset.js';
import { activeBlock, activePlan, planRule, shortPlanName } from '../lib/plan.js';
import { holdRange, RULES } from '../lib/progression.js';
import { checkInDue, snoozeCheckIn, weeksOnPlan } from '../lib/checkIn.js';
import { dismissSplitTip, splitTip } from '../lib/splitFit.js';
import { isRecoveryWeek, plannedDay, setRecoveryWeek } from '../lib/recovery.js';
import { sessionIcs, sessionMinutes } from '../lib/calendar.js';
import { MUSCLE, dayMuscles, targetFor } from '../lib/muscles.js';
import { warmupFor } from '../lib/warmupDrills.js';
import { pictureFor } from '../lib/movePicture.js';
import MovePicture from '../components/MovePicture.jsx';
import { activeMoves, moveSession, moveTargets, undoMove, weekView } from '../lib/schedule.js';
import { swapPicks } from '../lib/similar.js';
import { useCatalogue } from '../store/catalogue.js';
import { saveExport } from '../store/mirror.js';
import { dataUrlOf, shareFile, shareText, shareTextFile } from '../store/share.js';
import { content, useData } from '../store/useData.js';
import { safeSession } from '../lib/madeWorkout.js';
import { perSide, perSideByName, stepsDiffer, stepsOf } from '../lib/setPlan.js';
import { allowedFor, safetyRules } from '../lib/exerciseSafety.js';
import { trainingSettings } from '../lib/training.js';
import SafetyChanges from '../components/SafetyChanges.jsx';
import { useToday } from '../store/today.js';
import useViewState from '../components/useViewState.js';
import { westernDigits } from '../lib/digits.js';
import NumField from '../components/NumField.jsx';

function EditList({ day, sessionKey }) {
  const [resetting, setResetting] = useState(false);
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const T = activePlan(data, content);
  const [adding, setAdding] = useState('');
  const { catalogue } = useCatalogue();
  // Up to 8 catalogue exercises that work the same muscles, best first,
  // leaving out what the day already has.
  const inDay = day.exercises.map((x) => x.name);
  // Only swaps that keep the person's limits and level (audit C-F2): a
  // catalogue name saved here is never checked by safeDay again.
  const today = useToday();
  const rules = safetyRules(data, today, content.training.safety_swaps, trainingSettings(data).level);
  // Each Library exercise's catalogue entry, looked up once (entryFor scans).
  const entries = useMemo(() => new Map(catalogue ? data.exercises.map((e) => [e.name, entryFor(e.name, content.training, catalogue.byId)]) : []), [catalogue, data.exercises]);
  const fits = (name) => allowedFor(rules, name, entries.get(name) || null);
  const recommended = (name) => {
    const entry = catalogue ? entryFor(name, T, catalogue.byId) : null;
    return entry ? swapPicks(entry, catalogue.exercises, { skip: inDay, allow: (e) => allowedFor(rules, e.name, e) }) : [];
  };
  const swap = (i, value) => {
    if (!value) return;
    if (!value.startsWith('cat:')) return update((d) => P.swapExercise(d, sessionKey, T, i, value));
    const e = catalogue.byId.get(value.slice(4));
    // Catalogue exercises join the Library first so sets can be logged against them.
    return update((d) => P.swapExercise(D.addCustomExercise(d, { name: e.name, muscle_group: groupOf(e), equipment: e.equipment }), sessionKey, T, i, e.name));
  };
  // A tap on the trash takes the move out at once, with Undo (red-team 9).
  const remove = (i, name) => {
    const before = P.dayEdit(data, sessionKey);
    update((d) => P.removeExercise(d, sessionKey, T, i));
    offerUndo(t('undo.removed', { name }), (d) => P.putBackDay(d, sessionKey, before));
  };
  const rule = planRule(data);
  // A backup is stored by name; a catalogue pick joins the Library so its sets can be logged.
  const setBackup = (i, name) => {
    const e = name && catalogue ? catalogue.exercises.find((c) => c.name === name) : null;
    update((d) => P.setBackup(e && !d.exercises.some((x) => x.name === e.name) ? D.addCustomExercise(d, { name: e.name, muscle_group: groupOf(e), equipment: e.equipment }) : d, sessionKey, T, i, name || null));
  };
  const backupNames = (name) => [...recommended(name).map((o) => o.name), ...options(name).map((o) => o.name)];
  const byMuscle = (name) => data.exercises.find((e) => e.name === name)?.muscle_group;
  const options = (current) => {
    const m = byMuscle(current);
    const sorted = [...data.exercises].sort((a, b) => (b.muscle_group === m) - (a.muscle_group === m) || a.name.localeCompare(b.name));
    return sorted.filter((e) => e.name !== current && !inDay.includes(e.name) && fits(e.name));
  };
  return (
    <>
      {day.exercises.map((ex, i) => (
        <div key={`${ex.name}-${i}`} className="ex-card stack">
          <div className="row between">
            <div className="ex-name grow">{ex.pair ? <span className="pair">{ex.pair}</span> : null}{tc(ex.name)}</div>
            <button type="button" className="icon-btn" aria-label={t('my.up', { name: ex.name })} disabled={i === 0} onClick={() => update((d) => P.moveExercise(d, sessionKey, T, i, -1))}><span style={{ display: 'inline-flex', transform: 'rotate(90deg)' }}><Icon name="back" className="icon" /></span></button>
            <button type="button" className="icon-btn" aria-label={t('my.down', { name: ex.name })} disabled={i === day.exercises.length - 1} onClick={() => update((d) => P.moveExercise(d, sessionKey, T, i, 1))}><span style={{ display: 'inline-flex', transform: 'rotate(90deg)' }}><Icon name="chev" className="icon" /></span></button>
            <button type="button" className="icon-btn" aria-label={t('my.remove', { name: ex.name })} onClick={() => remove(i, ex.name)}><Icon name="trash" /></button>
          </div>
          <div className="row">
            <label className="field" style={{ width: 80 }}><span>{t('intervals.sets')}</span><NumField inputMode="numeric" value={ex.sets} onChange={(e) => { const v = parseInt(e.target.value, 10); if (v >= 1 && v <= 10) update((d) => P.editExercise(d, sessionKey, T, i, { sets: v })); }} /></label>
            {stepsOf(ex) ? null : <label className="field grow"><span>{t('plan.reps')}</span><input type="text" value={ex.reps} onChange={(e) => update((d) => P.editExercise(d, sessionKey, T, i, { reps: westernDigits(e.target.value) }))} /></label>}
            {stepsOf(ex) ? null : <label className="field grow"><span>{t('intervals.rest')}</span><input type="text" value={ex.rest || ''} placeholder="2m" onChange={(e) => update((d) => P.editExercise(d, sessionKey, T, i, { rest: westernDigits(e.target.value) }))} /></label>}
          </div>
          <PlanToggle on={Boolean(stepsOf(ex))} title={t('pyramid.toggle')} note={stepsOf(ex) ? (stepsDiffer(ex) ? t('pyramid.onNote') : t('pyramid.sameNote')) : t('pyramid.offNote')}
            onClick={() => update((d) => P.setPyramid(d, sessionKey, T, i, !stepsOf(ex)))} />
          {stepsOf(ex) ? (
            <div className="stack pyramid-steps" role="group" aria-label={t('pyramid.stepsAria', { name: ex.name })}>
              <div className="row muted small" aria-hidden="true" style={{ gap: 12 }}><span style={{ width: 52 }} /><span className="grow">{t('pyramid.reps')}</span><span className="grow">{t('pyramid.rest')}</span></div>
              {stepsOf(ex).map((st, k) => (
                <div key={k} className="row" style={{ alignItems: 'center', gap: 12 }}>
                  <span className="muted small" style={{ width: 52, flex: 'none' }}>{t('picker.title', { n: k + 1 })}</span>
                  <input className="grow" style={{ minWidth: 0 }} type="text" inputMode="numeric" value={Array.isArray(ex.steps) && ex.steps[k] ? ex.steps[k].reps ?? '' : st.reps} aria-label={t('pyramid.repsAria', { n: k + 1 })} onChange={(e) => update((d) => P.editStep(d, sessionKey, T, i, k, { reps: westernDigits(e.target.value) }))} />
                  <input className="grow" style={{ minWidth: 0 }} type="text" value={Array.isArray(ex.steps) && ex.steps[k] ? ex.steps[k].rest ?? '' : st.rest || ''} placeholder="1.5m" aria-label={t('pyramid.restAria', { n: k + 1 })} onChange={(e) => update((d) => P.editStep(d, sessionKey, T, i, k, { rest: westernDigits(e.target.value) }))} />
                </div>
              ))}
            </div>
          ) : null}
          <PlanToggle on={perSide(ex)} title={t('perSide.toggle')} note={typeof ex.per_side === 'boolean' ? t('perSide.note') : t(perSideByName(ex.name) ? 'perSide.autoOn' : 'perSide.autoOff')}
            onClick={() => update((d) => P.setPerSide(d, sessionKey, T, i, !perSide(ex) === perSideByName(ex.name) ? null : !perSide(ex)))} />
          <label className="field">
            <span>{t('plan.swapFor')}</span>
            <select value="" onChange={(e) => swap(i, e.target.value)}>
              <option value="">{t('plan.keep', { name: tc(ex.name) })}</option>
              {recommended(ex.name).length ? (
                <optgroup label={t('plan.sameMusclesRecommended')}>
                  {recommended(ex.name).map((o) => <option key={o.id} value={`cat:${o.id}`}>{tc(o.name)} · {tc(o.equipment) || t('plan.bodyOnly')}</option>)}
                </optgroup>
              ) : null}
              <optgroup label={t('plan.yourLibrary')}>
                {options(ex.name).map((o) => <option key={o.id} value={o.name}>{tc(o.name)} · {tc(o.muscle_group)}</option>)}
              </optgroup>
            </select>
          </label>
          <details className="ex-more">
            <summary><span className="grow">{t('edit.moreOptions')}{ex.backup || ex.progression ? ` · ${[ex.progression ? t(`prog.short.${ex.progression}`) : null, ex.backup].filter(Boolean).join(' · ')}` : ''}</span><Icon name="chev" className="icon chev" /></summary>
          <label className="field">
            <span>{t('prog.exRule')}</span>
            <select value={ex.progression || ''} onChange={(e) => update((d) => P.setProgression(d, sessionKey, T, i, e.target.value || null))}>
              <option value="">{holdRange(ex.reps) ? t('prog.followHold') : t('prog.followPlan', { rule: t(`prog.short.${rule}`) })}</option>
              {RULES.filter((r) => (r === 'time') === Boolean(holdRange(ex.reps))).map((r) => <option key={r} value={r}>{t(`prog.${r}`)}</option>)}
            </select>
          </label>
          <label className="field">
            <span>{t('backup.label')}</span>
            <select value={ex.backup || ''} onChange={(e) => setBackup(i, e.target.value)}>
              <option value="">{t('backup.none')}</option>
              {ex.backup && !backupNames(ex.name).includes(ex.backup) ? <option value={ex.backup}>{ex.backup}</option> : null}
              {recommended(ex.name).length ? (
                <optgroup label={t('backup.similar')}>
                  {recommended(ex.name).map((o) => <option key={o.id} value={o.name}>{tc(o.name)} · {tc(o.equipment) || t('plan.bodyOnly')}</option>)}
                </optgroup>
              ) : null}
              <optgroup label={t('backup.library')}>
                {options(ex.name).filter((o) => !recommended(ex.name).some((r) => r.name === o.name)).map((o) => <option key={o.id} value={o.name}>{tc(o.name)} · {tc(o.muscle_group)}</option>)}
              </optgroup>
            </select>
          </label>
          </details>
          {i < day.exercises.length - 1 ? (
            pairedWithNext(day.exercises, i)
              ? <button type="button" className="btn ghost small" style={{ alignSelf: 'flex-start' }} aria-label={t('superset.undoAria', { name: ex.name })} onClick={() => update((d) => P.unpairExercise(d, sessionKey, T, i))}><Icon name="link" /> {t('superset.undo')}</button>
              : <button type="button" className="btn ghost small" style={{ alignSelf: 'flex-start' }} aria-label={t('superset.withNextAria', { name: ex.name })} onClick={() => update((d) => P.pairExerciseWithNext(d, sessionKey, T, i))}><Icon name="link" /> {t('superset.withNext')}</button>
          ) : null}
        </div>
      ))}
      <div className="card stack">
        <label className="field">
          <span>{t('plan.addAnExercise')}</span>
          <select value={adding} onChange={(e) => setAdding(e.target.value)}>
            <option value="">{t('plan.choose')}</option>
            {[...data.exercises].sort((a, b) => a.name.localeCompare(b.name)).map((o) => <option key={o.id} value={o.name}>{tc(o.name)} · {tc(o.muscle_group)}</option>)}
          </select>
        </label>
        <button type="button" className="btn secondary" disabled={!adding} onClick={() => { update((d) => P.addExercise(d, sessionKey, T, adding)); setAdding(''); }}><Icon name="plus" /> {t('plan.addTo', { label: tc(day.label) })}</button>
      </div>
      {day.edited ? (
        <button type="button" className="btn danger" onClick={() => setResetting(true)}>{t('plan.resetToTheOriginalPlan', { label: tc(day.label) })}</button>
      ) : null}
      {resetting ? <ConfirmSheet title={t('plan.resetTitle', { day: day.label })} body={t('plan.resetBody')} action={t('plan.reset')} onConfirm={() => update((d) => P.resetDay(d, sessionKey))} onClose={() => setResetting(false)} /> : null}
    </>
  );
}

export default function Plan() {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const today = useToday();
  const T = activePlan(data, content);
  const times = effectiveTimes(data, content, todayISO());
  const week = weekView(today, T, data.session_moves || [], data);
  const firstTraining = week.find((d) => d.isToday && d.key !== 'rest') || week.find((d) => d.key !== 'rest' && d.date >= today) || week.find((d) => d.key !== 'rest') || week.find((d) => d.isToday);
  const [params] = useSearchParams();
  // The day you picked comes back when you return to Plan the same day
  // (from an exercise, the Library, another tab); a ?day= link wins.
  const [pickedRaw, setPicked] = useViewState('picked', () => firstTraining, { day: today, prefer: week.find((d) => d.date === params.get('day')) });
  const picked = week.find((d) => d.date === pickedRaw.date) || pickedRaw;
  const [choosing, setChoosing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [startMenu, setStartMenu] = useState(false);
  // Which options sheet is open: 'move' | 'week' | 'evening' | 'terms'.
  const [opt, setOpt] = useState(null);
  const navigate = useNavigate();
  const day = picked.key === 'rest' ? null : safeSession(data, plannedDay(data, P.effectiveDay(picked.key, T, data), picked.date), today, content.training);
  const dayHits = dayMuscles(day?.exercises, T);
  const moves = activeMoves(data.session_moves || [], T);
  const movedHere = moves.find((m) => m.to === picked.date && m.from);
  const pick = (date) => setPicked(weekView(today, T, data.session_moves || [], data).find((d) => d.date === date) || picked);
  const move = (to) => {
    if (!to) return;
    update((d) => moveSession(d, T, picked.date, to));
    setPicked({ ...picked, date: to });
    setOpt(null);
  };
  const { catalogue } = useCatalogue();
  const [shareMsg, setShareMsg] = useState('');
  const night = eveningOn(data, picked.date);
  const trainingDays = T.trainer_plan.schedule.filter((e) => e.session !== 'rest').length;
  const typical = sessionMinutes(day || safeSession(data, P.effectiveDay(firstTraining.key, T, data), today, content.training));
  const weekDays = () => week.map((w) => ({ date: w.date, day: w.key === 'rest' ? null : P.effectiveDay(w.key, T, data), evening: eveningOn(data, w.date) }));
  const shareWeek = async () => {
    const r = await shareText(t('plan.myTrainingWeek'), weekText(weekDays(), { time: sessionAt(times) || '', eveningTime: times.evening_time }));
    setShareMsg(r === 'copied' ? t('plan.copiedTheWeekPasteIt') : '');
  };
  const printWeek = async () => {
    setShareMsg(t('plan.makingThePage'));
    const days = weekDays();
    const photos = new Map();
    if (catalogue) {
      for (const name of new Set(days.flatMap((d) => d.day?.exercises.map((x) => x.name) || []))) {
        const e = entryFor(name, T, catalogue.byId);
        const src = e ? thumbOf(e) : null;
        if (src) photos.set(name, await dataUrlOf(photoSrc(src)));
      }
    }
    const html = weekHtml(days, { time: sessionAt(times) || '', eveningTime: times.evening_time, tempo: T.trainer_plan.tempo, photoOf: (n) => photos.get(n) || null });
    try {
      const uri = await saveExport(`training-week-${week[0].date}.html`, html, 'text/html');
      if (uri) await shareFile(t('plan.myTrainingWeek'), uri);
      setShareMsg(uri ? t('plan.savedToDocumentsOpenIt') : t('plan.downloadedOpenItAndChoose'));
    } catch {
      setShareMsg(t('plan.couldNotSaveThePage'));
    }
  };
  const addToCalendar = async () => {
    const at = effectiveTimes(data, content, picked.date).session_time;
    try {
      const ics = sessionIcs({ date: picked.date, time: at, minutes: sessionMinutes(day), title: day.label, description: [day.focus, day.cardio_after ? t('plan.after', { text: day.cooldown[0] }) : null].filter(Boolean).join('\n') });
      const r = await shareTextFile(t('plan.calendarShare'), `fitness-os-${picked.date}-${picked.key}.ics`, ics);
      setShareMsg(t(r === 'shared' ? 'plan.calendarDone' : 'plan.calendarWeb'));
    } catch {
      setShareMsg(t('plan.calendarFail'));
    }
  };
  // Where a tap on an exercise goes: its Library page, else the catalogue.
  const exerciseLink = (name) => {
    const own = data.exercises.find((e) => e.name === name);
    if (own) return `/library/${own.id}`;
    const e = catalogue ? entryFor(name, T, catalogue.byId) : null;
    return e ? `/catalogue/${e.id}` : null;
  };
  // The muscles an exercise targets, for its row's small body map.
  const targetOf = (name) => targetFor(name, T, catalogue ? entryFor(name, T, catalogue.byId) : null);
  const warmRules = safetyRules(data, today, content.training.safety_swaps, trainingSettings(data).level);
  const warm = day ? warmupFor(day, T, { targetOf, allow: (n) => allowedFor(warmRules, n) }) : null;
  // With a routine running, choosing another and the recovery week live in the menu (UX-07, UX-05).
  const block = activeBlock(data);
  const tip = splitTip(data, content, today);
  const resting = isRecoveryWeek(data, today);
  const options = [
    ...(block ? [{ key: 'routine', icon: 'dumbbell', label: t('routines.open'), note: t('routines.openNote'), onClick: () => navigate('/plan/routines') }] : []),
    ...(block ? [{ key: 'recovery', icon: 'calendar', label: t(resting ? 'recovery.off' : 'recovery.on'), note: t('recovery.short'), onClick: () => update((d) => setRecoveryWeek(d, today, !resting)) }] : []),
    ...(day && today <= picked.date ? [{ key: 'change', icon: 'calendar', label: t('plan.opt.change'), note: t('plan.opt.changeNote'), onClick: () => setChoosing(true) }] : []),
    ...(day && picked.date >= today ? [{ key: 'move', icon: 'undo', label: t('plan.opt.move'), note: t('plan.opt.moveNote'), onClick: () => setOpt('move') }] : []),
    ...(activeBlock(data) ? [{ key: 'week', icon: 'dumbbell', label: t('plan.opt.week'), note: t('plan.opt.weekNote'), onClick: () => setOpt('week') }] : []),
    { key: 'evening', icon: 'moon', label: t('plan.opt.evening'), note: t('plan.opt.eveningNote', { time: times.evening_time }), onClick: () => setOpt('evening') },
    // Dec 2026: these were two links under Start; now nothing sits under it.
    ...(day && !editing && picked.date >= today ? [{ key: 'calendar', icon: 'calendar', label: t('plan.calendar'), onClick: addToCalendar }] : []),
    { key: 'library', icon: 'book', label: t('plan.library'), onClick: () => navigate('/library') },
    { key: 'share', icon: 'upload', label: t('plan.opt.share'), note: t('plan.opt.shareNote'), onClick: shareWeek },
    { key: 'print', icon: 'download', label: t('plan.opt.print'), note: t('plan.opt.printNote'), onClick: printWeek },
    { key: 'terms', icon: 'info', label: t('plan.opt.terms'), onClick: () => setOpt('terms') },
  ];

  return (
    <div className="page">
      <div className="plan-head">
        <h1 className="page-title tab-title">{t('tab.plan')}</h1>
        <MoreMenu title={t('plan.options')} actions={options} />
      </div>
      {/* The plan's name and two tags; the week strip shows the days. */}
      <div className="plan-sub"><span>{shortPlanName(T.trainer_plan.name, trainingDays)}</span><span className="chip"><Icon name="timer" className="icon" /> {t('routines.min', { n: typical })}</span>{sessionAt(times) ? <span className="chip">{times.session_time}</span> : null}</div>

      {checkInDue(data, today) ? (
        <div className="backup-line" role="status">
          <Link className="grow backup-link" to="/plan/checkin">
            <Icon name="trend" className="icon tone-accent" />
            <span><strong>{t('checkin.cardTitle', { n: weeksOnPlan(data, today) })}</strong> <span className="muted">{t('checkin.cardNote')}</span></span>
          </Link>
          <button type="button" className="mini-btn" onClick={() => update((d) => snoozeCheckIn(d, today))}>{t('checkin.later')}</button>
        </div>
      ) : null}
      {!checkInDue(data, today) && tip ? (
        <div className="backup-line" role="status">
          <Link className="grow backup-link" to="/plan/routines">
            <Icon name="calendar" className="icon tone-accent" />
            <span><strong>{t('split.tipTitle', { name: tip.name, n: tip.days === 5 ? '5+' : tip.days })}</strong> <span className="muted">{t('split.tipNote')}</span></span>
          </Link>
          <button type="button" className="mini-btn" onClick={() => update((d) => dismissSplitTip(d, tip))}>{t('split.notNow')}</button>
        </div>
      ) : null}
      {block ? null : (
        <Link to="/plan/routines" className="card route-card" data-tour="plan-routines">
          <div className="session-icon"><Icon name="dumbbell" /></div>
          <div className="grow"><div className="session-name">{t('routines.open')}</div><div className="session-sub">{t('routines.openNote')}</div></div>
          <Icon name="chev" className="icon chev" />
        </Link>
      )}

      <WeekStrip tour="plan-week" week={week} picked={picked.date} onPick={(d) => { setPicked(d); setEditing(false); }} />

      {day ? (
        <>
          <div className="day-head">
            <h2 className="section-title">{t('plan.dayTitle', { day: longWeekday(picked.date), label: day.label })}{day.edited ? ` · ${t('plan.edited')}` : ''}</h2>
            <button type="button" className="btn ghost small" onClick={() => setEditing(!editing)}>{t(editing ? 'plan.doneEdit' : 'plan.edit')}</button>
          </div>
          <div className="day-focus">
            <p className="muted small grow" style={{ margin: 0 }}>{tc(day.focus)}</p>
            <div style={{ width: 48, flex: 'none' }}><BodyMap primary={dayHits.muscles} hit={dayGroups(data, dayHits.unknown)} size={48} label={t('plan.works', { label: tc(day.label), x: [...dayHits.muscles.map((m) => tc(MUSCLE[m]?.label) || m), ...dayGroups(data, dayHits.unknown)].map((x) => tc(x)).join(t('list.sep')) })} /></div>
          </div>
          <SafetyChanges changes={day.safety_changes} />
          {movedHere ? (
            <button type="button" className="pill-row" style={{ margin: '0 0 12px' }} onClick={() => { update((d) => undoMove(d, picked.date)); pick(movedHere.from); }}>
              <Icon name="undo" /><span className="grow">{t('plan.putBack', { day: longWeekday(movedHere.from) })}</span>
            </button>
          ) : null}
          {editing ? (
            <EditList day={day} sessionKey={picked.key} />
          ) : (
            <>
              {/* A compact row that opens, not a card that competes with the exercises. */}
              <details className="warm-more">
                <summary>
                  <Icon name="flame" className="icon" />
                  <span className="grow"><span className="warm-title">{t('plan.warmTitle')}</span><span className="warm-sub">{t('warmStep.moves', { n: warm.lines.length })}</span></span>
                  <Icon name="chev" className="icon chev" />
                </summary>
                <div className="stack" style={{ marginTop: 8 }}>{warm.lines.slice(warm.opener ? 1 : 0).map((line) => <div key={line} className="warm-line"><MovePicture picture={pictureFor(line, T, catalogue?.byId)} size="thumb" /><span className="muted small">{tc(line)}</span></div>)}</div>
                <Link to={`/follow?src=warmup:${day.key}`} className="btn ghost small" style={{ marginTop: 6 }}><Icon name="play" /> {t('plan.follow')}</Link>
              </details>
              {day.exercises.map((ex, i) => (
                <ExerciseRow key={`${ex.name}-${i}`} ex={ex} target={targetOf(ex.name)} to={exerciseLink(ex.name)} />
              ))}
              {day.cardio_after ? <div className="card tip-card small"><Icon name="bulb" /><div className="grow muted">{t('plan.after', { text: day.cooldown[0] })}</div></div> : null}
              {/* Start stays pinned above the tab bar while the list scrolls
                  (UX-08), and follows the picked day: another day's session
                  starts today (BeFit item 9). */}
              <div className="start-bar">
                <SplitStart id="plan-start-more" label={picked.date === today ? t('plan.start') : t('plan.startDay', { label: day.label })} open={startMenu} setOpen={setStartMenu}
                  onStart={() => (picked.date === today ? navigate('/workout', { state: { go: true } }) : navigate(`/workout?session=${day.key}`))}
                  items={[
                    ...(picked.date === today ? [{ key: 'short', icon: 'timer', label: t('home.startShortTime'), onClick: () => navigate('/workout', { state: { short: true, go: true } }) }] : []),
                    { key: 'other', icon: 'swap', label: t('start.otherItem'), onClick: () => navigate('/workout', { state: { other: true } }) },
                  ]} />
              </div>
            </>
          )}
        </>
      ) : (
        <div className="card empty" style={{ marginTop: 16 }}>
          {t('week.rest')}. {t('week.restNote')}
          {today <= picked.date ? <button type="button" className="btn secondary small" style={{ marginTop: 10 }} onClick={() => setChoosing(true)}>{t('week.changeDay')}</button> : null}
        </div>
      )}
      {night ? (
        <button type="button" className="pill-row" style={{ margin: '0 0 12px' }} onClick={() => (picked.date === today ? navigate(night.route) : setOpt('evening'))}>
          <Icon name="moon" /><span className="grow">{t('plan.tonight', { time: times.evening_time, label: night.label })}</span><Icon name="chev" className="icon chev" />
        </button>
      ) : null}
      {shareMsg ? <p className="muted small" role="status" style={{ margin: '0 4px 12px' }}>{shareMsg}</p> : null}
      {choosing ? <DayPicker date={picked.date} dayName={longWeekday(picked.date)} training={T} data={data} update={update} onClose={() => setChoosing(false)} /> : null}

      <div className="list">
        <Link to="/plan/mine" className="list-row" data-tour="plan-mine"><Icon name="plus" /><div className="grow"><div>{t('my.open')}</div><div className="meta small">{t('my.openNote')}</div></div><Icon name="chev" className="icon chev" /></Link>
      </div>

      {opt === 'move' && day ? (
        <Sheet title={t('plan.opt.move')} onClose={() => setOpt(null)}>
          <label className="field">
            <span>{t('plan.moveTo', { label: day.label })}</span>
            <select value="" aria-label={t('plan.moveAria', { label: day.label })} onChange={(e) => move(e.target.value)}>
              <option value="">{t('plan.moveTo', { label: day.label })}</option>
              {moveTargets(picked.date, T, moves).filter((d) => d >= today).map((d) => <option key={d} value={d}>{longWeekday(d)}{d === today ? t('plan.todayTag') : ''}</option>)}
            </select>
          </label>
        </Sheet>
      ) : null}
      {opt === 'week' ? (
        <Sheet title={t('plan.opt.week')} onClose={() => setOpt(null)}>
          <MyWeek data={data} update={update} content={content} training={T} open />
        </Sheet>
      ) : null}
      {opt === 'evening' ? (
        <Sheet title={t('plan.opt.evening')} onClose={() => setOpt(null)}>
          <label className="field">
            <span>{t('plan.evening', { day: longWeekday(picked.date), time: times.evening_time })}</span>
            <select value={night?.key || ''} onChange={(e) => update((d) => setEvening(d, weekdayName(picked.date), e.target.value || null))}>
              <option value="">{t('plan.nothingAt', { time: times.evening_time })}</option>
              {EVENING_OPTIONS.map((o) => <option key={o.key} value={o.key}>{tc(o.label)}</option>)}
            </select>
          </label>
          {night && picked.date === today ? <button type="button" className="btn secondary" style={{ marginTop: 12 }} onClick={() => navigate(night.route)}><Icon name="play" /> {t('plan.eveningNow', { label: night.label })}</button> : null}
        </Sheet>
      ) : null}
      {opt === 'terms' ? (
        <Sheet title={t('plan.opt.terms')} onClose={() => setOpt(null)}>
          <div className="stack small">
            {T.trainer_plan.tempo ? <div><strong>{t('plan.tempo', { tempo: T.trainer_plan.tempo })}:</strong> <span className="muted">{t('plan.tempoNote')}</span></div> : null}
            {Object.entries(T.trainer_plan.glossary).map(([k, v]) => <div key={k}><strong>{k.toLowerCase() === 'rir' ? t('terms.repsLeft') : k.replace(/_/g, ' ')}:</strong> <span className="muted">{v}</span></div>)}
            <div className="muted">{T.progression_note}</div>
          </div>
        </Sheet>
      ) : null}
    </div>
  );
}

/** A quiet on/off row inside an exercise card (pyramid sets, each side). */
function PlanToggle({ on, onClick, title, note }) {
  return (
    <button type="button" className="list-row plan-toggle" onClick={onClick} role="switch" aria-checked={Boolean(on)}>
      <div className="grow"><div>{tc(title)}</div>{note ? <div className="meta">{tc(note)}</div> : null}</div>
      <Switch on={on} />
    </button>
  );
}
