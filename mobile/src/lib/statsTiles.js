// Choose your Stats tiles (Dec 2026, trendy round 2 features): the person
// may hide or reorder the bento tiles at the top of Stats, like Home's
// layout (homeLayout.js). Stored as settings.stats_tiles = { order, hidden };
// old phones have none, so nothing needs upgrading. Pure; statsTiles.test.js.

export const STATS_TILES = ['streak', 'week', 'weight', 'sleep', 'best'];

const clean = (list) => [...new Set((Array.isArray(list) ? list : []).filter((k) => STATS_TILES.includes(k)))];
const own = (data) => data?.settings?.stats_tiles || {};

/** Every tile in the person's order (unknown or new ones at the end), hidden ones included. */
export function tileOrder(data) {
  const set = clean(own(data).order);
  return [...set, ...STATS_TILES.filter((k) => !set.includes(k))];
}

export const tileHidden = (data, key) => clean(own(data).hidden).includes(key);

/** Has the person changed anything? */
export const customTiles = (data) => clean(own(data).order).length > 0 || clean(own(data).hidden).length > 0;

const put = (data, tiles) => ({ ...data, settings: { ...data.settings, stats_tiles: tiles } });

/** Move a tile one place up (-1) or down (+1). */
export function moveTile(data, key, dir) {
  const order = tileOrder(data);
  const i = order.indexOf(key);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return data;
  [order[i], order[j]] = [order[j], order[i]];
  return put(data, { order, hidden: clean(own(data).hidden) });
}

/** Hide or show a tile; the week tile (the way to History) always stays. */
export function toggleTile(data, key) {
  if (!STATS_TILES.includes(key) || key === 'week') return data;
  const hidden = clean(own(data).hidden);
  const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
  return put(data, { order: clean(own(data).order), hidden: next });
}

/** Back to the usual tiles in the usual order. */
export function resetTiles(data) {
  const settings = { ...data.settings };
  delete settings.stats_tiles;
  return { ...data, settings };
}

/** The number tiles sit two in a row (the week card takes its own), so with
 * an odd count the last one is wide and no hole is left. */
export function wideTile(keys) {
  const halves = keys.filter((k) => k !== 'streak');
  return halves.length % 2 ? halves[halves.length - 1] : null;
}
