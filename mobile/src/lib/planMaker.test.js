import assert from 'node:assert/strict';
import test from 'node:test';

import { addDays } from './dates.js';
import { emptyData } from './data.js';
import { effectiveDay } from './planEdit.js';
import { activeBlock, activePlan, WEEKDAYS } from './plan.js';
import { COUNTED, dayName, daysFor, fewerDays, GOALS, makePlan, makePlans, moreMinutes, setsAWeek, startPlan } from './planMaker.js';
import { deleteSaved, savedRoutines } from './savedRoutines.js';
import { startRoutine } from './routines.js';
import { INJURY_AREAS, safeDay } from './safety.js';
import { content } from './testContent.js';
import { safeSession } from './madeWorkout.js';
import { BIG, CAPS, hasGear, makerContext, makeWorkout } from './workoutMaker.js';

const TODAY = '2026-12-24';
const T = content.training;
const KITS = [null, ['Dumbbell', 'Kettlebell & bands'], ['Dumbbell'], []];

function person({ level = 'intermediate', gates = {}, areas = [], birth = null, workouts = [] } = {}) {
  const d = emptyData(content);
  return {
    ...d, workouts,
    profile: { ...d.profile, ...(birth ? { date_of_birth: birth } : {}) },
    settings: { ...d.settings, training: { ...(d.settings?.training || {}), level } },
    safety: { ...d.safety, screen_version: 1, gates, injury_areas: areas },
  };
}
const ctxOf = (data) => makerContext({ data, training: activePlan(data, content, TODAY), today: TODAY });
const names = (plan) => plan.days.map((d) => d.exercises.map((x) => x.name));

test('every mix: fits the time, the equipment, the limits and the week', () => {
  const people = [
    ...['beginner', 'intermediate', 'expert'].map((level) => ({ level })),
    { gates: { pregnancy_safe: true, beginner_only: true } }, { gates: { needs_clearance: true } }, { birth: '2010-01-01' },
    ...INJURY_AREAS.map((a) => ({ areas: [a] })), { level: 'expert', areas: ['shoulder', 'knee'] },
  ];
  let made = 0;
  for (const who of people) {
    const data = person(who);
    const ctx = ctxOf(data);
    const cap = ctx.beginner ? CAPS.beginner : CAPS.other;
    for (const kit of KITS) for (const days of [2, 3, 4, 5]) for (const minutes of [20, 30, 45, 60]) for (const goal of GOALS) {
      const say = JSON.stringify({ who, kit, days, minutes, goal });
      const plan = makePlan(ctx, { days, minutes, goal, kit });
      if (plan.status !== 'ok') {
        assert.ok(['few_kit', 'few_limits', 'few_minutes'].includes(plan.status), `${plan.status} ${say}`);
        assert.ok(plan.status !== 'few_kit' || kit, say);
        continue;
      }
      made += 1;
      assert.equal(plan.days.length, Math.min(days, daysFor(ctx).at(-1)), say);
      const week = {};
      for (const d of plan.days) {
        assert.ok(d.minutes <= Math.min(minutes, ctx.limited ? 45 : 60), `too long ${say}`);
        assert.equal(new Set(d.exercises.map((x) => x.name)).size, d.exercises.length, say);
        assert.ok(!safeDay(data, { key: d.key, label: 'x', exercises: d.exercises }, TODAY, T.safety_swaps.swaps).safety_changes, `safeDay changed it ${say}`);
        const session = {};
        for (const p of d.picks) {
          assert.ok(!kit || hasGear(p.m, kit, T.maker), `${p.m.name} ${say}`);
          for (const g of p.m.main) { session[g] = (session[g] || 0) + p.sets; week[g] = (week[g] || 0) + p.sets; }
        }
        for (const [g, n] of Object.entries(session)) assert.ok(n <= cap.session || d.picks.filter((p) => p.m.main.includes(g)).some((p) => p.sets <= 2 || p.strong), `${g} ${n} in one day ${say}`);
      }
      // Small exercises never out-set the day's big lifts.
      for (const d of plan.days) {
        const of = (big) => d.picks.filter((p) => !p.strong && BIG.has(p.m.pattern) === big).map((p) => p.sets);
        assert.ok(Math.max(2, ...of(false)) <= Math.max(2, Math.min(9, ...of(true))), `small above big ${d.key} ${say}`);
      }
      // Moves at their fewest sets are all that may stay over.
      for (const g of COUNTED) assert.ok((week[g] || 0) <= cap.week || plan.days.every((d) => d.picks.every((p) => !p.m.main.includes(g) || p.sets <= 2 || p.strong)), `${g} ${week[g]} a week ${say}`);
    }
  }
  assert.ok(made > 1000, String(made));
});

