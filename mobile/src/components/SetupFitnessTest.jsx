import { useState } from 'react';

import Icon from './Icon.jsx';
import Stepper from './Stepper.jsx';
import TestTimer from './TestTimer.jsx';
import { clock } from '../lib/fitnessTest.js';
import { fitnessLevel, LEVELS, routineForLevel, TEST_KEYS } from '../lib/fitnessLevel.js';
import { t, tc } from '../lib/i18n.js';
import { routineById } from '../lib/routines.js';
import { pickRoutine, setupBeginnerOnly } from '../lib/setup.js';
import { content } from '../store/useData.js';

const FT = content.training.fitness_test;
const itemOf = (key) => FT.items.find((i) => i.key === key);
const title2 = (text, sub) => (<><h1 className="story-title">{tc(text)}</h1>{sub ? <p className="story-sub">{tc(sub)}</p> : null}</>);

/** The level as three bars, Starting to Strong. */
export function LevelBars({ level }) {
  const n = LEVELS.indexOf(level) + 1;
  return (
    <div className="ftest-level" role="img" aria-label={t('ftest.levelAria', { level: t(`ftest.level.${level}`), n })}>
      <div className="ftest-bars">{LEVELS.map((l, i) => <span key={l} className={i < n ? 'on' : ''} />)}</div>
      <div className="ftest-bar-labels" aria-hidden="true">{LEVELS.map((l) => <span key={l}>{t(`ftest.level.${l}`)}</span>)}</div>
    </div>
  );
}

/** One result row: the move's label, the number and its band. */
export function ResultRows({ results, bands }) {
  return (
    <div className="list">
      {FT.items.filter((i) => results[i.key]).map((i) => (
        <div key={i.key} className="list-row">
          <div className="grow"><div>{tc(i.label)}</div><div className="meta small">{results[i.key].move}</div></div>
          <strong>{i.unit === 'seconds' ? clock(results[i.key].value) : results[i.key].value}{bands[i.key] != null ? ` · ${t(`ftest.level.${LEVELS[bands[i.key]]}`)}` : ''}</strong>
        </div>
      ))}
    </div>
  );
}

/** The fitness test's screens inside setup (lib/fitnessLevel.js testSteps):
 * the offer, one screen per move, and the level with the plan that fits.
 * `onNext(patch)` saves the answers and moves on, like every setup screen. */
export default function SetupFitnessTest({ id, a, today, beginnerOnly, onNext }) {
  const ftest = a.ftest || {};
  const results = ftest.results || {};

  if (id === 'ftest') {
    return (
      <>
        {title2(t('ftest.offerTitle'), t('ftest.offerSub'))}
        <div className="list">
          {FT.items.map((i) => (
            <div key={i.key} className="list-row"><Icon name={i.timer ? 'timer' : 'dumbbell'} /><div className="grow"><div>{tc(i.label)}</div><div className="meta small">{tc(i.how)}</div></div></div>
          ))}
        </div>
        {beginnerOnly ? <div className="story-info"><Icon name="info" /><div>{t('ftest.easy')}</div></div> : null}
        <p className="muted small" style={{ margin: '12px 4px 0' }}>{t('ftest.offerNote')}</p>
        <div className="story-foot stack">
          <button type="button" className="btn story-next" onClick={() => onNext({ ftest: { ...ftest, taking: true, results } })}>{t('ftest.offerStart')}</button>
          <button type="button" className="btn ghost" onClick={() => onNext({ ftest: null })}>{t('ftest.offerLater')}</button>
        </div>
      </>
    );
  }

  if (id === 'ftest_result') return <Result a={a} today={today} beginnerOnly={beginnerOnly} onNext={onNext} />;

  const key = id.slice('ftest_'.length);
  const item = itemOf(key);
  if (!item) return null;
  return <Move key={key} item={item} at={TEST_KEYS.indexOf(key)} saved={results[key]} onNext={(r) => { const next = { ...results }; if (r) next[key] = r; else delete next[key]; onNext({ ftest: { ...ftest, results: next } }); }} />;
}

