// Muscles finer than the six groups, and the angle an exercise works
// (E4-S16). free-exercise-db names 17 muscles and has one "shoulders" and
// no angles, so the deltoid heads and angles come from rules on the
// exercise name. Pure helpers; muscles.test.js holds the cases.
import { t, tc } from './i18n.js';

// group: the app's six groups (Library, Plan). shapes: body-map outlines.
export const MUSCLES = [
  { key: 'chest', label: 'Chest', group: 'Chest', shapes: ['chest-upper', 'chest'] },
  { key: 'lats', label: 'Lats', group: 'Back', shapes: ['lats'] },
  { key: 'middle back', label: 'Middle back', group: 'Back', shapes: ['upper-back', 'trapezius-mid'] },
  { key: 'lower back', label: 'Lower back', group: 'Back', shapes: ['lower-back'] },
  { key: 'traps', label: 'Traps', group: 'Back', shapes: ['trapezius', 'trapezius-mid'] },
  { key: 'front delts', label: 'Front delts', group: 'Shoulders', shapes: ['front-deltoids'] },
  { key: 'side delts', label: 'Side delts', group: 'Shoulders', shapes: ['side-deltoids'] },
  { key: 'rear delts', label: 'Rear delts', group: 'Shoulders', shapes: ['back-deltoids'] },
  { key: 'neck', label: 'Neck', group: 'Shoulders', shapes: ['neck'] },
  // Deep muscles: listed and counted, not drawn (they sit under the delts
  // and the quads). The catalogue tags neither, so names decide (musclesOf).
  { key: 'rotator cuff', label: 'Rotator cuff', group: 'Shoulders', shapes: [], deep: true },
  { key: 'biceps', label: 'Biceps', group: 'Arms', shapes: ['biceps-long', 'biceps-short', 'brachialis'] },
  { key: 'triceps', label: 'Triceps', group: 'Arms', shapes: ['triceps-lateral', 'triceps-long', 'triceps-medial'] },
  { key: 'forearms', label: 'Forearms', group: 'Arms', shapes: ['forearm'] },
  { key: 'abdominals', label: 'Abs', group: 'Core', shapes: ['abs'] },
  // free-exercise-db tags no obliques: twists, side planks and chops get
  // them from their name (musclesOf).
  { key: 'obliques', label: 'Obliques', group: 'Core', shapes: ['obliques'] },
  { key: 'quadriceps', label: 'Quads', group: 'Legs', shapes: ['quadriceps'] },
  { key: 'hip flexors', label: 'Hip flexors', group: 'Legs', shapes: [], deep: true },
  { key: 'hamstrings', label: 'Hamstrings', group: 'Legs', shapes: ['hamstring'] },
  { key: 'glutes', label: 'Glutes', group: 'Legs', shapes: ['gluteal'] },
  { key: 'calves', label: 'Calves', group: 'Legs', shapes: ['calves', 'soleus'] },
  { key: 'adductors', label: 'Inner thighs', group: 'Legs', shapes: ['adductor'] },
  { key: 'abductors', label: 'Outer thighs', group: 'Legs', shapes: ['hip-abductor'] },
  // No catalogue entry is tagged shins, so it has no Library chip.
  { key: 'shins', label: 'Shins', group: 'Legs', shapes: ['shins'], catalogue: false },
];

export const MUSCLE = Object.fromEntries(MUSCLES.map((m) => [m.key, m]));

export const ANGLES = {
  upper_chest: { label: 'Upper chest', muscle: 'chest' },
  mid_chest: { label: 'Middle chest', muscle: 'chest' },
  lower_chest: { label: 'Lower chest', muscle: 'chest' },
  biceps_long: { label: 'Biceps long head (outer)', muscle: 'biceps' },
  biceps_short: { label: 'Biceps short head (inner)', muscle: 'biceps' },
  brachialis: { label: 'Brachialis (arm thickness)', muscle: 'biceps' },
  triceps_long: { label: 'Triceps long head (overhead)', muscle: 'triceps' },
  triceps_lateral: { label: 'Triceps outer heads (pushdowns)', muscle: 'triceps' },
  triceps_all: { label: 'All triceps heads (close presses, dips)', muscle: 'triceps' },
  lats_width: { label: 'Back width (pull from above)', muscle: 'lats' },
  back_thickness: { label: 'Back thickness (rows)', muscle: 'middle back' },
};

// Where an angle sits on the body map: the part of one outline to light
// brightly (the rest of the muscle stays dim). Parts are cut from each
// outline's own box: top / middle / bottom, or inner / outer (toward or
// away from the body's midline); `also` names outlines lit whole with it. triceps_all lights the whole muscle.
export const REGION_OF = {
  upper_chest: { shape: 'chest', part: 'upper', also: ['chest-upper'] },
  mid_chest: { shape: 'chest', part: 'middle' },
  lower_chest: { shape: 'chest', part: 'bottom' },
  biceps_long: { shape: 'biceps-long', part: 'whole' },
  biceps_short: { shape: 'biceps-short', part: 'whole' },
  brachialis: { shape: 'biceps-long', part: 'bottom' },
  // The drawing has each head as its own outline: the biceps long (outer)
  // and short (inner) heads, the triceps lateral (outer) and long (inner).
  triceps_long: { shape: 'triceps-long', part: 'whole' },
  triceps_lateral: { shape: 'triceps-lateral', part: 'whole' },
  lats_width: { shape: 'lats', part: 'outer' },
  back_thickness: { shape: 'upper-back', part: 'whole' },
};

