import { useEffect, useRef, useState } from 'react';

import HoldButton from '../components/HoldButton.jsx';
import Icon from '../components/Icon.jsx';
import InstallGuide from '../components/InstallGuide.jsx';
import { MARK } from '../lib/brand.js';
import RulerPicker from '../components/RulerPicker.jsx';
import Sheet from '../components/Sheet.jsx';
import WheelPicker from '../components/WheelPicker.jsx';
import { addDays, clockTime, formatDate, formatNumber, todayISO } from '../lib/dates.js';
import { canPickLanguage, LANGUAGES, localeOf, t, tc, withLanguage } from '../lib/i18n.js';
import { APP } from '../lib/version.js';
import { markSeen } from '../lib/whatsNew.js';
import { isTime } from '../lib/times.js';
import { planSummary, restText } from '../lib/planSummary.js';
import { promiseParts } from '../lib/holdCommit.js';
import { routineById } from '../lib/routines.js';
import { DAY_CHOICES, GOALS, JOBS, LIMITS, bodyComplete, finishSetup, isMinor, pickRoutine, setupBeginnerOnly, setupGoalDate, skipSetup } from '../lib/setup.js';
import { activePlan } from '../lib/plan.js';
import { weekView } from '../lib/schedule.js';
import WeekStrip from '../components/WeekStrip.jsx';
import {
  afterSafety, ageChoices, ageFor, birthYearFor, goalChange, goalStart, nextStep, pickerStart, prevStep, progressOf,
  projectionPoints, setupSteps,
} from '../lib/setupSteps.js';
import { pushOverlay } from '../lib/overlays.js';
import { finishTour } from '../lib/tour.js';
import { answeredAll, screeningResult } from '../lib/safety.js';
import SafetyQuestions from '../components/SafetyQuestions.jsx';
import Switch from '../components/Switch.jsx';
import SetupFitnessTest from '../components/SetupFitnessTest.jsx';
import { testedRoutine } from '../lib/fitnessLevel.js';
import { content, useData } from '../store/useData.js';

const AGES = ageChoices();
const GOAL_ICON = { lose: 'flame', recomp: 'bolt', maintain: 'heart', gain: 'dumbbell' };
const JOB_ICON = { desk: 'user', feet: 'steps', manual: 'kettlebell' };
// How long a picked card stays lit before the next screen slides in.
const PICK_MS = 180;

/** First-time setup (E5-S2, ONB-2): one question per screen, like a story.
 * A segmented bar on top, Back on every screen, big cards that move on
 * when tapped, a wheel for age and rulers for height and weight, and the
 * goal drawn as a line at the end. Every screen can be skipped. Shown full
 * screen before the app on a fresh install only. Which screens come, in
 * what order, is lib/setupSteps.js. */
// Minutes since local midnight, kept with setup so Home's "Still time
// today?" knows a session time already past at setup was not missed (T-08).
const minutesNow = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };

// Picking a language starts the page again: a name already typed on the
// first screen comes back once.
const NAME = 'tafra.setup-name';
function keepName(name) {
  try { if (name) sessionStorage.setItem(NAME, name); } catch { /* typed again */ }
}
function typedName() {
  try {
    const name = sessionStorage.getItem(NAME);
    return name ? { name } : {};
  } catch { return {}; }
}
const forgetName = () => { try { sessionStorage.removeItem(NAME); } catch { /* gone with the tab */ } };

