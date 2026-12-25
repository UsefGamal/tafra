// Arabic for plan text made of parts, so "8-12 per leg", "Cat-cow, 45s" and
// "Chest and Back" don't each need a line in content/i18n/ar.json. `look`
// finds a whole text's translation, or null. Anything not understood gives
// null, and the English shows.

/** @type {[RegExp, string][]} */
const UNITS = [
  [/^(?:per|each|\/)\s*side$/i, 'لكل جهة'],
  [/^(?:per|each|\/)\s*leg$/i, 'لكل رجل'],
  [/^(?:per|each|\/)\s*arm$/i, 'لكل ذراع'],
  [/^each way$/i, 'في كل اتجاه'],
];
const MONTHS = { __proto__: null, Jan: 'يناير', Feb: 'فبراير', Mar: 'مارس', Apr: 'أبريل', May: 'مايو', Jun: 'يونيو', Jul: 'يوليو', Aug: 'أغسطس', Sep: 'سبتمبر', Oct: 'أكتوبر', Nov: 'نوفمبر', Dec: 'ديسمبر' };
const LETTERS = { __proto__: null, A: 'أ', B: 'ب', C: 'ج', D: 'د', E: 'هـ', F: 'و', G: 'ز' };

/** "30-45s/side", "8-12 per leg", "1x10", "2.5m", "10 each way", "AMRAP". */
export function amount(text) {
  // "2x12-15 at 20-90%" of the working weight
  const at = /^(.+) at (\d+(?:-\d+)?%)$/.exec(String(text).trim());
  if (at) return amount(at[1]) ? `${amount(at[1])} بوزن \u2066${at[2]}\u2069` : null;
  const s = String(text).trim();
  if (/^AMRAP$/i.test(s)) return 'أكبر عدد ممكن';
  const m = /^(\d+\s*x\s*)?(\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?)\s*(seconds|secs?|s|minutes|min|m|reps|breaths|rounds?|g|ml)?\s*((?:per|each|\/).*)?$/i.exec(s);
  if (!m) return null;
  const unit = (m[3] || '').toLowerCase();
  if (unit.startsWith('round') && +m[2] === 1) return 'جولة واحدة';
  const word = !unit ? '' : unit === 'g' ? ' جم' : unit === 'ml' ? ' مل' : unit.startsWith('s') ? ' ث' : unit === 'reps' ? ' عدة' : unit === 'breaths' ? ' أنفاس' : unit.startsWith('round') ? ' جولات' : ' د';
  let tail = '';
  if (m[4]) {
    const hit = UNITS.find(([re]) => re.test(m[4].trim()));
    if (!hit) return null;
    tail = ` ${hit[1]}`;
  }
  const n = `${m[1] ? `${parseInt(m[1], 10)}×` : ''}${m[2].replace(/\s/g, '')}`;
  return `${/[-×]/.test(n) ? `\u2066${n}\u2069` : n}${word}${tail}`;
}

/** @param {string} text @param {(part: string) => string | null} look */
export default function pattern(text, look) {
  const s = text.trim();
  if (/^[A-G]$/.test(s)) return LETTERS[s];
  if (/^[\d/A]/.test(s)) {
    const own = amount(s);
    if (own) return own;
  }
  // "Yoga flow: Sun flow"
  const colon = /^([^:]+): (.+)$/.exec(s);
  if (colon) {
    const [a, b] = [look(colon[1]), look(colon[2])];
    if (a && b) return `${a}: ${b}`;
  }
  // "Cat-cow, 45s", "Wall Slide 1x10-12"
  for (const re of [/^(.+),\s*(\d.*)$/, /^(.+?)\s+(\d.*)$/]) {
    const line = re.exec(s);
    const [a, b] = line ? [look(line[1]), amount(line[2])] : [];
    if (a && b) return `${a}، ${b}`;
  }
  // "Chest and Back", "Chest, Back"
  if (/, | and /.test(s)) {
    const parts = s.split(/, | and /).map((p) => look(p));
    if (parts.length < 8 && parts.every(Boolean)) return parts.join('، ').replace(/، ([^،]+)$/, / and /.test(s) ? ' و$1' : '، $1');
  }
  // A drill with its low-impact twin: "Squat jumps, 30s | Squat to calf raise"
  if (s.includes(' | ')) {
    const parts = s.split(' | ').map((p) => look(p));
    if (parts.every(Boolean)) return parts.join(' | ');
  }
  // "Upper A warm-up"
  const around = /^(.+) (warm-up|cool-down)$/.exec(s);
  if (around && look(around[1])) return `${around[2] === 'warm-up' ? 'إحماء' : 'تهدئة'} ${look(around[1])}`;
  // "Upper body, 6 Nov": a workout built for a day
  const dated = /^(.+), (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)$/.exec(s);
  if (dated && look(dated[1])) return `${look(dated[1])}، ${dated[2]} ${MONTHS[dated[3].slice(0, 3)]}`;
  // "Easy walk · Stretch"
  if (s.includes(' · ')) {
    const parts = s.split(' · ').map((p) => look(p) || (/[A-Za-z]/.test(p) ? null : p));
    if (parts.every(Boolean)) return parts.join(' · ');
  }
  return null;
}