/** The clip box (x, y, width, height) for `part` of an outline whose
 * points are "x y x y …", in a figure whose midline is at x = `mid`. */
export function partBox(points, part, mid = 50) {
  const n = String(points).trim().split(/[\s,]+/).map(Number);
  const xs = n.filter((_, i) => i % 2 === 0);
  const ys = n.filter((_, i) => i % 2 === 1);
  const x0 = Math.min(...xs); const x1 = Math.max(...xs);
  const y0 = Math.min(...ys); const y1 = Math.max(...ys);
  const w = x1 - x0; const h = y1 - y0;
  const leftOfMid = (x0 + x1) / 2 < mid;
  const half = 0.55 * w;
  switch (part) {
    case 'upper': return { x: x0, y: y0, width: w, height: 0.4 * h };
    case 'top': return { x: x0, y: y0, width: w, height: 0.5 * h };
    case 'middle': return { x: x0, y: y0 + 0.28 * h, width: w, height: 0.47 * h };
    case 'bottom': return { x: x0, y: y0 + 0.55 * h, width: w, height: 0.45 * h };
    case 'outer': return { x: leftOfMid ? x0 : x1 - half, y: y0, width: half, height: h };
    case 'inner': return { x: leftOfMid ? x1 - half : x0, y: y0, width: half, height: h };
    default: return { x: x0, y: y0, width: w, height: h };
  }
}

/** Which outlines of a shape an angle lights: all of them, or per side of
 * the midline only the largest or smallest when a side has several. Returns
 * the indexes into `polys`. */
export function pickOutlines(polys, pick = null, mid = 50) {
  const all = polys.map((_, i) => i);
  if (!pick) return all;
  const box = (points) => partBox(points, 'whole', mid);
  const sides = [all.filter((i) => box(polys[i]).x + box(polys[i]).width / 2 < mid), all.filter((i) => box(polys[i]).x + box(polys[i]).width / 2 >= mid)];
  return sides.flatMap((side) => {
    if (side.length < 2) return side;
    const area = (i) => box(polys[i]).width * box(polys[i]).height;
    const sorted = [...side].sort((a, b) => area(a) - area(b));
    return [pick === 'smallest' ? sorted[0] : sorted[sorted.length - 1]];
  }).sort((a, b) => a - b);
}

/** Muscles and angle for one of our exercises: the hand-checked table
 * (content/exercise_targets.py) first, then rules on the catalogue entry
 * whose photos it shows. Null when neither knows it. */
export function targetFor(name, training, entry = null) {
  const own = training?.exercise_targets?.[name];
  if (own) return { main: own.main, helpers: own.helpers || [], angle: own.angle || null };
  if (!entry) return null;
  return { main: musclesOf(entry), helpers: helpersOf(entry), angle: angleOf(entry) };
}

// The six groups as coloured tags (TAG-1), in this order. Each has its own
// colour and shape, so the tag still reads without colour.
export const TAG_GROUPS = ['Legs', 'Chest', 'Back', 'Shoulders', 'Arms', 'Core'];

/** The groups a target's main muscles (or its angle's muscle) belong to,
 * each once, in TAG_GROUPS order. */
export function tagGroups(target) {
  if (!target) return [];
  const keys = target.angle && ANGLES[target.angle] ? [ANGLES[target.angle].muscle] : target.main || [];
  const groups = new Set(keys.map((k) => MUSCLE[k]?.group).filter(Boolean));
  return TAG_GROUPS.filter((g) => groups.has(g));
}

/** Short label for a target: the angle when there is one, else the muscles. */
export function targetLabel(target) {
  if (!target) return '';
  if (target.angle) return ANGLES[target.angle]?.label || '';
  return target.main.map((m) => tc(MUSCLE[m]?.label || m)).join(t('list.sep'));
}

const name = (entry) => String(entry?.name || '').toLowerCase();

/** Which deltoid head a shoulder exercise mainly works. */
export function deltOf(entry) {
  const n = name(entry);
  if (/rear|back fl|pull apart|reverse fl|reverse pec|reverse machine|face pull|bent[- ]over.*(raise|fly|lateral)|bent[- ]over.*delt|seated.*bent.*raise/.test(n)) return 'rear delts';
  if (/lateral|side raise|upright.*row|y[- ]raise|lu raise/.test(n)) return 'side delts';
  return 'front delts';
}

/** Does an ab exercise mainly work the obliques (twists, side work, chops)? */
export function obliqueMove(entry) {
  return /oblique|twist|side plank|side bend|side bridge|wood ?chop|windmill|bicycle|pallof|landmine 180|side jackknife|saxon/.test(name(entry));
}

