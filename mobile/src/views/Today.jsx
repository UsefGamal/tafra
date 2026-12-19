import { Link, useNavigate, useSearchParams } from 'react-router';
import { cloneElement, Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import ConfirmSheet from '../components/ConfirmSheet.jsx';
import DayPicker from '../components/DayPicker.jsx';
import Icon from '../components/Icon.jsx';
import SessionDeck from '../components/SessionDeck.jsx';
import { offerUndo } from '../store/undo.js';
import StatTile from '../components/StatTile.jsx';
import TypedLine from '../components/TypedLine.jsx';
import WeighInSheet from '../components/WeighInSheet.jsx';
import WhatsNewSheet from '../components/WhatsNewSheet.jsx';
import WeightCard from '../components/WeightCard.jsx';
import WorkoutCard from '../components/WorkoutCard.jsx';
import { addDays, formatDate, longWeekday } from '../lib/dates.js';
import { welcomeDue, welcomeLine, welcomeSeen } from '../lib/typedLine.js';
import * as D from '../lib/data.js';
import { pauseHolds, weekPaused } from '../lib/streakPause.js';
import { weekStreaks } from '../lib/insights.js';
import { afterRamadan, effectiveTimes, ramadanActive } from '../lib/ramadan.js';
import { sessionAt } from '../lib/times.js';
import { hm, READINESS_TEXT, readiness } from '../lib/activity.js';
import { eveningDone, eveningOn } from '../lib/evening.js';
import { firstName, partOfDay, watchTiles } from '../lib/home.js';
import { mealDayFor, mealStart } from '../lib/meals.js';
import { doneKeys, questsOn } from '../lib/quests.js';
import { activeMoves, isChangedOn, moveSession, moveTargets, programDayFor, sessionKeyOn, weekView } from '../lib/schedule.js';
import { weekGlance } from '../lib/weekGlance.js';
import WeekStrip from '../components/WeekStrip.jsx';
import { t } from '../lib/i18n.js';
import { activePlan } from '../lib/plan.js';
import { backupDue } from '../lib/durable.js';
import { hardWeeksInARow, isRecoveryWeek, setRecoveryWeek } from '../lib/recovery.js';
import { APP } from '../lib/version.js';
import { markSeen, unseenNotes } from '../lib/whatsNew.js';
import { tourDue } from '../lib/tour.js';
import { WHATS_NEW } from '../lib/whatsNewNotes.js';
import { feedback } from '../store/feedback.js';
import { content, useData } from '../store/useData.js';
import { hasScreenLock, widgetStatus } from '../store/native.js';
import { SESSIONS, SessionSheet } from './Session.jsx';
import { useToday } from '../store/today.js';
import { confirmScreening, hideRecheck, kcalHidden, markClearanceSeen, recheckDue } from '../lib/safety.js';
import Screening from './Screening.jsx';
import { homeCard } from '../lib/homeCard.js';
import { photosLater } from '../lib/photos.js';
import { homeLine, homeOrder, whatsNewMode } from '../lib/interrupts.js';
import { homeBlocks } from '../lib/homeLayout.js';
import { awayScore } from '../lib/scoreMoments.js';
import { comeback, hideBack, missedYesterday, showBack, skipMissed, skipToday, stillTime } from '../lib/comeback.js';
import { dismissWrap, weekStats, wrapWeek } from '../lib/weekStats.js';
import { WrapCard, WrapSheet } from '../components/WrapUp.jsx';
import FirstWeekCard from '../components/FirstWeekCard.jsx';
import HabitsInviteCard from '../components/HabitsInviteCard.jsx';
import { hideHabitsInvite, openHabits, showHabitsInvite } from '../lib/habitsInvite.js';
import RamadanRing from '../components/RamadanRing.jsx';
import { HabitLine } from '../components/Habits.jsx';
import { ChallengeLine } from '../components/ChallengeBits.jsx';
import { activeChallenge, challengeState } from '../lib/challenges.js';
import { homeHabit, syncHabits } from '../lib/habits.js';
import GoalReachedCard from '../components/GoalReachedCard.jsx';
import { hideGoalReached, showGoalReached, startMaintenance } from '../lib/maintenance.js';
import { currentGoal, macroTargets, MIN_KCAL, profileOf } from '../lib/macros.js';
import TargetCheckCard from '../components/TargetCheckCard.jsx';
import { keepTarget, lowerTarget, raiseTarget, targetCheckDue } from '../lib/targetCheck.js';
import { goalProgress } from '../lib/progress.js';
import { announce } from '../lib/announce.js';
import { firstWeekSteps, hideFirstWeek, markWidgetDone, showFirstWeek } from '../lib/firstWeek.js';
import StarDust from '../components/StarDust.jsx';
import { auroraMood, nightState, sessionOn, tomorrowOf } from '../lib/night.js';
import { nextLight } from '../lib/nextLight.js';
import { lastAgain } from '../lib/doAgain.js';


const NIGHT_DEPS = { activePlan, sessionKeyOn, programDayFor, effectiveTimes };

export default function Today() {
  const data = useData((s) => s.data);
  const activeId = useData((s) => s.activeWorkoutId);
  const update = useData((s) => s.update);
  const navigate = useNavigate();
  const today = useToday();
  const T = activePlan(data, content);
  const times = effectiveTimes(data, content, today);
  const moves = activeMoves(data.session_moves || [], T);
  const next = programDayFor(today, T, moves);
  const tonight = eveningOn(data, today);
  const todays = D.workoutOn(data, today);
  const mealSlots = content.nutrition.meal_slots.length;
  const mealsDone = content.nutrition.meal_slots.filter((s) => D.mealLog(data, today, s)?.completed).length;
  const water = D.waterOn(data, today);
  const mealDay = mealDayFor(today, content.nutrition, mealStart(data, content.nutrition));
  const weeks = weekStreaks(data, today);
  const glance = weekGlance(data, today);
  const streak = weeks.current;
  const dailyQuests = content.quests.bonus_tasks.filter((q) => q.frequency === 'daily');
  const questsDone = dailyQuests.filter((q) => doneKeys(data, today, content.quests).has(q.key)).length;
  const otherToday = data.workouts.filter((w) => w.log_date === today && w.workout_type !== 'gym');
  const healthOn = data.settings?.health?.enabled;
  // The watch-numbers module hides the recovery line too (audit AND-2).
  const ready = healthOn && D.moduleOn(data, 'activity') ? readiness(data.health_daily, today) : null;
  const moved = healthOn ? data.health_daily?.[today] : null;
  // Watch numbers (optional): steps join the Today tiles, active kcal and
  // sleep stay one quiet line (Home simplify). The module hides them all.
  const tiles = D.moduleOn(data, 'activity') ? watchTiles({ steps: moved?.steps ?? null, kcal: moved?.active_kcal ?? null, sleepMin: moved?.sleep_min ?? null }) : [];
  const steps = tiles.find((x) => x.key === 'steps');
  const watchLine = tiles.filter((x) => x.key !== 'steps').map((x) => `${x.value} ${t(`home.tile.${x.key}`)}`).join(' · ');
  const readyLevel = ready && ready.level !== 'unknown' ? ready.level : null;
  const readyText = readyLevel ? [
    READINESS_TEXT[ready.level],
    ready.resting_hr != null ? `Resting heart rate ${ready.resting_hr}${ready.hr_base != null ? ` (usual ${Math.round(ready.hr_base)})` : ''}.` : null,
    ready.sleep_min != null ? `Slept ${hm(ready.sleep_min)}${ready.sleep_base != null ? ` (usual ${hm(ready.sleep_base)})` : ''}.` : null,
  ].filter(Boolean).join(' ') : null;
  // P14-09: with no screen lock Android makes no cloud copy, so the
  // reminder comes sooner and says why.
  const [screenLock, setScreenLock] = useState(null);
  useEffect(() => { hasScreenLock().then(setScreenLock); }, []);
  const backup = backupDue(data, Date.now(), { screenLock });
  const [picking, setPicking] = useState(false);
  const [weighing, setWeighing] = useState(false);
  const [logging, setLogging] = useState(null); // a session type, logged in a sheet (MOVE-2)
  const clearanceSeen = () => update(markClearanceSeen);
  // One card under the session at most: doctor note, welcome back, the
  // Sunday wrap-up, the recovery suggestion (lib/homeCard.js).
  const back = comeback(data, today);
  // The first-week card (FIRST-1): the phone says whether a widget is
  // placed; asked again when the app comes back from the home screen.
  const [widgets, setWidgets] = useState(null);
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') widgetStatus().then((w) => setWidgets(w ? w.count : null)); };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);
  const firstSteps = firstWeekSteps(data, { widgetCount: widgets });
  // Goal reached (MAINT-1): offer maintenance, in weekly steps.
  const progress = goalProgress(data.body_logs, currentGoal(data), today);
  const goalCard = showGoalReached(data, progress);
  // The weekly target check (TARGET-1): after 3 flat weeks, a confirm-only offer.
  const targets = macroTargets(data, content.nutrition, today);
  const check = targetCheckDue(data, { targets, slots: content.nutrition.meal_slots, minKcal: MIN_KCAL[profileOf(data).gender] ?? MIN_KCAL.female, today });
  // "Anything changed?" (T-21): after a long break (on the back line) or
  // when the safety answers are 6 months old (its own line).
  const recheck = recheckDue(data, today, back?.days ?? null);
  const [rechecking, setRechecking] = useState(false);
  const card = homeCard(data, content, today, { back: showBack(data, today), recheck: Boolean(recheck), goal: goalCard, target: Boolean(check), first: showFirstWeek(data, today, firstSteps) });
  // The honest comeback (Arise PR 7): how long, and where a score stands.
  // Held or eased, never "you lost".
  const isBack = card === 'back';
  // Quests off (T-45): just the days away, no score line.
  const scoresShown = questsOn(data);
  const away = useMemo(() => (isBack ? (scoresShown ? awayScore(data, today, content.training) : { days: back?.days ?? 0, key: null }) : null), [isBack, scoresShown, data, today, back?.days]);
  const awayText = !away ? null
    : !away.key ? t('back.away', { n: away.days })
      : away.now >= away.then ? t('back.held', { n: away.days, name: t(`scores.${away.key}`), score: away.now })
        : t('back.eased', { n: away.days, name: t(`scores.${away.key}`), score: away.now, then: away.then });
  const beginMaintenance = () => {
    update((d) => startMaintenance(d, today, { fromKcal: targets.kcal, tdeeKcal: targets.tdee ?? targets.kcal, weightKg: progress?.trend }));
    announce(t('maint.started'));
  };
  // "Still time today?" two hours after the session time (BACK-1 part D).
  const nowMin = (() => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); })();
  const moveTo = moveTargets(today, T, moves)[0] || null;
  // The next habit not done today (lib/habits.js), when Quests are on.
  const habit = questsOn(data) ? homeHabit(data, today) : null;
  // A running challenge takes the line while today isn't kept yet.
  const chal = questsOn(data) ? activeChallenge(data, content) : null;
  const chalState = chal && chal.start <= today ? challengeState(data, chal, today, T) : null;
  const chalOpen = chalState && !chalState.ended && chalState.statuses[chalState.dayNumber - 1] === 'open';
  // Water picked as a habit ticks itself once the goal is reached.
  useEffect(() => {
    if (questsOn(data) && syncHabits(data, today, content.quests) !== data) update((d) => syncHabits(d, today, content.quests));
  }, [data, today, update]);
  // A paused week (T-24) doesn't nag about a session still to do or missed.
  const paused = weekPaused(data, today);
  const still = !paused && stillTime({ data, today, nowMinutes: nowMin, sessionTime: sessionAt(times), scheduled: sessionKeyOn(today, T, moves), recovery: isRecoveryWeek(data, today), moveTo });
  // "Missed yesterday? Do it today" on a free day (audit DEC-5).
  // Yesterday in a paused week (last week paused on a Sunday): no nag either.
  const missed = !paused && !weekPaused(data, addDays(today, -1)) && missedYesterday({ data, today, training: T, moves, recovery: isRecoveryWeek(data, today) });
  const missedLabel = missed ? programDayFor(missed.from, T, moves)?.label : null;
  const wrapFor = card === 'wrapup' ? wrapWeek(today, data) : null;
  const [wrapOpen, setWrapOpen] = useState(false);
  // What's new (E1-S6): every version since the notes this phone last saw.
  // Only closing the sheet (or finishing setup) marks them seen, so a build
  // with no note of its own never hides the next one's.
  const news = unseenNotes(data, APP.version, WHATS_NEW);
  // One interrupt at a time (design laws plan #4): while today's session is
  // due, What's new waits as a thin line, and only one thin line shows.
  const sessionDue = Boolean(next && !next.isRestToday && !todays);
  const newsMode = whatsNewMode({ hasNews: news.length > 0, sessionDue });
  const [newsOpen, setNewsOpen] = useState(false);
  const line = homeLine({ news: newsMode === 'line', backup: Boolean(backup), firstWeekAsksBackup: card === 'first' && firstSteps.some((s) => s.key === 'backup' && !s.done) });
  const name = firstName(data.profile);
  // Night look (lib/night.js): after the evening wind-down time.
  const night = nightState(nowMin, sessionOn(data, content, tomorrowOf(today, nowMin), NIGHT_DEPS), sessionDue);
  const mood = auroraMood({ night: night.night, doneToday: Boolean(todays?.finished_at), trainingDay: Boolean(next && !next.isRestToday) });
  // One light at a time (lib/nextLight.js): the workout while due, then a late meal or water.
  const light = nextLight({
    nowMin, night: night.night, ramadan: ramadanActive(data, today), active: Boolean(activeId), sessionDue,
    meals: { on: D.moduleOn(data, 'meals'), times: content.nutrition.meal_slots.map((sl) => times.meal_times?.[sl] || content.nutrition.meal_slot_windows?.[sl]?.split('–')[0]), done: content.nutrition.meal_slots.map((sl) => Boolean(D.mealLog(data, today, sl)?.completed)) },
    water: { on: D.moduleOn(data, 'water'), ml: water, goal: D.waterGoal(data) },
  });
  const greet = t(`home.greet.${partOfDay(new Date().getHours())}`);
  // The typed welcome line (Arise PR 6): once, right after setup. Read on
  // the first render only, so clearing the flag doesn't take it away.
  const [welcome] = useState(() => (welcomeDue(data) ? welcomeLine(data, content, today) : null));
  const welcomeShown = useCallback(() => update((d) => welcomeSeen(d)), [update]);
  useEffect(() => { if (!welcome && welcomeDue(data)) update((d) => welcomeSeen(d)); }, [welcome, data, update]);
  const addWater = (ml) => { update((d) => D.addWater(d, today, ml)); feedback('water'); };
  // App icon long-press shortcuts (trendy pack): ?do=water adds 250 ml once
  // (with Undo), ?do=weigh opens the weigh-in sheet. The param is cleared at once.
  // A link from outside the app only opens things (pentest AND-02): water
  // asks first, and each one respects the modules and Hide weight.
  const [params, setParams] = useSearchParams();
  const doParam = params.get('do');
  const [askWater, setAskWater] = useState(false);
  const handled = useRef(null);
  useEffect(() => {
    if (!doParam || handled.current === doParam) return;
    handled.current = doParam;
    setParams({}, { replace: true });
    if (doParam === 'water' && D.moduleOn(data, 'water')) setAskWater(true);
    else if (doParam === 'weigh' && D.moduleOn(data, 'weight') && !data.safety?.hide_weight) setWeighing(true);
  }, [doParam]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!doParam) handled.current = null; }, [doParam]);

  // Home order (design laws plan #11, Yusuf's pick): on a training day the
  // Today ticks (water, meals) come before the weight; on a rest day the
  // weight leads. The week strip stays next to the plan it shows.
  const weightFirst = homeOrder({ trainingDay: Boolean(next && !next.isRestToday) }) === 'weight';
  const weightBlock = (
    <>
      {D.moduleOn(data, 'weight') && !data.safety?.hide_weight ? <WeightCard data={data} today={today} onLog={() => setWeighing(true)} /> : null}
    </>
  );
  // The week at a glance (DV-04): position carries the meaning; a day opens it on Plan.
  const weekBlock = (
    <section className="home-week" aria-labelledby="home-week-title">
      <div className="card-head">
        <h2 className="card-title" id="home-week-title">{t('home.weekAria')}</h2>
      </div>
      <WeekStrip week={weekView(today, T, data.session_moves || [], data)} doneDates={glance.done} onPick={(d) => navigate(`/plan?day=${d.date}`)} />
    </section>
  );
  // Today's activity (Home simplify): one grid of the same tiles. Water is
  // wide for its buttons; an odd last tile takes the whole row.
  const halves = [];
  if (D.moduleOn(data, 'meals')) halves.push(<StatTile key="meals" to="/meals" icon="meals" tone="meals" glow={light === 'meals'} value={mealsDone} of={mealSlots} label={`${t('home.meals')} · ${mealDay.label}`} />);
  if (steps) halves.push(<StatTile key="steps" to="/stats?tab=body" icon="steps" tone="steps" value={steps.value} label={t('home.tile.steps')} />);
  if (questsOn(data)) halves.push(<StatTile key="quests" to="/quests" icon="star" tone="quests" value={questsDone} of={dailyQuests.length} label={t('home.quests')} />);
  const waterOn = D.moduleOn(data, 'water');
  // Nothing to show (modules off, no watch): no empty heading.
  const todayBlock = !waterOn && !halves.length && !watchLine ? null : (
    <>
      <div className="section-head">
        <h2 className="section-title">{t('home.quickStats')}</h2>
        {streak > 0 && questsOn(data) && (!back || pauseHolds(data, today)) ? <span className="chip accent" aria-label={t('home.streakAria', { n: streak, done: weeks.week.done, need: weeks.week.need })}><Icon name="bolt" className="icon" /> {t('home.streak', { n: streak })}</span> : null}
      </div>
      <div className="tile-grid" data-tour="today">
        {waterOn ? (
          <StatTile wide icon="drop" tone="water" glow={light === 'water'} value={water} of={`${D.waterGoal(data)} ml`} label={t('home.water')}>
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="mini-btn water-add" aria-label={t('home.addWater', { ml: 250 })} onClick={() => addWater(250)}>{t('home.add250')}</button>
              <button type="button" className="mini-btn" aria-label={t('home.addWater', { ml: 500 })} onClick={() => addWater(500)}>{t('home.add500')}</button>
              {water > 0 ? <button type="button" className="mini-btn" aria-label={t('home.undoWater')} onClick={(e) => { if (water <= 250) e.currentTarget.closest('.row')?.querySelector('.water-add')?.focus(); update((d) => D.addWater(d, today, -250)); }}><Icon name="undo" className="icon" /></button> : null}
            </div>
          </StatTile>
        ) : null}
        {halves.length % 2 ? [...halves.slice(0, -1), cloneElement(halves[halves.length - 1], { wide: true })] : halves}
      </div>
      {watchLine ? <Link to="/stats?tab=body" className="watch-line"><span className="grow">{watchLine}</span><Icon name="chev" className="icon chev" /></Link> : null}
    </>
  );

  const endRecheck = () => { setRechecking(false); window.scrollTo?.(0, 0); };
  if (rechecking) return <Screening onDone={() => { endRecheck(); announce(t('recheck.saved')); }} onCancel={endRecheck} />;

  return (
    <div className="page home">
      {/* Aurora (Dec 2026): a slow, soft glow behind the top of Home whose
          mood follows the day; at night a quiet star sky instead. */}
      {mood === 'night' ? <div className="night-sky" aria-hidden="true"><StarDust count={50} /></div> : <div className="aurora" data-mood={mood} aria-hidden="true"><i /><i /><i /></div>}
      <header className="home-head">
        {/* The Tafra mark and Settings sit in the top bar (AppBar.jsx). */}
        {/* No greeting on screen (Dec 2026): Home opens on today's workout. Screen readers still get a page title. */}
        <h1 className="sr-only">{name ? `${t('home.greetName', { greet })} ${name}` : greet}</h1>
        <div className="muted small home-date">{formatDate(today)}</div>
        {welcome ? <TypedLine className="welcome-line" text={welcome} onShown={welcomeShown} /> : null}
      </header>
      {night.night ? (
        <Link to="/night" className="card row night-card">
          <Icon name="moon" className="icon" />
          <span className="grow"><strong>{t('night.card')}</strong><span className="muted small" style={{ display: 'block' }}>{night.tomorrow ? t(night.tomorrow.time ? 'night.cardLine' : 'night.cardLabel', { time: night.tomorrow.time, label: night.tomorrow.label }) : t('night.cardRest')}</span></span>
          <Icon name="chev" className="icon chev" />
        </Link>
      ) : null}

      {data.setup?.needs_body ? (
        <Link to="/profile" className="card row banner" role="note">
          <Icon name="user" />
          <div className="grow"><strong>{t('setup.finishTitle')}</strong><div className="muted small">{t('setup.finishNote')}</div></div>
          <Icon name="chev" className="icon chev" />
        </Link>
      ) : null}
      {ramadanActive(data, today) ? (
        <RamadanRing data={data} today={today} note={t('ramadan.homeNote', { time: times.session_time })} />
      ) : null}
      {afterRamadan(data, today) ? (
        <div className="card small banner" role="note"><span className="chip accent">{t('ramadan.afterChip')}</span> <span className="muted">{t('ramadan.afterEid')}</span></div>
      ) : null}

      {card === 'clearance' ? (
        <div className="backup-line" role="status">
          <Link className="grow backup-link" to="/settings/safety">
            <Icon name="heart" className="icon tone-accent" />
            <span><strong>{t('safety.clearance')}</strong> <span className="muted">{t('safety.clearanceWhy')}</span></span>
          </Link>
          <button type="button" className="mini-btn" onClick={clearanceSeen}>{t('safety.clearanceDone')}</button>
        </div>
      ) : null}
      <WorkoutCard
        next={next}
        time={sessionAt(times)}
        todays={todays}
        changed={isChangedOn(today, moves)}
        ready={readyLevel}
        readyText={readyText}
        glow={light === 'workout'}
        again={(() => { const a = activeId ? null : lastAgain(data.workouts, T, { today, exclude: next && !next.isRestToday ? next.key : null }); return a ? { label: a.label, go: () => navigate(a.path) } : null; })()}
        onChange={() => setPicking(true)}
        onStart={() => navigate('/workout', { state: { go: true } })}
        onStartShort={() => navigate('/workout', { state: { short: true, go: true } })}
      />
      {/* Other sessions (Dec 2026): a fanned deck right under today's workout. */}
      <SessionDeck sessions={SESSIONS} restDay={!next || Boolean(next.isRestToday)} logged={otherToday} onStart={setLogging} />
      {paused ? <div className="backup-line back-line" role="status" style={{ paddingInlineEnd: 12 }}><span className="grow small">{t('pause.home')}</span></div> : null}
      {still ? (
        <div className="still-row" role="group" aria-label={t('still.title')}>
          <span className="grow small"><strong>{t('still.title')}</strong></span>
          <button type="button" className="btn small" style={{ width: 'auto' }} onClick={() => navigate('/workout')}>{t('still.start')}</button>
          {still.moveTo ? <button type="button" className="btn ghost small" style={{ width: 'auto' }} onClick={() => update((d) => moveSession(d, T, today, still.moveTo))}>{still.moveTo === addDays(today, 1) ? t('still.tomorrow') : t('still.moveTo', { day: longWeekday(still.moveTo) })}</button> : null}
          <button type="button" className="btn ghost small" style={{ width: 'auto' }} onClick={() => update((d) => skipToday(d, today))}>{t('still.skip')}</button>
        </div>
      ) : null}
      {missed ? (
        <div className="still-row" role="group" aria-label={t('missed.title', { label: missedLabel })}>
          <span className="grow small"><strong>{t('missed.title', { label: missedLabel })}</strong></span>
          <button type="button" className="btn small" style={{ width: 'auto' }} onClick={() => { update((d) => moveSession(d, T, missed.from, today)); announce(t('missed.moved')); }}>{t('missed.today')}</button>
          <button type="button" className="btn ghost small" style={{ width: 'auto' }} onClick={() => update((d) => skipMissed(d, today))}>{t('missed.skip')}</button>
        </div>
      ) : null}
      {card === 'back' ? (
        // A thin line, no second Start: the workout card above has it (one screen, one main action).
        <div className="backup-line back-line" role="status">
          <span className="grow back-text"><strong>{t(awayText ? 'back.titleDot' : 'back.title')}</strong>{awayText ? <> {awayText}</> : null} <span className="muted">{t(back.level === 'short' ? 'back.short' : back.level === 'fresh' ? 'back.fresh' : 'back.easy')}</span></span>
          <button type="button" className="icon-btn" aria-label={t('back.hide')} onClick={() => update((d) => hideBack(d, today))}><Icon name="x" /></button>
        </div>
      ) : null}
      {(card === 'back' && recheck) || card === 'recheck' ? (
        <div className="still-row" role="group" aria-label={t('recheck.title')}>
          <span className="grow small"><strong>{t('recheck.title')}</strong> <span className="muted">{t(recheck === 'break' ? (data.profile?.gender === 'male' ? 'recheck.breakMale' : 'recheck.break') : 'recheck.age')}</span></span>
          <button type="button" className="btn small" style={{ width: 'auto' }} onClick={() => setRechecking(true)}>{t('recheck.check')}</button>
          <button type="button" className="btn ghost small" style={{ width: 'auto' }} onClick={() => { update((d) => confirmScreening(d, today)); announce(t('recheck.kept')); }}>{t('recheck.same')}</button>
          <button type="button" className="icon-btn" aria-label={t('recheck.later')} onClick={() => update((d) => hideRecheck(d, today))}><Icon name="x" /></button>
        </div>
      ) : null}
      {!still && !missed && chalOpen ? <ChallengeLine data={data} ch={chal} st={chalState} today={today} training={T} quests={content.quests} update={update} /> : null}
      {!still && !missed && !chalOpen && habit ? <HabitLine habit={habit} today={today} quests={content.quests} update={update} /> : null}
      {card === 'goal' ? (
        <GoalReachedCard targets={targets} showKcal={!kcalHidden(data) && targets?.source !== 'plan'} onStart={beginMaintenance} onLater={() => update(hideGoalReached)} />
      ) : null}
      {card === 'target' ? (
        <TargetCheckCard check={check} kcal={targets.kcal} onAccept={() => { const up = check.dir === 'up'; update((d) => (up ? raiseTarget : lowerTarget)(d, check.step, today)); announce(t('tcheck.done', { kcal: targets.kcal + (up ? check.step : -check.step) })); }} onKeep={() => update((d) => keepTarget(d, today))} />
      ) : null}
      {card === 'first' ? (
        <FirstWeekCard
          steps={firstSteps}
          onWeigh={() => setWeighing(true)}
          onHide={() => update(hideFirstWeek)}
          onWidgetDone={() => update(markWidgetDone)}
          onPinAsked={() => widgetStatus().then((w) => setWidgets(w ? w.count : null))}
        />
      ) : null}
      {picking ? <DayPicker date={today} dayName={longWeekday(today)} training={T} data={data} update={update} onClose={() => setPicking(false)} /> : null}

      {tonight ? (
        <section className="card row" style={{ gap: 12 }}>
          <div className="session-icon small"><Icon name="moon" /></div>
          <div className="grow">
            <div className="session-sub">{t('home.tonight', { time: times.evening_time })}</div>
            <div className="session-name">{tonight.label}</div>
          </div>
          {eveningDone(data, today, tonight) ? <span className="chip accent"><Icon name="check" className="icon" /> {t('home.done')}</span> : <button type="button" className="btn secondary small" onClick={() => navigate(tonight.route)}><Icon name="play" /> {t('home.startShort')}</button>}
        </section>
      ) : null}

      {/* The week at a glance (DV-04), Today's stats and the weight: in the
          person's own order when they set one (Settings > Look > Home layout). */}
      {homeBlocks(data, weightFirst).map((k) => <Fragment key={k}>{k === 'week' ? weekBlock : k === 'stats' ? todayBlock : weightBlock}</Fragment>)}
      {showHabitsInvite(data, today) ? <HabitsInviteCard onOpen={() => { update(openHabits); announce(t('invite.on')); navigate('/quests'); }} onHide={() => { update(hideHabitsInvite); announce(t('invite.hidden')); document.querySelector('.workout-card button, .workout-card a')?.focus({ preventScroll: true }); }} /> : null}
      {/* Not over the tour: What's new waits until it ends. */}
      {(newsMode === 'sheet' && !tourDue(data, { workoutActive: Boolean(activeId) })) || (newsOpen && news.length) ? <WhatsNewSheet notes={news} onClose={() => { setNewsOpen(false); update((d) => markSeen(d, APP.version)); }} /> : null}
      {askWater ? <ConfirmSheet title={t('home.shortcutWaterQ')} action={t('home.shortcutWaterAdd')} danger={false} onClose={() => setAskWater(false)} onConfirm={() => { update((d) => D.addWater(d, today, 250)); feedback('water'); offerUndo(t('home.shortcutWater'), (d) => D.addWater(d, today, -250)); setAskWater(false); }} /> : null}
      {weighing ? <WeighInSheet data={data} update={update} today={today} onClose={() => setWeighing(false)} /> : null}
      {/* One thin line, not a card (UX-02). */}
      {line === 'news' ? (
        <div className="backup-line" role="status">
          <button type="button" className="grow backup-link" onClick={() => setNewsOpen(true)}>
            <Icon name="star" className="icon tone-accent" />
            <span><strong>{t('whatsNew.titleV', { v: APP.version })}</strong></span>
          </button>
          <Icon name="chev" className="icon chev" />
        </div>
      ) : null}
      {line === 'backup' ? (
        <div className="backup-line" role="status">
          <Link className="grow backup-link" to="/settings/data">
            <Icon name="download" className="icon tone-accent" />
            <span><strong>{t(backup.auto ? 'home.backupAutoTitle' : 'home.backupTitle')}</strong> <span className="muted">{backup.days == null ? t('home.backupNeverShort') : t('home.backupDaysShort', { days: backup.days })}{backup.noLock ? ` ${t('home.backupNoLockShort')}` : ''}</span></span>
          </Link>
          <button type="button" className="icon-btn" aria-label={t('home.later')} onClick={() => update((d) => ({ ...d, settings: { ...d.settings, backup_snoozed_at: Date.now() } }))}><Icon name="x" /></button>
        </div>
      ) : null}

      {isRecoveryWeek(data, today) ? (
        <div className="pill-row warn">
          <Icon name="calendar" />
          <div className="grow small"><strong>{t('recovery.chip')}</strong> <span className="muted">{t('recovery.short')}</span></div>
          <button type="button" className="btn ghost small" onClick={() => update((d) => setRecoveryWeek(d, today, false))}>{t('recovery.off')}</button>
        </div>
      ) : null}
      {wrapFor ? <WrapCard stats={weekStats(data, content, wrapFor)} onOpen={() => setWrapOpen(true)} onDismiss={() => update((d) => dismissWrap(d, today))} /> : null}
      {wrapOpen && wrapFor ? <WrapSheet data={data} content={content} week={wrapFor} onClose={() => setWrapOpen(false)} /> : null}
      {card === 'recovery' ? (
        <button type="button" className="pill-row" onClick={() => update((d) => setRecoveryWeek(d, today, true))}>
          <Icon name="calendar" />
          <span className="grow">{t('recovery.due', { n: hardWeeksInARow(data, today) })}</span>
          <Icon name="chev" className="icon chev" />
        </button>
      ) : null}
      {card === 'photos' ? (
        <div className="backup-line" role="status">
          <Link className="grow backup-link" to="/photos"><Icon name="camera" className="icon tone-accent" /><span><strong>{t('photos.dueTitle')}</strong> <span className="muted">{t('photos.due')}</span></span></Link>
          <button type="button" className="icon-btn" aria-label={t('photos.later')} onClick={() => update((d) => photosLater(d, today))}><Icon name="x" /></button>
        </div>
      ) : null}


      {logging ? <SessionSheet type={logging} onClose={() => setLogging(null)} /> : null}
    </div>
  );
}
