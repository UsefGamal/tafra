// Is this exercise allowed for this person's limits and level? (audit C-F1
// to C-F3, Q63-64, 8 Dec 2026.) One answer for any exercise: a plan name
// ("Back Squat") or a catalogue entry ("Hack Squat"), so every place that
// offers or makes a swap (Build a session, the Workout swap sheet, Plan >
// Edit, My routine, the Intervals list) keeps the same limits as the plan.
//
// A plan name is judged by content/safety_swaps.py: swapped there means
// not allowed, listed in FINE means reviewed and allowed. Anything else (a
// catalogue entry, a progression step, a name the person typed) is judged
// by the patterns below, on its name and the catalogue's muscles and
// category. The patterns follow the tables' rules:
//   pregnancy    nothing flat on the back or belly, no crunches, nothing
//                hanging or head down, steadier balance, no jumps, no
//                heavy load on the spine
//   impact       no jumps, hops, bounds or plyometrics ("No jumping")
//   knee, ankle  no jumps, and no squats, lunges, step-ups (knee) or calf,
//                running and lunge work (ankle)
//                (exercise bikes and rowing machines stay for a knee)
//   hip, lower_back, shoulder, elbow_wrist  the moves that load that spot;
//                shoulder and elbow_wrist also lose jumps that land on
//                the hands (plyo push-ups)
// A name typed in Arabic is read in English first (arabicMoves.js).
// Stretches are not loaded, so injuries leave them alone; pregnancy still
// checks them (lying stretches).
//
// Level: an expert move is never offered to a beginner, nor while the
// beginner_only limit is on. Other moves above the person's level stay,
// labelled "Advanced" (levels.js). Pure; exerciseSafety.test.js.
import { inEnglish } from './arabicMoves.js';
import { fold } from './searchKey.js';
import { gateOn, recentBirth, swapLimits } from './safety.js';

// "Split Squats" is the catalogue's own entry, whose steps jump.
const JUMP = /jump|^split squats$|\bhops?\b|hopping|\bbound|plyo|burpee|skater|butt kick|skipping|split squat jump|tuck jump|star jump/i;
const BAD_KIND = new Set(['olympic weightlifting', 'strongman']);

// The reviewed moves by their Arabic name in one spelling (أ or ا, ة or ه).
const folded = new WeakMap();
function byFolded(arabic) {
  if (!arabic) return {};
  if (!folded.has(arabic)) folded.set(arabic, Object.fromEntries(Object.entries(arabic).map(([shown, name]) => [fold(shown), name])));
  return folded.get(arabic);
}

const has = (entry, muscle) => (entry?.primary || []).includes(muscle);
const isStretch = (entry) => entry?.category === 'stretching';
// The catalogue's own steps say "lie back on a flat bench", "lie face
// down": a lying move whatever its name. Incline presses and push-ups are
// reviewed as fine in content, so they don't count here; an incline row
// or pull is lying face down on the bench, so it still does.
const steps = (entry) => (entry?.instructions || []).join(' ');
const LIES = /\b(lie|lying|lay)\b[^.]{0,40}\b(back|bench|floor|flat|face down|stomach|mat)\b|on your back|face.down|prone|supine/i;
const liesDown = (n, entry) => (!/incline|push.?up/i.test(n) || /row|pull/i.test(n)) && LIES.test(steps(entry));
// Bent over with nothing to lean on, or hanging from a bar, by the
// catalogue's own steps (Two-Arm Kettlebell Row, Bodyweight Mid Row).
const bentOrHanging = (entry) => {
  const s = steps(entry);
  return (/\bbend(ing)? over\b|\bbent over\b/i.test(s) && !/bench/i.test(s))
    || /hanging position|from a hang\b|pull-?up (bar|apparatus)|chin-?up bar/i.test(s);
};
// Exercise bikes, rowing machines and cross-trainers: steady, no impact,
// what content swaps Easy Run to for a knee.
const easyCardio = (n, e) => e?.category === 'cardio' && /bik|cycl|row|elliptical/i.test(n);
const jumpy = (n, entry) => JUMP.test(n) || entry?.category === 'plyometrics' || entry?.category === 'olympic weightlifting';
// A jump that lands on the hands: plyo and clap push-ups, depth jumps
// into a push-up (for a shoulder, elbow or wrist).
const handJump = (n, e) => jumpy(n, e) && (/push.?up|press|clap|handstand/i.test(n) || ['chest', 'shoulders', 'triceps'].some((m) => has(e, m)));