test('a gym week at 45 to 60 minutes leaves no main muscle behind', () => {
  for (const level of ['beginner', 'intermediate', 'expert']) {
    const ctx = ctxOf(person({ level }));
    for (const days of [3, 4, 5]) {
      const plan = makePlan(ctx, { days, minutes: 60 });
      assert.deepEqual(plan.low, [], `${level} ${days}`);
    }
  }
  assert.ok(makePlan(ctxOf(person({ level: 'expert' })), { days: 2, minutes: 30 }).low.includes('chest'));
});

test('in a gym at 45 minutes every muscle gets direct sets, also on two days', () => {
  for (const level of ['beginner', 'intermediate', 'expert']) for (const days of [2, 3, 4, 5]) {
    const plan = makePlan(ctxOf(person({ level })), { days });
    assert.deepEqual(plan.low.filter((g) => plan.sets[g] < 2), [], `${level} ${days}: ${JSON.stringify(plan.sets)}`);
  }
});

test('beginners, easier training and under 18: three days at most, never two in a row', () => {
  for (const who of [{ level: 'beginner' }, { gates: { beginner_only: true } }, { birth: '2010-01-01' }]) {
    const ctx = ctxOf(person(who));
    assert.deepEqual(daysFor(ctx), [2, 3]);
    const at = makePlan(ctx, { days: 5 }).days.map((d) => WEEKDAYS.indexOf(d.weekday)).sort((a, b) => a - b);
    assert.equal(at.length, 3);
    at.forEach((x, i) => assert.notEqual((at[(i + 1) % 3] - x + 7) % 7, 1));
  }
});

test('three full body days: two chest presses and one shoulder press', () => {
  const kind = new Map(T.maker.pool.map((m) => [m.name, m.pattern]));
  const push = names(makePlan(ctxOf(person()), { days: 3 })).map((day) => kind.get(day[1]));
  assert.deepEqual(push.sort(), ['push_h', 'push_h', 'push_v']);
});

test('the same choices give the same week; another try gives another', () => {
  const ctx = ctxOf(person());
  assert.deepEqual(names(makePlan(ctx, {})), names(makePlan(ctx, {})));
  assert.ok(makePlans(ctx).length > 1);
});

test('Get stronger: heavy sets only on lifts logged here four times lately, never for beginners', () => {
  const plain = person();
  assert.equal(makePlan(ctxOf(plain), { goal: 'strong' }).strong, 0);
  const id = plain.exercises.find((e) => e.name === 'Bench Press').id;
  const log = (imported) => [3, 10, 17, 24].map((n, i) => ({ id: 900 + i, log_date: addDays(TODAY, -n), workout_type: 'gym', finished_at: 'x', imported, sets: [{ id: 9000 + i, exercise_id: id, set_number: 1, reps: 6, weight_kg: 60 }], checklist_items: [] }));
  const plan = makePlan(ctxOf({ ...plain, workouts: log(false) }), { goal: 'strong', minutes: 60, days: 3 });
  const heavy = plan.days.flatMap((d) => d.exercises).filter((x) => x.reps === '4-6');
  assert.ok(plan.strong >= 1);
  assert.equal(heavy.length, plan.strong);
  for (const x of heavy) assert.deepEqual([x.name, x.sets, x.rest_sec], ['Bench Press', 4, 180]);
  assert.equal(makePlan(ctxOf({ ...plain, workouts: log(true) }), { goal: 'strong', minutes: 60 }).strong, 0);
  assert.equal(makePlan(ctxOf({ ...person({ level: 'beginner' }), workouts: log(false) }), { goal: 'strong', minutes: 60 }).strong, 0);
});

const lifts = (data) => [2, 9, 16, 23, 30].map((n, i) => ({ id: 800 + i, log_date: addDays(TODAY, -n), workout_type: 'gym', finished_at: 'x', checklist_items: [], sets: data.exercises.map((e, k) => ({ id: 80000 + i * 1000 + k, exercise_id: e.id, set_number: 1, reps: 6, weight_kg: 40 })) }));
const start = (data, plan, extra = {}) => startPlan(data, content, plan, { today: TODAY, name: `Made for you, ${plan.days.length} days`, labelOf: (k) => k, level: 'intermediate', frame: T.maker.session, ...extra });
const running = (data) => startRoutine(data, content, T.routines[0].id, addDays(TODAY, -30));

