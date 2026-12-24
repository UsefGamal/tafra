// Bodyweight moves that need something to hang from or lie on
// (content/catalogue_fixes.py). There is no weight to type, but without the
// thing they can't be done. Each value lists the equipment kinds in Settings
// that mean a gym which has it (content/generator_pool.py BAR_KINDS and
// BENCH_KINDS).

export const FIXTURES = {
  'pull-up bar': ['Machine', 'Cable', 'Other'],
  'dip bars': ['Machine', 'Cable', 'Other'],
  bench: ['Barbell', 'Machine', 'Other'],
};

/** Catalogue equipment that is your own body, with or without a fixture. */
export const isBodyKit = (equipment) => equipment === 'body only' || Object.hasOwn(FIXTURES, String(equipment));
