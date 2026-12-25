// Front and back muscle map. The outlines are traced from a 3D body
// (bodyShapes.js; this file and that one are shared under CC BY-SA 4.0, see
// the credits there); which ones light up comes from
// lib/muscleMap.js. The injury picker has its own simpler map (InjuryMap.jsx).
//   hit:       Set of app groups to light (Library filter, plan exercises)
//   primary:   catalogue muscles the exercise mainly works (bright)
//   secondary: helper muscles (dim)
//   groupFill: { group: color } to colour whole groups (Stats modes)
//   fine:      groupFill and onPick use the 16 groups (lib/muscleGroups.js)
//   size:      max width in px (small for the mini maps on cards)
//   onPick:    called with the app group of a tapped outline
//   bare:      no FRONT/BACK labels or key (tiny maps in list rows)
//   zoom:      show only the area of the lit main muscle (thumbnails)
//   focus:     an angle key (lib/muscles.js ANGLES): that part of the
//              muscle is bright and the rest of it dim
import { useId } from 'react';

import { BACK_DX, GROUP_OF_SHAPE, SHAPES_OF, shading, smoothPath, zoomBox } from '../lib/muscleMap.js';
import { ANGLES, REGION_OF, partBox, pickOutlines } from '../lib/muscles.js';
import { GROUP_OF_OUTLINE, GROUP16 } from '../lib/muscleGroups.js';
import { BACK, BACK_OUTLINE, BACK_SHADE, BACK_SKIN, FRONT, FRONT_OUTLINE, FRONT_SHADE, FRONT_SKIN } from './bodyShapes.js';
import { tc, t } from '../lib/i18n.js';

const FILL = { primary: 'color-mix(in srgb, var(--accent) 85%, transparent)', secondary: 'color-mix(in srgb, var(--accent) 35%, transparent)' };
const BODY = 'var(--body)';
const HEAD = 'var(--body-head)';

const FIGURES = {
  front: { dx: 0, shapes: FRONT, outline: FRONT_OUTLINE, skin: FRONT_SKIN, shade: FRONT_SHADE },
  back: { dx: BACK_DX, shapes: BACK, outline: BACK_OUTLINE, skin: BACK_SKIN, shade: BACK_SHADE },
};

// The curves are worked out once per outline, not on every render.
const CURVES = new Map();
const curve = (points) => {
  if (!CURVES.has(points)) CURVES.set(points, smoothPath(points));
  return CURVES.get(points);
};
// Several outlines as one path, so the gaps between the arms and the body stay open.
const curves = (list) => list.map(curve).join('');

function Figure({ side, lit, groupFill, onPick, region, uid, fine, flat }) {
  const { dx, shapes, outline, skin, shade } = FIGURES[side];
  const focused = region ? shapes.filter(([m]) => m === region.shape) : [];
  return (
    <g transform={`translate(${dx} 0)`}>
      {focused.length ? (
        <defs>
          {focused.flatMap(([m, polys]) => pickOutlines(polys, region.pick).map((i) => {
            const b = partBox(polys[i], region.part);
            return <clipPath key={`${m}-${i}`} id={`${uid}-${dx}-${i}`}><rect x={b.x} y={b.y} width={b.width} height={b.height} /></clipPath>;
          }))}
        </defs>
      ) : null}
      {/* The body under the muscles shows as thin lines between them. */}
      <path d={curves(outline)} fill="var(--body-gap)" stroke="var(--body-edge)" strokeWidth={0.8} strokeLinejoin="round" fillRule="evenodd" />
      <path d={curves(skin)} fill={HEAD} />
      {shapes.map(([muscle, polys]) => polys.map((points, i) => {
        const tone = lit.get(muscle);
        const group = fine ? GROUP_OF_OUTLINE[muscle] : GROUP_OF_SHAPE[muscle];
        const own = groupFill && group ? groupFill[group] : null;
        const pickable = onPick && group;
        return (
          <path
            key={`${muscle}-${i}`}
            d={curve(points)}
            fill={own || (tone ? FILL[tone] : BODY)}
            stroke="var(--body-line)"
            strokeWidth={0.4}
            // MOVE-1: worked muscles light up one after another.
            className={tone ? 'lit' : undefined}
            style={{ ...(pickable ? { cursor: 'pointer' } : null), ...(tone ? { '--k': i % 8 } : null) }}
            onClick={pickable ? () => onPick(group) : undefined}
          >
            {group ? <title>{fine ? tc(GROUP16[group]?.label) : tc(group)}</title> : null}
          </path>
        );
      }))}
      {focused.flatMap(([m, polys]) => pickOutlines(polys, region.pick).map((i) => (
        <path key={`focus-${m}-${i}`} d={curve(polys[i])} fill={FILL.primary} stroke="var(--body-line)" strokeWidth={0.4} clipPath={`url(#${uid}-${dx}-${i})`} pointerEvents="none" />
      )))}
      {/* Soft shadows give the muscles depth; too small to see on a thumbnail. */}
      {flat ? null : [undefined, 'translate(100 0) scale(-1 1)'].map((half) => (
        <g key={half || 'own'} transform={half} fill="#000" fillOpacity="var(--body-shade)" fillRule="evenodd" pointerEvents="none" aria-hidden="true">
          {shade.map((list, i) => <path key={i} d={curves(list)} />)}
        </g>
      ))}
    </g>
  );
}

export default function BodyMap({ hit = null, primary = [], secondary = [], groupFill = null, size = 320, onPick, focus = null, label = 'Muscle map', bare = false, zoom = false, fine = false }) {
  const uid = useId().replace(/:/g, '');
  const region = focus ? REGION_OF[focus] || null : null;
  const lit = shading({ primary, secondary, groups: hit });
  // The focused muscle shows dim, with its angle drawn bright on top.
  if (region) for (const shape of SHAPES_OF[ANGLES[focus].muscle] || [region.shape]) if (lit.has(shape) && !region.also?.includes(shape)) lit.set(shape, 'secondary');
  // Too small to read under the tiny day maps.
  const names = !bare && size >= 120;
  const showKey = !bare && (secondary.length > 0 || Boolean(region));
  const box = zoom ? zoomBox(lit, FRONT, BACK) : null;
  const viewBox = box ? `${box.x} ${box.y} ${box.size} ${box.size}` : names ? '4 0 184 212' : '4 0 184 200';
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={viewBox} style={{ width: names ? '92%' : '100%', maxWidth: size, display: 'block', margin: '0 auto' }} role="img" aria-label={tc(label)}>
        {(box ? [box.x >= BACK_DX ? 'back' : 'front'] : ['front', 'back']).map((side) => (
          <Figure key={side} side={side} lit={lit} groupFill={groupFill} onPick={onPick} region={region} uid={uid} fine={fine} flat={bare || size < 120} />
        ))}
        {!names ? null : <text x={50} y={210} textAnchor="middle" fill="var(--chart-label)" fontSize="7" letterSpacing="1">{t('bodyMap.front2')}</text>}
        {!names ? null : <text x={50 + BACK_DX} y={210} textAnchor="middle" fill="var(--chart-label)" fontSize="7" letterSpacing="1">{t('bodyMap.back2')}</text>}
      </svg>
      {showKey ? (
        <figcaption className="row muted small" style={{ justifyContent: 'center', gap: 14, marginTop: 6 }}>
          <span className="row" style={{ gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 'var(--r-xs)', background: FILL.primary }} />{t('bodyMap.main')}</span>
          <span className="row" style={{ gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 'var(--r-xs)', background: FILL.secondary }} />{t('bodyMap.helps')}</span>
        </figcaption>
      ) : null}
    </figure>
  );
}
