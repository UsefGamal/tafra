import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import ConfirmSheet from '../components/ConfirmSheet.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Icon from '../components/Icon.jsx';
import { Choice, Notes, Options } from '../components/MakeParts.jsx';
import MovePicture from '../components/MovePicture.jsx';
import PainLimitSheet from '../components/PainLimitSheet.jsx';
import Sheet from '../components/Sheet.jsx';
import useViewState from '../components/useViewState.js';
import { announce } from '../lib/announce.js';
import { entryFor } from '../lib/catalogue.js';
import { t } from '../lib/i18n.js';
import { kitChoices, timesFor } from '../lib/makeLines.js';
import { pictureFor } from '../lib/movePicture.js';
import { GROUP16 } from '../lib/muscleGroups.js';
import { activeBlock, activePlan } from '../lib/plan.js';
import { COUNTED, dayName, daysFor, fewerDays, GOALS, makePlan, startPlan } from '../lib/planMaker.js';
import { daysAWeek } from '../lib/splitFit.js';
import { storedTraining } from '../lib/training.js';
import { DEFAULT_MINUTES, makerContext } from '../lib/workoutMaker.js';
import { useCatalogue } from '../store/catalogue.js';
import { useToday } from '../store/today.js';
import { content, useData } from '../store/useData.js';

const FRESH = { days: null, goal: 'muscle', minutes: DEFAULT_MINUTES, kit: null, turn: 0 };
const SHORT = { sunday: 'short.sun', monday: 'short.mon', tuesday: 'short.tue', wednesday: 'short.wed', thursday: 'short.thu', friday: 'short.fri', saturday: 'short.sat' };

/** "Build a plan for me" (/plan/build): opens on a finished week. Days,
 * goal, time and equipment are chips; the week changes with them. Nothing
 * is kept until "Use this plan" is confirmed. */