export default function Setup({ onDone }) {
  const update = useData((s) => s.update);
  const data = useData((s) => s.data);
  const today = todayISO();
  const [id, setId] = useState('welcome');
  const [dir, setDir] = useState('fwd');
  const [help, setHelp] = useState(false);
  const [a, setA] = useState(() => ({ where: 'gym', days: 3, experience: 'new', ...typedName() }));
  // The screen a tapped card moves on to, after a short light-up.
  const [pending, setPending] = useState(null);
  useEffect(() => {
    if (!pending) return undefined;
    const id2 = setTimeout(() => { setPending(null); setDir('fwd'); setId(pending); window.scrollTo?.(0, 0); }, PICK_MS);
    return () => clearTimeout(id2);
  }, [pending]);
  const steps = setupSteps(a, today);
  const start = pickerStart(a);

  const go = (to, d = 'fwd') => { setPending(null); setDir(d); setId(to); window.scrollTo?.(0, 0); };
  // Next works out the screens from the answers as they are after this one.
  const next = (patch = {}) => {
    const after = { ...a, ...patch };
    setA(after);
    go(nextStep(setupSteps(after, today), id));
  };
  const back = () => go(prevStep(steps, id), 'back');
  // Android Back goes one screen back and keeps the answers (TL-04). On the
  // first screen it leaves the app as before. Answers stay in memory only.
  useEffect(() => (id !== 'welcome' ? pushOverlay(back) : undefined), [id]);
  // A card lights up, then the next screen comes.
  const pick = (patch) => {
    const after = { ...a, ...patch };
    setA(after);
    setPending(nextStep(setupSteps(after, today), id));
  };
  const set = (k, v) => setA((x) => ({ ...x, [k]: v }));

  const minor = isMinor(a, today);
  const noCut = minor || screeningResult(a.screening || {}, a.gender ?? null).gates.no_deficit;
  // A new person has seen nothing older, so there is no "What's new" to
  // show them (the weight given here would otherwise count as history).
  // The test's answers count only while it is offered (a later "yes" on
  // the safety check takes it away, lib/fitnessLevel.js testInSetup).
  const tested = testedRoutine(a, content.training.fitness_test.items, content.training.fitness_test.norms, today);
  const setupAnswers = { ...a, ftest: steps.includes('ftest') ? { ...a.ftest, use: Boolean(tested), routine: tested } : null };
  // A hold and a tap landing together must not save setup twice.
  const finished = useRef(false);
  useEffect(forgetName, []);
  const finish = () => { if (finished.current) return; finished.current = true; update((d) => markSeen(finishSetup(d, content, setupAnswers, today, { nowMinutes: minutesNow() }), APP.version)); onDone(); };
  const skipAll = () => { update((d) => markSeen(skipSetup(d, today), APP.version)); onDone(); };
  // Restoring goes straight to the backup page, so no tour on top of it.
  const restore = () => { update((d) => finishTour(skipSetup(d, today), today, { skipped: true })); window.location.hash = '#/settings/data'; onDone(); };

  const planned = routineById(content, pickRoutine(a, { beginnerOnly: setupBeginnerOnly(a, today) }));
  const routine = (setupAnswers.ftest?.use && routineById(content, setupAnswers.ftest.routine)) || planned;
  const goalDate = (a.goal === 'lose' || a.goal === 'recomp') && !noCut ? setupGoalDate(a.weight_kg, a.goal_kg, today) : null;
  // "Your plan is ready" (BeFit item 12, Arise Dec 2026): the coming week
  // and what the answers made, all from one finishSetup run.
  const done = id === 'done' ? (() => {
    try {
      const after = finishSetup(data, content, setupAnswers, today);
      const T = activePlan(after, content);
      // The next seven days, from today.
      const thisWeek = weekView(today, T, [], after);
      const week = [...thisWeek, ...weekView(addDays(today, 7), T, [], after)].filter((d) => d.date >= today).slice(0, 7);
      // The promise line names the training days in week order (Hold to commit).
      return { week, thisWeek, sum: planSummary(after, content, setupAnswers, today) };
    } catch { return null; }
  })() : null;
  const doneWeek = done?.week || null;
  const promise = done ? promiseParts(done.thisWeek, a.session_time ?? content.training.session_time, Boolean(a.session_varies), (hm) => clockTime(hm, { am: t('time.am'), pm: t('time.pm') })) : null;
  const { at, of } = progressOf(steps, id);
  const safetyKey = id === 'safety';

  // Skip on a screen: forget that answer and go on.
  const SKIP = {
    about: () => next({ gender: null, birth_year: null }),
    body: () => next({ height_cm: null, weight_kg: null, goal_kg: null }),
    goal: () => next({ goal: null, goal_kg: null }),
    goal_weight: () => next({ goal_kg: null }),
    job: () => next({ job: null }),
    ftest: () => next({ ftest: null }),
    ftest_result: () => next({ ftest: { ...a.ftest, use: false, routine: null } }),
  };
  // Skip on a move's screen leaves that move out.
  if (id.startsWith('ftest_') && id !== 'ftest_result') {
    SKIP[id] = () => { const results = { ...(a.ftest?.results || {}) }; delete results[id.slice(6)]; next({ ftest: { ...a.ftest, results } }); };
  }
  const skipSafety = () => { const after = { ...a, screening: null }; setA(after); go(afterSafety(steps)); };
  const onSkip = safetyKey ? skipSafety : SKIP[id];

  const cards = (options, value, onPick) => (
    <div className="story-cards">
      {options.map((o) => (
        <button key={String(o.v)} type="button" className={`story-card${value === o.v ? ' on' : ''}`} aria-pressed={value === o.v} onClick={() => onPick(o.v)}>
          <span className="story-card-icon" aria-hidden="true">{o.glyph ? <span className="story-glyph">{o.glyph}</span> : <Icon name={o.icon} />}</span>
          <span className="grow"><span className="story-card-title">{tc(o.label)}</span>{o.note ? <span className="story-card-note">{tc(o.note)}</span> : null}</span>
          <Icon name={value === o.v ? 'check' : 'chev'} className={value === o.v ? 'icon' : 'icon chev'} />
        </button>
      ))}
    </div>
  );
  const title = (text, sub) => (
    <>
      <h1 className="story-title">{tc(text)}</h1>
      {sub ? <p className="story-sub">{tc(sub)}</p> : null}
    </>
  );
  const nextBtn = (onClick, disabled = false, label = t('setup.next')) => (
    <div className="story-foot"><button type="button" className="btn story-next" disabled={disabled} onClick={onClick}>{tc(label)}</button></div>
  );

  let body = null;
  if (id === 'welcome') {
    body = (
      <div className="story-welcome">
        <svg className="story-mark" viewBox="0 0 24 24" aria-hidden="true"><path d={MARK} fillRule="evenodd" /></svg>
        {title(t('setup.welcome'), t('setup.welcomeSub'))}
        <div className="stack" style={{ marginTop: 'auto' }}>
          {canPickLanguage() ? (
            <div className="seg" role="group" aria-label={t('settings.language')}>
              {LANGUAGES.map(([k, word]) => <button key={k} type="button" lang={k} className={localeOf(data) === k ? 'on' : ''} aria-pressed={localeOf(data) === k} onClick={() => { keepName(a.name); update((d) => withLanguage(d, k)); }}>{word}</button>)}
            </div>
          ) : null}
          <input className="story-input" type="text" autoComplete="given-name" maxLength={30} aria-label={t('setup.name')} placeholder={t('setup.name')} value={a.name ?? ''} onChange={(e) => set('name', e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') next(); }} />
          <button type="button" className="btn story-next" onClick={() => next()}>{t('setup.start')}</button>
          <button type="button" className="btn secondary" onClick={restore}><Icon name="download" /> {t('setup.restore')}</button>
          <button type="button" className="btn ghost" onClick={skipAll}>{t('setup.skipAll')}</button>
          <p className="muted small" style={{ margin: '6px 4px 0' }}>{t('setup.private')}</p>
          <button type="button" className="btn ghost small" onClick={() => setHelp(true)}>{t('setup.installHelp')}</button>
        </div>
        {help ? <Sheet title={t('settings.install')} onClose={() => setHelp(false)}><InstallGuide /></Sheet> : null}
      </div>
    );
  } else if (id === 'about') {
    const age = ageFor(a.birth_year, today) ?? start.age;
    body = (
      <>
        {title(t('story.sexTitle'), t('story.sexSub'))}
        <div className="story-cards story-cards-row">
          {[{ v: 'male', label: t('setup.male'), glyph: '♂' }, { v: 'female', label: t('setup.female'), glyph: '♀' }].map((o) => (
            <button key={o.v} type="button" className={`story-card${a.gender === o.v ? ' on' : ''}`} aria-pressed={a.gender === o.v} onClick={() => set('gender', o.v)}>
              <span className="story-card-icon" aria-hidden="true"><span className="story-glyph">{o.glyph}</span></span>
              <span className="story-card-title grow">{tc(o.label)}</span>
            </button>
          ))}
        </div>
        <h2 className="story-title story-title-2">{t('story.ageTitle')}</h2>
        <WheelPicker value={age} options={AGES} unit={t('story.years')} label={t('story.ageTitle')} onChange={(v) => set('birth_year', birthYearFor(v, today))} />
        {age < 18 ? <p className="story-note">{t('setup.minorNote')}</p> : null}
        {/* Next waits for a sex (the calorie formula and the safety questions use it); Skip is there for no answer. */}
        {nextBtn(() => next({ birth_year: birthYearFor(age, today) }), a.gender !== 'male' && a.gender !== 'female')}
      </>
    );
  } else if (id === 'body') {
    const h = a.height_cm ?? start.height_cm;
    const w = a.weight_kg ?? start.weight_kg;
    body = (
      <>
        {title(t('story.bodyTitle'), t('story.weightSub'))}
        <div className="story-label">{t('setup.height')}</div>
        <RulerPicker compact value={h} min={LIMITS.height_cm[0]} max={LIMITS.height_cm[1]} step={1} major={10} unit={t('story.cm')} label={t('setup.height')} onChange={(v) => set('height_cm', v)} />
        <div className="story-label">{t('setup.weight')}</div>
        <RulerPicker compact value={w} min={LIMITS.weight_kg[0]} max={LIMITS.weight_kg[1]} step={0.1} major={1} nudge={0.5} decimals={1} unit={t('story.kg')} label={t('setup.weight')} onChange={(v) => set('weight_kg', v)} />
        {nextBtn(() => next({ height_cm: h, weight_kg: w, goal_kg: a.goal_kg != null && a.goal_kg >= w ? null : a.goal_kg }))}
      </>
    );
  } else if (safetyKey) {
    // Every question on one screen, each with its own Yes and No and none
    // picked for you (design laws #15). Next waits for an answer to each;
    // "Skip the check" keeps every limit on (lib/safety.js).
    const answers = a.screening || {};
    body = (
      <>
        <div className="story-eyebrow">{t('story.safetyEyebrow')}</div>
        {title(t('safety.title'), t('story.safetySub'))}
        <SafetyQuestions answers={answers} onChange={(v) => set('screening', v)} gender={a.gender ?? null} />
        {nextBtn(() => next(), !answeredAll(answers, a.gender ?? null))}
      </>
    );
  } else if (id === 'goal') {
    const noKcal = a.screening === null || screeningResult(a.screening || {}, a.gender ?? null).hides.includes('hide_kcal');
    const goalNote = minor ? 'setup.minorGoal' : noCut ? (noKcal ? 'safety.noCutGoalNoKcal' : 'safety.noCutGoal') : null;
    const goals = GOALS.filter((g) => !minor || (g !== 'lose' && g !== 'recomp'));
    body = (
      <>
        {title(t('story.goalTitle'))}
        {cards(goals.map((g) => ({ v: g, label: t(`setup.goal.${g}`), note: t(`setup.goalNote.${g}`), icon: GOAL_ICON[g] })), a.goal, (v) => pick({ goal: v, goal_kg: v === 'lose' || v === 'recomp' ? a.goal_kg : null }))}
        {goalNote ? <p className="story-note">{t(goalNote)}</p> : null}
      </>
    );
  } else if (id === 'goal_weight') {
    const top = Math.round((a.weight_kg - 0.5) * 10) / 10;
    const g = Math.min(a.goal_kg ?? goalStart(a.weight_kg), top);
    const change = goalChange(a.weight_kg, g);
    body = (
      <>
        {title(t('story.goalWeightTitle'), t('story.goalWeightSub'))}
        <RulerPicker value={g} min={LIMITS.weight_kg[0]} max={top} step={0.5} major={5} nudge={0.5} decimals={1} unit={t('story.kg')} label={t('setup.goalWeight')} onChange={(v) => set('goal_kg', v)} />
        {change ? (
          <div className="story-info"><Icon name="trend" /><div>{t('story.goalChange', change)}{change.pct > 20 ? ` ${t('story.goalBig')}` : ''}</div></div>
        ) : null}
        {nextBtn(() => next({ goal_kg: g }))}
      </>
    );
  } else if (id === 'projection') {
    body = (
      <>
        <h1 className="story-title center">{t('story.projTitle', { kg: a.goal_kg, date: formatDate(goalDate) })}</h1>
        <p className="story-sub center">{t('story.projSub')}</p>
        <GoalChart from={a.weight_kg} to={a.goal_kg} date={goalDate} />
        <div className="story-info"><Icon name="info" /><div>{t('story.projNote')}</div></div>
        {nextBtn(() => next())}
      </>
    );
  } else if (id === 'where') {
    body = (
      <>
        {title(t('story.whereTitle'))}
        {cards([
          { v: 'gym', label: t('setup.gym'), note: t('story.gymNote'), icon: 'barbell' },
          { v: 'home', label: t('setup.home'), note: t('story.homeNote'), icon: 'home' },
        ], a.where, (v) => pick({ where: v }))}
      </>
    );
  } else if (id === 'experience') {
    body = (
      <>
        {title(t('story.expTitle'))}
        {cards([
          { v: 'new', label: t('setup.expNew'), note: t('setup.expNewNote'), icon: 'sunrise' },
          { v: 'some', label: t('setup.expSome'), note: t('setup.expSomeNote'), icon: 'medal' },
        ], a.experience, (v) => pick({ experience: v }))}
      </>
    );
  } else if (id === 'days') {
    const i = DAY_CHOICES.indexOf(a.days);
    const step = (d) => () => set('days', DAY_CHOICES[Math.min(DAY_CHOICES.length - 1, Math.max(0, i + d))]);
    body = (
      <>
        {title(t('story.daysTitle'), t('story.daysSub'))}
        <div className="story-days" role="group" aria-label={t('setup.days')}>
          <button type="button" className="story-round" aria-label={t('aria.less', { label: t('setup.days') })} disabled={i <= 0} onClick={step(-1)}><Icon name="minus" /></button>
          <div className="story-big" aria-live="polite">{a.days === 5 ? '5+' : a.days}</div>
          <button type="button" className="story-round" aria-label={t('aria.more', { label: t('setup.days') })} disabled={i >= DAY_CHOICES.length - 1} onClick={step(1)}><Icon name="plus" /></button>
        </div>
        <div className="story-days-label">{t('story.daysLabel')}</div>
        {planned ? (
          <div className="story-info"><Icon name="dumbbell" /><div><div className="muted small">{t('setup.yourPlan')}</div><strong>{tc(planned.name)}</strong><div className="small" style={{ marginTop: 2 }}>{t(`why.${planned.id}`)}</div></div></div>
        ) : null}
        {nextBtn(() => next())}
      </>
    );
  } else if (id === 'job') {
    body = (
      <>
        {title(t('setup.job'), t('setup.jobNote'))}
        {cards(JOBS.map((j) => ({ v: j, label: t(`job.${j}`), note: t(`story.jobNote.${j}`), icon: JOB_ICON[j] })), a.job, (v) => pick({ job: v }))}
      </>
    );
  } else if (id.startsWith('ftest')) {
    const beginnerOnly = minor || Boolean(a.screening && screeningResult(a.screening, a.gender ?? null).gates.beginner_only);
    body = <SetupFitnessTest id={id} a={a} today={today} beginnerOnly={beginnerOnly} onNext={next} />;
  } else if (id === 'done') {
    body = (
      <>
        {title(a.name?.trim() ? t('story.doneTitleName', { name: a.name.trim() }) : t('setup.doneTitle'), t('story.doneSub'))}
        {doneWeek ? (
          <>
            <div className="section-label">{t('story.doneWeek')}</div>
            <div className="story-week"><WeekStrip week={doneWeek} /></div>
          </>
        ) : null}
        <div className="list story-plan" style={doneWeek ? { marginTop: 12 } : undefined}>
          {planRows(done?.sum, routine, a, today).map((r) => (
            <div key={r.key} className="list-row" data-plan={r.key}>
              <Icon name={r.icon} />
              <div className="grow">
                <div>{tc(r.text)}</div>
                {r.meta ? <div className="meta small">{r.meta}</div> : null}
                {r.note ? <div className="meta small">{tc(r.note)}</div> : null}
              </div>
            </div>
          ))}
        </div>
        <div className="story-done-time">
          <label className="field">
            <span>{t('setup.time')}</span>
            {a.session_varies ? null : (
              <input type="time" step="300" value={a.session_time ?? content.training.session_time} onChange={(e) => isTime(e.target.value) && set('session_time', e.target.value)} />
            )}
          </label>
          <button type="button" className="story-check" role="switch" aria-checked={Boolean(a.session_varies)} onClick={() => set('session_varies', !a.session_varies)}>
            <Switch on={Boolean(a.session_varies)} />
            <span>{t('setup.varies')}</span>
          </button>
        </div>
        <p className="muted small" style={{ margin: '12px 4px 0' }}>{t('setup.changeLater')}</p>
        {promise ? (
          <p id="story-promise" className="story-promise">
            {promise.time ? t('story.promise', promise) : t('story.promiseNoTime', promise)}
          </p>
        ) : null}
        <HoldButton onCommit={finish} describedBy={promise ? 'story-promise' : undefined} />
      </>
    );
  }

  return (
    <div className="page setup story">
      {id !== 'welcome' ? (
        <div className="story-top">
          <div className="story-bar" role="progressbar" aria-label={t('setup.step', { n: at + 1, of })} aria-valuemin={1} aria-valuemax={of} aria-valuenow={at + 1}>
            {steps.filter((s) => s !== 'welcome').map((s, i) => <span key={s} className={i < at ? 'done' : i === at ? 'now' : ''} />)}
          </div>
          <div className="story-nav">
            <button type="button" className="story-round" aria-label={t('setup.back')} onClick={back}><Icon name="back" /></button>
            {onSkip ? <button type="button" className="btn ghost small story-skip" onClick={onSkip}>{safetyKey ? t('story.skipSafety') : t('story.skip')}</button> : null}
          </div>
        </div>
      ) : null}
      <div key={id} className={`story-step ${dir}`}>{body}</div>
    </div>
  );
}

/** The goal line: weight now on the left, goal and its date on the right. */
function GoalChart({ from, to, date }) {
  const W = 320;
  const H = 170;
  const pad = { l: 12, r: 12, t: 34, b: 26 };
  const pts = projectionPoints(from, to);
  const x = (p) => pad.l + p.x * (W - pad.l - pad.r);
  const y = (kg) => pad.t + ((from - kg) / (from - to || 1)) * (H - pad.t - pad.b);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)} ${y(p.kg).toFixed(1)}`).join(' ');
  const area = `${line} L${x(pts.at(-1)).toFixed(1)} ${H - pad.b} L${pad.l} ${H - pad.b} Z`;
  return (
    <figure className="story-chart" aria-label={t('story.projAria', { from, to, date: formatDate(date) })}>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <defs>
          <linearGradient id="story-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.35" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#story-fill)" />
        <path className="story-chart-line" d={line} pathLength="100" />
        <circle cx={x(pts[0])} cy={y(from)} r="5" className="story-dot start" />
        <circle cx={x(pts.at(-1))} cy={y(to)} r="6" className="story-dot end" />
        <text x={x(pts[0]) + 2} y={y(from) - 12} className="story-tag">{`${from} ${t('story.kg')}`}</text>
        <text x={x(pts.at(-1)) - 2} y={y(to) - 14} className="story-tag end" textAnchor="end">{`${to} ${t('story.kg')}`}</text>
        <text x={pad.l} y={H - 6} className="story-axis">{t('story.today')}</text>
        <text x={W - pad.r} y={H - 6} className="story-axis" textAnchor="end">{formatDate(date)}</text>
      </svg>
    </figure>
  );
}

/** The plan-ready list, one row per thing the answers gave. A missing
 * number leaves its row out. */
function planRows(sum, routine, a, today) {
  const s = sum || {};
  const rows = [];
  const perWeek = s.perWeek ?? routine?.days ?? null;
  if (perWeek) {
    const differ = s.chosenDays && s.chosenDays !== perWeek ? t('story.plan.daysDiffer', { chosen: s.chosenDays, n: perWeek }) : null;
    rows.push({ key: 'week', icon: 'dumbbell', text: t(perWeek === 1 ? 'story.plan.perWeekOne' : 'story.plan.perWeek', { n: perWeek }), meta: routine?.name || null, note: differ });
  }
  if (s.sessionMin) {
    const [lo, hi] = s.sessionMin;
    rows.push({ key: 'session', icon: 'timer', text: lo === hi ? t('story.plan.sessionOne', { min: lo }) : t('story.plan.session', { lo, hi }) });
  }
  const main = restText(s.restMain, t);
  const other = restText(s.restOther, t);
  if (main) rows.push({ key: 'rest', icon: 'pause', text: other && other !== main ? t('story.plan.rest', { main, other }) : t('story.plan.restSame', { rest: main }) });
  if (s.kcal) {
    rows.push({ key: 'food', icon: 'meals', text: t('story.plan.macros', { kcal: formatNumber(s.kcal), protein: s.protein }), meta: t('story.plan.macrosMeta', { carbs: s.carbs, fat: s.fat }) });
  } else if (!bodyComplete(a, today)) {
    rows.push({ key: 'food', icon: 'user', text: t('setup.noBody'), meta: t('setup.noBodyNote') });
  }
  if (s.waterMl) rows.push({ key: 'water', icon: 'drop', text: t('story.plan.water', { l: formatNumber(s.waterMl / 1000) }), meta: t('story.plan.waterNote') });
  if (s.goal) rows.push({ key: 'goal', icon: 'trend', text: t('story.doneGoal', { kg: s.goal.kg }), meta: t('story.doneGoalDate', { date: formatDate(s.goal.date) }) });
  if (a.screening === null) rows.push({ key: 'safety', icon: 'lock', text: t('story.doneSafetySkipped'), meta: t('safety.skipNote') });
  return rows;
}
