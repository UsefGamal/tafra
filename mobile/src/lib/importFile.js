// What did the person pick in "Import from another app"? Reads the text and
// says what it holds, or throws a CsvError-like code the sheet has words for
// (import.err.<code>). Pure; importFile.test.js.
import { isEncrypted } from './backupCrypto.js';
import { CsvError, readWorkoutCsv } from './csv.js';
import { FILE_FORMAT, SHARE_FORMAT } from './dataFile.js';
import { isFitnotesBackup, isFitnotesCsv, readFitnotes } from './fitnotes.js';

/** Our own backup (plain or encrypted) or shared copy, by its first lines. */
export function isTafraFile(text) {
  if (!text.trimStart().startsWith('{')) return false;
  const top = text.slice(0, 2000);
  return isEncrypted(text) || [FILE_FORMAT, SHARE_FORMAT].some((f) => new RegExp(`"format"\\s*:\\s*"${f}"`).test(top));
}

/** @param {string} text @param {{ unit?: 'kg' | 'lb' | null, today?: string | null }} [opts] */
export function readImport(text, opts = {}) {
  if (isTafraFile(text)) throw new ImportFileError('backup');
  if (isFitnotesBackup(text)) throw new ImportFileError('fitnotes');
  return isFitnotesCsv(text) ? readFitnotes(text, opts) : readWorkoutCsv(text, opts);
}

export class ImportFileError extends Error {
  /** @param {string} code */
  constructor(code) {
    super(code);
    this.code = code;
  }
}

/** The words for a failed read: an i18n key. */
export const errorKey = (err) => (err instanceof CsvError || err instanceof ImportFileError ? `import.err.${err.code}` : 'import.err.read');
