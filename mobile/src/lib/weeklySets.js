// The weekly set guide: 10-20 hard sets a week per muscle. A set counts 1
// for the exercise's main muscles and 0.5 for its helpers. The counting
// itself is muscleVolume.js's; tests in weeklySets.test.js.

export const GUIDE = { low: 10, high: 20 };
export const HELPER_SHARE = 0.5;

/** 'none' | 'low' | 'good' | 'high' against the 10-20 guide. */
export function band(sets) {
  if (!sets) return 'none';
  if (sets < GUIDE.low) return 'low';
  if (sets > GUIDE.high) return 'high';
  return 'good';
}
