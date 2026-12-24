// Weigh-ins that came in with another app's history (lib/importHistory.js)
// are for looking back: "since you started" and the like count from the first
// one the person logged here. Pure; weighIns.test.js.

/** Did `field` of this body row come from an import, unchanged? */
export function importedValue(row, field) {
  return row?.[field] != null && Object.values(row.import_fields || {}).some((f) => f?.[field] === row[field]);
}

/** The first row with this field that was logged here, else the first one
 * with it, or null. `logs` in date order.
 * @param {any[]} logs @returns {any} */
export function firstLogged(logs, field = 'weight_kg') {
  const rows = (logs || []).filter((b) => b?.[field] > 0);
  return rows.find((b) => !importedValue(b, field)) || rows[0] || null;
}
