import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import EmptyState from '../components/EmptyState.jsx';
import Icon from '../components/Icon.jsx';
import MadeMoveSheet from '../components/MadeMoveSheet.jsx';
import MovePicture from '../components/MovePicture.jsx';
import PainLimitSheet from '../components/PainLimitSheet.jsx';
import Sheet, { useCloseSheet } from '../components/Sheet.jsx';
import Toast from '../components/Toast.jsx';
import { announce } from '../lib/announce.js';
import { entryFor } from '../lib/catalogue.js';
import { formatDate } from '../lib/dates.js';
import { t } from '../lib/i18n.js';
import { addMade, keepMade } from '../lib/madeWorkout.js';
import { emptyState, FOCUSES, kitChoices, madeName, moveLine, sessionLine, timesFor } from '../lib/makeLines.js';
import { pictureFor } from '../lib/movePicture.js';
import { painRecent } from '../lib/painNote.js';
import { SHEET_CLOSE_MS } from '../lib/sheet.js';
import { activeBlock, activePlan } from '../lib/plan.js';
import { readiness, recoveryExtraDays } from '../lib/activity.js';
import { isRecoveryWeek, plannedDay } from '../lib/recovery.js';
import { answerRecentBirth } from '../lib/safety.js';
import { storedTraining } from '../lib/training.js';
import { DEFAULT_MINUTES, makerContext, makeWorkout, musclesThatFit, swapsFor } from '../lib/workoutMaker.js';
import { useCatalogue } from '../store/catalogue.js';
import { keepDraft, keptDraft } from '../store/makeDraft.js';
import { useToday } from '../store/today.js';
import { offerUndo } from '../store/undo.js';
import { content, useData } from '../store/useData.js';

const FRESH = { focus: 'best', muscles: [], minutes: DEFAULT_MINUTES, kit: null, turn: 0, avoid: [], out: [], locked: [], fixed: null, fixedFocus: null, anyway: false, spotAsked: false };

const TOAST_MS = 2500;

/** "Build a workout for me" (/plan/make): opens on a finished workout for
 * today. Time, muscles and equipment are three chips; each opens a sheet
 * and the workout changes. Nothing is kept until Start or Save. */
