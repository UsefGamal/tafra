// What is still in English on an Arabic screen (docs/ARABIC.md). Runs in the
// page. Names and codes that stay in Latin letters are fine, and so is
// anything inside lang="en" (the small English name under an exercise) and
// what the person typed themselves.
import en from '../src/i18n/en.js';
import { loadLocale, setLocale, tc } from '../src/lib/i18n.js';

export function leftEnglish() {
  const KEEP = /Tafra|Health Connect|Apple Health|FitNotes|Strong|Hevy|Google( Play)?|Play (Store|Protect)|Drive|Samsung|One UI( \d)?|Xiaomi|Infinix|Tecno|itel|Redmi|Poco|Oppo|Realme|OnePlus|Vivo|Huawei|Honor|Phone Master|i Manager|Auto Blocker|Widgets|iPhone|Pexels|Goulart|wger|Z-Anatomy|BodyParts3D|Wikimedia Commons|free-exercise-db|CC[ -]BY(-SA)?( \d\.\d)?|USDA FoodData Central|SR Legacy|HIIT|Tabata|EMOM|Greyskull|RIR|BMR|1RM|TVA|PDF|CSV|APK|JSON|MB|HD|3D|DELETE|Setup|Language|Settings|Export data|\bx\b/g;
  const out = new Set();
  const seen = (el) => {
    const r = el.getBoundingClientRect();
    const c = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none';
  };
  const add = (s) => {
    const left = s.replace(/[\u2066-\u2069]/g, '').replace(KEEP, '');
    if (/[A-Za-z]{2,}/.test(left)) out.add(s.replace(/[\u2066-\u2069]/g, '').trim().slice(0, 90));
  };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const el = walk.currentNode.parentElement;
    if (!el || el.closest('[lang="en"], [data-typed], script, style, input, textarea') || !seen(el)) continue;
    add(walk.currentNode.textContent);
  }
  for (const el of document.querySelectorAll('[aria-label], [placeholder], [title], img[alt]')) {
    if (el.closest('[lang="en"], [data-typed]') || !seen(el)) continue;
    for (const a of ['aria-label', 'placeholder', 'title', 'alt']) if (el.getAttribute(a)) add(el.getAttribute(a));
  }
  return [...out];
}

/** Of those, the ones the app has no Arabic for: the harness switches the
 * language on an open screen, so a word worked out when it opened can still
 * stand there in English though it is translated. */
export async function notTranslated(list) {
  await loadLocale('ar');
  const own = setLocale('ar');
  try {
    return own === 'ar' ? list.filter((s) => tc(s) === s && !fromInterface(s)) : list;
  } finally { setLocale('en'); }
}
const forms = Object.entries(en).map(([key, text]) => ({ key, re: new RegExp(`^${text.split(/\{\w+\}/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+?')}`), words: text.replace(/\{\w+\}/g, '').length }));
const fromInterface = (s) => !/[\u0600-\u06FF]/.test(s) && forms.some((f) => f.words > 3 && f.re.test(s));
