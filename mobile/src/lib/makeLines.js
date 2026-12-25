// The words around a made workout (views/MakeWorkout.jsx): its name, the one
// line on why, and what to say and offer when no workout came out. Pure:
// text comes back as { key, vars } for t(). makeLines.test.js.
import { t, tc } from './i18n.js';
import { currentGymId, gymList, withGym } from './gyms.js';
import { ownedKinds } from './equipment.js';
import { GROUP16 } from './muscleGroups.js';
import { MINUTES, LIMITED_MINUTES } from './workoutMaker.js';

export const FOCUSES = ['best', 'full', 'upper', 'lower'];

const AREAS = new Set(['shoulder', 'elbow_wrist', 'lower_back', 'hip', 'knee', 'ankle']);
const groupList = (groups) => [...new Set((groups || []).map((g) => tc(GROUP16[g]?.label || g)))].join(t('list.sep'));

/** "Upper body", or the muscles picked: "Chest and Back". */
export function madeName({ focus, muscles = [] }, tr) {
  if (muscles.length) return muscles.map((m) => (tr === t ? tc(m) : m)).join(tr('recovery.and'));
  return tr(`make.focus.${focus}`);
}

/** How far the muscle that is furthest behind has come: { group, done, aim,
 * own }. `own`: only its own exercises count, not the presses and rows. */
export function behindLine({ group, done, aim, own }) {
  return { key: own ? 'make.behindOwn' : 'make.behind', vars: { group: groupList([group]), done, aim } };
}

/** The line under the name, or null. Being short of the time asked or of
 * moves says more than why these muscles, so it goes first. */
export function sessionLine(result) {
  if (!result?.day) return null;
  if (result.fewByLimits) return { key: 'make.fewMoves', vars: { n: result.picks.length } };
  if (result.status === 'short') return { key: 'make.short', vars: {} };
  const w = result.why;
  if (!w) return null;
  if (w.key === 'light') return { key: 'make.why.light', vars: { list: groupList(w.groups) } };
  if (w.key === 'yesterday' || w.key === 'recent') return { key: `make.why.${w.key}.${w.worked}`, vars: {} };
  if (w.key === 'low') return behindLine(w);
  if (w.key === 'easy') return { key: 'make.why.easy', vars: { label: w.label } };
  if (w.key === 'tomorrow') return { key: 'make.why.tomorrow', vars: { label: w.label } };
  return { key: 'make.why.balanced', vars: {} };
}

/** Why one exercise is in it. `date` is a formatted day. */
export function moveLine(why, date = '') {
  if (why.key === 'plan') return { key: 'make.move.plan', vars: {} };
  if (why.key === 'recent') return { key: 'make.move.recent', vars: { date } };
  if (why.key === 'limit') {
    if (AREAS.has(why.limit)) return { key: `make.move.easier.${why.limit}`, vars: {} };
    return { key: why.limit === 'impact' ? 'make.move.noJump' : 'make.move.pregnancy', vars: {} };
  }
  return { key: 'make.move.works', vars: { list: groupList(why.groups) } };
}

/** No workout: what to say, and what to offer, best first. Actions:
 * 'anyway' | 'recovery' | 'longer' | 'equipment' | 'best' | 'full'. */
export function emptyState(result, { best = false } = {}) {
  const { status, focus, canForce } = result;
  const other = best ? [] : [focus === 'full' ? 'best' : 'full'];
  switch (status) {
    case 'rest_today': return { key: 'make.none.rest', actions: ['recovery'] };
    case 'recovering': return { key: 'make.none.recovering', actions: ['recovery', ...(canForce ? ['anyway'] : [])] };
    case 'enough_week': return { key: 'make.none.week', actions: ['recovery', ...other] };
    case 'few_minutes': return { key: 'make.none.minutes', actions: ['longer', ...other] };
    case 'few_kit': return { key: best ? 'make.none.kitBest' : 'make.none.kit', actions: ['equipment', ...other] };
    case 'needs_check': return { key: 'make.none.check', actions: [] };
    default: return { key: best ? 'make.none.limitsBest' : 'make.none.limits', actions: [...other, 'recovery'] };
  }
}

/** The times on offer: 60 minutes only without the easier-training limits. */
export const timesFor = (limited) => MINUTES.filter((m) => !limited || m <= LIMITED_MINUTES);

/** Today's equipment choices: each gym (or "My equipment"), dumbbells and
 * bands, nothing. `kinds` is null for a full gym. Never saved to Settings. */
export function kitChoices(stored, tr) {
  const gyms = gymList(stored);
  const now = currentGymId(stored);
  const own = [...gyms].sort((a, b) => Number(b.id === now) - Number(a.id === now)).map((g) => ({
    id: `gym:${g.id}`,
    label: gyms.length > 1 ? g.name || tr('gym.main') : tr('make.kit.mine'),
    kinds: ownedKinds(withGym({ ...stored, gym_id: g.id })),
  }));
  return [
    ...own,
    { id: 'dumbbells', label: tr('make.kit.dumbbells'), kinds: ['Dumbbell', 'Kettlebell & bands'] },
    { id: 'none', label: tr('make.kit.none'), kinds: [] },
  ];
}
