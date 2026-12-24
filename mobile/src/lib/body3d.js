// The 3D body's plain logic: reading the model file, angles, taps and when to
// give up and show the flat map. Drawing is in components/body3dGl.js.
// Shared under CC BY-SA 4.0, see public/body3d/LICENSE.txt.

/** Which of the 16 groups (muscleGroups.js) each muscle number in the model
 * belongs to; 0 is skin. Fixed by the model file, not by the list's order. */
export const PART_GROUP = [
  [null, 1], ['chest', 2], ['back', 4], ['traps', 4], ['lower_back', 1], ['shoulders', 3], ['biceps', 3], ['triceps', 3], ['forearms', 4],
  ['abs', 4], ['obliques', 4], ['quads', 4], ['hamstrings', 3], ['glutes', 1], ['calves', 5], ['abductors', 2], ['adductors', 3],
].flatMap(([key, n]) => Array.from({ length: Number(n) }, () => /** @type {string | null} */ (key)));

const VERTEX_BYTES = 12;

/** The model file as { vertices, indices }, or null when it isn't one we can
 * draw (cut short, another version).
 * @param {ArrayBuffer} buf */
export function parseModel(buf) {
  if (buf.byteLength < 16 || String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'TB3D') return null;
  const [version, nv, ni] = new Uint32Array(buf, 4, 3);
  const at = 16 + nv * VERTEX_BYTES;
  if (version !== 1 || !nv || !ni || nv > 65535 || buf.byteLength !== at + ni * 2) return null;
  return { vertices: new Uint8Array(buf, 16, nv * VERTEX_BYTES), indices: new Uint16Array(buf, at, ni) };
}

/** The three views the buttons turn to, in radians. */
export const VIEWS = { front: 0, side: 1.2, back: Math.PI };
/** Turned a little at first, so it reads as 3D. */
export const START_ANGLE = -0.42;

/** The shortest way from one angle to another, -π to π. */
export const turnBy = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** The view an angle is at, or null in between. */
export function viewAt(angle) {
  return Object.keys(VIEWS).find((k) => Math.abs(turnBy(angle, VIEWS[k])) < 0.08) || null;
}

/** Half a turn for a drag across the whole figure. */
export const dragAngle = (from, dx, width) => from - (dx * Math.PI) / Math.max(1, width);

/** A tap: the finger hardly moved (px) and left soon (ms). */
export const isTap = (moved, ms) => moved < 8 && ms < 400;

/** The muscle number nearest the middle of a square of picked pixels
 * (`side` wide, RGBA, the number in red), or 0 with none in reach. */
export function nearestPart(pixels, side) {
  const mid = (side - 1) / 2;
  let best = 0;
  let near = Infinity;
  for (let i = 0; i < side * side; i += 1) {
    const part = pixels[i * 4];
    if (!part) continue;
    const d = (i % side - mid) ** 2 + (Math.floor(i / side) - mid) ** 2;
    if (d <= mid * mid && d < near) { near = d; best = part; }
  }
  return best;
}

export const SLOW_FRAMES = 10;
/** Too slow to turn: the middle one of the first ten turning frames took over 50 ms. */
export function tooSlow(gaps) {
  if (gaps.length < SLOW_FRAMES) return false;
  const first = gaps.slice(0, SLOW_FRAMES).sort((a, b) => a - b);
  return first[SLOW_FRAMES / 2] > 50;
}

/** One RGBA colour per muscle for the shader. `colours` is { group: [r, g, b] }
 * and `plain` the untrained body. With a group picked the others fade a
 * little (not enough to read as fewer sets), and alpha 1 outlines it. */
export function partColours(colours, plain, picked = null) {
  const out = new Float32Array(PART_GROUP.length * 4);
  PART_GROUP.forEach((key, i) => {
    const own = (key && colours[key]) || plain;
    const rgb = picked && key !== picked ? own.map((v, k) => v * 0.85 + plain[k] * 0.15) : own;
    out.set([...rgb, picked && key === picked ? 1 : 0], i * 4);
  });
  return out;
}
