import { Fragment, memo, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';

import ExercisePicture from '../components/ExercisePicture.jsx';
import { OwnThumb } from '../components/OwnMedia.jsx';
import { mediaOf } from '../lib/exerciseMedia.js';
import { useMediaFiles } from '../store/exerciseMedia.js';
import Sheet from '../components/Sheet.jsx';
import SplitStart from '../components/SplitStart.jsx';
import { painBefore } from '../lib/painNote.js';
import PainLimitSheet from '../components/PainLimitSheet.jsx';
import { parseSet } from '../lib/voiceParse.js';
import { listen, voiceAvailable } from '../store/voice.js';
import SetPicker, { PICK_MAX_KG, PICK_MAX_REPS, PICK_MAX_SECS } from '../components/SetPicker.jsx';
import SwipeRow from '../components/SwipeRow.jsx';
import ConfirmSheet from '../components/ConfirmSheet.jsx';
import EquipmentSheet from '../components/EquipmentPicker.jsx';
import { GymChips, StackSheet } from '../components/GymPicker.jsx';
import Icon from '../components/Icon.jsx';
import LeapMark from '../components/LeapMark.jsx';
import MuscleTags from '../components/MuscleTags.jsx';
import MapImage from '../components/MapImage.jsx';
import Toast from '../components/Toast.jsx';
import { SESSIONS, SessionSheet } from './Session.jsx';
import { entryFor, groupOf, photoSrc } from '../lib/catalogue.js';
import * as D from '../lib/data.js';
import { safeVideo } from '../lib/links.js';
import { effectiveDay } from '../lib/planEdit.js';
import { isRecoveryWeek, recoveryDay, withoutRecovery } from '../lib/recovery.js';
import { afterComeback, comeback, comebackTarget } from '../lib/comeback.js';
import { hiddenMade, safeSession } from '../lib/madeWorkout.js';
import { exercisePicture } from '../lib/movePicture.js';
import { activePlan, planRule } from '../lib/plan.js';
import { backupFor } from '../lib/backup.js';
import { BARS, isBarbell, maybeDumbbells, plateText, platesPerSide, warmupSets } from '../lib/plates.js';
import { gearStep, gymList, isMachine, setStack, snapTarget, snapToStack, stackFor, stackMove, stackStep, stackSummary } from '../lib/gyms.js';
import { bodyweightFor, fixedStep, holdAfterImport, holdRange, notFirstTime, progressionTarget, RPE_CHOICES, ruleFor, stepFor } from '../lib/progression.js';
import { stepCount, stepKg } from '../lib/setStep.js';
import { neighbours } from '../lib/progressions.js';
import { exerciseGroups, GROUP16, GROUPS16 } from '../lib/muscleGroups.js';
import { targetFor, targetText } from '../lib/muscles.js';
import { swapPicks } from '../lib/similar.js';
import { pairedWithNext, pairWithNext, roundDone, roundRest, unpair } from '../lib/superset.js';
import { firstForMuscles, warmupPlan } from '../lib/warmup.js';
import { withTripleSets } from '../lib/tripleDay.js';
import { addExtraSet, applyTweaks, emptyTweaks, exerciseNote, moveBy, pairsFrom, setExerciseNote, setTweaks, skipToEnd, swapFor } from '../lib/tweaks.js';
import { buildSession, buildSwaps, ownedKinds } from '../lib/equipment.js';
import { activeMs, clock, pauseWorkout, rememberedRest, rememberRest, restFor, restoreSet, resumeWorkout, setTraining, targetProgress, trainingSettings } from '../lib/training.js';
import { againSwaps } from '../lib/doAgain.js';
import { formatDate, longDate } from '../lib/dates.js';
import { programDayFor, sessionKeyOn } from '../lib/schedule.js';
import { useKeepAwake } from '../store/awake.js';
import { feedback, unlockAudio } from '../store/feedback.js';
import { syncHealth } from '../store/phoneSync.js';
import { content, useData } from '../store/useData.js';
import { useCatalogue } from '../store/catalogue.js';
import { shadeLines, shadeLogChain, shadePhoto } from '../lib/restTimer.js';
import { lockPart, loggedWhat } from '../lib/lockLog.js';
import { hapticLevel } from '../lib/rewards.js';
import { useTimer } from '../store/useTimer.js';
import { sendCard } from '../store/workoutShade.js';
import { cardFor } from '../lib/workoutCard.js';
import { doneThisWeek } from '../lib/startList.js';
import { explainRir, howToSteps, showHowTo, starterProgress } from '../lib/starter.js';
import MoreMenu from '../components/MoreMenu.jsx';
import { t, tc } from '../lib/i18n.js';
import { announce, setLoggedLine } from '../lib/announce.js';
import { isShortSession } from '../lib/summary.js';
import { shortKeep, shortMinutes } from '../lib/shortSession.js';
import { warmupFor } from '../lib/warmupDrills.js';
import { setChange, setsText as lastText } from '../lib/lastTime.js';
import { beginnerOnlyOn, gateOn, recentBirth } from '../lib/safety.js';
import { allowedFor, safetyRules } from '../lib/exerciseSafety.js';
import SafetyChanges from '../components/SafetyChanges.jsx';
import { setFields, setLabel, TYPE_LETTER, typeChoices, withType } from '../lib/sets.js';
import { listLayout, rowSets } from '../lib/workoutList.js';
import { EFFORT, logBarMode, startMode } from '../lib/workoutFlow.js';
import { useToday } from '../store/today.js';
import { plannedSet, readNumber, setRows, stopwatch } from '../lib/liveStats.js';
import { reducedMotion } from '../store/motionFx.js';
import { exForSet, isPyramid, perSide, pyramidTarget, repsLine } from '../lib/setPlan.js';
import { repsLeft } from '../lib/repsLeft.js';
import HowToSteps from '../components/HowToSteps.jsx';
import MoveName from '../components/MoveName.jsx';

// Long enough to notice and reach the button (E6-S2: at least 6 s).
const UNDO_MS = 7000;
// The effort a set was tagged with. An imported RPE reads as the nearest
// choice (8 and up is Hard); anything off the 1-10 scale shows nothing.
const rpeKey = (s) => {
  const r = Number(s?.rpe);
  if (!r || r < 1 || r > 10) return null;
  return r >= 9.5 ? 'max' : r >= 8 ? 'hard' : 'easy';
};
const setsText = (n) => t(n === 1 ? 'workout.loggedSetsOne' : 'workout.loggedSets', { n });

/** Run `fn` after the next frame is painted, in a task of its own, so
 * slow work never holds up what a tap shows. Returns a cancel function. */
function afterPaint(fn) {
  let id = null;
  const raf = requestAnimationFrame(() => { id = setTimeout(fn, 0); });
  return () => { cancelAnimationFrame(raf); clearTimeout(id); };
}

function targetReps(reps) {
  const m = /\d+/.exec(String(reps || ''));
  return m ? Number(m[0]) : 10;
}

// Rest choices for one exercise in this session: 0:15 to 3:00 in 15 s
// steps, then to 15:00 in 30 s steps.
const REST_STEPS = [...Array.from({ length: 12 }, (_, i) => (i + 1) * 15), ...Array.from({ length: 24 }, (_, i) => 210 + i * 30)];

function elapsed(ms) {
  const m = Math.floor(ms / 60000);
  return m < 60 ? t('unit.minutes', { n: m }) : t('unit.hoursMin', { h: Math.floor(m / 60), m: m % 60 });
}

/** After logging a set, which exercise comes next: the pair partner while
 * paired sets remain, else the first exercise not finished. */
function nextIndex(day, workout, data, current) {
  const doneOf = (ex) => {
    const e = D.exerciseByName(data, ex.name);
    return e ? workout.sets.filter((s) => s.exercise_id === e.id && plannedSet(s)).length : 0;
  };
  const ex = day.exercises[current];
  if (ex?.pair) {
    const partnerIdx = day.exercises.findIndex((x, i) => i !== current && x.pair && x.pair[0] === ex.pair[0]);
    if (partnerIdx >= 0 && doneOf(day.exercises[partnerIdx]) < day.exercises[partnerIdx].sets) return partnerIdx;
  }
  if (ex && doneOf(ex) < ex.sets) return current;
  const open = day.exercises.findIndex((x) => doneOf(x) < x.sets);
  return open >= 0 ? open : current;
}

/** The one line under the workout's name (30 Nov redesign): the state
 * (a dot while lifting, Resting in blue, Paused in amber), the workout clock,
 * the sets and the tempo. It ticks every second on its own, so the rest of
 * the screen doesn't re-render. Volume and kcal are on the finished
 * workout's summary. */
const SEP = ' · ';

function HeadLine({ workout, restEndsAt, done, all, tempo, lengthMin }) {
  const [now, setNow] = useState(Date.now());
  const paused = Boolean(workout.paused_at);
  useEffect(() => {
    if (paused) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [paused]);
  const ms = activeMs(workout, now);
  const resting = Boolean(restEndsAt) && now < restEndsAt;
  const state = paused ? 'paused' : resting ? 'resting' : 'lifting';
  return (
    <div className="head-line" role="status" aria-live="off">
      <i className={`live-dot ${state}`} aria-hidden="true" />
      {state === 'lifting' ? null : <span className={`head-state ${state}`}>{t(paused ? 'workout.paused' : 'workout.resting')}</span>}
      {state === 'lifting' ? null : <span aria-hidden="true">{SEP}</span>}
      {paused ? null : <><span className="head-clock">{lengthMin ? t('workout.min', { elapsed: elapsed(ms), lengthMin }) : stopwatch(ms)}</span><span aria-hidden="true">{SEP}</span></>}
      <span>{t('workout.setsOf', { done, all })}</span>
      {tempo && !paused && !resting ? <><span aria-hidden="true">{SEP}</span><span>{t('plan.tempo', { tempo })}</span></> : null}
    </div>
  );
}

/** A reps or kg cell you tap to type in (B1). Keeps what's typed until it
 * reads as a number, then hands the number up. */
function NumBox({ value, onChange, whole = false, max, label }) {
  const [text, setText] = useState(String(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setText(String(value)); }, [value, editing]);
  return (
    <input
      className="st-input"
      type="text"
      inputMode={whole ? 'numeric' : 'decimal'}
      aria-label={tc(label)}
      value={text}
      onFocus={(e) => { setEditing(true); e.target.select(); }}
      onBlur={() => { setEditing(false); setText(String(value)); }}
      onChange={(e) => {
        setText(e.target.value);
        const n = readNumber(e.target.value, { whole, max });
        if (n != null) onChange(n);
      }}
    />
  );
}

/** Your own picture or the exercise's first photo, small. With no photo, a small picture of
 * the muscles it works, as on Plan (design laws #13); the grey barbell only
 * when the muscles aren't known either. */
const Thumb = memo(function Thumb({ entry, target, onClick, label, media = null, name = '' }) {
  if (media) {
    const pic = <OwnThumb media={media} fallback={<Icon name="barbell" />} />;
    return onClick ? <button type="button" className="ex-thumb" onClick={onClick} aria-label={tc(label)}>{pic}</button> : <span className="ex-thumb" aria-hidden="true">{pic}</span>;
  }
  // A move with no catalogue photo may have its own (content/move_photos.py).
  const own = entry?.photos?.length || !name ? null : exercisePicture({ name, training: content.training });
  const src = own ? own.thumb : entry?.photos?.[0] ? photoSrc(entry.photos[0]) : null;
  if (!src && target?.main?.length) return <span className="ex-thumb map-sm" aria-hidden="true"><MapImage target={target} size={50} /></span>;
  if (!src) return <span className="ex-thumb empty" aria-hidden="true"><Icon name="barbell" /></span>;
  const img = <img src={src} alt="" decoding="async" />;
  return onClick ? <button type="button" className="ex-thumb" onClick={onClick} aria-label={tc(label)}>{img}</button> : <span className="ex-thumb" aria-hidden="true">{img}</span>;
});

const OTHER_ICONS = { intervals: 'waves', home: 'dumbbell', recovery: 'heart', cardio: 'chart', padel: 'racket' };

/** Every other kind of session, so Start is the one place to begin any of
 * them (red-team journey 3): intervals, then home, recovery, cardio and
 * padel, which open the same log sheet as Home's and say when one is
 * already logged today. Dec 2026: cover flow cards in the palette's mesh
 * colours, like Home's session deck. */
function OtherSessions() {
  const navigate = useNavigate();
  const workouts = useData((s) => s.data.workouts);
  const [logging, setLogging] = useState(null);
  const today = useToday();
  const cards = [
    { key: 'intervals', label: t('start.intervals'), note: t('start.intervalsNote'), go: () => navigate('/intervals') },
    ...Object.entries(SESSIONS).map(([key, s]) => {
      const logged = workouts.find((w) => w.log_date === today && w.workout_type === key);
      return { key, label: s.label, note: logged ? t('home.loggedToday') : s.note, done: Boolean(logged), go: () => (logged ? navigate(`/history/${logged.id}`) : setLogging(key)) };
    }),
  ];
  return (
    <>
      <div className="flow other-flow" role="list" aria-label={t('start.other')}>
        {cards.map((c) => (
          <div key={c.key} role="listitem" className="other-item">
            <button type="button" className={`flow-card other-card deck-${c.key}`} onClick={c.go}>
              <span className="other-icon" aria-hidden="true"><Icon name={c.done ? 'check' : OTHER_ICONS[c.key] || 'play'} /></span>
              <span className="flow-name">{tc(c.label)}</span>
              <span className="other-note">{tc(c.note)}</span>
            </button>
          </div>
        ))}
      </div>
      {logging ? <SessionSheet type={logging} onClose={() => setLogging(null)} /> : null}
    </>
  );
}

function Picker({ onPick }) {
  const data = useData((s) => s.data);
  const today = useToday();
  // S-JRN-6: which of the plan's sessions are done this week.
  const plan = activePlan(data, content);
  const done = doneThisWeek(data, today, plan.trainer_plan?.schedule);
  return (
    <>
      <div className="section-label">{t('start.pick')}</div>
      <div className="list" data-tour="start-pick">
        {plan.program.filter((d) => !hiddenMade(d)).map((d) => (
          <button key={d.key} type="button" className="list-row" onClick={() => onPick(d.key)}>
            <div className="grow"><div>{tc(d.label)}</div>{d.focus ? <div className="meta">{tc(d.focus)}</div> : null}{done.has(d.key) ? <div className="meta">{t('start.doneWeek')}</div> : null}</div>
            {done.has(d.key) ? <Icon name="check" className="icon tone-accent" /> : <Icon name="chev" className="icon chev" />}
          </button>
        ))}
        <Link to="/plan/make" className="list-row"><Icon name="bolt" /><div className="grow"><div>{t('make.open')}</div><div className="meta">{t('make.openNote')}</div></div><Icon name="chev" className="icon chev" /></Link>
      </div>
      <div className="section-label">{t('start.other')}</div>
      <OtherSessions />
    </>
  );
}



export default function Workout() {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const activeWorkoutId = useData((s) => s.activeWorkoutId);
  const setActiveWorkout = useData((s) => s.setActiveWorkout);
  const timer = useTimer();
  const { catalogue } = useCatalogue();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  // One-tap Start from Home (design laws plan #6): the session starts
  // straight away unless its preview has something to read first.
  const go = Boolean(location.state?.go);
  const autoRef = useRef(null);
  const [startedUndo, setStartedUndo] = useState(false);
  const today = useToday();
  const T = activePlan(data, content);

  const active = data.workouts.find((w) => w.id === activeWorkoutId && !w.finished_at) || null;
  const requested = params.get('session');
  // Do this again (UX-14): ?again=<workout id> brings that session's swaps.
  const againFrom = data.workouts.find((w) => w.id === Number(params.get('again')) && w.finished_at) || null;
  const scheduledKey = sessionKeyOn(today, T, data.session_moves || []);
  const sessionKey = active?.session_key || requested || (scheduledKey !== 'rest' ? scheduledKey : null);
  const recovery = active ? Boolean(active.is_deload) : isRecoveryWeek(data, today);
  // Away for a while? (BACK-1) Until the first session back is finished.
  const back = comeback(data, today);
  const baseDay = sessionKey ? effectiveDay(sessionKey, T, data) : null;
  // beginner_only (safety check): every set stops 3 reps short of failure.
  const planDay = safeSession(data, recovery ? recoveryDay(baseDay) : baseDay, today, content.training);
  // Triple progression's extra set (3×12 -> 4×8) is in today's plan, so
  // nobody has to tap Add set; not in a recovery week or the session back.
  const tripleOn = Boolean(planDay && !recovery && !back && !active?.comeback && !active?.easy);
  const setDay = tripleOn ? withTripleSets(planDay, data, today, active?.id) : planDay;
  // Today's changes (extra sets, skips, swaps) live on the workout, not the plan.
  const day = setDay && active ? applyTweaks(setDay, active.tweaks) : setDay;

  // Coming back to a workout (tab change, app killed and reopened) opens the
  // first exercise that isn't finished, not exercise 1 (QA-04).
  const [current, setCurrent] = useState(() => (active && day ? nextIndex(day, active, data, 0) : 0));
  const [weight, setWeight] = useState(0);
  const [reps, setReps] = useState(10);
  // Voice logging (trendy pack): fills kg and reps; the tick still logs.
  const [heard, setHeard] = useState(null);
  const speakSet = async (timed) => {
    const words = await listen(t('voice.setPrompt'));
    if (!words) return;
    const got = parseSet(words);
    if (timed && got.secs) setReps(Math.min(PICK_MAX_SECS, got.secs));
    if (!timed && got.kg !== undefined) setWeight(Math.min(PICK_MAX_KG, got.kg));
    if (!timed && got.reps) setReps(Math.min(PICK_MAX_REPS, got.reps));
    const ok = timed ? got.secs : got.kg !== undefined || got.reps;
    setHeard(ok ? t('voice.heard', { words }) : t('voice.missed', { words }));
  };
  const [toast, setToast] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [equipOpen, setEquipOpen] = useState(false); // MOVE-2: equipment as a sheet
  const [rpe, setRpe] = useState('');
  const [pain, setPain] = useState('');
  const [now, setNow] = useState(Date.now());
  // The rest picked for an exercise is kept for next time (settings.rest_by_exercise).
  const restPicked = (name) => rememberedRest(data.settings, name);
  const [undo, setUndo] = useState(null); // { set, label } after a delete
  const [sheet, setSheet] = useState(null); // 'warmups' | 'swap' | 'note' | null
  const [swapGroup, setSwapGroup] = useState(null); // one of the 16 groups, or null for the closest matches
  const [typing, setTyping] = useState(null); // the logged set being edited (kg, reps, kind)
  const [dropFor, setDropFor] = useState(null); // { name, backKg }: the next set of this exercise is a drop set
  const files = useMediaFiles((st) => st.files); // your own pictures on this phone
  const [showPhoto, setShowPhoto] = useState(false); // the big moving photo, opened from the thumbnail
  const openSwap = () => { setSwapGroup(null); setSheet('swap'); };
  // The rulers for the next set's weight and reps (SetPicker).
  const openPick = () => { setSheet('pick'); };
  const [noteText, setNoteText] = useState('');
  const settings = trainingSettings(data);
  const [useBuild, setUseBuild] = useState(true);
  // Short on time (T-26): the first 2-3 exercises today, the plan unchanged.
  // Kept per session, so picking another session starts with it off.
  // Home's split Start (Dec 2026) can ask for the short version up front.
  const [shortFor] = useState(() => (location.state?.short ? sessionKey : null));
  const shortOn = shortFor != null && shortFor === sessionKey;
  const [startMenu, setStartMenu] = useState(false);
  const [warmDone, setWarmDone] = useState(false);
  const [otherOpen, setOtherOpen] = useState(() => Boolean(location.state?.other)); // Plan's Start options: Other session
  useEffect(() => { if (location.state?.short || location.state?.other) navigate({ search: location.search }, { replace: true, state: null }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [painLimit, setPainLimit] = useState(false); // T-22 Set a limit, before the session
  useKeepAwake(Boolean(active), { idle: true, restRunning: Boolean(timer.endsAt) });

  // One toast at a time (MOVE-2): a record shows for 2.5 s, and an Undo
  // waiting behind it starts its own countdown only once it is on screen.
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(''), 2500);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!undo || toast) return undefined;
    const id = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(id);
  }, [undo, toast]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  // The catalogue entry (photos, mechanic) of each exercise today, looked
  // up once: entryFor scans the catalogue, and every card needs one, so
  // doing it per render made logging a set slow on cheap phones (FEEL-1).
  const names = (day?.exercises || []).map((x) => x.name).join('\n');
  const entryOf = useMemo(() => {
    const m = new Map();
    const look = (n) => {
      if (!catalogue) return null;
      if (!m.has(n)) m.set(n, entryFor(n, content.training, catalogue.byId));
      return m.get(n);
    };
    for (const n of names.split('\n')) if (n) look(n);
    return look;
  }, [catalogue, names]);
  // The notification's picture: always the catalogue's, never your own photo
  // (the lock screen shows it to anyone).
  const shadePic = (e) => photoSrc(e?.photos?.[0]);
  // Each exercise's muscles in today's order, to tell the first lift of a
  // muscle (it gets warm-up sets) from the ones after it.
  const targets = useMemo(() => names.split('\n').filter(Boolean).map((n) => targetFor(n, content.training, entryOf(n))), [names, entryOf]);
  const ex = day?.exercises[current];
  const exRow = ex ? D.exerciseByName(data, ex.name) : null;
  const entry = ex ? entryOf(ex.name) : null;
  // Last time's work sets of this exercise, by set number (charts step 2):
  // the faint "last: 60 × 8" line under each row of the set table.
  const prevWork = useMemo(() => (exRow ? D.lastSets(data, exRow.id, active?.id).filter((s) => s.track !== 'time' || holdRange(ex.reps)) : []), [data, exRow, active?.id, ex?.reps]);
  const barbell = ex ? isBarbell(ex.name, entry) : false;
  const barKg = BARS[settings.bar]?.kg ?? 20;
  // The gym's gear (lib/gyms.js): this machine's weights, and the -/+ step
  // (the stack's next jump, the gym's dumbbell step, else the usual one).
  const stack = ex ? stackFor(settings, ex.name) : null;
  const listView = listLayout(settings);
  const stackSig = stack ? stack.join(',') : '';
  const curStep = (stack && stackStep(stack, weight)) || gearStep(entry, settings, stepFor(entry, { barbell }));

  // Lifts whose imported weights aren't used: dumbbells, and everything for people held to easy sets.
  const ownLoadOnly = (name, e) => maybeDumbbells(name, e) || beginnerOnlyOn(data, today);
  // Double progression from earlier sessions (lib/progression.js), or the rule picked for the plan or this move.
  const rule = ruleFor(ex, planRule(data));
  const target = useMemo(() => {
    if (!active || !ex || !exRow) return null;
    if (recovery) return null; // same loads as last time: no progression in a recovery week
    const history = D.progressionHistory(data, exRow.id, active.log_date, active.id, ownLoadOnly(ex.name, entry));
    // Seconds from a timed set aren't reps.
    const fitsPlan = (s) => s.track !== 'time' || Boolean(holdRange(ex.reps));
    const sessions = withoutRecovery(history, data.workouts).map((h) => h.sets.filter((s) => D.isWorkSet(s) && fitsPlan(s))).filter((s) => s.length);
    // On a machine with its weights saved, the advice moves along its stack (snapTarget).
    const lastTop = Math.max(0, ...(sessions[0] || []).map((st) => st.weight_kg || 0));
    const step = gearStep(entry, settings, stepFor(entry, { barbell }));
    // The empty-bar floor is for the long bar only: an EZ bar is lighter than settings.bar.
    const floorKg = barbell && entry?.equipment !== 'e-z curl bar' ? barKg : null;
    // Pyramid sets: each set against its own reps; a first time reads set 1's.
    const raw = (isPyramid(ex) && pyramidTarget(ex, sessions, { step, bodyweight: bodyweightFor(ex, entry) }))
      || progressionTarget(exForSet(ex, 0).reps, ex.plan_sets ?? ex.sets, sessions, { step, bodyweight: bodyweightFor(ex, entry), bar: fixedStep(entry, { barbell }), barKg: floorKg, rule });
    const fromImport = sessions.length && data.workouts.find((w) => w.sets.includes(sessions[0][0]))?.imported;
    const before = D.lastImported(data, exRow.id, active.id, active.log_date);
    const plain = fromImport ? holdAfterImport(raw, sessions[0], { planReps: isPyramid(ex) ? null : ex.reps }) : notFirstTime(raw, before);
    // The first session back after a gap is lighter (BACK-1); a short gap
    // only holds the weight (audit TRN-1).
    const level = active.comeback || (active.easy ? back?.level : null);
    if (level) return snapTarget(comebackTarget(plain, level, { planReps: ex.reps, sessions, step, barKg: floorKg }), stack, lastTop);
    // The session after the easy one back holds the old weight (audit TRN-4).
    const easyBefore = Boolean(history[0] && data.workouts.find((w) => w.id === history[0].workoutId)?.easy);
    return snapTarget(afterComeback(plain, sessions, easyBefore), stack, lastTop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, ex?.name, exRow?.id, catalogue, rule, stackSig, settings.db_step]);

  // Prefill weight and reps whenever the exercise changes: the last set of
  // today, else the progression target, else last time's first set.
  useEffect(() => {
    if (!active || !ex || !exRow) return;
    // Warm-ups don't count: after them, the work weight still comes from the plan.
    const doneToday = active.sets.some((s) => s.exercise_id === exRow.id && plannedSet(s));
    const s = D.suggestSet(data, active.id, exRow.id, targetReps(ex.reps), { ownOnly: ownLoadOnly(ex.name, entry), hold: Boolean(holdRange(ex.reps)) });
    if (!doneToday && target?.kind === 'fresh') {
      // Back after 8+ weeks: no weight from last time; the person picks it.
      setWeight(0);
      setReps(target.reps ?? s.reps);
    } else if (!doneToday && target?.weightKg != null) {
      setWeight(target.weightKg);
      setReps(target.reps ?? s.reps);
    } else {
      setWeight(s.weightKg);
      setReps(doneToday ? s.reps : target?.reps ?? s.reps);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, current, sessionKey, ex?.name, target]);

  // Pyramid sets: each set starts at its own planned reps (after the
  // prefill above, and again after every set logged).
  const pyramidAt = ex && exRow && active && isPyramid(ex) ? active.sets.filter((s) => s.exercise_id === exRow.id && plannedSet(s)).length : -1;
  useEffect(() => {
    if (pyramidAt < 0 || holdRange(ex.reps)) return;
    setReps(targetReps(exForSet(ex, pyramidAt).reps));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, current, ex?.name, pyramidAt, target]);

  // After a set moves you on, bring the next exercise up so its log row
  // sits above the rest timer (E6-S5). Not on the first render.
  const firstScroll = useRef(true);
  useEffect(() => {
    if (firstScroll.current) { firstScroll.current = false; return; }
    if (!active) return;
    // In its own task, after the new set is on screen (FEEL-1): scrolling
    // forces a layout of the whole page.
    return afterPaint(() => {
      const el = document.querySelector('.ex-card.current');
      const reduce = reducedMotion();
      el?.scrollIntoView?.({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  const doneSets = useMemo(() => {
    if (!active || !day) return {};
    const out = {};
    for (const x of day.exercises) {
      const e = D.exerciseByName(data, x.name);
      out[x.name] = e ? active.sets.filter((s) => s.exercise_id === e.id) : [];
    }
    return out;
  }, [active, day, data]);

  // Keep the notification in step with this screen (30 Nov, the 8/15 vs
  // 5/15 report). During a rest it shows the next set and the count as they
  // are now, even after a set logged with no rest after it, an edit, a
  // delete or another exercise opened; with no rest, the workout card. A
  // short wait lets the weight and reps of a newly opened exercise settle.
  const restOn = Boolean(timer.endsAt) || timer.pausedLeft != null;
  // "Log sets from the lock screen" (LOCK-1): the card can then log this
  // exercise's sets too, with the numbers on this screen.
  const lockLog = settings.lock_log === true;
  const lockRest = lockLog && ex && settings.auto_rest ? restFor(ex, settings, { mechanic: entry?.mechanic, override: restPicked(ex.name) }) : 0;
  const loggedText = lockLog ? (n, s) => t('shade.setLogged', { n, what: loggedWhat(s) }) : undefined;
  const dropArmed = Boolean(ex) && dropFor?.name === ex.name;
  // The last set of an exercise logged there moves this screen on, as here;
  // Undo set goes back to the exercise it was for.
  const tapDone = useRef(timer.shadeSeen?.at || 0);
  useEffect(() => {
    const tap = timer.shadeSeen;
    if (!tap || tap.at <= tapDone.current) return;
    tapDone.current = tap.at;
    if (!lockLog || !active || !day) return;
    const at = day.exercises.findIndex((x) => D.exerciseByName(data, x.name)?.id === tap.exerciseId);
    if (at < 0) return;
    if (tap.undo) setCurrent(at);
    else if (at === current) setCurrent(nextIndex(day, active, data, current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timer.shadeSeen]);
  useEffect(() => {
    if (!active || !day) return undefined;
    const id = setTimeout(() => {
      const planned = day.exercises.reduce((n, x) => n + x.sets, 0);
      const done = Object.values(doneSets).reduce((n, list) => n + list.filter(plannedSet).length, 0);
      const sets = ex ? doneSets[ex.name] || [] : [];
      const work = sets.filter(plannedSet).length; // as the set rows count: a drop set isn't one of the planned
      const isTimed = Boolean(ex && holdRange(ex.reps));
      // Never a 0 kg set for a weighted lift (a fresh start has no weight yet).
      const loadKnown = Boolean(ex) && (isTimed || weight > 0 || bodyweightFor(ex, entry) === true
        // Your own exercise, not in the catalogue: as this screen allows it.
        || (lockLog && catalogue && !entry && Boolean(exRow) && !D.missingWeight(exRow, weight)));
      const askWeight = lockLog && ex && !loadKnown && work < ex.sets
        ? t('shade.tapWeight', { set: shadeLines({ setNo: work + 1, setsPlanned: ex.sets }).detail }) : '';
      const plain = Boolean(exRow) && !ex.pair && !isPyramid(ex) && loadKnown;
      const chainNow = () => shadeLogChain({
        workoutId: active.id, exerciseId: exRow.id, logged: sets.length, workDone: work, setsPlanned: ex.sets, reps, weightKg: weight,
        timed: isTimed, workout: day.label, done, planned, step: curStep, loggedText, eachSide: lockLog && perSide(ex),
      });
      if (restOn && ex) {
        const lines = shadeLines({
          setNo: work + 1, setsPlanned: ex.sets, targetReps: exForSet(ex, sets.filter(plannedSet).length).reps, ...(isTimed ? {} : { weightKg: weight, reps }),
          workout: day.label, done, planned, warmup: barbell && !work ? warmupSets(weight, barKg, settings.plates) : [],
        });
        const st = useTimer.getState();
        const restS = lockLog ? lockRest : st.logs?.restS || st.total;
        // "Log set" on Rest over logs the numbers on this screen.
        const chain = plain && (lockLog || restS > 0) ? chainNow() : [];
        if (askWeight) lines.detail = askWeight;
        st.relabel(ex.name, { ...lines, photo: shadePic(entry) }, chain.length ? { restS, chain } : null);
      }
      sendCard(cardFor({
        detailText: askWeight, lock: lockLog ? lockCard(plain && !dropArmed ? chainNow() : [], ex ? ex.sets - work : 0, done, planned) : null,
        workoutId: active.id, title: day.label, exercise: ex?.name || '', setNo: work + 1, setsPlanned: ex?.sets || 0,
        weightKg: weight, reps, targetReps: ex ? exForSet(ex, sets.filter(plannedSet).length).reps : undefined, timed: isTimed, done, planned,
        exerciseSets: day.exercises.map((x) => x.sets),
        activeMs: activeMs(active, Date.now()), paused: Boolean(active.paused_at), allDone: t('shade.allDone'),
        photo: shadePhoto(shadePic(entry)),
      }));
    }, 300);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, day, doneSets, current, weight, reps, restOn, lockRest, dropArmed, timer.shadeSeen]);

  /** The lock screen part of the card, with what comes once this exercise is done. */
  function lockCard(chain, open, done, planned) {
    const left = chain.length === open ? open : 0; // more sets than the chain holds: nothing follows it yet
    const after = { ...active, sets: [...active.sets, ...Array.from({ length: left }, () => ({ exercise_id: exRow?.id }))] };
    const ni = left ? nextIndex(day, after, data, current) : current;
    const nx = day.exercises[ni];
    const nxRow = D.exerciseByName(data, nx.name);
    const allDone = ni === current; // no exercise is open after this one
    const next = left ? cardFor({
      workoutId: active.id, title: day.label, exercise: allDone ? t('shade.allDone') : nx.name, setsPlanned: nx.sets, timed: Boolean(holdRange(nx.reps)),
      setNo: active.sets.filter((s) => s.exercise_id === nxRow?.id && D.isWorkSet(s)).length + 1, targetReps: exForSet(nx, 0).reps,
      done: done + left, planned, allDone: t('shade.allDone'), detailText: allDone ? t('shade.tapFinish') : '', photo: allDone ? '' : shadePhoto(shadePic(entryOf(nx.name))),
    }) : null;
    return lockPart({
      on: true, chain, restS: lockRest, seen: timer.shadeSeen?.at || 0, buzz: hapticLevel(settings) !== 'off', sound: settings.sounds !== false,
      next, allDone, last: active.sets[active.sets.length - 1] || null,
    });
  }

  // "last 22.5 kg" on each folded exercise (UX-12). Earlier workouts don't
  // change while this one runs, so it isn't worked out again on each set
  // (FEEL-1: it reads the whole history).
  const dayNames = day ? day.exercises.map((x) => x.name).join('|') : '';
  const lastTop = useMemo(() => {
    if (!active || !day) return {};
    const out = {};
    for (const x of day.exercises) {
      const row = D.exerciseByName(data, x.name);
      out[x.name] = row ? D.lastTop(data, row.id, active.id, active.log_date) : null;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, dayNames, data.workouts.length, data.exercises]);
  // Easier and harder versions of a bodyweight move (content/progressions.py).
  // Steps that load a limit that is on are left out (audit TRN-8).
  // One answer for plan names and catalogue entries alike: the person's
  // limits and level (lib/exerciseSafety.js, audit C-F1/C-F2).
  const rules = safetyRules(data, today, content.training.safety_swaps, settings.level);
  const limitsKey = `${rules.limits.join()}|${rules.beginner}`;
  const unsafe = (name) => !allowedFor(rules, name, catalogue ? entryFor(name, content.training, catalogue.byId) : null);
  const ladderAll = ex ? neighbours(ex.name, content.training.progressions) : null;
  const ladderSteps = ladderAll ? { ...ladderAll, easier: ladderAll.easier && !unsafe(ladderAll.easier.name) ? ladderAll.easier : null, harder: ladderAll.harder && !unsafe(ladderAll.harder.name) ? ladderAll.harder : null } : null;
  // Swap (BeFit item 10): the closest matches, or any of the 16 groups,
  // never an exercise already in today's session.
  const swapOptions = useMemo(() => {
    if (!catalogue || (!entry && !swapGroup)) return [];
    const skip = (day?.exercises || []).map((x) => x.name);
    return swapPicks(entry, catalogue.exercises, { group: swapGroup, skip, limit: swapGroup ? 12 : 8, allow: (e) => allowedFor(rules, e.name, e) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry, catalogue, swapGroup, day, limitsKey]);
  // The list came out empty: because of the limits (there were matches),
  // or because nothing is close? Only asked with the sheet open and empty.
  const swapAllBlocked = () => Boolean(catalogue && (entry || swapGroup)) && swapPicks(entry, catalogue.exercises, { group: swapGroup, skip: (day?.exercises || []).map((x) => x.name), limit: 1 }).length > 0;
  // Its own groups lead the chips.
  const swapGroups = useMemo(() => {
    const own = ex ? exerciseGroups({ name: ex.swapped_from || ex.name, muscle_group: exRow?.muscle_group }, content.training, entry).main : [];
    return [...own, ...GROUPS16.map((g) => g.key).filter((k) => !own.includes(k))];
  }, [ex, exRow, entry]);

  // Once per tap: an Undo before the link is cleared must not start it again.
  const went = useRef(false);
  useEffect(() => {
    if (!go) went.current = false;
    if (!go || active || went.current) return;
    const a = autoRef.current;
    if (!a || a.mode === 'wait') return;
    went.current = true;
    navigate({ search: location.search }, { replace: true, state: null });
    if (a.mode === 'go') {
      a.start();
      setStartedUndo(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go, active, catalogue]);
  useEffect(() => {
    if (!startedUndo) return undefined;
    const id = setTimeout(() => setStartedUndo(false), UNDO_MS);
    return () => clearTimeout(id);
  }, [startedUndo]);

  if (!day) {
    return (
      <div className="page">
        <h1 className="page-title tab-title">{t('workout.start')}</h1>
        <p className="page-sub">{t('workout.restDayTrainingAnywayPick', { more: programDayFor(today, T, data.session_moves || []) ? t('workout.nextUp', { label: tc(programDayFor(today, T, data.session_moves || []).label) }) : '' })}</p>
        <Picker onPick={(k) => setParams({ session: k })} />
      </div>
    );
  }

  // With limited equipment, swap what can't be done for the closest match.
  const owned = ownedKinds(settings);
  // Straight from the page that made it: that page fitted the equipment and showed the notes.
  const fresh = Boolean(day.made && location.state?.made);
  const gentleNote = Boolean(day.made || day.maker) && (gateOn(data, 'pregnancy_safe', today) || gateOn(data, 'needs_clearance', today) || recentBirth(data, today) !== 'no');
  const build = !active && !fresh && owned && planDay && catalogue ? buildSession(planDay, { training: T, catalogue, owned, allow: (n, e) => allowedFor(rules, n, e), level: settings.level }) : null;
  const swaps = build && useBuild ? buildSwaps(build) : {};
  // Do this again (UX-14): that time's swaps, when still the same session and safe.
  const carried = againFrom ? againSwaps(againFrom, day, { doneNames: new Set(againFrom.sets.map((x) => data.exercises.find((e) => e.id === x.exercise_id)?.name).filter(Boolean)), unsafe }) : {};

  // short: the split Start's "Short on time" (Dec 2026), the plan unchanged.
  const start = (short = false) => {
    unlockAudio();
    feedback('workoutStart');
    let id;
    update((d) => {
      let next = d;
      for (const b of build || []) {
        if (b.status === 'swap' && swaps[b.orig]) next = D.addCustomExercise(next, { name: b.to.name, muscle_group: groupOf(b.to), equipment: b.to.equipment });
      }
      const r = D.startWorkout(next, { date: today, sessionKey: day.key, label: day.label, isDeload: recovery });
      id = r.workoutId;
      // Back after a gap: this session is the easy one (BACK-1), kept out
      // of the progression that follows it.
      // A short gap (a week) only holds the weights: it still counts for progression (audit TRN-1).
      if (back) r.data = { ...r.data, workouts: r.data.workouts.map((w) => (w.id === id ? { ...w, comeback: back.level, ...(back.level === 'short' ? {} : { easy: true }) } : w)) };
      // Do this again (UX-14): that time's swaps come along; equipment swaps win.
      const allSwaps = { ...carried, ...swaps };
      const keep = short === true || shortOn ? shortKeep(day) : null;
      return Object.keys(allSwaps).length || keep ? setTweaks(r.data, id, { ...emptyTweaks(day.exercises.length), swaps: allSwaps, ...(keep ? { keep } : {}) }) : r.data;
    });
    setActiveWorkout(id);
    setCurrent(0);
    // Do this again: the link has done its job; Back won't reopen this preview.
    if (againFrom) setParams({}, { replace: true });
  };

  {
    const prevToday = D.workoutOn(data, today);
    const notes = !fresh && (gentleNote || recovery || (day.safety_changes || []).length > 0 || Boolean(prevToday?.finished_at) || Boolean(build && build.some((b) => b.status !== 'keep')));
    autoRef.current = { start, mode: owned && !catalogue && !fresh ? 'wait' : startMode({ notes }) };
  }

  if (!active) {
    const prev = D.workoutOn(data, today);
    const keepN = shortKeep(day);
    // T-22: last time's pain note for this session, shown before it starts.
    const painLast = painBefore(data, day.key);
    return (
      <div className="page">
        <h1 className="page-title">{tc(day.label)}</h1>
        <p className="page-sub">{tc(day.focus)}{day.cardio_after ? t('workout.thenMinCycling', { minutes: day.cardio_after.minutes }) : ''}</p>
        {recovery ? <div className="card small" role="note"><span className="chip warn">{t('recovery.chip')}</span> {t('recovery.banner')}</div> : null}
        {painLast ? (
          <div className="card small stack" role="note">
            {painLast.twice ? <div><strong>{t('pain.twice')}</strong></div> : null}
            <div><span className="chip warn">{t('pain.lastTime')}</span> {tc(painLast.note)}</div>
            <div className="muted">{t('pain.before')}</div>
            <div className="muted">{t('pain.urgent')}</div>
            <button type="button" className="btn secondary small" onClick={() => setPainLimit(true)}><Icon name="person" /> {t('pain.setLimit')}</button>
          </div>
        ) : null}
        {painLimit ? <PainLimitSheet data={data} update={update} onClose={() => setPainLimit(false)} /> : null}
        <SafetyChanges changes={day.safety_changes} />
        {gentleNote ? <div className="card small" role="note"><strong>{t('make.doctor')}</strong> {t('make.breathe')}</div> : null}
        {againFrom && Object.keys(carried).length ? (
          <div className="card small" role="note">
            <strong>{t('again.from', { date: formatDate(againFrom.log_date) })}</strong>
            {Object.entries(carried).map(([i, to]) => <div key={i} className="muted">{t('again.swap', { from: day.exercises[Number(i)]?.name, to })}</div>)}
          </div>
        ) : null}
        {prev?.finished_at ? <div className="card muted small">{t('workout.youAlreadyFinishedASession', { notes: prev.notes, length: prev.sets.length })}</div> : null}
        {build && build.some((b) => b.status !== 'keep') ? (
          <section className="card stack">
            <div className="row between"><strong>{t('workout.withYourEquipment')}</strong><button type="button" className="btn ghost small" style={{ width: 'auto' }} onClick={() => setEquipOpen(true)}>{t('workout.change')}</button></div>
            {build.filter((b) => b.status !== 'keep').map((b) => (
              <div key={b.orig} className="small">
                {b.status === 'swap' ? <>{tc(b.name)} <span className="muted">→</span> <strong>{tc(b.to.name)}</strong></> : null}
                {b.status === 'none' ? <>{tc(b.name)} <span className="muted">· {b.limited ? t('build.noneSafe') : t('build.none')}</span></> : null}
                {b.status === 'unknown' ? <span className="muted">{t('workout.keptCantTellItsEquipment', { name: tc(b.name) })}</span> : null}
              </div>
            ))}
            {Object.keys(buildSwaps(build)).length ? (
              <label className="row" style={{ gap: 10, minHeight: 44 }}>
                <input type="checkbox" checked={useBuild} onChange={(e) => setUseBuild(e.target.checked)} style={{ width: 22, height: 22 }} />
                <span>{t('workout.useTheseSwapsToday')}</span>
              </label>
            ) : null}
          </section>
        ) : null}
        {gymList(settings).length > 1 ? (
          <div className="start-gym"><span className="muted small">{t('gym.today')}</span><GymChips /></div>
        ) : null}
        <SplitStart id="start-opts" label={t('start.go', { label: day.label })} tour="start-go" open={startMenu} setOpen={setStartMenu} onStart={() => start()} items={[
          ...(keepN ? [{ key: 'short', icon: 'timer', label: t('home.startShortTime'), sub: t('start.shortSub', { n: keepN, min: shortMinutes(day, keepN) }), onClick: () => start(true) }] : []),
          { key: 'make', icon: 'bolt', label: t('make.open'), onClick: () => navigate('/plan/make') },
          { key: 'other', icon: 'swap', label: t('start.otherItem'), onClick: () => setOtherOpen(true) },
        ]} />
        {/* The day's first step (Dec 2026): the follow-along warm-up, its own
            card before exercise 1, apart from each lift's warm-up sets. */}
        <Link to={`/follow?src=warmup:${day.key}`} className="card row warm-first">
          <span className="warm-first-icon" aria-hidden="true"><Icon name="play" /></span>
          <span className="grow"><span className="warm-first-title">{t('warmStep.first')}</span><span className="meta">{t('warmStep.moves', { n: warmupFor(day, T, { targetOf: (n) => targetFor(n, T, entryOf(n)), allow: (n) => !unsafe(n) }).lines.length })}</span></span>
          <Icon name="chev" className="icon chev" />
        </Link>
        <div className="list">
          {(shortOn && keepN ? day.exercises.slice(0, keepN) : day.exercises).map((x, i) => (
            <div key={`${x.name}-${i}`} className="list-row">
              <div className="grow"><div>{x.pair ? <span className="pair">{x.pair}</span> : null}{tc(x.name)}</div><div className="meta">{repsLine(x, t)}{x.rir ? ` · ${repsLeft(x.rir)}` : ''}</div></div>
            </div>
          ))}
        </div>
        {requested ? <button type="button" className="btn ghost" onClick={() => setParams({})}>{t('workout.backToTodaysPlan')}</button> : null}
        {otherOpen ? <Sheet title={t('start.other')} onClose={() => setOtherOpen(false)}><OtherSessions /></Sheet> : null}
        {equipOpen ? <EquipmentSheet onClose={() => setEquipOpen(false)} /> : null}
      </div>
    );
  }

  // A timed hold ("30-45s"): one Seconds stepper, no weight to pick.
  const timed = Boolean(ex && holdRange(ex.reps));
  const noWeight = (w) => !timed && D.missingWeight(exRow, w);
  const logSet = (w = weight, r = reps) => {
    setHeard(null);
    if (!exRow || r < 1) return;
    if (noWeight(w)) return;
    // A drop set armed with the Drop set button: logged as a drop, then the
    // weight goes back to the full sets' load for the next one.
    const drop = dropFor?.name === ex.name;
    const set = { exercise_id: exRow.id, reps: r, weight_kg: w, ...(timed ? { track: 'time', duration_s: r } : {}), ...(drop ? { set_type: 'drop' } : {}) };
    update((d) => {
      const x = D.addSet(d, active.id, { exerciseId: exRow.id, reps: r, weightKg: w, seconds: timed ? r : null, perSide: perSide(ex) });
      if (!drop) return x;
      const wk = x.workouts.find((z) => z.id === active.id);
      return D.replaceSet(x, active.id, withType(wk.sets[wk.sets.length - 1], 'drop'));
    });
    if (drop) { setDropFor(null); setWeight(dropFor.backKg); }
    unlockAudio();
    if (active.paused_at) update((d) => resumeWorkout(d, active.id));
    const after = { ...active, sets: [...active.sets, { ...set, id: -1, set_number: 0 }] };
    const ni = nextIndex(day, after, data, current);
    // Supersets (F-01a): straight on to the partner, rest once the round is
    // done, for the longest rest in the pair.
    const done = day.exercises.map((x) => {
      const e = D.exerciseByName(data, x.name);
      return e ? after.sets.filter((s) => s.exercise_id === e.id && plannedSet(s)).length : 0;
    });
    const restOf = (j) => {
      const x = day.exercises[j];
      const mech = j === current ? entry?.mechanic : entryOf(x.name)?.mechanic;
      // Pyramid sets: the rest after the set just done is that set's own.
      if (isPyramid(x)) return restFor(exForSet(x, Math.max(0, done[j] - 1)), settings, { mechanic: mech });
      return restFor(x, settings, { mechanic: mech, override: restPicked(x.name) });
    };
    const rest = roundDone(day.exercises, done, current) ? roundRest(day.exercises, current, restOf) : 0;
    const resting = settings.auto_rest && rest > 0;
    if (resting) {
      const nx = day.exercises[ni];
      // Set numbers in the shade count work sets: a set marked warm-up
      // doesn't move "Set 2 of 3" on.
      const nxRow = ni === current ? exRow : D.exerciseByName(data, nx.name);
      const nxSets = nxRow ? after.sets.filter((s) => s.exercise_id === nxRow.id) : [];
      const nxWork = nxSets.filter(D.isWorkSet).length;
      // A new barbell lift: the warm-up ramp to its weight (last time's, or
      // the weight just lifted on this one) goes first in the shade.
      const nxEntry = ni === current ? entry : entryOf(nx.name);
      const nxKg = ni === current ? w : nxRow ? D.suggestSet(data, active.id, nxRow.id, 0, { ownOnly: ownLoadOnly(nx.name, nxEntry) }).weightKg : 0;
      const warmup = !nxWork && isBarbell(nx.name, nxEntry) ? warmupSets(nxKg, barKg, settings.plates) : [];
      timer.start(rest, nx.name, {
        ...shadeLines({
          setNo: nxWork + 1, setsPlanned: nx.sets, targetReps: exForSet(nx, nxWork).reps,
          // The same exercise again: the load just lifted is the best guess.
          ...(ni === current ? { weightKg: w, reps: isPyramid(nx) ? targetReps(exForSet(nx, nxWork).reps) : r } : nxKg > 0 && warmup.length ? { weightKg: nxKg } : {}),
          workout: day.label, done: after.sets.filter(D.isWorkSet).length, planned: totalTarget, warmup,
        }),
        // The open notification shows the next exercise's photo.
        photo: shadePic(nxEntry),
      },
      // More sets of this lift next (not a superset): "Log set & rest" on
      // Rest done logs each at this load and starts the same rest again.
      ni === current && !nx.pair && !isPyramid(nx) ? {
        restS: rest,
        chain: shadeLogChain({
          workoutId: active.id, exerciseId: exRow.id, logged: nxSets.length, workDone: nxWork, setsPlanned: nx.sets,
          reps: r, weightKg: w, timed, workout: day.label, done: after.sets.filter(D.isWorkSet).length, planned: totalTarget,
          step: curStep, loggedText, eachSide: lockLog && perSide(ex),
        }),
      } : null);
    }
    if (ni !== current) setCurrent(ni);
    // Is it a new best? That reads the exercise's whole history, so it runs
    // after the set is on screen (FEEL-1). `data` is still the data from
    // before this set.
    afterPaint(() => {
      const kind = D.setKind(data, active.id, set);
      // TalkBack hears the set and, in the same line, a record (A11Y-1).
      announce(setLoggedLine({ setNo: after.sets.filter((x) => x.exercise_id === exRow.id && D.isWorkSet(x)).length, set, name: ex.name, kind }));
      // T-46: bodyweight moves count reps, holds count seconds.
      const measure = D.bodyMeasure(data, set);
      const key = measure === 'hold' ? 'Hold' : measure === 'reps' ? 'Reps' : '';
      if (kind === 'best') {
        feedback('pr');
        setToast(t(`workout.best${key}`, { name: ex.name, kg: w, reps: r, s: r }));
      } else if (kind === 'baseline') {
        setToast(t(`workout.baseline${key}`, { name: ex.name, kg: w, reps: r, s: r }));
      }
      // The set tick (SA-03) never stacks: a best plays its own sound and
      // the rest-start cue replaces the tick.
      if (!resting && kind !== 'best') feedback('set');
    });
  };

  const tweak = (fn) => update((d) => setTweaks(d, active.id, fn(active.tweaks, planDay.exercises.length)));

  // One tap logs the suggested warm-ups as W sets: no rest timer, and
  // they never count toward sets, volume or records.
  const logWarmups = (list) => {
    if (!exRow || !list.length) return;
    update((d) => {
      let x = d;
      for (const w of list) {
        x = D.addSet(x, active.id, { exerciseId: exRow.id, reps: w.reps, weightKg: w.kg });
        const wk = x.workouts.find((z) => z.id === active.id);
        x = D.replaceSet(x, active.id, withType(wk.sets[wk.sets.length - 1], 'warmup'));
      }
      return active.paused_at ? resumeWorkout(x, active.id) : x;
    });
    unlockAudio();
    feedback('set');
    announce(t('warm.logged'));
  };

  // Drop set: the next set about 20% lighter, straight away (the rest
  // timer stops). Tap again to cancel and get the weight back.
  const toggleDrop = () => {
    if (!ex) return;
    if (dropFor?.name === ex.name) { setWeight(dropFor.backKg); setDropFor(null); return; }
    const step = curStep;
    const near = stack ? snapToStack(weight * 0.8, stack) : 0;
    const kg = stack ? (near >= weight ? stackMove(weight, stack, -1) : near) : Math.max(0, Math.round((weight * 0.8) / step) * step);
    // Already on the lightest weight of the machine: nothing lighter to drop to.
    if (stack && kg >= weight) return;
    if (timer.endsAt) timer.stop();
    setDropFor({ name: ex.name, backKg: weight });
    setWeight(+kg.toFixed(2));
  };
  const swapTo = (alt) => {
    // Catalogue exercises join the Library so their sets can be logged.
    update((d) => setTweaks(
      alt ? D.addCustomExercise(d, { name: alt.name, muscle_group: groupOf(alt), equipment: alt.equipment }) : d,
      active.id,
      swapFor(active.tweaks, planDay.exercises.length, ex.orig, alt ? alt.name : null),
    ));
    setSheet(null);
  };
  // The plan's own backup is a name: use the catalogue entry when there is
  // one, otherwise add it to the Library under the same muscle group.
  const swapToName = (name) => {
    const hit = catalogue?.exercises.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (hit) return swapTo(hit);
    update((d) => setTweaks(
      D.addCustomExercise(d, { name, muscle_group: D.exerciseByName(d, ex.swapped_from || ex.name)?.muscle_group || 'Other', equipment: null }),
      active.id,
      swapFor(active.tweaks, planDay.exercises.length, ex.orig, name),
    ));
    setSheet(null);
    return undefined;
  };

  const typingSet = typing ? active.sets.find((s) => s.id === typing.id) || null : null;
  const removeSet = (s) => {
    update((d) => D.deleteSet(d, active.id, s.id));
    setUndo({ set: s, label: t('undo.set', { n: s.set_number, name: ex?.name || t('undo.exercise') }) });
  };

  const discard = () => {
    timer.stop();
    update((d) => D.deleteWorkout(d, active.id));
    setActiveWorkout(null);
  };

  const finish = () => {
    feedback('workoutSaved');
    update((d) => D.finishWorkout(d, active.id, { sessionRpe: rpe ? Number(rpe) : null, painNote: pain }));
    syncHealth().catch(() => {});
    timer.stop();
    setActiveWorkout(null);
    navigate(`/history/${active.id}`, { state: { finished: true } });
  };

  // One grey line on a folded exercise: "3 × 10-12 · last 22.5 kg" (UX-12).
  const upcoming = (x) => {
    const last = lastTop[x.name];
    if (!last) return repsLine(x, t);
    // Years-old weights from another app say when they are from.
    return last.oldOn ? t('workout.upcomingOld', { line: repsLine(x, t), kg: last.kg, date: longDate(last.oldOn) }) : t('workout.upcomingLine', { line: repsLine(x, t), kg: last.kg });
  };

  const totalTarget = day.exercises.reduce((n, x) => n + x.sets, 0);
  const totalDone = Object.values(doneSets).reduce((n, s) => n + s.filter(plannedSet).length, 0);
  // Started short on time (T-26): saved as a short session.
  const thin = isShortSession(totalDone, totalTarget);
  const short = thin || Number.isInteger(active.tweaks?.keep);
  const ms = activeMs(active, now);
  const lengthTarget = targetProgress(ms, settings.target_min);
  const paused = Boolean(active.paused_at);
  const starter = starterProgress(data);
  // The bottom bar (design laws plan #7): log the next set, then finish.
  const curWork = ex ? (doneSets[ex.name] || []).filter(plannedSet).length : 0;
  const barMode = logBarMode({ resting: Boolean(timer.endsAt), finishing, done: totalDone, target: totalTarget, canLog: Boolean(exRow) && curWork < (ex?.sets || 0) });

  return (
    <div className={`page${barMode ? ' with-log-bar' : ''}`}>
      {toast ? <Toast hidden onDismiss={() => setToast('')}><LeapMark size={18} /> <span className="pr">{t('workout.pr')}</span> {toast}</Toast> : null}
      {startedUndo && !toast && !undo ? (
        <Toast className="undo-toast" role="status" ms={UNDO_MS} onDismiss={() => setStartedUndo(false)}>
          {t('workout.started', { label: day.label })}
          {active.sets.length === 0 ? <button type="button" className="undo" onClick={() => { setStartedUndo(false); const made = hiddenMade(day); discard(); navigate(made ? '/plan/make' : '/', { replace: true }); }}><Icon name="undo" className="icon" /> {t('workout.undo')}</button> : null}
        </Toast>
      ) : null}
      {undo && !toast ? (
        <Toast className="undo-toast" role="status" ms={UNDO_MS} onDismiss={() => setUndo(null)}>
          {tc(undo.label)}
          <button type="button" className="undo" onClick={() => { update((d) => restoreSet(d, active.id, undo.set)); setUndo(null); }}><Icon name="undo" className="icon" /> {t('workout.undo')}</button>
        </Toast>
      ) : null}
      {/* One compact header; Pause, Finish and Discard sit in the one menu (UX-13). */}
      <section className="card workout-head">
        <div className="row between" style={{ gap: 8 }}>
          <div className="grow" style={{ minWidth: 0 }}>
            <h1 className="section-title" style={{ margin: 0 }}>{tc(day.label)}</h1>
          </div>
          <MoreMenu title={t('workout.more')} actions={[
            { key: 'pause', label: t(paused ? 'workout.resume' : 'workout.pause'), note: paused ? null : t('workout.pauseNote'), icon: paused ? 'play' : 'pause', onClick: () => update((d) => (paused ? resumeWorkout(d, active.id) : pauseWorkout(d, active.id))) },
            { key: 'finish', label: t('workout.finishWorkout'), note: t('workout.finishNote', { done: totalDone, all: totalTarget }), icon: 'check', onClick: () => setFinishing(true) },
            { key: 'discard', label: t('workout.discard'), note: t('workout.discardNote', { sets: setsText(active.sets.length) }), icon: 'trash', danger: true, onClick: () => setSheet('discard') },
          ]} />
        </div>
        <div className="row between head-row">
          <HeadLine workout={active} restEndsAt={timer.endsAt} done={totalDone} all={totalTarget} tempo={T.trainer_plan.tempo} lengthMin={lengthTarget ? settings.target_min : 0} />
          {paused && !timer.endsAt ? <button type="button" className="btn secondary small head-resume" onClick={() => update((d) => resumeWorkout(d, active.id))}><Icon name="play" /> {t('workout.resume')}</button> : null}
        </div>
        {starter ? <div className="starter-line">{t('starter.session', { n: starter.next, all: starter.total })}</div> : null}
        {lengthTarget
          ? <div className={`target-bar${lengthTarget.over ? ' over' : ''}`} style={{ margin: '10px 0 0' }} role="progressbar" aria-valuenow={Math.round(lengthTarget.fraction * 100)} aria-label={t('aria.workoutLength')}><span style={{ width: `${Math.min(100, lengthTarget.fraction * 100)}%` }} /></div>
          : <div className="target-bar" style={{ margin: '10px 0 0' }} role="progressbar" aria-valuenow={totalTarget ? Math.round((totalDone / totalTarget) * 100) : 0} aria-label={t('aria.workoutSets')}><span style={{ width: `${totalTarget ? Math.min(100, (totalDone / totalTarget) * 100) : 0}%` }} /></div>}
      </section>

      {/* Warm-up is step one of every workout (Dec 2026): it shows until the
          first set is logged or it's ticked off; no separate card on Start. */}
      {active.sets.length === 0 && !warmDone ? (
        <section className="card warm-step" aria-labelledby="warm-step-title">
          <h2 className="card-title" id="warm-step-title">{t('warmStep.title')}</h2>
          <ul className="warm-lines">{warmupFor(day, T, { targetOf: (n) => targetFor(n, T, entryOf(n)), allow: (n) => !unsafe(n) }).lines.map((l) => <li key={l}>{tc(l)}</li>)}</ul>
          <div className="row warm-actions">
            <Link to={`/follow?src=warmup:${day.key}`} className="btn secondary small grow"><Icon name="play" /> {t('warmStep.follow')}</Link>
            <button type="button" className="btn ghost small grow" onClick={() => setWarmDone(true)}><Icon name="check" /> {t('warmStep.done')}</button>
          </div>
        </section>
      ) : null}

      {finishing ? (
        <Sheet title={t('finish.sheetTitle', { label: day.label })} onClose={() => setFinishing(false)}>
          <div className="stack">
            <div className="muted small">{t('workout.setsOf', { done: totalDone, all: totalTarget })}</div>
            <div role="radiogroup" aria-label={t('finish.effort')}>
              <div className="field-label">{t('finish.effort')}</div>
              <div className="effort-chips">
                {EFFORT.map((e) => (
                  <button key={e.key} type="button" role="radio" aria-checked={rpe === e.value} className={`chip${rpe === e.value ? ' accent' : ''}`} onClick={() => setRpe(e.value)}>{t(e.key)}</button>
                ))}
              </div>
            </div>
            <details className="how-to" open={Boolean(pain)}>
              <summary><Icon name="plus" className="icon" /><span className="grow">{t('finish.painOpen')}</span><Icon name="chev" className="icon chev" /></summary>
              <label className="field" style={{ marginTop: 8 }}><span>{t('finish.pain')}</span><input type="text" value={pain} onChange={(e) => setPain(e.target.value)} placeholder={t('finish.optional')} /></label>
            </details>
            {day.cardio_after ? <div className="muted small">{t('finish.cooldown', { what: day.cooldown[0] })}</div> : null}
            {thin ? <div className="small" role="status">{t('workout.shortNote', { done: totalDone, all: totalTarget })}</div> : null}
            {/* Short on time with every kept set done: Save stays the main button. */}
            <button type="button" className={`btn${thin ? ' secondary' : ''}`} onClick={finish}><Icon name="check" /> {t(short ? 'workout.saveShort' : 'workout.save')}</button>
            <button type="button" className={`btn${thin ? '' : ' ghost'}`} onClick={() => setFinishing(false)}>{t('workout.keepGoing')}</button>
          </div>
        </Sheet>
      ) : null}

      {day.exercises.map((x, i) => {
        const sets = doneSets[x.name] || [];
        // Sets that fill the plan's rows: warm-ups and drop sets are extras.
        const work = sets.filter(plannedSet).length;
        const isCurrent = i === current;
        const restText = x.pair ? t('workout.restAfterRound', { rest: x.rest }) : x.rest ? t('plan.rest', { rest: x.rest }) : null;
        // "3 × 6-8" once: the status line already says it before the first set.
        const meta = [sets.length ? repsLine(x, t) : null, isPyramid(x) ? t('pyramid.restEach') : restText, repsLeft(x.rir) || null].filter(Boolean).join(' · ');
        const xEntry = entryOf(x.name);
        const xMedia = mediaOf(data, x.name, files);
        const picture = i === current ? exercisePicture({ name: x.name, entry: xEntry, media: xMedia, training: content.training }) : null;
        // "1/4 logged · 10 kg" once a set is in, else the plan and last time (B2).
        const lastSet = sets[sets.length - 1];
        const status = sets.length
          ? (lastSet && setFields(lastSet).track !== 'time' && lastSet.weight_kg ? t('workout.loggedKg', { done: work, all: x.sets, kg: lastSet.weight_kg }) : t('workout.logged', { done: work, all: x.sets }))
          : upcoming(x);
        if (!isCurrent && listView) {
          // List layout: one short row with the sets logged so far.
          const row = rowSets(sets, x.sets, work);
          return (
            <button key={`${x.name}-${i}`} type="button" className={`ex-lrow${work >= x.sets ? ' finished' : ''}`} onClick={() => setCurrent(i)} aria-expanded={false}>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="ex-name">{x.pair ? <span className="pair">{x.pair}</span> : null}{tc(x.name)}</div>
                <div className="small ex-next">{row ? <>{tc(row.text)}{row.left ? <span className="muted">{` · +${row.left}`}</span> : null}</> : status}</div>
              </div>
              {x.sets <= work ? <span className="st-tick on small" aria-hidden="true"><Icon name="check" /></span> : null}
            </button>
          );
        }
        if (!isCurrent) {
          return (
            <button key={`${x.name}-${i}`} type="button" className={`ex-card collapsed${work >= x.sets ? ' finished' : ''}${sets.length ? ' started' : ''}`} onClick={() => setCurrent(i)} aria-expanded={false}>
              <div className="ex-line">
                <Thumb entry={xEntry} target={targets[i]} media={xMedia} name={x.name} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="ex-name">{x.pair ? <span className="pair">{x.pair}</span> : null}{tc(x.name)}</div>
                  <div className="small ex-next">{status}</div>
                </div>
                {x.sets <= work ? <span className="st-tick on small" aria-hidden="true"><Icon name="check" /></span> : null}
              </div>
            </button>
          );
        }
        // First time a beginner meets this exercise: the how-to is open (starter fortnight).
        const howToEntry = showHowTo(data, x.name) ? xEntry : null;
        // Warm-ups for the first lift of a muscle today, before any set of it.
        const warm = !sets.length && !timed && weight > 0 && !noWeight(weight) && firstForMuscles(targets, i)
          ? warmupPlan({ workKg: weight, barbell, barKg, plates: settings.plates, step: curStep })
          : [];
        const dropOn = dropFor?.name === x.name;
        const howTo = howToSteps(howToEntry);
        return (
          <div key={`${x.name}-${i}`} className="ex-card current">
            <div className="ex-line" style={{ alignItems: 'flex-start' }}>
              <Thumb entry={xEntry} target={targets[i]} media={xMedia} name={x.name} onClick={picture ? () => setShowPhoto(!showPhoto) : null} label={t(showPhoto ? 'workout.hidePhoto' : 'workout.showPhoto')} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="ex-name big">{x.pair ? <span className="pair">{x.pair}</span> : null}<MoveName name={x.name} /></div>
                {x.low_impact ? <span className="chip small">{t('safety.lowImpactSwap')}</span> : null}
                <MuscleTags target={targets[i]} />
                <div className="ex-status">{status}</div>
                <div className="ex-meta">{meta}</div>
                {explainRir(data, day.exercises, i) ? <div className="muted small rir-explain">{t('workout.rirExplain', { rir: x.rir })}</div> : null}
              </div>
            </div>
            <div className="stack" style={{ marginTop: 12 }}>
              {showPhoto ? <ExercisePicture picture={picture} name={x.name} compact /> : null}
              {howTo.length ? (
                <details className="how-to" open>
                  <summary><Icon name="bulb" className="icon" /><span className="grow">{t('starter.howTo')}</span><Icon name="chev" className="icon chev" /></summary>
                  <HowToSteps steps={howTo} />
                </details>
              ) : null}
              {x.note ? <div className="ex-note"><Icon name="info" className="icon" /> {tc(x.note)}</div> : null}
              {exerciseNote(data, x.name) ? <div className="ex-note"><Icon name="info" className="icon" /> {t('workout.yourNote', { note: exerciseNote(data, x.name) })}</div> : null}
              {target && work === 0 ? <div className={`reason ${target.kind}`}>{tc(target.reason)}</div> : null}
              {x === ex && work === 0 && backupFor(x, { unsafe, inDay: day.exercises.map((e) => e.name) }) ? (
                <button type="button" className="btn ghost small" style={{ alignSelf: 'flex-start', textAlign: 'start' }} onClick={() => swapToName(x.backup)}><Icon name="swap" /> {t('backup.use', { name: x.backup })}</button>
              ) : null}
              {target?.kind === 'harder' && work === 0 ? <button type="button" className="btn ghost small" style={{ alignSelf: 'flex-start' }} onClick={openSwap}>{t('workout.harder')}</button> : null}
              {warm.length ? (
                <div className="warm-card" role="group" aria-label={t('warm.title')}>
                  <div className="grow">
                    <div><strong>{t('warm.title')}</strong></div>
                    <div className="warm-sets">{warm.map((w) => t('workout.kgReps', { kg: w.kg, reps: w.reps })).join(' · ')}</div>
                    <div className="muted small">{t('warm.note')}</div>
                  </div>
                  <button type="button" className="btn secondary small" aria-label={t('warm.logAria', { n: warm.length, name: x.name })} onClick={() => logWarmups(warm)}>{t('warm.log')}</button>
                </div>
              ) : null}
              {/* The sets (calm set list, 29 Nov): a done set is one quiet line,
                  the next set is one block with -/+ for kg and reps right there
                  (tap the number for the ruler), later sets are one grey line. */}
              <div className="set-list" role="group" aria-label={t('workout.tableAria', { name: x.name })}>
                {setRows(sets, x.sets).map((r) => {
                  // A bodyweight set with no added weight reads "12 reps", not "0 kg × 12".
                  const kgReps = (kg, n) => {
                    const base = !kg ? t('sets.reps', { reps: n }) : t('sets.kgReps', { kg, reps: n });
                    return perSide(x) ? `${base} ${t('sets.eachSide')}` : base;
                  };
                  if (r.kind === 'done') {
                    const s = r.set;
                    const type = setFields(s).set_type;
                    const isTime = setFields(s).track === 'time';
                    const chg = changeText(r.n ? prevWork[r.n - 1] : null, s);
                    const line = t('sets.line', { set: TYPE_LETTER[type] ? t(`setType.${type}`) : t('picker.title', { n: r.n || s.set_number }), what: isTime ? setLabel(s) : kgReps(s.weight_kg, s.reps) });
                    return (
                      <Fragment key={s.id}>
                      <SwipeRow onLeft={() => removeSet(s)} onRight={() => logSet(s.weight_kg, s.reps)}>
                        <button type="button" className="set-done" aria-label={t('sets.editAria', { line: chg ? `${line} ${chg}` : line })} onClick={() => setTyping(s)}>
                          <Icon name="check" className="icon set-done-tick" />
                          <span className="grow">{tc(line)}</span>
                          {chg ? <span className="set-chg">{chg}</span> : null}
                          {rpeKey(s) ? <span className="set-chg">{t(`rpe.${rpeKey(s)}`)}</span> : null}
                        </button>
                      </SwipeRow>
                      </Fragment>
                    );
                  }
                  if (!r.next) {
                    return <div key={`open-${r.n}`} className="set-later">{t('sets.line', { set: t('picker.title', { n: r.n }), what: timed ? t('sets.secs', { secs: reps }) : kgReps(weight, isPyramid(x) ? targetReps(exForSet(x, r.n - 1).reps) : reps) })}</div>;
                  }
                  const prev = prevWork[r.n - 1];
                  const step = curStep;
                  return (
                    <div key={`open-${r.n}`} className="set-next">
                      {/* Swipe the head right to tick the set (motion pack); the tick button stays. */}
                      <SwipeRow onRight={noWeight(weight) ? undefined : () => logSet()} rightLabel={t('sets.swipeDone')}>
                      <div className="set-next-head">
                        <strong>{dropOn ? t('setType.drop') : t('picker.title', { n: r.n })}</strong>
                        {prev ? <span className="muted small">{lastTop[x.name]?.oldOn ? t('sets.lastOn', { text: lastText([prev]), date: longDate(lastTop[x.name].oldOn) }) : t('sets.lastTime', { text: lastText([prev]) })}</span> : null}
                        {voiceAvailable() ? <button type="button" className="st-tick voice-btn" aria-label={t('voice.setAria', { n: r.n })} onClick={() => speakSet(timed)}><Icon name="mic" /></button> : null}
                        {/* A grey tick here too: the bottom bar hides during a rest. */}
                        <button type="button" className="st-tick next" disabled={noWeight(weight)} aria-label={t('workout.logSet', { n: r.n })} onClick={() => logSet()}><Icon name="check" /></button>
                      </div>
                      </SwipeRow>
                      {voiceAvailable() ? <p className={heard ? 'muted small voice-heard' : 'sr-only'} role="status">{heard || ''}</p> : null}
                      <div className={`set-steps${timed ? ' one' : ''}`}>
                        {timed ? null : (
                          <Stepper value={weight} unit={t('story.kg')} label={t('sets.kgOf', { n: r.n })} pick={t('workout.pickKg', { n: r.n, kg: weight })} onPick={openPick}
                            onStep={(dir) => setWeight(stack ? stackMove(weight, stack, dir) : stepKg(weight, dir, { step, max: PICK_MAX_KG, barKg: barbell ? barKg : null }))} />
                        )}
                        {timed
                          ? <Stepper value={reps} unit={t('picker.secsUnit')} label={t('sets.secsOf', { n: r.n })} pick={t('workout.pickSecs', { n: r.n, secs: reps })} onPick={openPick} onStep={(dir) => setReps(stepCount(reps, dir, { step: 5, min: 5, max: PICK_MAX_SECS }))} />
                          : <Stepper value={reps} unit={perSide(x) ? t('sets.repsSideUnit') : t('picker.repsUnit')} label={t('sets.repsOf', { n: r.n })} pick={t(perSide(x) ? 'workout.pickRepsSide' : 'workout.pickReps', { n: r.n, reps })} onPick={openPick} onStep={(dir) => setReps(stepCount(reps, dir, { step: 1, min: 1, max: PICK_MAX_REPS }))} />}
                      </div>
                    </div>
                  );
                })}
              </div>
              {barbell && weight > barKg ? <div className="plate-line">{t('workout.perSide', { plates: plateText(platesPerSide(weight, barKg, settings.plates).plates) })}{platesPerSide(weight, barKg, settings.plates).exact ? '' : ` (${t('workout.makes', { kg: platesPerSide(weight, barKg, settings.plates).loaded })})`}</div> : null}
              {stack ? <div className="plate-line">{t('stack.line', stackSummary(stack))}</div> : null}
              {noWeight(weight) ? <div className="muted small" style={{ textAlign: 'center' }}>{t('workout.needWeight')}</div> : null}
              {dropOn ? <div className="small drop-note" role="status">{t('drop.armed', { kg: weight })}</div> : null}
              <div className="tool-row">
                <button type="button" className="tbtn" aria-label={t('workout.restAria')} onClick={() => { unlockAudio(); timer.start((isPyramid(ex) ? restFor(exForSet(ex, Math.max(0, work - 1)), settings, { mechanic: entry?.mechanic }) : restFor(ex, settings, { mechanic: entry?.mechanic, override: restPicked(ex.name) })) || settings.rest_compound, ex.name, shadeLines({ setNo: sets.filter(D.isWorkSet).length + 1, setsPlanned: x.sets, weightKg: weight, reps, workout: day.label, done: totalDone, planned: totalTarget, warmup: barbell && !sets.some(D.isWorkSet) ? warmupSets(weight, barKg, settings.plates) : [] })); }}><Icon name="timer" /> {t('workout.rest')}</button>
                <button type="button" className="tbtn" onClick={() => tweak((tw, n) => addExtraSet(tw, n, x.orig))}><Icon name="plus" /> {t('workout.addSet')}</button>
                {work > 0 && !timed && weight > 0 ? <button type="button" className={`tbtn${dropOn ? ' on' : ''}`} aria-pressed={dropOn} aria-label={dropOn ? t('drop.cancel') : t('drop.aria')} onClick={toggleDrop}><Icon name="drop" /> {t('drop.button')}</button> : null}
                <button type="button" className="tbtn" aria-haspopup="dialog" onClick={() => setSheet('exmore')}><span className="more-dots" aria-hidden="true">⋯</span> {t('workout.moreShort')}</button>
              </div>
            </div>
          </div>
        );
      })}
      {finishing || barMode === 'finish' ? null : (
        <button type="button" className="btn outline" style={{ marginTop: 16 }} onClick={() => setFinishing(true)}>
          <Icon name="check" /> {t('workout.finishWorkout')}
        </button>
      )}
      {barMode === 'finish' ? (
        <div className="log-bar">
          <button type="button" className="btn" onClick={() => setFinishing(true)}><Icon name="check" /> {t('workout.finishWorkout')}</button>
        </div>
      ) : null}
      {barMode === 'log' ? (
        <div className="log-bar">
          {noWeight(weight) ? (
            <button type="button" className="btn secondary" onClick={openPick}>{t('workout.needWeightBar')}</button>
          ) : (
            <button type="button" className="btn" onClick={() => logSet()}><Icon name="check" /> {timed ? t('workout.logBarSecs', { n: curWork + 1, secs: reps }) : t('workout.logBar', { n: curWork + 1, kg: weight, reps })}</button>
          )}
        </div>
      ) : null}
      {typingSet ? (
        <Sheet title={t('setEdit.title', { n: typingSet.set_number })} onClose={() => setTyping(null)}>
          {setFields(typingSet).track === 'time' ? null : (
            <div className="set-edit">
              <label className="field">
                <span>{t('workout.colReps')}</span>
                <NumBox value={typingSet.reps} whole max={100} label={t('workout.editReps', { n: typingSet.set_number })} onChange={(n) => update((d) => D.replaceSet(d, active.id, { ...typingSet, reps: n }))} />
              </label>
              <label className="field">
                <span>{t('workout.colKg')}</span>
                <NumBox value={typingSet.weight_kg} max={500} label={t('workout.editKg', { n: typingSet.set_number })} onChange={(n) => update((d) => D.replaceSet(d, active.id, { ...typingSet, weight_kg: n }))} />
              </label>
            </div>
          )}
          <div className="section-label">{t('setEdit.kind')}</div>
          <div className="list">
            {typeChoices({ gentle: gateOn(data, 'beginner_only', today) || gateOn(data, 'needs_clearance', today) }).map((k) => {
              const on = setFields(typingSet).set_type === k;
              return (
                <button key={k} type="button" className="list-row" aria-pressed={on} onClick={() => { update((d) => D.replaceSet(d, active.id, withType(typingSet, k))); setTyping(null); }}>
                  <div className="grow"><div>{t(`setType.${k}`)}</div><div className="meta">{t(`setType.${k}Note`)}</div></div>
                  <span className={`check${on ? ' on' : ''}`}>{on ? <Icon name="check" /> : null}</span>
                </button>
              );
            })}
          </div>
          {setFields(typingSet).track === 'time' ? null : (
            <>
              {/* How hard it felt (optional): "All out" holds the weight next time. It
                  only reports what happened, so it stays for the gentle setting too. */}
              <div className="section-label" id="rpe-label">{t('rpe.title')}</div>
              <div className="seg" role="group" aria-labelledby="rpe-label">
                {RPE_CHOICES.map((c) => {
                  const on = rpeKey(typingSet) === c.key;
                  // Tapping the exact choice again clears it; an imported 8.5 is only replaced.
                  const clear = Number(typingSet.rpe) === c.rpe;
                  return <button key={c.key} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => update((d) => D.updateSet(d, active.id, typingSet.id, { rpe: clear ? null : c.rpe }))}>{t(`rpe.${c.key}`)}</button>;
                })}
              </div>
              <div className="muted small" style={{ marginTop: 6 }}>{t('rpe.note')}</div>
            </>
          )}
          <button type="button" className="btn danger" style={{ marginTop: 16 }} onClick={() => { removeSet(typingSet); setTyping(null); }}><Icon name="trash" /> {t('setEdit.delete')}</button>
        </Sheet>
      ) : null}
      {sheet === 'pick' && ex && exRow ? (
        <SetPicker
          setNo={curWork + 1} weight={weight} reps={reps} onWeight={setWeight} onReps={setReps}
          kgStep={curStep} stack={stack} timed={timed} canLog={!noWeight(weight)}
          onLog={() => logSet()} onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === 'exmore' && ex ? (
        <Sheet title={tc(ex.name)} onClose={() => setSheet(null)}>
          <div className="list">
            <button type="button" className="list-row" onClick={openSwap}><Icon name="undo" /><div className="grow"><div>{t('workout.swap')}</div>{ex.alternative ? <div className="meta">{t('plan.taken', { alt: ex.alternative })}</div> : null}</div><Icon name="chev" className="icon chev" /></button>
            {!barbell && (stack || isMachine(ex.name, entry)) ? <button type="button" className="list-row" onClick={() => setSheet('stack')}><Icon name="dumbbell" /><div className="grow"><div>{t('stack.menu')}</div><div className="meta">{stack ? t('gym.stackLine', stackSummary(stack)) : t('stack.menuNote')}</div></div><Icon name="chev" className="icon chev" /></button> : null}
            {barbell ? <button type="button" className="list-row" onClick={() => setSheet('warmups')}><Icon name="barbell" /><div className="grow">{t('workout.warmups')}</div><Icon name="chev" className="icon chev" /></button> : null}
            <button type="button" className="list-row" onClick={() => { setNoteText(exerciseNote(data, ex.name)); setSheet('note'); }}><Icon name="book" /><div className="grow">{t('workout.note')}</div><Icon name="chev" className="icon chev" /></button>
            <button type="button" className="list-row" disabled={current === day.exercises.length - 1} onClick={() => { tweak((tw, n) => skipToEnd(tw, n, current)); setSheet(null); }}><Icon name="skip" /><div className="grow">{t('workout.skip')}</div></button>
            <button type="button" className="list-row" disabled={current === 0} onClick={() => { tweak((tw, n) => moveBy(tw, n, current, -1)); setCurrent(current - 1); setSheet(null); }}><span className="rot-up"><Icon name="chev" /></span><div className="grow">{t('workout.moveUp')}</div></button>
            <button type="button" className="list-row" disabled={current === day.exercises.length - 1} onClick={() => { tweak((tw, n) => moveBy(tw, n, current, 1)); setCurrent(current + 1); setSheet(null); }}><span className="rot-down"><Icon name="chev" /></span><div className="grow">{t('workout.moveDown')}</div></button>
            {current < day.exercises.length - 1 && !pairedWithNext(day.exercises, current) ? (
              <button type="button" className="list-row" onClick={() => { tweak((tw, n) => pairsFrom(tw, n, pairWithNext(day.exercises, current))); setSheet(null); }}><Icon name="link" /><div className="grow"><div>{t('superset.withNext')}</div><div className="meta">{t('superset.todayNote')}</div></div></button>
            ) : null}
            {ex.pair ? (
              <button type="button" className="list-row" onClick={() => { tweak((tw, n) => pairsFrom(tw, n, unpair(day.exercises, current))); setSheet(null); }}><Icon name="link" /><div className="grow"><div>{t('superset.undo')}</div><div className="meta">{t('superset.todayNote')}</div></div></button>
            ) : null}
            {safeVideo(ex.video) ? <a className="list-row" href={safeVideo(ex.video)} target="_blank" rel="noreferrer"><Icon name="video" /><div className="grow">{t('workout.video')}</div><Icon name="chev" className="icon chev" /></a> : null}
          </div>
          {isPyramid(ex) ? <p className="muted small" style={{ margin: '12px 4px 0' }}>{t('pyramid.restNote')}</p> : <label className="field" style={{ marginTop: 12 }}>
            <span>{t('workout.restAfter')}</span>
            <select value={restPicked(ex.name) ?? ''} onChange={(e) => { const v = e.target.value === '' ? undefined : Number(e.target.value); update((d) => rememberRest(d, ex.name, v)); }}>
              <option value="">{ex.rest_sec ? t('workout.restPlan', { rest: clock(ex.rest_sec) }) : t('workout.restDefault')}</option>
              {REST_STEPS.map((sec) => <option key={sec} value={sec}>{clock(sec)}</option>)}
              <option value="0">{t('workout.noTimer')}</option>
            </select>
          </label>}
        </Sheet>
      ) : null}
      {sheet === 'stack' && ex ? (
        <StackSheet name={ex.name} stack={stack} onClose={() => setSheet(null)}
          onSave={(st) => { update((d) => setTraining(d, { stacks: setStack(trainingSettings(d), ex.name, st) })); if (st) setWeight(snapToStack(weight, st)); }} />
      ) : null}
      {sheet === 'discard' ? (
        <ConfirmSheet title={t('workout.discard')} body={t('workout.discardConfirm', { label: day.label, sets: setsText(active.sets.length) })} action={t('workout.discard')} onConfirm={discard} onClose={() => setSheet(null)} />
      ) : null}
      {sheet === 'warmups' && ex ? (
        <Sheet title={t('workout.warmupsForKg', { weight })} onClose={() => setSheet(null)}>
          {warmupSets(weight, barKg, settings.plates).length ? (
            <div className="list">
              {warmupSets(weight, barKg, settings.plates).map((w) => (
                <div key={w.kg} className="list-row">
                  <div className="grow"><div>{t('workout.kg2', { kg: w.kg, reps: w.reps })}</div><div className="meta">{w.pct}% · {w.kg === barKg ? t('workout.emptyBar') : t('workout.kgPerSide', { plateText: plateText(platesPerSide(w.kg, barKg, settings.plates).plates) })}</div></div>
                </div>
              ))}
            </div>
          ) : <div className="card empty">{t('workout.setAWorkingWeightAbove')}</div>}
          <p className="muted small">{t('warm.setsNote')}</p>
        </Sheet>
      ) : null}
      {sheet === 'swap' && ex ? (
        <Sheet title={t('workout.swapWhat', { name: ex.swapped_from || ex.name })} onClose={() => setSheet(null)}>
          <p className="muted small" style={{ marginTop: 0 }}>{t('workout.forTodayOnlyYourPlan')}</p>
          <div className="chip-row scroll" role="group" aria-label={t('swap.byMuscle')}>
            <button type="button" className={`chip-btn${!swapGroup ? ' on' : ''}`} aria-pressed={!swapGroup} onClick={() => setSwapGroup(null)}>{t('swap.similar')}</button>
            {swapGroups.map((k) => (
              <button key={k} type="button" className={`chip-btn${swapGroup === k ? ' on' : ''}`} aria-pressed={swapGroup === k} onClick={() => setSwapGroup(k)}>{tc(GROUP16[k].label)}</button>
            ))}
          </div>
          <div className="list">
            {ex.swapped_from ? <button type="button" className="list-row" onClick={() => swapTo(null)}><div className="grow">{t('workout.backTo', { swapped_from: ex.swapped_from })}</div></button> : null}
            {[['easier', 'ladder.swapEasier', 'ladder.down'], ['harder', 'ladder.swapHarder', 'ladder.up']].map(([side, label, dir]) => {
              const step = ladderSteps?.[side];
              // The plan's own move already has its "Back to" row.
              return step && step.name !== ex.swapped_from ? (
                <button key={side} type="button" className="list-row" onClick={() => swapToName(step.name)}>
                  <div className="grow"><div>{t(label, { name: step.name })}</div><div className="meta">{t('ladder.swapMeta', { dir: t(dir) })}</div></div>
                  <Icon name="chev" className="icon chev" />
                </button>
              ) : null;
            })}
            {ex.alternative && !unsafe(ex.alternative) ? (
              <button type="button" className="list-row" onClick={() => swapToName(ex.alternative)}>
                <div className="grow"><div>{t('workout.planBackup')}</div><div className="meta">{tc(ex.alternative)}</div></div>
                <Icon name="chev" className="icon chev" />
              </button>
            ) : null}
            {swapOptions.map((o) => (
              <button key={o.id} type="button" className="list-row" onClick={() => swapTo(o)}>
                <div className="grow"><div><MoveName name={o.name} /></div><div className="meta">{swapGroup ? `${targetText(o)} · ${tc(o.equipment) || t('plan.bodyOnly')}` : tc(o.equipment) || t('plan.bodyOnly')}</div></div>
                <Icon name="chev" className="icon chev" />
              </button>
            ))}
            {!swapOptions.length ? <div className="list-row muted">{swapAllBlocked() ? t('swap.noneSafe', { name: ex.name }) : t('swap.none')}</div> : null}
          </div>
        </Sheet>
      ) : null}
      {sheet === 'note' && ex ? (
        <Sheet title={t('workout.noteFor', { name: tc(ex.name) })} onClose={() => { update((d) => setExerciseNote(d, ex.name, noteText)); setSheet(null); }}>
          <label className="field"><span>{t('workout.seatHeightGripPinShown')}</span>
            <input type="text" value={noteText} maxLength={200} onChange={(e) => setNoteText(e.target.value)} placeholder={t('workout.egSeat4Pin7')} />
          </label>
        </Sheet>
      ) : null}
    </div>
  );
}

/** How a logged set compares with the same set last time ("+1 rep",
 * "same"), or null when there was no last time. In words, so it never
 * rests on colour alone. */
function changeText(prev, cur) {
  if (!prev) return null;
  const c = setChange(prev, cur);
  if (!c) return null;
  if (c.kind === 'same') return t('chg.same');
  const sign = c.diff > 0 ? '+' : '−';
  const n = Math.abs(c.diff);
  return c.kind === 'kg' ? t('chg.kg', { sign, n }) : c.kind === 'secs' ? t('chg.secs', { sign, n }) : t('chg.reps', { sign, n, s: n === 1 ? '' : 's' });
}

/** − value + for the next set. The value opens the ruler sheet; the
 * buttons step by the exercise's weight step, one rep or five seconds. */
function Stepper({ value, unit, label, pick, onPick, onStep }) {
  return (
    <div className="set-step">
      <button type="button" className="step-btn" aria-label={t('aria.less', { label })} onClick={() => onStep(-1)}><Icon name="minus" /></button>
      <button type="button" className="step-val" aria-haspopup="dialog" aria-label={pick} onClick={onPick}><b>{value}</b>{' '}<span>{tc(unit)}</span></button>
      <button type="button" className="step-btn" aria-label={t('aria.more', { label })} onClick={() => onStep(1)}><Icon name="plus" /></button>
    </div>
  );
}