/** Does a shoulder exercise mainly work the rotator cuff (rotations, Cuban
 * press, scaption)? */
export function rotatorMove(entry) {
  return /external rotation|internal rotation|rotator|shoulder rotation|cuban press|scaption/.test(name(entry)) && !/reverse fl/.test(name(entry));
}

/** Does a quads-tagged move mainly work the hip flexors (hip flexor
 * stretches, banded hip flexion)? */
export function hipFlexorMove(entry) {
  return /hip flex|psoas/.test(name(entry));
}

// Moves that lift the legs or drive the knees up, where the hip flexors
// help; and pulls that rotate the upper arm outward, where the cuff helps.
const HIP_FLEXOR_HELP = /leg raise|knee raise|leg lift|knee tuck|knee[- ]up|hanging pike|v[- ]?up|flutter|scissor|mountain climb|sit[- ]?up|jackknife|l[- ]sit|high knee/;
const CUFF_HELP = /face pull|pull apart|external rotation/;

const fine = (m, entry) => {
  if (m === 'shoulders') return [rotatorMove(entry) ? 'rotator cuff' : deltOf(entry)];
  if (m === 'abdominals' && obliqueMove(entry)) return ['obliques'];
  // "Hip flexor and quad stretch" keeps the quads too.
  if (m === 'quadriceps' && hipFlexorMove(entry)) return /quad/.test(name(entry)) ? ['hip flexors', 'quadriceps'] : ['hip flexors'];
  return [m];
};

/** The entry's main muscles, finer than the catalogue's. */
export function musclesOf(entry) {
  return [...new Set((entry?.primary || []).flatMap((m) => fine(m, entry)))];
}

/** Helper muscles; a muscle that is already a main one is left out. */
export function helpersOf(entry) {
  const main = new Set(musclesOf(entry));
  const out = (entry?.secondary || []).map((m) => (m === 'shoulders' ? (main.has('triceps') || main.has('chest') ? 'front delts' : deltOf(entry)) : m));
  if (HIP_FLEXOR_HELP.test(name(entry))) out.push('hip flexors');
  if (CUFF_HELP.test(name(entry))) out.push('rotator cuff');
  return [...new Set(out)].filter((m) => !main.has(m));
}

/** The angle a strength move works, or null when the name doesn't say. */
export function angleOf(entry) {
  const n = name(entry);
  const main = musclesOf(entry);
  const first = main[0];
  if (first === 'chest') {
    if (/incline/.test(n)) return 'upper_chest';
    if (/decline|dip/.test(n)) return 'lower_chest';
    if (/press|fly|flye|push[- ]?up|crossover|pec deck|squeeze/.test(n)) return 'mid_chest';
    return null;
  }
  if (first === 'biceps') {
    if (/hammer|reverse.*curl|zottman|cross[- ]body|pinwheel/.test(n)) return 'brachialis';
    if (/incline.*curl|curls? lying against an incline|curl over incline|drag curl|behind/.test(n)) return 'biceps_long';
    if (/preacher|concentration|spider|wide[- ]grip|scott|inner[- ]biceps|overhead cable curl|high cable curl/.test(n)) return 'biceps_short';
    return null;
  }
  if (first === 'triceps') {
    if (/push ?down|press ?down|kickback|kick back|bent[- ]over/.test(n)) return 'triceps_lateral';
    if (/overhead|french|skull|lying.*(extension|press)|jm press|tate|behind.*(head|neck)|(standing|seated|kneeling).*(extension|triceps press)|incline.*extension|decline.*extension/.test(n)) return 'triceps_long';
    if (/close[- ]grip|close triceps|dip|floor press|board press|pin press|bench press|body[- ]up/.test(n)) return 'triceps_all';
    return null;
  }
  if (first === 'lats' && /pull[- ]?up|chin|pulldown|pull down|pullover/.test(n)) return 'lats_width';
  if ((first === 'middle back' || first === 'lats') && /row/.test(n)) return 'back_thickness';
  return null;
}

/** Muscles in one of the app's six groups, in list order. */
export function musclesIn(group) {
  return MUSCLES.filter((m) => m.group === group && m.catalogue !== false);
}

/** Angles that belong to one muscle. */
export function anglesOf(muscle) {
  return Object.entries(ANGLES).filter(([, a]) => a.muscle === muscle).map(([key, a]) => ({ key, ...a }));
}

/** Short text for a list row: "Upper chest" or "Side delts, Triceps". */
export function targetText(entry) {
  const a = angleOf(entry);
  if (a) return ANGLES[a].label;
  return musclesOf(entry).map((m) => tc(MUSCLE[m]?.label || m)).join(t('list.sep'));
}

/** Main muscles a day's exercises hit, for the small day maps on Today and
 * Plan. `unknown`: exercises the table doesn't know (added from the Library),
 * which the caller lights by group. */
export function dayMuscles(exercises = [], training) {
  const muscles = new Set();
  const unknown = [];
  for (const ex of exercises) {
    const target = targetFor(ex.name, training);
    if (target) for (const m of target.main) muscles.add(m);
    else unknown.push(ex);
  }
  return { muscles: [...muscles], unknown };
}
