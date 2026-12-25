import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';

import ConfirmSheet from '../components/ConfirmSheet.jsx';
import Icon from '../components/Icon.jsx';
import LineChart from '../components/LineChart.jsx';
import Stepper from '../components/Stepper.jsx';
import { LevelBars } from '../components/SetupFitnessTest.jsx';
import TestTimer from '../components/TestTimer.jsx';
import Toast from '../components/Toast.jsx';
import { formatDate } from '../lib/dates.js';
import { deleteTest, nextDue, saveTest, series, summary, testItems, testList, withItems } from '../lib/fitnessTest.js';
import { suggestionAfterTest } from '../lib/fitnessLevel.js';
import { t, tc } from '../lib/i18n.js';
import { routineById, startRoutine } from '../lib/routines.js';
import { gateOn } from '../lib/safety.js';
import { useKeepAwake } from '../store/awake.js';
import { useToday } from '../store/today.js';
import { content, useData } from '../store/useData.js';

const FT = content.training.fitness_test;
const unit = (item) => t(`ftest.unit.${item.unit}`);

/** The fitness test (content/fitness_test.py): when the next one is due,
 * the latest results against the last time, and the form to log a test. */
export default function FitnessTest() {
  const navigate = useNavigate();
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const today = useToday();
  const [taking, setTaking] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [toast, setToast] = useState('');
  const [undo, setUndo] = useState(null);
  const tests = testList(data);
  const due = nextDue(data, today, FT.every_days, FT.items);
  const rows = summary(data, FT.items);
  const clearance = gateOn(data, 'needs_clearance', today);
  const easy = gateOn(data, 'beginner_only', today);
  // The latest test's level and, when another routine fits it, that plan.
  const fitness = withItems(tests, FT.items);
  const latest = fitness[fitness.length - 1];
  const sug = latest ? suggestionAfterTest(data, content, latest.results, today) : null;
  const fits = sug?.routine && data.settings?.ftest_kept !== latest.date ? routineById(content, sug.routine) : null;

  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(''), undo ? 6000 : 2500);
    return () => clearTimeout(id);
  }, [toast, undo]);

  if (taking) {
    return (
      <TestForm
        data={data}
        today={today}
        notes={{ clearance, easy }}
        onCancel={() => setTaking(false)}
        onSave={(date, inputs) => {
          update((d) => saveTest(d, date, inputs, testItems(FT)));
          setTaking(false);
          setToast(t('ftest.saved'));
        }}
      />
    );
  }

  return (
    <div className="page">
      <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> {t('nav.back')}</button>
      <h1 className="page-title" style={{ marginTop: 4 }}>{t('ftest.title')}</h1>
      <p className="page-sub">{t('ftest.sub', { n: Math.round(FT.every_days / 7) })}</p>
      <Notes clearance={clearance} easy={easy} />
      <section className="card stack">
        <div>
          <strong>{due.status === 'never' ? t('ftest.never') : due.status === 'due' ? t('ftest.due') : t('ftest.later', { n: due.days })}</strong>
          {due.last ? <div className="muted small">{t('ftest.lastOn', { date: formatDate(due.last) })}</div> : null}
        </div>
        <button type="button" className={due.status === 'later' ? 'btn secondary' : 'btn'} onClick={() => setTaking(true)}><Icon name="play" /> {t('ftest.start')}</button>
      </section>

      {sug ? (
        <section className="card stack" data-ftest="level">
          <div><div className="muted small">{t('ftest.levelNow')}</div><strong className="ftest-level-name">{t(`ftest.level.${sug.level}`)}</strong></div>
          <LevelBars level={sug.level} />
          <div className="muted small">{t('ftest.levelSub')}</div>
        </section>
      ) : null}
      {fits ? (
        <section className="card stack">
          <div><div className="muted small">{t('ftest.planFor')}</div><strong>{t('ftest.planName', { name: fits.name, level: t(`levels.short.${fits.level}`) })}</strong><div className="small" style={{ marginTop: 2 }}>{fits.level === 'intermediate' ? t('ftest.planWhyUp') : t('ftest.planWhyDown')}</div></div>
          <button type="button" className="btn" onClick={() => { setUndo(data); update((d) => startRoutine(d, content, fits.id, today)); setToast(t('ftest.switched', { name: fits.name })); }}>{t('ftest.usePlan')}</button>
          <button type="button" className="btn ghost" onClick={() => update((d) => ({ ...d, settings: { ...d.settings, ftest_kept: latest.date } }))}>{t('ftest.keepNow')}</button>
        </section>
      ) : null}

      {tests.length ? (
        <>
          <div className="section-label">{t('ftest.results')}</div>
          <div className="list">
            {rows.map(({ item, latest, change, best }) => (
              <div key={item.key} className="list-row">
                <div className="grow">
                  <div>{tc(item.label)}</div>
                  <div className="meta">{latest ? `${latest.move} · ${formatDate(latest.date)}` : t('ftest.notYet')}</div>
                </div>
                {latest ? (
                  <div style={{ textAlign: 'end' }}>
                    <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{latest.value} {unit(item)}</strong>
                    <div className="small">
                      {change != null && change !== 0 ? <span className={`chip${change > 0 ? ' accent' : ' warn'}`}>{change > 0 ? '+' : ''}{change}</span> : null}
                      {latest.value < best ? <span className="muted"> {t('ftest.best')} {best}</span> : null}
                    </div>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
          <Trends data={data} rows={rows} />
          <div className="section-label">{t('ftest.past')}</div>
          <div className="list">
            {[...tests].reverse().map((test) => (
              <div key={test.date} className="list-row">
                <div className="grow">
                  <div>{formatDate(test.date)}</div>
                  <div className="meta">{testItems(FT).filter((i) => test.results[i.key]).map((i) => `${tc(i.label)} ${i.choices ? i.choices[test.results[i.key].value] ?? '' : test.results[i.key].value}`).join(' · ')}</div>
                </div>
                <button type="button" className="btn ghost small" aria-label={t('ftest.delete')} onClick={() => setDeleting(test.date)}><Icon name="trash" /></button>
              </div>
            ))}
          </div>
        </>
      ) : null}

      {deleting ? (
        <ConfirmSheet
          title={t('ftest.deleteTitle')}
          body={t('ftest.deleteBody', { date: formatDate(deleting) })}
          action={t('ftest.delete')}
          onConfirm={() => update((d) => deleteTest(d, deleting))}
          onClose={() => setDeleting(null)}
        />
      ) : null}
      {toast ? (
        <Toast role="status" onDismiss={() => { setToast(''); setUndo(null); }}>
          {toast}
          {undo ? <button type="button" className="undo" onClick={() => { const before = undo; update(() => before); setUndo(null); setToast(''); }}><Icon name="undo" className="icon" /> {t('ftest.undo')}</button> : null}
        </Toast>
      ) : null}
    </div>
  );
}

function Notes({ clearance, easy }) {
  if (!clearance && !easy) return null;
  return (
    <section className="card small stack">
      {clearance ? <div className="row"><Icon name="alert" className="icon" /> <span>{t('ftest.clearance')}</span></div> : null}
      {easy ? <div className="row"><Icon name="info" className="icon" /> <span>{t('ftest.easy')}</span></div> : null}
    </section>
  );
}

/** One chart at a time, on the move of each item's latest result. */
function Trends({ data, rows }) {
  const tested = rows.filter((r) => r.latest);
  const [key, setKey] = useState(tested[0]?.item.key);
  const row = tested.find((r) => r.item.key === key) || tested[0];
  if (!row) return null;
  const points = series(data, row.item.key, row.latest.move);
  return (
    <>
      <div className="section-label">{t('ftest.trend')}</div>
      <div className="row" style={{ flexWrap: 'wrap', gap: 6, margin: '0 4px 10px' }}>
        {tested.map((r) => (
          <button key={r.item.key} type="button" className={`chip${r.item.key === row.item.key ? ' accent' : ''}`} onClick={() => setKey(r.item.key)}>{tc(r.item.label)}</button>
        ))}
      </div>
      <section className="card"><LineChart points={points} unit={unit(row.item)} label={`${tc(row.item.label)}, ${row.latest.move}`} /></section>
    </>
  );
}

/** Logging a test: the guide, then one card per item with its move, an
 * optional timer and the result. Items left empty are left out. */
function TestForm({ data, today, notes, onCancel, onSave }) {
  const last = useMemo(() => Object.fromEntries(summary(data, FT.items).map((r) => [r.item.key, r.latest])), [data]);
  const [date, setDate] = useState(today);
  const [inputs, setInputs] = useState(() => Object.fromEntries(testItems(FT).map((i) => [i.key, { value: null, move: last[i.key]?.move ?? i.moves[0] }])));
  const [error, setError] = useState('');
  useKeepAwake(true);
  const set = (key, patch) => { setError(''); setInputs((all) => ({ ...all, [key]: { ...all[key], ...patch } })); };
  const save = () => {
    const filled = Object.fromEntries(Object.entries(inputs).filter(([, v]) => v.value != null));
    if (!Object.keys(filled).length) { setError(t('ftest.nothing')); return; }
    onSave(date && date <= today ? date : today, filled);
  };

  return (
    <div className="page">
      <h1 className="page-title">{t('ftest.title')}</h1>
      <Notes {...notes} />
      <details className="card small" open={!Object.values(last).some(Boolean)}>
        <summary style={{ paddingBlock: 12 }}><strong>{t('ftest.how')}</strong></summary>
        <ul style={{ margin: '8px 0 0', paddingInlineStart: 20 }}>{FT.guide.map((g) => <li key={g}>{tc(g)}</li>)}</ul>
      </details>
      {FT.items.map((item) => {
        const input = inputs[item.key];
        return (
          <section key={item.key} className="card stack">
            <div>
              <strong>{tc(item.label)}</strong>
              <div className="muted small">{tc(item.how)}</div>
            </div>
            {item.moves.length > 1 ? (
              <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                {item.moves.map((m) => (
                  <button key={m} type="button" className={`chip${input.move === m ? ' accent' : ''}`} onClick={() => set(item.key, { move: m })}>{tc(m)}</button>
                ))}
              </div>
            ) : null}
            {item.timer ? <TestTimer timer={item.timer} onStop={item.unit === 'seconds' ? (s) => set(item.key, { value: Math.min(s, item.max) }) : null} /> : null}
            {input.value == null ? (
              <button type="button" className="btn secondary" onClick={() => set(item.key, { value: last[item.key]?.move === input.move ? last[item.key].value : 0 })}>{t('ftest.enter')}</button>
            ) : (
              <>
                <Stepper value={input.value} min={0} max={item.max} step={1} label={`${tc(item.label)} (${unit(item)})`} onChange={(v) => set(item.key, { value: v })} />
                <button type="button" className="btn ghost small" onClick={() => set(item.key, { value: null })}>{t('ftest.skip')}</button>
              </>
            )}
          </section>
        );
      })}
      <div className="section-label" id="mobility-check">{t('ftest.mobility')}</div>
      <p className="muted small" style={{ margin: '0 4px 12px' }}>{t('ftest.mobilityHow')}</p>
      {(FT.mobility || []).map((item) => {
        const value = inputs[item.key].value;
        return (
          <section key={item.key} className="card stack" role="group" aria-labelledby={`mob-${item.key}`}>
            <div>
              <strong id={`mob-${item.key}`}>{tc(item.label)}</strong>
              <div className="muted small">{tc(item.how)}</div>
            </div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
              {[...item.choices.keys()].reverse().map((v) => (
                <button key={v} type="button" className={`chip-btn${value === v ? ' on' : ''}`} aria-pressed={value === v} onClick={() => set(item.key, { value: value === v ? null : v })}>{item.choices[v]}</button>
              ))}
            </div>
          </section>
        );
      })}
      <div className="list">
        <label className="list-row">
          <div style={{ flex: 'none' }}>{t('ftest.date')}</div>
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      {error ? <p className="small" role="alert" style={{ color: 'var(--danger)', margin: '12px 4px 0' }}>{error}</p> : null}
      <div className="stack" style={{ marginTop: 16 }}>
        <button type="button" className="btn" onClick={save}><Icon name="check" /> {t('ftest.save')}</button>
        <button type="button" className="btn secondary" onClick={onCancel}>{t('ftest.cancel')}</button>
      </div>
    </div>
  );
}
