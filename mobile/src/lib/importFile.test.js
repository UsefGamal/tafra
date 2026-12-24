import assert from 'node:assert/strict';
import test from 'node:test';

import { ENC_FORMAT } from './backupCrypto.js';
import { emptyData } from './data.js';
import { toDataFile, toShareCopy } from './dataFile.js';
import en from '../i18n/en.js';
import { errorKey, readImport } from './importFile.js';
import { content } from './testContent.js';

const keyOf = (text) => { try { readImport(text); return null; } catch (err) { return errorKey(err); } };

test("Tafra's own backups are sent to Import backup", () => {
  const d = emptyData(content);
  for (const text of [toDataFile(d), JSON.stringify(JSON.parse(toDataFile(d)), null, 2), toShareCopy(d), `{"format":"${ENC_FORMAT}","v":1}`]) assert.equal(keyOf(text), 'import.err.backup');
});

test('every other file has words too', () => {
  assert.equal(keyOf('SQLite format 3\u0000'), 'import.err.unknown');
  assert.equal(keyOf(''), 'import.err.empty');
  assert.equal(keyOf('Date,Exercise Name,Reps,Weight'), 'import.err.empty');
  for (const code of ['big', 'rows', 'empty', 'unknown', 'unit', 'backup', 'read']) assert.ok(en[`import.err.${code}`], code);
});
