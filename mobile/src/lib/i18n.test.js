import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

import en from '../i18n/en.js';
import { countLiterals, countSentences } from '../../scripts/i18n-lint.mjs';
import { addCatalogue, dirOf, locale, localeOf, setLocale, t, canPickLanguage, firstLanguage, withLanguage } from './i18n.js';

test('t() looks up, fills placeholders, and falls back', () => {
  setLocale('en');
  assert.equal(t('tab.home'), 'Home');
  assert.equal(t('about.version', { version: '0.4.1' }), 'Version 0.4.1');
  assert.equal(t('about.version'), 'Version {version}', 'a missing value stays visible');
  assert.equal(t('no.such.key'), 'no.such.key');
});

test('another locale falls back to English per key', () => {
  addCatalogue('xx', { 'tab.home': 'Hjem' });
  assert.equal(setLocale('xx'), 'xx');
  assert.equal(locale(), 'xx');
  assert.equal(t('tab.home'), 'Hjem');
  assert.equal(t('tab.plan'), 'Plan');
  assert.equal(setLocale('zz'), 'en', 'an unknown locale is English');
});

test('direction and the locale from the data', () => {
  assert.equal(dirOf('ar'), 'rtl');
  assert.equal(dirOf('ar-EG'), 'rtl');
  assert.equal(dirOf('en'), 'ltr');
  assert.equal(localeOf({ profile: { locale: 'ar' } }), 'ar');
  assert.equal(localeOf({ profile: null }), 'en');
  assert.equal(localeOf(null), 'en');
});

test('every English string is a non-empty string', () => {
  for (const [k, v] of Object.entries(en)) assert.ok(typeof v === 'string' && v.length, k);
});

test('the literal lint counts visible text, not code or comments', () => {
  assert.equal(countLiterals('<div>{t("x")}</div>'), 0);
  assert.equal(countLiterals('<h1>Snapshots</h1>'), 1);
  assert.equal(countLiterals('<button title="Close it" aria-label="x">'), 1);
  assert.equal(countLiterals('// <b>Comment only</b>\n/* <i>Also</i> */'), 0);
  assert.equal(countLiterals('const a = b > c && d < e;'), 0);
  assert.equal(countLiterals('<p>{a}</p><p>Two words</p>'), 1);
  // An arrow's > before JSX is code, not text (FEEL-1's store selectors).
  assert.equal(countLiterals('const a = useData((s) => s.a);\n  return (<div>{a}</div>);'), 0);
});

test('the lint counts sentences in lib and store code, not paths, keys or errors', () => {
  assert.equal(countSentences("const a = 'Rest over';"), 1);
  assert.equal(countSentences('const a = `Set ${n} of ${m}`;'), 1);
  assert.equal(countSentences("throw new Error('Not a plan'); // It's a 'Big thing'"), 0);
  assert.equal(countSentences("const a = 'Chest'; const b = 'exercise-db/A b'; const c = t('shade.goSet');"), 0);
});

test('every key the screens ask for by name exists', () => {
  const missing = [];
  for (const dir of ['views', 'components', 'lib', 'store']) {
    const at = new URL(`../${dir}/`, import.meta.url);
    for (const f of readdirSync(at).filter((x) => /\.jsx?$/.test(x) && !x.endsWith('.test.js'))) {
      const code = readFileSync(new URL(f, at), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
      for (const m of code.matchAll(/\b(?:t|tr)\('([\w.-]+)'/g)) if (!(m[1] in en)) missing.push(`${f}: ${m[1]}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('the language: phone first, then the person, and never a finished setup by itself', () => {
  const debug = { release: false }, release = { release: true };
  assert.equal(firstLanguage('ar-EG', debug), 'ar');
  assert.equal(firstLanguage('en-GB', debug), 'en');
  assert.equal(firstLanguage('fr', debug), 'en');
  assert.equal(firstLanguage(undefined, debug), 'en');
  assert.equal(firstLanguage('ar-EG', release), canPickLanguage(release) ? 'ar' : 'en');
  const fresh = { settings: { x: 1 } };
  const picked = withLanguage(fresh, 'ar');
  assert.deepEqual(picked, { settings: { x: 1, locale: 'ar' } });
  assert.equal(localeOf(picked, debug), 'ar');
  // Setup makes the profile without a language: the one picked stays.
  assert.equal(localeOf({ ...picked, profile: { name: 'A' } }, debug), 'ar');
  const own = withLanguage({ ...picked, profile: { name: 'A' } }, 'en');
  assert.equal(localeOf(own, debug), 'en');
  assert.equal(withLanguage(own, 'xx').profile.locale, 'en');
});
