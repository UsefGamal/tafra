// The one place that says which plan is running (E4-S1).
//
// Everything that asks "what's on today?", "what's in this session?" or
// "what did I change?" goes through activePlan(), never straight to
// content.training. From v2 the plan someone follows is a block in
// data.program.blocks with its own copy of the sessions and weekly
// schedule, so a later change to content/ can't quietly rewrite it. Data
// without a block (not yet migrated, or a test) falls back to the content.
import { todayISO } from './dates.js';
import { rotationFor } from './rotation.js';

export function activeBlock(data) {
  const program = data?.program;
  if (!program || !Array.isArray(program.blocks) || !program.blocks.length) return null;
  return program.blocks.find((b) => b.id === program.active_block) || program.blocks.find((b) => !b.ended_on) || null;
}

/** content.training, with the active block's sessions and weekly schedule.
 * In rotation mode it also carries `rotation` (lib/rotation.js), so
 * sessionKeyOn gives the next session in order instead of the weekday's. */
export function activePlan(data, content, today = todayISO()) {
  const plan = weeklyPlan(data, content);
  const rotation = rotationFor(data, plan, today);
  return rotation ? { ...plan, rotation } : plan;
}

function weeklyPlan(data, content) {
  const T = content.training;
  const block = activeBlock(data);
  if (!block) return T;
  // The ready-made routine the block came from gives its name, tempo and
  // glossary (one app for everyone: the starting plan's would be wrong).
  const tid = block.based_on || block.template_id; // a saved plan: the routine it came from
  const routine = tid && tid !== T.trainer_plan.id ? (T.routines || []).find((r) => r.id === tid) : null;
  return {
    ...T,
    program: block.sessions || T.program,
    trainer_plan: {
      ...T.trainer_plan,
      name: block.name || routine?.name || T.trainer_plan.name,
      tempo: routine?.tempo ?? T.trainer_plan.tempo,
      glossary: routine?.glossary || T.trainer_plan.glossary,
      schedule: block.schedule || T.trainer_plan.schedule,
    },
  };
}

/** The edits made to the running plan: { sessionKey: [exercise rows] }. */
export function planOverrides(data) {
  const block = activeBlock(data);
  if (block) return block.overrides || {};
  return data?.plan_overrides || {};
}

/** Store edits on the active block (or the v1 key when there is none). */
export function withPlanOverrides(data, overrides) {
  const block = activeBlock(data);
  if (!block) return { ...data, plan_overrides: overrides };
  return {
    ...data,
    program: {
      ...data.program,
      blocks: data.program.blocks.map((b) => (b === block ? { ...b, overrides } : b)),
    },
  };
}

// ── The weekly plan: which session goes on each weekday ─────────────────

/** The week the running block started from: its ready-made routine's
 * (content.training.routines), else the build's own plan. */
export function templateSchedule(block, content) {
  const T = content.training;
  if (block?.base_schedule) return block.base_schedule; // a saved plan's own week
  const routine = block && (T.routines || []).find((r) => r.id === block.template_id);
  return routine ? routine.schedule : T.trainer_plan.schedule;
}

export const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** Put `session` (a session key or 'rest') on `day` ('monday') every week.
 * Lives on the active block, so it survives updates. A change that would
 * leave no training day at all is refused (returns `data` unchanged). */
export function setWeekday(data, content, day, session) {
  const block = activeBlock(data);
  if (!block || !WEEKDAYS.includes(day)) return data;
  const current = block.schedule || templateSchedule(block, content);
  const schedule = WEEKDAYS.map((d) => {
    const entry = current.find((e) => e.day === d) || { day: d, plan_day: WEEKDAYS.indexOf(d) + 1, session: 'rest', cardio_after: null };
    return d === day ? { ...entry, session } : { ...entry };
  });
  if (schedule.every((e) => e.session === 'rest')) return data;
  return {
    ...data,
    program: { ...data.program, blocks: data.program.blocks.map((b) => (b === block ? { ...b, schedule } : b)) },
  };
}

/** The weekly plan back to the template's. */
export function resetWeek(data, content) {
  const block = activeBlock(data);
  if (!block) return data;
  const schedule = templateSchedule(block, content).map((d) => ({ ...d }));
  return {
    ...data,
    program: { ...data.program, blocks: data.program.blocks.map((b) => (b === block ? { ...b, schedule } : b)) },
  };
}

/** True when the weekly plan differs from the template's. */
export function isWeekEdited(data, content) {
  const block = activeBlock(data);
  if (!block?.schedule) return false;
  const base = templateSchedule(block, content);
  return WEEKDAYS.some((d) => (block.schedule.find((e) => e.day === d)?.session ?? 'rest') !== (base.find((e) => e.day === d)?.session ?? 'rest'));
}

/** Plan's one-line header (Home and Plan simplify): the plan name without
 * a day count the line already gives ("Full body, 3 days" -> "Full body"),
 * then days a week, minutes and the session time. */
export function planOverview({ name, days, min, time = null }, t) {
  const short = String(name || '').replace(new RegExp(`,\\s*${days} days?\\b`), '').trim();
  return [t('plan.overview', { name: short, days, min }), time].filter(Boolean).join(' · ');
}

// ── How weights go up for this plan (lib/progression.js RULES) ─────────

/** The running plan's progression rule; 'double' when none is set. */
export function planRule(data) {
  return activeBlock(data)?.progression || 'double';
}

/** Set the running plan's rule ('double' clears it back to the default). */
export function setPlanRule(data, rule) {
  const block = activeBlock(data);
  if (!block) return data;
  const blocks = data.program.blocks.map((b) => {
    if (b !== block) return b;
    const { progression, ...rest } = b;
    return rule && rule !== 'double' ? { ...rest, progression: rule } : rest;
  });
  return { ...data, program: { ...data.program, blocks } };
}
