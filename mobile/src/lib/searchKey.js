// One search match for exercise lists (red-team UX F3): "push up",
// "pushups", "rdl", "ohp", "db press", "curls" and "neutral grip" all find
// what a gym person means. Offline and small: lowercase, punctuation
// ignored, plural "s" dropped, a short alias list, words matched from
// their start.

import { westernDigits } from './digits.js';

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

/** One spelling per word: accents and Arabic vowel marks go, and the Arabic
 * letters people type in place of each other become one (أ إ آ ا, ى ي, ة ه,
 * and the Persian ی ک). NFKD splits أ into ا and its hamza, and é into e and
 * its accent, so taking the marks away folds both. */
export function fold(text) {
  return westernDigits(text).normalize('NFKD')
    .replace(/\u0640|(?=[\p{Script=Arabic}\p{Script=Inherited}])\p{Mn}/gu, '')
    .normalize('NFC').toLowerCase()
    .replace(/\u0671/g, '\u0627').replace(/[\u0649\u06CC]/g, '\u064A').replace(/\u0629/g, '\u0647').replace(/\u06A9/g, '\u0643');
}

/** "الضغط", "بالدمبل", "للصدر" -> "ضغط", "دمبل", "صدر" (the, with the, for
 * the), when three letters or more are left. */
const noArticle = (w) => w.replace(/^(?:[\u0648\u0628\u0641\u0643]?\u0627\u0644|\u0644\u0644)(?=...)/, '');

/** The words of a text as search sees them, in any alphabet. A text with
 * none ("", "!!") gives []: two texts with no words are not a match, so code
 * that compares names by their words must not match on []. */
export function searchWords(text) {
  return fold(text || '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean)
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
  // Nothing typed shows the whole list; "!!" is something typed, and finds nothing.
  if (!q.length) return !String(query ?? '').trim();
  const t = wordsOf(text);
  return q.every((w) => t.some((x, i) => x.startsWith(w) || noArticle(x).startsWith(noArticle(w)) || (i + 1 < t.length && (x + t[i + 1]).startsWith(w))));
}