test('Get stronger makes room for the heavy sets, or says it is the time', () => {
  const data = person();
  const ctx = ctxOf({ ...data, workouts: lifts(data) });
  for (const days of [2, 3, 4, 5]) {
    const plan = makePlan(ctx, { goal: 'strong', days, minutes: 45 });
    assert.ok(plan.strong >= 1, `${days} days`);
    assert.equal(plan.days.flatMap((d) => d.exercises).filter((x) => x.reps === '4-6').length, plan.strong, `${days} days`);
    for (const d of plan.days) { assert.ok(d.minutes <= 45); assert.ok(d.exercises.length >= 4); }
  }
  const short = makePlan(ctx, { goal: 'strong', days: 2, minutes: 20 });
  assert.ok(short.known > 0);
});

test('heavy sets stay in the plan that asked: not in the next one, and gone when a limit is switched on', () => {
  const data = running(person());
  const strong = makePlan(ctxOf({ ...data, workouts: lifts(data) }), { goal: 'strong', days: 4, minutes: 60 });
  assert.ok(strong.strong > 0);
  const d = start({ ...data, workouts: lifts(data) }, strong);
  const reps = (p) => p.days.flatMap((x) => x.exercises).map((x) => x.reps);
  assert.ok(!reps(makePlan(ctxOf(d), { goal: 'general', days: 4, minutes: 60 })).includes('4-6'));
  assert.ok(!makeWorkout(ctxOf(d), { focus: 'lower', minutes: 60, anyway: true }).day?.exercises.some((x) => x.reps === '4-6'));
  for (const gates of [{ pregnancy_safe: true, beginner_only: true }, { needs_clearance: true }, { nursing_extra: true }]) {
    const now = { ...d, safety: { ...d.safety, gates, recent_birth: undefined } };
    const training = activePlan(now, content, TODAY);
    const barbell = new Set(T.maker.pool.filter((m) => m.needs.includes('Barbell')).map((m) => m.name));
    for (const s of activeBlock(now).sessions) {
      const day = safeSession(now, effectiveDay(s.key, training, now), TODAY, T);
      for (const x of day.exercises) {
        assert.ok(x.reps !== '4-6' && !barbell.has(x.name) && Number(x.sets) <= 3, `${JSON.stringify(gates)} ${x.name} ${x.sets}x${x.reps}`);
        assert.ok(x.rest_sec < 180, x.name);
      }
    }
  }
});

test('general fitness asks for fewer sets than building muscle', () => {
  const total = (goal) => Object.values(makePlan(ctxOf(person({ level: 'expert' })), { goal, days: 4, minutes: 60 }).sets).reduce((a, b) => a + b, 0);
  assert.ok(total('general') < total('muscle'));
});

test('too little equipment for five days: the most days that work are offered', () => {
  const ctx = ctxOf(person());
  assert.equal(makePlan(ctx, { days: 5, kit: [] }).status, 'few_kit');
  assert.equal(fewerDays(ctx, { days: 5, kit: [] }), 4);
  assert.equal(fewerDays(ctx, { days: 2, kit: [] }), null);
  assert.equal(makePlan(ctx, { days: 4, minutes: 20 }).status, 'few_minutes');
  assert.equal(moreMinutes(ctx, { days: 4, minutes: 20 }), 30);
  assert.equal(moreMinutes(ctx, { days: 4, minutes: 60 }), null);
});

test('a muscle left out is named, and more time is only offered when it helps', () => {
  const short = makePlan(ctxOf(person({ level: 'beginner' })), { days: 2, minutes: 30 });
  assert.equal(short.sets.shoulders, 0);
  assert.ok(short.low.includes('shoulders') && short.canAdd);
  const none = makePlan(ctxOf(person()), { days: 3, kit: [] });
  assert.ok(none.low.includes('biceps') && !none.canAdd);
  const knee = makePlan(ctxOf(person({ areas: ['knee'] })), { days: 3 });
  assert.ok(knee.low.includes('quads') && !knee.canAdd);
});

