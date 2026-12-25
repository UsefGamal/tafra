import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import Icon from '../components/Icon.jsx';
import RecipeSheet from '../components/RecipeSheet.jsx';
import { MealThumb } from '../components/MealPhoto.jsx';
import { addDays, formatDate } from '../lib/dates.js';
import * as D from '../lib/data.js';
import { t, tc } from '../lib/i18n.js';
import { isOwnTarget, macroTargets } from '../lib/macros.js';
import { dayDrift } from '../lib/macroCheck.js';
import { dayTotals, eatenMeals, pickOption, refeedShown, slotLabel, tickMeal } from '../lib/meals.js';
import { addChoices, customUndo, rowNotes, sheetActions, startTime } from '../lib/mealsList.js';
import Toast from '../components/Toast.jsx';
import MealSheet from '../components/MealSheet.jsx';
import Sheet from '../components/Sheet.jsx';
import { dayFor, shownOption } from '../lib/mealLibrary.js';
import { sessionKeyOn } from '../lib/schedule.js';
import { effectiveTimes, mealDay, ramadanActive } from '../lib/ramadan.js';
import { activePlan } from '../lib/plan.js';
import { mealWhat } from '../lib/widget.js';
import CountUp from '../components/CountUp.jsx';
import { fillTone } from '../lib/motion.js';
import OtherFoodSheet from '../components/OtherFoodSheet.jsx';
import RepeatDaySheet from '../components/RepeatDaySheet.jsx';
import { EXTRA_SLOT, extrasOn, extrasTotals, macrosUnknown, removeExtra, repeatChoices } from '../lib/foodExtras.js';
import { clearCustomMeal, customMeals } from '../lib/myFoods.js';
import { mealTickEvent } from '../lib/rewards.js';
import { feedback } from '../store/feedback.js';
import { content, useData } from '../store/useData.js';
import { gateOn, kcalHidden } from '../lib/safety.js';
import { undoAdjustment } from '../lib/targetCheck.js';
import { announce, mealTickLine } from '../lib/announce.js';
import { useToday } from '../store/today.js';
import useViewState from '../components/useViewState.js';
import SupplementCard from '../components/SupplementCard.jsx';
import { COOK_SLOTS, cookedTwiceOn, cookTwice, leftoverEaten, undoCookTwice } from '../lib/leftovers.js';

const pad2 = (n) => String(n).padStart(2, '0');
const clock = () => { const n = new Date(); return `${pad2(n.getHours())}:${pad2(n.getMinutes())}`; };

const N = content.nutrition;
const UNDO_MS = 7000;

/** Day totals plus the extra foods (UX-13). */
function plusExtras(totals, x) {
  return { ...totals, kcal: Math.round(totals.kcal + x.kcal), protein: Math.round(totals.protein + x.protein), carbs: Math.round(totals.carbs + x.carbs), fat: Math.round(totals.fat + x.fat) };
}

/** Foods added on top of a meal, or in Extra: small muted lines under the
 * row, each with a remove button (UX-13, red-team 3b). */
function ExtraFoods({ items, kcalLine, onRemove }) {
  if (!items.length) return null;
  return (
    <div className="mrow-extras">
      {items.map((e) => (
        <div key={e.id} className="mrow-extra">
          <span className="grow"><span className="mrow-extra-name">{t('extra.plus', { name: e.name || t('other.unnamed') })}</span> <span className="muted nowrap">{kcalLine(e.kcal, e.protein)}</span></span>
          <button type="button" className="icon-btn" aria-label={t('extra.remove', { name: e.name || t('other.unnamed') })} onClick={() => onRemove(e.id)}><Icon name="x" /></button>
        </div>
      ))}
    </div>
  );
}

