// The planned backup exercise for a plan slot (openGym gap 4, Dec 2026):
// picked on Plan > Edit, offered in a workout as "Machine taken? Use X",
// one tap, same sets and reps. Pure, tested in backup.test.js.

/** The backup to offer for `ex` (today's exercise), or null: none set,
 * already swapped today, already in today's session, or outside the
 * person's safety limits (`unsafe(name)` true).
 * @param {any} ex @param {{ unsafe?: (name: string) => boolean, inDay?: string[] }} [opts] */
export function backupFor(ex, { unsafe = (/** @type {string} */ _name) => false, inDay = [] } = {}) {
  const name = typeof ex?.backup === 'string' ? ex.backup.trim() : '';
  if (!name || ex.swapped_from || name === ex.name) return null;
  if (inDay.includes(name) || unsafe(name)) return null;
  return name;
}
