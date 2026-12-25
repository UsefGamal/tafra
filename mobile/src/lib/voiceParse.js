// Voice logging (trendy pack): turn what the phone heard into numbers.
// Pure; the words come from the phone's own speech screen (store/voice.js).
// Nothing is logged from here: the screen fills the fields and the person
// still taps the tick or Save.
import { westernDigits } from './digits.js';
import { fold } from './searchKey.js';

const SMALL = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

// What Arabic speech gives (MSA and Egyptian), as the English words the
// rest of this file reads. Written with ه for ة and ا for أ: see fold().
const AR_NUMBERS = {
  صفر: 0, واحد: 1, واحده: 1, اتنين: 2, اثنين: 2, اثنان: 2, تلاته: 3, ثلاثه: 3, ثلاث: 3, تلات: 3, اربعه: 4, اربع: 4, خمسه: 5, خمس: 5, سته: 6, ست: 6, سبعه: 7, سبع: 7, تمانيه: 8, ثمانيه: 8, تمن: 8, ثماني: 8, تسعه: 9, تسع: 9, عشره: 10, عشر: 10,
  حداشر: 11, اتناشر: 12, تلتاشر: 13, اربعتاشر: 14, خمستاشر: 15, ستاشر: 16, سبعتاشر: 17, تمنتاشر: 18, تسعتاشر: 19,
  عشرين: 20, عشرون: 20, تلاتين: 30, ثلاثين: 30, ثلاثون: 30, اربعين: 40, اربعون: 40, خمسين: 50, خمسون: 50, ستين: 60, ستون: 60, سبعين: 70, سبعون: 70, تمانين: 80, ثمانين: 80, ثمانون: 80, تسعين: 90, تسعون: 90,
  ميه: 100, مئه: 100, مائه: 100, ميتين: 200, مئتين: 200, تلتميه: 300, ثلاثمئه: 300, ثلاثمائه: 300, ربعميه: 400, اربعمئه: 400, اربعمائه: 400, خمسميه: 500, خمسمئه: 500, خمسمائه: 500, ستميه: 600, ستمئه: 600, ستمائه: 600, سبعميه: 700, سبعمئه: 700, سبعمائه: 700, تمنميه: 800, ثمانمئه: 800, ثمانمائه: 800, تسعميه: 900, تسعمئه: 900, تسعمائه: 900, الف: 1000,
};
const AR_PARTS = { نص: 0.5, نصف: 0.5, ربع: 0.25 };
const AR_WORDS = {
  كيلو: 'kg', كجم: 'kg', كيلوجرام: 'kg', كيلوغرام: 'kg', عده: 'reps', عدات: 'reps', مره: 'reps', مرات: 'reps', تكرار: 'reps', تكرارات: 'reps', عدتين: '2 reps', مرتين: '2 reps',
  ثانيه: 'seconds', ثواني: 'seconds', ثوان: 'seconds', سعره: 'calories', سعرات: 'calories', كالوري: 'calories', حراريه: '', بروتين: 'protein', جرام: 'g', جرامات: 'g', غرام: 'g', جم: 'g', مع: 'with', فيه: 'with', فيها: 'with', حوالي: 'about',
};
const folded = (map) => new Map(Object.entries(map).map(([k, v]) => [fold(k), v]));
const [AR_N, AR_P, AR_W] = [AR_NUMBERS, AR_PARTS, AR_WORDS].map(folded);
const isNum = (s) => /^\d+(\.\d+)?$/.test(s || '');

/** "ستين كيلو ونص عشر عدات" -> "60.5 kg 10 reps". Other text comes back as is. */
function fromArabic(text) {
  if (!/\p{Script=Arabic}/u.test(text)) return text;
  const words = westernDigits(text).replace(/(\d)(?=\p{L})/gu, '$1 ').split(/[\s،,]+/u).filter(Boolean);
  const out = [];
  let open = false; // the last word was a number, so "وعشرين" adds to it
  const numberOf = (key) => (isNum(key) ? Number(key) : AR_N.get(key));
  words.forEach((word, i) => {
    const key = fold(word);
    const and = key.startsWith('و') && key.length > 1 ? key.slice(1) : null;
    // "ستين كيلو ونص": the half belongs to the number before the unit.
    const at = isNum(out.at(-1)) ? out.length - 1 : isNum(out.at(-2)) ? out.length - 2 : -1;
    if (and && AR_P.has(and) && at >= 0) { out[at] = String(Number(out[at]) + AR_P.get(and)); open = false; return; }
    if (and && open && numberOf(and) !== undefined) { out[out.length - 1] = String(Number(out.at(-1)) + numberOf(and)); return; }
    const plain = numberOf(key) !== undefined || AR_W.has(key) ? key : /^[بو]/.test(key) ? key.slice(1) : key;
    // "مية خمسة وعشرين" is 125, but "مية خمس عدات" is 100 and then 5 reps.
    if (open && !isNum(key) && numberOf(plain) < 100 && Number(out.at(-1)) % 100 === 0 && Number(out.at(-1)) > 0 && !/reps/.test(AR_W.get(fold(words[i + 1] || '')) || '')) { out[out.length - 1] = String(Number(out.at(-1)) + numberOf(plain)); return; }
    if (numberOf(plain) !== undefined) { out.push(String(numberOf(plain))); open = true; return; }
    open = false;
    if (key === fold('في') && at >= 0 && words[i + 1] && numberOf(fold(words[i + 1])) !== undefined) { out.push('by'); return; }
    const said = AR_W.get(AR_W.has(key) ? key : plain);
    out.push(said ?? word);
  });
  return out.filter(Boolean).join(' ');
}