function Move({ item, at, saved, onNext }) {
  const [move, setMove] = useState(saved?.move ?? item.moves[0]);
  const [value, setValue] = useState(saved?.value ?? 0);
  const secs = item.unit === 'seconds';
  const step = secs ? 5 : 1;
  const last = at === TEST_KEYS.length - 1;
  return (
    <>
      <div className="muted small">{t('ftest.stepOf', { n: at + 1, of: TEST_KEYS.length })}</div>
      {title2(item.label, item.how)}
      {item.moves.length > 1 ? (
        <div className="ftest-moves" role="group" aria-label={t('ftest.moveGroup')}>
          {item.moves.map((m) => <button key={m} type="button" className={`chip-btn${move === m ? ' on' : ''}`} aria-pressed={move === m} onClick={() => setMove(m)}>{tc(m)}</button>)}
        </div>
      ) : null}
      {item.timer ? <section className="card"><TestTimer timer={item.timer} onStop={secs ? (s) => setValue(Math.min(s, item.max)) : null} /></section> : null}
      <div className="ftest-count">
        {secs ? <div className="story-big ftest-big" aria-hidden="true">{clock(value)}</div> : null}
        <Stepper value={value} min={0} max={item.max} step={step} label={`${tc(item.label)} (${t(`ftest.unit.${item.unit}`)})`} onChange={setValue} />
      </div>
      {/* Nothing counted is a skip, not a 0 in the history (a real 0 can be typed on the test page). */}
      <div className="story-foot"><button type="button" className="btn story-next" onClick={() => onNext(value > 0 ? { value, move } : null)}>{value > 0 ? (last ? t('ftest.seeLevel') : t('ftest.next')) : t('ftest.skipMove')}</button></div>
    </>
  );
}

function Result({ a, today, beginnerOnly, onNext }) {
  const ftest = a.ftest || {};
  const results = ftest.results || {};
  const age = a.birth_year ? Number(today.slice(0, 4)) - Number(a.birth_year) : null;
  const lvl = fitnessLevel(results, FT.items, FT.norms, { sex: a.gender ?? null, age });
  const done = (use, routine = null) => onNext({ ftest: { ...ftest, use, routine } });
  if (!lvl) {
    return (
      <>
        {title2(t('ftest.noLevel'), t('ftest.noLevelSub'))}
        <div className="story-foot"><button type="button" className="btn story-next" onClick={() => done(false)}>{t('ftest.next')}</button></div>
      </>
    );
  }
  const planned = routineById(content, pickRoutine(a, { beginnerOnly: setupBeginnerOnly(a, today) }));
  const fits = routineById(content, routineForLevel(a, lvl.level, { beginnerOnly }));
  const differs = fits && planned && fits.id !== planned.id;
  const up = fits?.level === 'intermediate' && planned?.level !== 'intermediate';
  return (
    <>
      {title2(t('ftest.levelTitle', { level: t(`ftest.level.${lvl.level}`) }), t('ftest.levelSub'))}
      <LevelBars level={lvl.level} />
      <ResultRows results={results} bands={lvl.bands} />
      {differs ? (
        <div className="story-info"><Icon name="dumbbell" /><div><div className="muted small">{t('ftest.planFor')}</div><strong>{t('ftest.planName', { name: fits.name, level: t(`levels.short.${fits.level}`) })}</strong><div className="small" style={{ marginTop: 2 }}>{up ? t('ftest.planWhyUp') : t('ftest.planWhyDown')}</div></div></div>
      ) : planned ? (
        <div className="story-info"><Icon name="check" /><div><div className="muted small">{t('ftest.planFits')}</div><strong>{t('ftest.planName', { name: planned.name, level: t(`levels.short.${planned.level}`) })}</strong></div></div>
      ) : null}
      <div className="story-foot stack">
        {differs ? (
          <>
            <button type="button" className="btn story-next" onClick={() => done(true, fits.id)}>{t('ftest.usePlan')}</button>
            <button type="button" className="btn ghost" onClick={() => done(false)}>{t('ftest.keepNow')}</button>
          </>
        ) : <button type="button" className="btn story-next" onClick={() => done(false)}>{t('ftest.next')}</button>}
      </div>
    </>
  );
}