test('kept once: the same week again, or another before the first was used', () => {
  const data = running(person());
  const ctx = ctxOf(data);
  const four = makePlan(ctx, { days: 4 });
  const three = makePlan(ctx, { days: 3 });
  const other = makePlan(ctx, { days: 3, minutes: 60 });
  let d = start(data, four);
  assert.equal(start(d, four), d);
  d = start(d, three); // the first was never trained
  const made = (x) => savedRoutines(x).filter((s) => s.made).map((s) => s.name);
  assert.deepEqual(made(d), ['Made for you, 3 days']);
  assert.equal(activeBlock(d).template_id, savedRoutines(d).find((s) => s.made).id);
  // Trained once: it stays, and the next one gets a number.
  d = { ...d, workouts: [{ id: 1, block_id: activeBlock(d).id, log_date: TODAY, workout_type: 'gym', sets: [], checklist_items: [] }] };
  d = start(d, other);
  assert.deepEqual(made(d), ['Made for you, 3 days', 'Made for you, 3 days (2)']);
  // The first week again: that one is started, not copied.
  d = start(d, three);
  assert.equal(activeBlock(d).name, 'Made for you, 3 days');
  assert.equal(made(d).length, 2);
});

test('new exercises reach the Library with their equipment', () => {
  const data = person();
  const plan = makePlan(ctxOf(data), { days: 3, kit: ['Dumbbell', 'Kettlebell & bands'] });
  const d = start(running(data), plan, { equipmentOf: () => 'Dumbbell' });
  for (const x of plan.days.flatMap((y) => y.exercises)) assert.ok(d.exercises.find((e) => e.name === x.name).equipment, x.name);
});

test('no safety check yet: no plan', () => {
  const d = person();
  const plan = makePlan({ ...ctxOf(d), needsCheck: true });
  assert.equal(plan.status, 'needs_check');
  assert.equal(startPlan(d, content, plan, { today: TODAY, name: 'x', labelOf: (k) => k, level: 'beginner' }), d);
});

test('names: a letter only when two days are alike', () => {
  assert.deepEqual(dayName('full_b', ['full_a', 'full_b']), { key: 'build.day.full', letter: 'B' });
  assert.deepEqual(dayName('upper_a', ['upper_a', 'lower_a', 'push', 'pull', 'lower_b']), { key: 'build.day.upper', letter: '' });
  assert.deepEqual(dayName('push', ['push', 'pull']), { key: 'build.day.push', letter: '' });
});

test('using it: kept with Your plans, running from today, each day as shown', () => {
  let d = startRoutine(person(), content, T.routines[0].id, addDays(TODAY, -30));
  const before = structuredClone(d);
  const use = (data, days) => {
    const plan = makePlan(ctxOf(data), { days });
    return { plan, data: startPlan(data, content, plan, { today: TODAY, name: `Made for you, ${days} days`, labelOf: (k) => k, level: 'intermediate', frame: T.maker.session }) };
  };
  const one = use(d, 4);
  assert.deepEqual(d, before, 'the data given is not changed');
  d = one.data;
  const block = activeBlock(d);
  assert.equal(block.template_id, 'saved_1');
  assert.equal(block.started_on, TODAY);
  assert.equal(d.program.blocks.length, before.program.blocks.length + 1);
  const training = activePlan(d, content, TODAY);
  for (const day of one.plan.days) {
    const key = block.schedule.find((e) => e.day === day.weekday).session;
    assert.equal(key, `p1_${day.key}`);
    const shown = effectiveDay(key, training, d);
    assert.deepEqual(shown.exercises.map((x) => [x.name, x.sets, x.reps]), day.exercises.map((x) => [x.name, x.sets, x.reps]));
    assert.ok(shown.exercises.every((x) => d.exercises.some((e) => e.name === x.name)), 'can be logged');
  }
  assert.equal(block.schedule.filter((e) => e.session === 'rest').length, 3);
  // The level comes along, so the next plan isn't a beginner's.
  const noLevel = { ...d, settings: { ...d.settings, training: { ...d.settings.training, level: null } } };
  assert.equal(ctxOf(noLevel).level, 'intermediate');
  // A second plan has keys and an id of its own, also after the first is deleted.
  const two = use(deleteSaved(d, 'saved_1'), 3).data;
  assert.equal(activeBlock(two).template_id, 'saved_2');
  assert.ok(activeBlock(two).sessions.some((s) => s.key === 'p2_full_a'));
  assert.ok(savedRoutines(two).some((s) => s.id === 'saved_2'));
});

test('helpers count half, and shoulders only direct sets', () => {
  const sets = setsAWeek([{ picks: [{ sets: 4, m: { main: ['chest'], helpers: ['triceps', 'shoulders'] } }, { sets: 2, m: { main: ['shoulders'], helpers: ['triceps'] } }] }]);
  assert.deepEqual([sets.chest, sets.triceps, sets.shoulders], [4, 3, 2]);
});