export default function Meals() {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const today = useToday();
  // In Ramadan a late meal after midnight still belongs to last night.
  const opensOn = mealDay(data, today, clock());
  // Back from a library swap: open on the day that was swapped.
  const [params] = useSearchParams();
  const asked = params.get('date');
  // The day you were on comes back the same day (lib/viewMemory.js).
  const [date, setDate] = useViewState('date', opensOn, { day: today, prefer: /^\d{4}-\d{2}-\d{2}$/.test(asked || '') ? asked : undefined });
  // Looking at today when midnight passes: follow the new day.
  const shownToday = useRef(opensOn);
  useEffect(() => {
    if (shownToday.current === opensOn) return;
    setDate((d) => (d === shownToday.current ? opensOn : d));
    shownToday.current = opensOn;
  }, [opensOn]);
  // Portions fitted to the person's kcal target (FIT-1); 'far' when the
  // plan can't be fitted, so it shows as written with a calm line.
  // Library swaps (lib/mealLibrary.js) are applied and fitted the same way.
  const { day, fit } = dayFor(date, data, N, today);
  const picks = Object.fromEntries(N.meal_slots.map((s) => [s, D.mealLog(data, date, s)?.option_key || null]));
  // Meals where something else was eaten count with their own numbers (UX-20).
  const custom = customMeals(data, date);
  const [otherFor, setOtherFor] = useState(null);
  const [addFor, setAddFor] = useState(null); // UX-13: a slot to add a food to
  const [repeating, setRepeating] = useState(false);
  const [recipe, setRecipe] = useState(null); // MOVE-2: { key, slot } shown in a quick-look sheet
  // Ticked meals keep the numbers they had when ticked (DA-1).
  const frozen = eatenMeals(data, date);
  const totals = dayTotals(day, picks, null, custom, frozen);
  const training = sessionKeyOn(date, activePlan(data, content), data.session_moves || []) !== 'rest';
  // The note is for before the session: gone once that day's workout is saved (UX-19).
  const trained = Boolean(D.workoutOn(data, date)?.finished_at);
  const target = macroTargets(data, N, today);
  // No profile yet (T-04): the plan's numbers are not shown as "your" target.
  const own = isOwnTarget(target);
  // Calories hidden (an eating answer, or a skipped check): no kcal anywhere in the plan (audit NUT-2).
  const hideKcal = kcalHidden(data);
  const eatenSlots = new Set(N.meal_slots.filter((s) => D.mealLog(data, date, s)?.completed));
  const done = eatenSlots.size;
  // Extra foods on top of meals, and in the Extra slot, count as eaten (UX-13).
  const extras = extrasOn(data, date);
  const eaten = plusExtras(dayTotals(day, picks, eatenSlots, custom, frozen), extrasTotals(extras));
  const yesterday = addDays(date, -1);
  const canRepeat = repeatChoices(data, yesterday, date, N.meal_slots).some((c) => c.open);
  // Ramadan: the same meals, at suhoor, iftar and after taraweeh.
  const fasting = ramadanActive(data, date);
  const rTimes = fasting ? effectiveTimes(data, content, date).meal_times : null;
  const label = (slot) => (fasting ? t(`ramadan.meal.${slot}`) : slotLabel(slot));

  const pct = (v, of) => (of ? Math.min(1, v / of) : 0);

  const [open, setOpen] = useState(null); // red-team 3b: the slot whose sheet is open
  const [choosing, setChoosing] = useState(false); // the "Add something else" chooser
  const [suppEdit, setSuppEdit] = useState(false);
  // Ticking off an "ate something else" row clears it: Undo puts it back.
  const [undo, setUndo] = useState(null); // { date, slot, name, changes }
  useEffect(() => {
    if (!undo) return undefined;
    const id = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(id);
  }, [undo]);
  const supps = useRef(null);
  useEffect(() => { if (suppEdit) supps.current?.scrollIntoView?.({ block: 'center' }); }, [suppEdit]);
  const kcalLine = (kcal, protein) => t(hideKcal ? 'meals.proteinOnly' : 'meals.kcalProtein', { kcal, protein });

  // Everything about one meal row, shared by the row and its sheet.
  const rowOf = (meal) => {
    const log = D.mealLog(data, date, meal.slot);
    const cooked = cookedTwiceOn(data, date, meal.slot);
    const next = D.mealLog(data, addDays(date, 1), meal.slot);
    const canCook = COOK_SLOTS.includes(meal.slot) && date >= today && !cooked && !next?.completed && !next?.custom;
    const opt = shownOption(meal, picks[meal.slot]);
    const planMeal = meal.options[0];
    const customOn = Boolean(log?.custom);
    const notes = rowNotes({ custom: customOn, leftover: opt.leftover ? formatDate(opt.from) : null, swapped: opt.swapped, planName: planMeal.name || mealWhat(planMeal), cooked: Boolean(cooked) })
      .map((n) => t(n.key, n.key === 'cook.note' ? { meal: label(meal.slot).toLowerCase() } : n.vars));
    const actions = sheetActions({ custom: customOn, hasRecipe: Boolean(opt.key && N.library?.some((m) => m.key === opt.key)), swapped: opt.swapped, leftover: Boolean(opt.leftover), canCook, cooked: Boolean(cooked), cookUndoable: Boolean(cooked) && !leftoverEaten(data, cooked) });
    return { log, opt, planMeal, notes, actions, eatenOn: Boolean(log?.completed), time: fasting ? rTimes[meal.slot] : meal.time_window };
  };

  const tick = (meal, r) => {
    const { log, opt } = r;
    const ev = mealTickEvent({ nowDone: !log?.completed, doneBefore: done, slots: N.meal_slots.length });
    update((d) => (log?.custom ? clearCustomMeal(d, date, meal.slot) : tickMeal(d, date, meal.slot, opt, !log?.completed)));
    const back = customUndo(log);
    if (back) setUndo({ date, slot: meal.slot, name: log.custom.name || t('other.unnamed'), changes: back });
    if (ev) feedback(ev);
    announce(mealTickLine({ meal: label(meal.slot), eaten: !log?.completed, done: done + (log?.completed ? -1 : 1), total: N.meal_slots.length }));
  };

  const act = (meal, r, id) => {
    const slot = meal.slot;
    setOpen(null);
    if (id === 'recipe') setRecipe({ key: r.opt.key, slot });
    else if (id === 'back') update((d) => (r.log?.custom ? clearCustomMeal(d, date, slot) : pickOption(d, date, slot, r.opt.leftover ? meal.options[1] : r.planMeal)));
    else if (id === 'cook') { update((d) => cookTwice(d, date, slot, r.opt)); announce(t('cook.done', { meal: label(slot) })); }
    else if (id === 'undoCook') update((d) => undoCookTwice(d, date, slot));
    else if (id === 'add') setAddFor(slot);
    else if (id === 'other' || id === 'change') setOtherFor(slot);
  };

  const choose = (id) => {
    setChoosing(false);
    if (id === 'food') setAddFor(EXTRA_SLOT);
    else if (id === 'supplement') setSuppEdit(true);
    else if (id === 'repeat') setRepeating(true);
  };

  const openMeal = open ? day.meals.find((m) => m.slot === open) : null;
  const openRow = openMeal ? rowOf(openMeal) : null;
  const extraItems = extras.filter((e) => e.meal_slot === EXTRA_SLOT);
  const refeed = refeedShown(day, target);
  const sub = [date === today ? formatDate(date) : null, refeed ? t('meals.refeed') : null].filter(Boolean).join(' · ');

  return (
    <div className="page">
      <h1 className="page-title tab-title">{t('tab.meals')}</h1>
      <section className="card meals-top">
        <div className="mt-head">
          <button type="button" className="icon-btn" aria-label={t('meals.prevDay')} onClick={() => setDate(addDays(date, -1))}><Icon name="back" /></button>
          <div className="mt-day">
            <div className="mt-title">{date === today ? t('meals.today') : formatDate(date)}</div>
            {sub ? <div className="muted mt-sub">{tc(sub)}</div> : null}
          </div>
          <button type="button" className="icon-btn" aria-label={t('meals.nextDay')} onClick={() => setDate(addDays(date, 1))}><Icon name="chev" /></button>
          <span className="mt-split" aria-hidden="true" />
          <span className="row mt-links" data-tour="meals-shop">
            <Link to="/meals/library" className="icon-btn" aria-label={t('lib.open')}><Icon name="book" /></Link>
            <Link to="/shopping" className="icon-btn" aria-label={t('meals.shopping')}><Icon name="cart" /></Link>
          </span>
        </div>
        <div className={`mt-macros${hideKcal ? ' one' : ''}`} data-tour="meals-macros">
          {hideKcal ? null : (
            <div>
              <div className="mt-lab">{t('meals.kcalLabel')}</div>
              <div className="mt-num"><CountUp value={eaten.kcal} /> <small>{own ? t('meals.ofKcal', { n: target.kcal }) : t('meals.kcalUnit')}</small></div>
              {own ? <div className={`progress ${fillTone(eaten.kcal, target.kcal)}`} role="img" aria-label={t('meals.kcalAria', { n: eaten.kcal, of: target.kcal })}><span style={{ transform: `scaleX(${pct(eaten.kcal, target.kcal)})` }} /></div> : null}
            </div>
          )}
          <div>
            <div className="mt-lab">{t('meals.proteinLabel')}</div>
            <div className="mt-num"><CountUp value={eaten.protein} /> <small>{own ? t('meals.ofG', { n: target.protein }) : t('meals.gUnit')}</small></div>
            {own ? <div className={`progress ${fillTone(eaten.protein, target.protein, { overAt: Infinity })}`} role="img" aria-label={t('meals.proteinAria', { n: eaten.protein, of: target.protein })}><span style={{ transform: `scaleX(${pct(eaten.protein, target.protein)})` }} /></div> : null}
          </div>
        </div>
        <div className="mt-cf">
          <span>{own ? t('meals.carbsFat', { carbs: eaten.carbs, tc: target.carbs, fat: eaten.fat, tf: target.fat }) : t('meals.carbsFatEaten', { carbs: eaten.carbs, fat: eaten.fat })} ·</span> <Link to="/profile">{own ? t('meals.yourTargets') : t('meals.setTargets')}</Link>
        </div>
        {macrosUnknown([...extras, ...Object.values(custom || {})]) ? <div className="muted small">{t('meals.cfPartial')}</div> : null}
      </section>
      {refeed && !hideKcal ? <p className="muted small" role="note">{t('meals.refeedWhy')}</p> : null}
      {target.reverse && !target.reverse.done && !hideKcal ? <p className="muted small" role="note">{t(target.reverse.heldLast ? 'maint.held' : 'maint.week', { week: target.reverse.week, weeks: target.reverse.weeks, kcal: target.kcal, next: formatDate(target.reverse.next_on) })}</p> : null}
      {/* Logic test A3/A5: no goal date, or it has passed: the safe pace is used. */}
      {target.mode === 'lose' && !hideKcal && (target.reasons || []).some((r) => r === 'no_pace' || r === 'date_passed') ? <div className="row muted small" role="note" style={{ gap: 8, margin: '0 0 12px' }}><span className="grow">{t(target.reasons.includes('date_passed') ? 'meals.datePassed' : 'meals.noDate')}</span><Link to="/profile" className="mini-btn">{t('meals.pickDate')}</Link></div> : null}
      {target.adjust && !hideKcal ? (
        <div className="row muted small" role="note" style={{ gap: 8, margin: '0 0 12px' }}>
          <span className="grow">{t(target.adjust > 0 ? 'tcheck.noteUp' : 'tcheck.note', { kcal: Math.abs(target.adjust) })}</span>
          <button type="button" className="mini-btn" onClick={() => update((d) => undoAdjustment(d, today))}>{t('tcheck.undo')}</button>
        </div>
      ) : null}
      {/* SAFE-2: what the safety check means for food, beside the meals. */}
      {gateOn(data, 'nursing_extra', today) && !hideKcal ? <p className="muted small safety-food" role="note">{t('safety.food.nursing')}</p> : null}
      {gateOn(data, 'protein_cap', today) ? <p className="muted small safety-food" role="note">{t('safety.food.kidney')}</p> : null}
      {gateOn(data, 'steady_carbs', today) ? <p className="muted small safety-food" role="note">{t('safety.food.diabetes')}</p> : null}
      {fit.state === 'far' || fit.kcalFar ? <p className="muted small" role="note">{t(hideKcal ? 'meals.farPlanNoKcal' : 'meals.farPlan', { plan: fit.plan })}</p> : null}
      {(own ? dayDrift(totals, target, undefined, { proteinCap: gateOn(data, 'protein_cap', today) }) : []).filter((r) => !(hideKcal && r.key === 'kcal') && (fit.state !== 'far' || (r.key === 'protein' && r.over))).map((r) => (
        <div key={r.key} className="warn" role="note">
          {t(r.over ? 'meals.driftOver' : 'meals.driftUnder', { label: r.label, total: r.total, unit: r.unit, pct: Math.round(Math.abs(r.diff) * 100), target: r.target })}
          {refeed && r.key === 'kcal' && r.over ? ` ${t('meals.refeedOver')}` : r.key === 'protein' && !r.over ? ` ${t('meals.proteinUnder')}` : ''}
          {r.key === 'protein' && r.over ? ` ${t('meals.proteinOverCap')}` : ''}
        </div>
      ))}
      {fasting ? <p className="tipline"><Icon name="moon" className="icon" /><span><strong>{t('ramadan.chip')}.</strong> {t('ramadan.mealsNote')}</span></p>
        : training && !trained ? <p className="tipline train-line"><Icon name="bolt" className="icon" /><span><strong>{t('meals.trainingDay')}</strong> {N.pre_workout_note}</span></p> : null}

      <div className="section-head"><h2 className="section-title">{t(date === today ? 'meals.todays' : 'meals.thisDay')}</h2><span className="muted small">{t('meals.eatenOf', { done, all: N.meal_slots.length })}</span></div>
      <div className="meal-list">
        {day.meals.map((meal, mi) => {
          const r = rowOf(meal);
          const c = r.log?.custom;
          const name = c ? c.name || t('other.unnamed') : r.opt.name || mealWhat(r.opt);
          const kcal = c ? c.kcal : Math.round(r.opt.kcal);
          const protein = c ? c.protein : Math.round(r.opt.protein);
          const mine = extras.filter((e) => e.meal_slot === meal.slot);
          return (
            <div key={meal.slot} className={`mrow-wrap${r.eatenOn ? ' eaten' : ''}`}>
              <div className="mrow">
                <button type="button" className="mrow-open" data-tour={mi === 0 ? 'meals-card' : undefined} aria-haspopup="dialog" onClick={() => setOpen(meal.slot)}>
                  {c ? <span className="thumb blank meal-thumb" aria-hidden="true"><Icon name="meals" /></span> : <MealThumb photo={r.opt.photo} />}
                  <span className="mrow-txt">
                    <span className="mrow-slot">{label(meal.slot)}</span>
                    <span className="mrow-name">{tc(name)}</span>
                    <span className="mrow-meta">{t(hideKcal ? 'meals.rowMetaNoKcal' : 'meals.rowMeta', { time: startTime(r.time), kcal, protein })}</span>
                    {r.notes.map((n) => <span key={n} className="mrow-note">{n}</span>)}
                  </span>
                </button>
                {/* Split tick (Dec 2026): ate the plan, or ate something else; once the meal's time has come. */}
                {!r.eatenOn && (date < today || (date === today && Boolean(startTime(r.time)) && String(startTime(r.time)).padStart(5, '0') <= clock())) ? <button type="button" className="icon-btn mrow-else" aria-label={t('meals.elseAria', { meal: label(meal.slot) })} aria-haspopup="dialog" onClick={() => act(meal, r, 'other')}><Icon name="swap" /></button> : null}
                <button type="button" className={`check big-check${r.eatenOn ? ' on' : ''}`} aria-pressed={r.eatenOn} aria-label={t('meals.eatenAria', { meal: label(meal.slot) })} onClick={() => tick(meal, r)}>
                  {r.eatenOn ? <Icon name="check" /> : null}
                </button>
              </div>
              <ExtraFoods items={mine} kcalLine={kcalLine} onRemove={(id) => update((d) => removeExtra(d, id))} />
            </div>
          );
        })}
        {extraItems.length ? (
          <div className="mrow-wrap">
            <div className="mrow-extra-head">{t('extra.slot')}</div>
            <ExtraFoods items={extraItems} kcalLine={kcalLine} onRemove={(id) => update((d) => removeExtra(d, id))} />
          </div>
        ) : null}
        <div className="mrow-wrap">
          <button type="button" className="mrow mrow-open mrow-add" aria-haspopup="dialog" onClick={() => setChoosing(true)}>
            <span className="thumb add-thumb" aria-hidden="true"><Icon name="plus" /></span>
            <span className="mrow-txt">
              <span className="mrow-name">{t('add.title')}</span>
              <span className="mrow-meta">{t('add.sub')}</span>
            </span>
          </button>
        </div>
      </div>
      <div ref={supps}><SupplementCard data={data} update={update} date={date} quiet editing={suppEdit} onEditing={setSuppEdit} /></div>
      {openRow ? (
        <MealSheet
          title={openRow.log?.custom ? tc(openRow.log.custom.name) || t('other.unnamed') : tc(openRow.opt.name) || mealWhat(openRow.opt)}
          slotLine={`${label(openMeal.slot)} · ${openRow.time}`}
          opt={openRow.opt}
          custom={openRow.log?.custom || null}
          hideKcal={hideKcal}
          notes={openRow.notes}
          swapTo={`/meals/library?slot=${openMeal.slot}&date=${date}`}
          actions={openRow.actions}
          onAction={(id) => act(openMeal, openRow, id)}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {choosing ? (
        <Sheet title={t('add.title')} onClose={() => setChoosing(false)}>
          <div className="msheet-acts">
            {addChoices({ canRepeat }).map((id) => (
              <button key={id} type="button" className="msheet-act" onClick={() => choose(id)}>
                <Icon name={id === 'food' ? 'plus' : id === 'supplement' ? 'drop' : 'copy'} className="icon lead" />
                <span className="grow">
                  <span className="msheet-act-title">{id === 'repeat' ? t(date === today ? 'repeat.open' : 'repeat.openPast') : t(`add.${id}`)}</span>
                  {id === 'repeat' ? null : <span className="muted small msheet-act-sub">{t(`add.${id}Sub`)}</span>}
                </span>
                <Icon name="chev" className="icon chev" />
              </button>
            ))}
          </div>
        </Sheet>
      ) : null}
      {undo ? (
        <Toast className="undo-toast" role="status" ms={UNDO_MS} onDismiss={() => setUndo(null)}>
          {t('meals.otherCleared', { name: undo.name })}
          <button type="button" className="undo" onClick={() => { const u = undo; update((d) => D.setMeal(d, u.date, u.slot, u.changes)); setUndo(null); }}><Icon name="undo" className="icon" /> {t('workout.undo')}</button>
        </Toast>
      ) : null}
      {otherFor ? <OtherFoodSheet data={data} update={update} date={date} slot={otherFor} mealName={label(otherFor)} entry={custom[otherFor]} planned={(() => { const m = day.meals.find((x) => x.slot === otherFor); return m ? shownOption(m, picks[otherFor]) : null; })()} onClose={() => setOtherFor(null)} /> : null}
      {addFor ? <OtherFoodSheet data={data} update={update} date={date} slot={addFor} mealName={addFor === EXTRA_SLOT ? t('extra.slot') : label(addFor)} adding onClose={() => setAddFor(null)} /> : null}
      {repeating ? <RepeatDaySheet data={data} update={update} from={yesterday} to={date} slots={N.meal_slots} title={t(date === today ? 'repeat.open' : 'repeat.openPast')} label={(slot) => (slot === EXTRA_SLOT ? t('extra.slot') : label(slot))} nameOf={(m) => (m.custom ? m.custom.name || t('other.unnamed') : N.library?.find((x) => x.key === m.option_key)?.name || null)} hideKcal={hideKcal} onClose={() => setRepeating(false)} /> : null}
      {recipe ? <RecipeSheet mealKey={recipe.key} slot={recipe.slot} date={date} onClose={() => setRecipe(null)} /> : null}
    </div>
  );
}
