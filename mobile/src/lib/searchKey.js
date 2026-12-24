// One search match for exercise lists (red-team UX F3): "push up",
// "pushups", "rdl", "ohp", "db press", "curls" and "neutral grip" all find
// what a gym person means. Offline and small: lowercase, punctuation
// ignored, plural "s" dropped, a short alias list, words matched from
// their start.

const ALIASES = {
  __proto__: null, // so "constructor" is only a word
  rdl: 'romanian deadlift',
  sldl: 'stiff leg deadlift',
  ohp: 'overhead press',
  bss: 'bulgarian split squat',
  db: 'dumbbell',
  dumbell: 'dumbbell',
  bb: 'barbell',
  kb: 'kettlebell',
  ez: 'ez bar',
  ng: 'neutral grip',
  hg: 'hammer grip',
  tva: 'transverse abdominis',
  pushup: 'push up',
  pullup: 'pull up',
  chinup: 'chin up',
  situp: 'sit up',
  bw: 'bodyweight',
};

/** "squats" -> "squat", "crunches" -> "crunch"; "press" stays. */
function stem(w) {
  if (w.length > 4 && /(ch|sh|x|ss)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 2 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/** The words of a text as search sees them. */
export function searchWords(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
    .flatMap((w) => (ALIASES[w] || ALIASES[stem(w)] || w).split(' '))
    .map(stem);
}

const cache = new Map();
/** searchWords, remembered for the long lists (about 800 catalogue rows
 * are checked on every key press). */
function wordsOf(text) {
  let w = cache.get(text);
  if (!w) {
    if (cache.size > 4000) cache.clear();
    w = searchWords(text);
    cache.set(text, w);
  }
  return w;
}

/** Does `text` match the query? Every word of the query must start a word
 * of the text, or two neighbouring words run together, so "push up" and
 * "pushup" both find "Push-up", while "row" doesn't find "Narrow". */
export function matchesSearch(query, text) {
  const q = wordsOf(query);
  if (!q.length) return true;
  const t = wordsOf(text);
  return q.every((w) => t.some((x, i) => x.startsWith(w) || (i + 1 < t.length && (x + t[i + 1]).startsWith(w))));
}