/** "one hundred and twenty two point five" -> "122.5"; digits stay as they are. */
export function wordsToNumbers(text) {
  const words = fromArabic(String(text || '')).toLowerCase().replace(/[,]/g, ' ').replace(/(\d)\s*(kgs?|kilos?|kilograms?)\b/g, '$1 kg').split(/\s+/).filter(Boolean);
  const out = [];
  let n = null;
  let frac = null;
  const flush = () => { if (n !== null) out.push(frac !== null ? `${n}.${frac}` : String(n)); n = null; frac = null; };
  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/[^\p{L}\p{M}0-9.×-]/gu, '');
    if (w in SMALL || w in TENS) {
      const v = SMALL[w] ?? TENS[w];
      if (frac !== null) { frac = `${frac}${v}`; continue; }
      if (n !== null && n % 10 === 0 && n % 100 !== 0 && v < 10 && w in SMALL) n += v;
      else if (n !== null && n >= 100 && n % 100 === 0) n += v;
      else { flush(); n = v; }
      continue;
    }
    if (w === 'hundred' && n !== null) { n *= 100; continue; }
    if (w === 'and' && n !== null && n >= 100 && words[i + 1] && (words[i + 1] in SMALL || words[i + 1] in TENS)) continue;
    if (w === 'point' && n !== null) { frac = ''; continue; }
    if (w === 'half' && n !== null && words[i - 1] === 'a' && words[i - 2] === 'and') { out.splice(-2, 2); n += 0.5; continue; }
    flush();
    out.push(w);
  }
  flush();
  // "62 and a half" said with digits.
  return out.join(' ').replace(/(\d+(?:\.\d+)?) and a half/g, (_, d) => String(Number(d) + 0.5)).replace(/(\d)\s*[x×]\s*(\d)/g, '$1 by $2')
    .replace(/(\d)\s*(?:kgs?|kilos?|kilograms?)\b/g, '$1 kg');
}

const NUM = '(\\d+(?:\\.\\d+)?)';

/** "100 kilos for 8", "8 reps at 60", "45 seconds" -> { kg, reps, secs } (only what was heard). */
export function parseSet(text) {
  const s = wordsToNumbers(text);
  const out = {};
  const kg = new RegExp(`${NUM}\\s*(?:kg|kilo)`).exec(s);
  const reps = new RegExp(`${NUM}\\s*(?:reps?|repetitions?|times)\\b`).exec(s);
  const secs = new RegExp(`${NUM}\\s*(?:seconds?|secs?|s)\\b`).exec(s);
  if (kg) out.kg = Number(kg[1]);
  if (reps) out.reps = Math.round(Number(reps[1]));
  if (secs) out.secs = Math.round(Number(secs[1]));
  // "100 by 8", "100 for 8": weight then reps.
  const pair = new RegExp(`${NUM}\\s*(?:kg)?\\s+(?:by|for|times)\\s+${NUM}`).exec(s);
  if (pair) {
    if (out.kg === undefined) out.kg = Number(pair[1]);
    if (out.reps === undefined) out.reps = Math.round(Number(pair[2]));
  }
  // A lone number: reps when small, kg when it has a decimal or is large.
  if (!Object.keys(out).length) {
    const lone = new RegExp(`^${NUM}$`).exec(s.trim());
    if (lone) { const v = Number(lone[1]); if (Number.isInteger(v) && v <= 30) out.reps = v; else out.kg = v; }
  }
  if (out.kg !== undefined && !(out.kg >= 0 && out.kg <= 500)) delete out.kg;
  if (out.reps !== undefined && !(out.reps >= 1 && out.reps <= 100)) delete out.reps;
  if (out.secs !== undefined && !(out.secs >= 5 && out.secs <= 3600)) delete out.secs;
  return out;
}

/** "chicken shawarma 600 calories 35 grams of protein" -> { name, kcal, protein }. */
export function parseFood(text) {
  const s = wordsToNumbers(text);
  const out = {};
  const kcal = new RegExp(`${NUM}\\s*(?:k?cals?|calories|kilocalories)\\b`).exec(s);
  const protein = new RegExp(`${NUM}\\s*(?:g|grams?)?\\s*(?:of\\s+)?protein\\b`).exec(s) || new RegExp(`protein\\s+(?:of\\s+)?${NUM}`).exec(s);
  if (kcal) out.kcal = Math.round(Number(kcal[1]));
  if (protein) out.protein = Math.round(Number(protein[1]));
  const name = s
    .replace(new RegExp(`${NUM}\\s*(?:k?cals?|calories|kilocalories)\\b`, 'g'), ' ')
    .replace(new RegExp(`${NUM}\\s*(?:g|grams?)?\\s*(?:of\\s+)?protein\\b`, 'g'), ' ')
    .replace(new RegExp(`protein\\s+(?:of\\s+)?${NUM}`, 'g'), ' ')
    .replace(/\b(with|and|about|around|roughly)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
  if (name) out.name = name.slice(0, 60).replace(/^\w/, (c) => c.toUpperCase());
  if (out.kcal !== undefined && !(out.kcal >= 1 && out.kcal <= 5000)) delete out.kcal;
  if (out.protein !== undefined && !(out.protein >= 0 && out.protein <= 300)) delete out.protein;
  return out;
}
