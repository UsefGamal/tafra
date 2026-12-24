// The workout being put together on /plan/make, so going to a recovery
// session and back, or an Undo right after Start, doesn't lose it. In memory
// only: nothing is kept until Start or Save (lib/madeWorkout.js).
let kept = { sig: null, draft: null };

/** The draft left behind, when `sig` (the day and what was trained) is still the same. */
export const keptDraft = (sig) => (kept.sig === sig ? kept.draft : null);

export function keepDraft(sig, draft) {
  kept = { sig, draft };
}