export default function BuildPlan() {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const navigate = useNavigate();
  const today = useToday();
  const { catalogue, error } = useCatalogue();
  const [draft, setDraft] = useViewState('build', FRESH);
  const [sheet, setSheet] = useState(null); // 'days' | 'goal' | 'time' | 'kit' | 'pain' | 'confirm' | { day }

  const training = useMemo(() => activePlan(data, content, today), [data, today]);
  const entryOf = useMemo(() => (name) => (catalogue ? entryFor(name, content.training, catalogue.byId) : null), [catalogue]);
  const ctx = useMemo(() => makerContext({ data, training, today, entryOf }), [data, training, today, entryOf]);
  const kits = useMemo(() => kitChoices(storedTraining(data), t), [data]);
  const kit = kits.find((k) => k.id === draft.kit) || kits[0];
  const asked = useMemo(() => ({ days: draft.days || daysAWeek(data, content), goal: ctx.beginner && draft.goal === 'strong' ? 'muscle' : draft.goal, minutes: draft.minutes, kit: kit.kinds, seed: draft.turn }), [data, ctx, draft, kit]);
  const plan = useMemo(() => makePlan(ctx, asked), [ctx, asked]);

  // Every change is said once.
  const ready = Boolean(catalogue || error);
  const sig = JSON.stringify([plan.status, plan.days.map((d) => d.exercises)]);
  const said = useRef(null);
  const none = plan.status === 'ok' ? null : noneOf(plan);
  const words = none || t('build.changed', { n: plan.days.length });
  useEffect(() => {
    if (!ready) return;
    if (said.current !== null && said.current !== sig) announce(words);
    said.current = sig;
  }, [ready, sig, words]);

  const back = <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> {t('build.back')}</button>;
  if (!ready) return <div className="page">{back}<h1 className="page-title">{t('build.title')}</h1></div>;
  if (!activeBlock(data)) {
    return (
      <div className="page">
        {back}
        <h1 className="page-title">{t('build.title')}</h1>
        <EmptyState art="strength" title={t('make.noPlan')}><Link to="/plan/routines" className="btn">{t('make.pickPlan')}</Link></EmptyState>
      </div>
    );
  }

  const change = (patch) => setDraft({ ...draft, ...patch });
  const n = plan.asked.days;
  const keys = plan.days.map((d) => d.key);
  const labelOf = (key) => {
    const d = dayName(key, keys);
    return d.letter ? t('build.dayLetter', { name: t(d.key), letter: d.letter }) : t(d.key);
  };
  const name = t('build.name', { n });
  const times = timesFor(ctx.limited);
  const allDays = daysFor(ctx);
  const fewer = plan.status === 'few_kit' || plan.status === 'few_limits' ? fewerDays(ctx, { ...asked, days: n }) : null;
  const open = typeof sheet === 'object' && sheet ? plan.days.find((d) => d.key === sheet.day) : null;
  const goalLine = plan.asked.goal !== 'strong' ? null : plan.strong === 0 ? t('build.noHeavy') : plan.strong === 1 ? t('build.heavyOne') : t('build.heavy', { n: plan.strong });
  const lowKey = plan.asked.minutes < times[times.length - 1] ? 'build.low' : n < allDays[allDays.length - 1] ? 'build.lowMax' : 'build.lowKit';
  const use = () => {
    update((d) => startPlan(d, content, plan, { today, name, labelOf, level: ctx.level, frame: content.training.maker.session }));
    navigate('/plan', { replace: true });
  };

  return (
    <div className="page">
      {back}
      <h1 className="page-title">{t('build.title')}</h1>
      <div className="chip-row make-chips">
        <Choice icon="calendar" label={t('build.daysN', { n })} aria={t('build.daysAria', { n })} onClick={() => setSheet('days')} />
        <Choice icon="target" label={t(`build.goal.${plan.asked.goal}`)} aria={t('build.goalAria', { name: t(`build.goal.${plan.asked.goal}`) })} onClick={() => setSheet('goal')} />
        <Choice icon="timer" label={t('make.min', { n: plan.asked.minutes })} aria={t('make.timeAria', { n: plan.asked.minutes })} onClick={() => setSheet('time')} />
        <Choice icon="dumbbell" label={kit.label} aria={t('make.kitAria', { name: kit.label })} onClick={() => setSheet('kit')} />
      </div>

      <Notes data={data} update={update} today={today} ctx={ctx} onLimit={() => setSheet('pain')} plan />

      {none ? (
        <section className="card stack make-none">
          <strong>{none}</strong>
          {fewer ? <button type="button" className="btn" onClick={() => change({ days: fewer })}>{t('build.do.days', { n: fewer })}</button> : null}
          {plan.status === 'few_kit' ? <button type="button" className={`btn${fewer ? ' secondary' : ''}`} onClick={() => setSheet('kit')}>{t('make.do.equipment')}</button> : null}
          {plan.status === 'few_minutes' && plan.asked.minutes < DEFAULT_MINUTES ? <button type="button" className="btn" onClick={() => change({ minutes: DEFAULT_MINUTES })}>{t('make.do.longer', { n: DEFAULT_MINUTES })}</button> : null}
        </section>
      ) : (
        <>
          <p className="muted small" style={{ margin: '12px 4px 10px' }}>{goalLine || t('build.fixed')}</p>
          <button type="button" className="btn hero make-start" onClick={() => setSheet('confirm')}>{t('routines.use')}</button>
          <div className="list">
            {plan.days.map((d) => (
              <button key={d.key} type="button" className="list-row" aria-haspopup="dialog" onClick={() => setSheet({ day: d.key })}>
                <span className="build-day">{t(SHORT[d.weekday])}</span>
                <div className="grow">
                  <div>{labelOf(d.key)}</div>
                  <div className="meta">{t('build.dayMeta', { n: d.exercises.length, min: d.minutes })}</div>
                </div>
                <Icon name="chev" className="icon chev" />
              </button>
            ))}
          </div>
          <div className="section-label">{t('build.setsTitle')}</div>
          <section className="card stack">
            <dl className="build-sets">
              {COUNTED.map((g) => <div key={g}><dt>{GROUP16[g].label}</dt><dd>{Math.round(plan.sets[g])}</dd></div>)}
            </dl>
            {plan.low.length ? <p className="small" style={{ margin: 0 }}>{t(lowKey, { list: plan.low.map((g) => GROUP16[g].label).join(', ') })}</p> : null}
          </section>
          <button type="button" className="btn ghost" onClick={() => change({ turn: draft.turn + 1 })}><Icon name="swap" /> {t('make.another')}</button>
        </>
      )}

      {sheet === 'days' ? (
        <Sheet title={t('build.days')} onClose={() => setSheet(null)}>
          <Options items={allDays.map((d) => ({ id: d, label: t('build.daysN', { n: d }) }))} value={n} onPick={(d) => change({ days: d })} onClose={() => setSheet(null)} />
          {allDays.length < 4 ? <p className="muted small" style={{ margin: '10px 4px 0' }}>{t('build.daysNote')}</p> : null}
        </Sheet>
      ) : null}
      {sheet === 'goal' ? (
        <Sheet title={t('build.goal')} onClose={() => setSheet(null)}>
          <Options items={GOALS.filter((g) => g !== 'strong' || !ctx.beginner).map((g) => ({ id: g, label: t(`build.goal.${g}`), note: t(`build.goalNote.${g}`) }))} value={plan.asked.goal} onPick={(g) => change({ goal: g })} onClose={() => setSheet(null)} />
        </Sheet>
      ) : null}
      {sheet === 'time' ? (
        <Sheet title={t('make.time')} onClose={() => setSheet(null)}>
          <Options items={times.map((m) => ({ id: m, label: t('make.min', { n: m }) }))} value={plan.asked.minutes} onPick={(m) => change({ minutes: m })} onClose={() => setSheet(null)} />
        </Sheet>
      ) : null}
      {sheet === 'kit' ? (
        <Sheet title={t('make.kitTitle')} onClose={() => setSheet(null)}>
          <Options items={kits} value={kit.id} onPick={(id) => change({ kit: id })} onClose={() => setSheet(null)} />
          <p className="muted small" style={{ margin: '10px 4px 0' }}>{t('build.kitNote')}</p>
        </Sheet>
      ) : null}
      {sheet === 'pain' ? <PainLimitSheet data={data} update={update} onClose={() => setSheet(null)} /> : null}
      {open ? (
        <Sheet title={labelOf(open.key)} onClose={() => setSheet(null)}>
          <div className="list inset">
            {open.exercises.map((x) => (
              <div key={x.name} className="list-row make-row">
                <MovePicture picture={pictureFor(x.name, content.training, catalogue?.byId)} size="thumb" />
                <div className="grow">
                  <div>{x.name}</div>
                  <div className="meta"><bdi>{t('plan.meta', { sets: x.sets, reps: x.reps })}</bdi></div>
                </div>
              </div>
            ))}
          </div>
        </Sheet>
      ) : null}
      {sheet === 'confirm' ? (
        <ConfirmSheet
          title={t('routines.confirmTitle', { name })}
          body={t('routines.confirmBody')}
          action={t('routines.use')}
          danger={false}
          onConfirm={use}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </div>
  );
}

function noneOf({ status, asked }) {
  if (status === 'needs_check') return t('make.none.check');
  if (status === 'few_kit') return t('build.none.kit', { n: asked.days });
  return t(status === 'few_minutes' ? 'build.none.minutes' : 'build.none.limits');
}