// Each limit's check on a name not reviewed in content: true = not allowed.
const RULES = {
  impact: (n, e) => jumpy(n, e),
  pregnancy: (n, e) => jumpy(n, e) || BAD_KIND.has(e?.category) || liesDown(n, e) || bentOrHanging(e)
    || /lying|supine|prone|bench press|floor press|crunch|sit.?up|v.?up|jack.?knife|hollow|dead ?bug|flutter|leg lift|bridge|hip thrust|pullover|skull|decline|hyperextension|back extension|superman|mountain climber|russian twist|ab roll|roll.?out|toes.?to.?bar|hanging|inverted|handstand|headstand|pike|scissor|bicycle|windshield|good morning|swing|\bclean|snatch|jerk|lunge|split squat|pistol|single.?leg|one.?leg|nordic|glute.?ham|reverse hyper|renegade|press sit|floor press|board press|chain press|jm press|neck press|tate press|bottoms up|cocoon|otis|bent.?over|t-bar|long bar|rack pull|push press|high pull(?!ey)|overhead.*squat|thruster|incline (bench )?(row|pull)|chest.?supported|pull.?ups?\b|chin.?ups?\b|\bchins?\b(?! to)|muscle.?up/i.test(n)
    || (/plank/i.test(n) && !/side|bear/i.test(n))
    || (/deadlift/i.test(n) && !/romanian|stiff/i.test(n))
    || (/\bfly|flye/i.test(n) && !/incline|cable|machine|butterfly|standing|seated|rear|reverse|bent/i.test(n))
    || ((e?.equipment === 'barbell' || /smith/i.test(n)) && /squat|overhead|military|shoulder press|\brows?\b/i.test(n))
    || (has(e, 'abdominals') && !isStretch(e) && !/pallof|side|bird dog|bear|woodchop|wood chop|standing/i.test(n)),
  knee: (n, e) => jumpy(n, e)
    || (!isStretch(e) && !easyCardio(n, e) && (has(e, 'quadriceps') || /squat|lunge|step.?up|pistol|leg press|leg extension|sissy|split|wall sit|nordic|glute.?ham/i.test(n))),
  ankle: (n, e) => jumpy(n, e)
    || (!isStretch(e) && (has(e, 'calves') || /lunge|split squat|step.?up|\brun|running|sprint|jog|treadmill|stair|step ?mill|calf|sled|prowler|farmer|carry|agility|shuffle/i.test(n))),
  hip: (n, e) => jumpy(n, e) || BAD_KIND.has(e?.category)
    || (!isStretch(e) && (has(e, 'adductors') || has(e, 'abductors') || /deadlift|good morning|lunge|split|step.?up|squat|pistol|abduct|adduct|hip thrust|swing|sumo|side.?lying leg|copenhagen|thruster/i.test(n))),
  lower_back: (n, e) => BAD_KIND.has(e?.category)
    || (!isStretch(e) && (has(e, 'lower back') || /deadlift|good morning|hyperextension|back extension|bent.?over|t-bar|pendlay|swing|\bclean|snatch|jerk|overhead press|military|push press|superman|atlas|rack pull|reverse hyper|renegade|get.?up|weighted squat|front squat/i.test(n)))
    || ((e?.equipment === 'barbell' || /smith/i.test(n)) && /squat|lunge|row/i.test(n)),
  shoulder: (n, e) => BAD_KIND.has(e?.category) || handJump(n, e)
    || (!isStretch(e) && has(e, 'shoulders') && e?.force === 'push')
    || (!isStretch(e) && /parallel bars|bent press|cuban press|turkish get|halo|overhead|military|shoulder press|push press|behind the neck|arnold|handstand|pike|\bdips?\b|upright row|snatch|jerk|pull.?up|chin.?up|\bchins?\b(?! to)|muscle.?up|pullover|\bfly|flye|front raise|lateral raise|bench press|chain press|board press|pin press|guillotine|neck press|decline|kipping|hanging|floor press|landmine press|wall walk/i.test(n)),
  elbow_wrist: (n, e) => BAD_KIND.has(e?.category) || handJump(n, e)
    || (!isStretch(e) && (
      (/curl/i.test(n) && !/leg|hamstring|nordic|glute|hammer/i.test(n))
      || (has(e, 'biceps') && !/hammer/i.test(n))
      || (has(e, 'triceps') && !/pushdown|push-down/i.test(n))
      || has(e, 'forearms')
      || /skull|french press|pull.?up|chin.?up|\bchins?\b(?! to)|muscle.?up|\bdips?\b|bench press|close.?grip|handstand|planche|wrist|kickback|hanging|farmer|bent.?over.*row|long bar row|upright row|renegade|\bclean|snatch/i.test(n))),
};

/** The person's rules, worked out once for a screen: the limits that are
 * on (safety.js swapLimits), whether expert moves are off (beginner level
 * or the beginner_only limit), and content's training.safety_swaps
 * ({ swaps, fine }). `level` is trainingSettings(data).level. */
export function safetyRules(data, today, safetySwaps, level = null) {
  const birth = recentBirth(data, today) !== 'no';
  return {
    limits: swapLimits(data, today),
    beginner: level === 'beginner' || birth || gateOn(data, 'beginner_only', today),
    // The first 12 weeks after a birth: no plank, no crunch.
    never: birth ? safetySwaps?.after_birth || [] : [],
    swaps: safetySwaps?.swaps || {},
    fine: safetySwaps?.fine || {},
    arabic: byFolded(safetySwaps?.arabic),
  };
}

/** Why the exercise `typed` isn't allowed for these rules: the limit ('pregnancy',
 * 'knee', 'impact'...), 'level' for an expert move a beginner shouldn't
 * get, or null when it is allowed. `entry` is its catalogue entry, when
 * there is one (muscles, category, level). */
export function blockedBy(rules, typed, entry = null) {
  if (!rules || !typed) return null;
  const name = rules.arabic?.[fold(typed.trim())] || typed;
  if (rules.never?.includes(name)) return 'level';
  for (const why of rules.limits) {
    if (rules.swaps[why]?.[name]) return why;
    if ((rules.fine[why] || []).includes(name)) continue;
    if (RULES[why]?.(inEnglish(name), entry)) return why;
  }
  if (rules.beginner && entry?.level === 'expert') return 'level';
  return null;
}

/** Is `name` (with its catalogue entry, if any) allowed? */
export function allowedFor(rules, name, entry = null) {
  return !blockedBy(rules, name, entry);
}