export default function MakeWorkout() {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const activeWorkoutId = useData((s) => s.activeWorkoutId);
  const running = data.workouts.some((w) => w.id === activeWorkoutId && !w.finished_at);
  const navigate = useNavigate();
  const today = useToday();
  const { catalogue, error } = useCatalogue();
  // A new day or a workout finished since: start afresh.
  const draftSig = `${today}#${data.workouts.filter((w) => w.finished_at).length}`;
  const [draft, setDraft] = useState(() => keptDraft(draftSig) || FRESH);
  useEffect(() => keepDraft(draftSig, draft), [draftSig, draft]);
  const [sheet, setSheet] = useState(null); // 'time' | 'muscles' | 'kit' | 'pain' | { move }
  const [toast, setToast] = useState(false);
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(false), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  const training = useMemo(() => activePlan(data, content, today), [data, today]);
  const entryOf = useMemo(() => (name) => (catalogue ? entryFor(name, content.training, catalogue.byId) : null), [catalogue]);
  const ctx = useMemo(() => makerContext({
    data, training, today, entryOf,
    extraDays: recoveryExtraDays(data.settings?.health?.enabled ? readiness(data.health_daily, today) : null),
  }), [data, training, today, entryOf]);
  const kits = useMemo(() => kitChoices(storedTraining(data), t), [data]);
  const kit = kits.find((k) => k.id === draft.kit) || kits[0];
  const seed = `${today}#${draft.turn}`;
  const result = useMemo(() => makeWorkout(ctx, { ...draft, kit: kit.kinds, seed }), [ctx, draft, kit, seed]);

  const sig = JSON.stringify([result.status, result.day]);
  // Any change is said once, wherever it came from: a chip, a swap, a safety
  // answer. The button that was tapped may be gone, so focus goes to the title.
  const head = useRef(null);
  const ready = Boolean(catalogue || error);
  const said = useRef(null);
  const words = result.day ? t('make.changed', { n: result.picks.length, min: result.minutes }) : t(emptyState(result, { best: draft.focus === 'best' }).key, { name: nameOf(draft) });
  useEffect(() => {
    if (!ready) return undefined;
    if (said.current === null || said.current === sig) { said.current = sig; return undefined; }
    said.current = sig;
    announce(words);
    const id = setTimeout(() => { if (document.activeElement === document.body) head.current?.focus({ preventScroll: true }); }, SHEET_CLOSE_MS + 50);
    return () => clearTimeout(id);
  }, [ready, sig, words]);

  const picOf = (name) => pictureFor(name, content.training, catalogue?.byId);
  const back = <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> {t('make.back')}</button>;
  // The photos and the safety check of exercises come with the catalogue: one wait, no jumping rows.
  if (!ready) return <div className="page">{back}<h1 className="page-title">{t('make.title')}</h1></div>;
  if (running || !activeBlock(data)) {
    return (
      <div className="page">
        {back}
        <h1 className="page-title">{t('make.title')}</h1>
        <EmptyState art="strength" title={t(running ? 'make.running' : 'make.noPlan')}>
          <Link to={running ? '/workout' : '/plan/routines'} className="btn">{t(running ? 'make.goRunning' : 'make.pickPlan')}</Link>
        </EmptyState>
      </div>
    );
  }

  const change = (patch) => {
    setDraft({ ...draft, ...patch });
    setToast(false);
  };
  // Another time, focus or equipment: a new workout, keeping what was kept.
  const choose = (patch) => change({ avoid: draft.out, fixed: null, anyway: false, ...patch });
  const names = result.picks.map((p) => p.name);
  const name = madeName({ focus: result.focus, muscles: result.muscles }, t);
  // Saved, or left and opened again after a save.
  const saved = result.day ? activeBlock(data).sessions?.find((x) => x.made?.keep && x.made.on === today && JSON.stringify(x.exercises) === JSON.stringify(result.day.exercises)) : null;
  // Kept, but no longer possible in this time or with this equipment.
  const dropped = draft.locked.filter((n) => !names.includes(n));
  const allNew = result.picks.every((p) => p.isNew); // on every row it says nothing
  const line = dropped.length ? { key: 'make.dropped', vars: { list: dropped.join(', ') } } : sessionLine(result);
  const shown = result.day ? plannedDay(data, result.day, today).exercises : [];
  const askedName = nameOf(draft);
  const open = typeof sheet === 'object' && sheet ? result.picks.find((p) => p.name === sheet.move) : null;

  const store = (keep) => {
    if (saved) return saved.key;
    let key = null;
    update((d) => {
      const r = addMade(d, result, { today, name, seed, keep, frame: content.training.maker.session, equipmentOf: (n) => entryOf(n)?.equipment || null });
      key = r.key;
      return r.data;
    });
    return key;
  };
  const start = () => {
    // Injured, spot not said: ask once more before the first set.
    if (ctx.askSpot && !draft.spotAsked) { setDraft({ ...draft, spotAsked: true }); setSheet('pain'); return; }
    const key = store(false);
    if (key) navigate(`/workout?session=${key}`, { replace: true, state: { go: true, made: true } });
  };
  const save = () => {
    if (saved) return;
    const key = store(true);
    if (!key) return;
    update((d) => keepMade(d, key));
    setToast(true);
    announce(t('make.saved'));
  };

  const act = {
    recovery: { label: t('make.do.recovery'), go: () => navigate('/session/recovery') },
    anyway: { label: t('make.do.anyway'), go: () => change({ anyway: true }) },
    longer: { label: t('make.do.longer', { n: DEFAULT_MINUTES }), go: () => choose({ minutes: DEFAULT_MINUTES }) },
    equipment: { label: t('make.do.equipment'), go: () => setSheet('kit') },
    full: { label: t('make.do.full'), go: () => choose({ focus: 'full', muscles: [] }) },
    best: { label: t('make.do.best'), go: () => choose({ focus: 'best', muscles: [] }) },
  };
  const empty = result.day ? null : emptyState(result, { best: draft.focus === 'best' });
  // Only offer another workout that comes out.
  const comesOut = (focus) => Boolean(makeWorkout(ctx, { focus, minutes: draft.minutes, kit: kit.kinds, seed }).day);
  const offers = [...new Set((empty?.actions || []).map((a) => (a === 'full' && !comesOut('full') ? 'best' : a)))].filter((a) => a !== 'best' || comesOut('best'));

  return (
    <div className="page">
      {back}
      <h1 className="page-title">{t('make.title')}</h1>
      <div className="chip-row make-chips">
        <Choice icon="timer" label={t('make.min', { n: result.asked || draft.minutes })} aria={t('make.timeAria', { n: result.asked || draft.minutes })} onClick={() => setSheet('time')} />
        <Choice icon="person" label={askedName} aria={t('make.muscleAria', { name: askedName })} onClick={() => setSheet('muscles')} />
        <Choice icon="dumbbell" label={kit.label} aria={t('make.kitAria', { name: kit.label })} onClick={() => setSheet('kit')} />
      </div>

      <Notes data={data} update={update} today={today} ctx={ctx} onLimit={() => setSheet('pain')} />

      {empty ? (
        <section className="card stack make-none">
          <strong ref={head} tabIndex={-1}>{t(empty.key, { name: askedName })}</strong>
          {offers.map((a, i) => <button key={a} type="button" className={`btn${i ? ' secondary' : ''}`} onClick={act[a].go}>{act[a].label}</button>)}
        </section>
      ) : (
        <>
          <div className="make-head">
            <h2 ref={head} tabIndex={-1}>{name}<span className="muted">{t('make.about', { n: result.minutes })}</span></h2>
            {line ? <p className="muted small">{t(line.key, line.vars)}</p> : null}
          </div>
          <button type="button" className="btn hero make-start" onClick={start}><Icon name="play" /> {t('make.start')}</button>
          <div className="list">
            {result.picks.map((p, i) => (
              <button key={p.name} type="button" className="list-row make-row" onClick={() => setSheet({ move: p.name })}>
                <MovePicture picture={picOf(p.name)} size="thumb" />
                <div className="grow">
                  <div>{p.name}</div>
                  <div className="meta"><bdi>{t('plan.meta', { sets: shown[i].sets, reps: shown[i].reps })}</bdi>{p.lastKg ? <> · <bdi>{t('make.last', { kg: p.lastKg })}</bdi></> : null}{p.isNew && !allNew ? <> · {t('make.new')}</> : null}</div>
                </div>
                {p.locked ? <Icon name="lock" className="icon tone-accent" title={t('make.kept')} /> : null}
                <Icon name="chev" className="icon chev" />
              </button>
            ))}
          </div>
          <div className="row make-quiet">
            <button type="button" className="btn ghost" onClick={() => change({ turn: draft.turn + 1, avoid: [...draft.out, ...names.filter((n) => !draft.locked.includes(n))], fixed: null, locked: draft.locked.filter((n) => names.includes(n)) })}><Icon name="swap" /> {t('make.another')}</button>
            <button type="button" className="btn ghost" aria-disabled={Boolean(saved)} onClick={save}><Icon name={saved ? 'check' : 'star'} /> {t(saved ? 'make.savedShort' : 'make.save')}</button>
          </div>
        </>
      )}

      {sheet === 'time' ? (
        <Sheet title={t('make.time')} onClose={() => setSheet(null)}>
          <Options items={timesFor(ctx.limited).map((m) => ({ id: m, label: t('make.min', { n: m }) }))} value={result.asked || draft.minutes} onPick={(m) => choose({ minutes: m })} onClose={() => setSheet(null)} />
        </Sheet>
      ) : null}
      {sheet === 'kit' ? (
        <Sheet title={t('make.kitTitle')} onClose={() => setSheet(null)}>
          <Options items={kits} value={kit.id} onPick={(id) => choose({ kit: id })} onClose={() => setSheet(null)} />
          <p className="muted small" style={{ margin: '10px 4px 0' }}>{t('make.kitNote')}</p>
        </Sheet>
      ) : null}
      {sheet === 'muscles' ? (
        <Sheet title={t('make.muscleTitle')} onClose={() => setSheet(null)}>
          <Options items={FOCUSES.map((f) => ({ id: f, label: t(`make.focus.${f}`) }))} value={draft.focus} onPick={(f) => choose({ focus: f, muscles: [] })} onClose={() => setSheet(null)} />
          <Muscles options={musclesThatFit(ctx, { kit: kit.kinds, minutes: draft.minutes })} value={draft.muscles} onPick={(m) => choose({ focus: 'pick', muscles: m })} onClose={() => setSheet(null)} />
        </Sheet>
      ) : null}
      {sheet === 'pain' ? <PainLimitSheet data={data} update={update} onClose={() => setSheet(null)} /> : null}
      {open ? (
        <MadeMoveSheet
          pick={open}
          line={moveText(open.why)}
          note={result.day.exercises.find((x) => x.name === open.name)?.note}
          picture={picOf(open.name)}
          picOf={picOf}
          swaps={swapsFor(ctx, result, open.name, { kit: kit.kinds })}
          canRemove={result.picks.length > 1}
          onKeep={() => setDraft({ ...draft, locked: open.locked ? draft.locked.filter((n) => n !== open.name) : [...draft.locked, open.name], fixed: names, fixedFocus: result.focus })}
          onSwap={(to) => { change({ out: [...draft.out.filter((n) => n !== to), open.name], fixedFocus: result.focus, fixed: names.map((n) => (n === open.name ? to : n)), locked: [...draft.locked.filter((n) => n !== open.name), to] }); }}
          onRemove={() => change({ out: [...draft.out, open.name], fixedFocus: result.focus, fixed: names.filter((n) => n !== open.name), locked: draft.locked.filter((n) => n !== open.name) })}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {toast ? <Toast ms={TOAST_MS} onDismiss={() => setToast(false)}>{t('make.saved')}</Toast> : null}
    </div>
  );
}

/** What was asked for, in words: "Best for today", "Chest and Back". */
const nameOf = (d) => madeName({ focus: d.focus, muscles: d.focus === 'pick' ? d.muscles : [] }, t);

function moveText(why) {
  const l = moveLine(why, why.date ? formatDate(why.date) : '');
  return t(l.key, l.vars);
}

function Choice({ icon, label, aria, onClick }) {
  return <button type="button" className="chip-btn" aria-label={aria} aria-haspopup="dialog" onClick={onClick}><Icon name={icon} /> <span>{label}</span></button>;
}

/** One choice from a list; picking closes the sheet. */
function Options({ items, value, onPick, onClose }) {
  const close = useCloseSheet(onClose);
  return (
    <div className="list inset">
      {items.map((o) => (
        <button key={o.id} type="button" className="list-row" aria-pressed={o.id === value} onClick={() => { onPick(o.id); close(); }}>
          <div className="grow">{o.label}</div>
          {o.id === value ? <Icon name="check" className="icon tone-accent" /> : null}
        </button>
      ))}
    </div>
  );
}

/** One or two muscles instead of a whole body part. */
function Muscles({ options, value, onPick, onClose }) {
  const close = useCloseSheet(onClose);
  const [picked, setPicked] = useState(value.filter((m) => options.includes(m)));
  const flip = (m) => setPicked((l) => (l.includes(m) ? l.filter((x) => x !== m) : [...l, m].slice(-2)));
  return (
    <>
      <div className="section-label">{t('make.chooseMuscles')}</div>
      <div className="chip-row" role="group" aria-label={t('make.chooseMuscles')}>
        {options.map((m) => <button key={m} type="button" className={`chip-btn${picked.includes(m) ? ' on' : ''}`} aria-pressed={picked.includes(m)} onClick={() => flip(m)}>{m}</button>)}
      </div>
      <button type="button" className="btn" disabled={!picked.length} onClick={() => { onPick(picked); close(); }}>{t('make.useMuscles')}</button>
    </>
  );
}

/** What to read before Start: only what applies, one short card each. */
function Notes({ data, update, today, ctx, onLimit }) {
  const pain = painRecent(data, today);
  // One tap, and asked only once: a wrong tap can be undone.
  const birth = (yes) => {
    update((d) => answerRecentBirth(d, yes, today));
    offerUndo(t(yes ? 'make.birthYes' : 'make.birthNo'), (d) => {
      const { recent_birth: _a, recent_birth_until: _b, ...rest } = d.safety;
      return { ...d, safety: rest };
    });
  };
  const done = data.workouts.some((w) => w.log_date === today && (w.workout_type || 'gym') === 'gym' && w.finished_at);
  return (
    <>
      {ctx.birth === 'ask' ? (
        <section className="card stack">
          <strong>{t('make.birthQ')}</strong>
          <div className="row">
            <button type="button" className="btn secondary grow" onClick={() => birth(true)}>{t('make.yes')}</button>
            <button type="button" className="btn secondary grow" onClick={() => birth(false)}>{t('make.no')}</button>
          </div>
        </section>
      ) : null}
      {ctx.askSpot ? (
        <section className="card stack">
          <strong>{t('pain.limitTitle')}</strong>
          <p className="muted small">{t('make.spotNote')}</p>
          <button type="button" className="btn secondary small" onClick={onLimit}><Icon name="person" /> {t('make.spotGo')}</button>
        </section>
      ) : null}
      {pain ? (
        <section className="card small stack" role="note">
          {pain.twice ? <div><strong>{t('pain.twice')}</strong></div> : null}
          <div><span className="chip warn">{t('pain.lastTime')}</span> {pain.note}</div>
          <div className="muted">{t('pain.urgent')}</div>
          <button type="button" className="btn secondary small" onClick={onLimit}><Icon name="person" /> {t('pain.setLimit')}</button>
        </section>
      ) : null}
      {ctx.clearance || ctx.breathe ? (
        <section className="card small stack" role="note">
          {ctx.clearance ? <div><strong>{t('make.doctor')}</strong></div> : null}
          {ctx.breathe ? <div>{t('make.breathe')}</div> : null}
        </section>
      ) : null}
      {isRecoveryWeek(data, today) ? <div className="card small" role="note"><span className="chip warn">{t('recovery.chip')}</span> {t('recovery.short')}</div> : null}
      {done ? <p className="muted small" style={{ margin: '0 4px 10px' }}>{t('make.doneToday')}</p> : null}
    </>
  );
}
