// The Arabic text against the English (docs/ARABIC.md). Fails when
//   - an English line has no Arabic, or an Arabic one has no English;
//   - a line is in both ar.js and ar.review.js (approved lines move over);
//   - a {gap} is in only one of the two, or a plural misses a form;
//   - an Arabic line has no Arabic in it, or a word the glossary bans;
//   - the English changed since its Arabic was written (i18n-ar.json keeps a
//     short hash of each English line).
//
//   node scripts/i18n-parity.mjs           check
//   node scripts/i18n-parity.mjs --update  the Arabic is right for today's English
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

import ar from '../src/i18n/ar.js';
import review from '../src/i18n/ar.review.js';
import en from '../src/i18n/en.js';

const SEEN = new URL('../i18n-ar.json', import.meta.url);
const FORMS = ['one', 'two', 'few', 'many', 'other'];
const BANNED = [[/تكرارات/, 'تكرارات (say عدات)'], [/(^|\s)فشل[\s.،]*$/, 'فشل alone'], [/[٠-٩]/, 'Arabic-Indic digits']];

const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 8);
const gaps = (s) => new Set([...s.matchAll(/\{(\w+)(?::\w+)?\}/g)].map((m) => m[1]));
const textsOf = (v) => (typeof v === 'string' ? [v] : Object.values(v));

export function parity(english, arabic, drafts, seen) {
  const all = { ...arabic, ...drafts };
  const units = Object.keys(all).filter((k) => typeof all[k] === 'object');
  const out = [];
  for (const k of Object.keys(arabic)) if (k in drafts) out.push(`${k}: in ar.js and in ar.review.js`);
  for (const k of units) {
    const missing = FORMS.filter((f) => typeof all[k][f] !== 'string');
    if (missing.length) out.push(`${k}: no plural ${missing.join(', ')}`);
  }
  for (const [k, text] of Object.entries(english)) {
    if (!(k in all)) { out.push(`${k}: no Arabic`); continue; }
    const texts = textsOf(all[k]);
    const want = gaps(text);
    const has = new Set(texts.flatMap((s) => [...gaps(s)]));
    for (const g of has) if (!want.has(g) && !(g === 'n' && /One$/.test(k))) out.push(`${k}: {${g}} is not in the English`);
    // One form of a count may leave its number out ("مجموعة واحدة").
    for (const g of want) if (!has.has(g) && g !== 'n' && g !== 's') out.push(`${k}: {${g}} is missing`);
    for (const m of texts.join(' ').matchAll(/\{\w+:(\w+)\}/g)) if (!units.includes(`unit.${m[1]}`)) out.push(`${k}: no unit.${m[1]}`);
    if (seen[k] !== hash(text)) out.push(`${k}: the English changed ("${text.slice(0, 60)}"): check the Arabic, then --update`);
  }
  for (const [k, v] of Object.entries(all)) {
    if (!(k in english) && !k.startsWith('unit.')) out.push(`${k}: no English`);
    for (const [re, why] of BANNED) if (textsOf(v).some((s) => re.test(s))) out.push(`${k}: ${why}`);
  }
  return out;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  if (process.argv.includes('--update')) {
    writeFileSync(SEEN, `${JSON.stringify(Object.fromEntries(Object.entries(en).map(([k, v]) => [k, hash(v)])), null, 1)}\n`);
  }
  const problems = parity(en, ar, review, JSON.parse(readFileSync(SEEN, 'utf8')));
  if (problems.length) {
    console.error(problems.slice(0, 40).join('\n'));
    console.error(`\n${problems.length} problems with the Arabic text (docs/ARABIC.md).`);
    process.exit(1);
  }
  console.log(`Arabic: ${Object.keys(en).length} lines, ${Object.keys(review).length} waiting for a native reader`);
}
