// The injury picker's body: the simple front and back drawing (outlines from
// react-body-highlighter, MIT, see muscleShapes.js). It has knees and no small
// muscles, so a sore spot is easy to tap. Every other map is BodyMap.jsx.
//   areaOf:   outline name -> injury area or null
//   areaFill: { area: colour }
//   onArea:   called with the area of a tapped outline
// Hidden from TalkBack: the chips beside it are the way to pick.
import { smoothPath } from '../lib/muscleMap.js';
import { BACK, BACK_EXTRAS, BACK_LINES, FRONT, FRONT_EXTRAS, FRONT_LINES } from './muscleShapes.js';

const FIGURES = [
  { dx: 0, shapes: FRONT, extras: FRONT_EXTRAS, lines: FRONT_LINES },
  { dx: 110, shapes: BACK, extras: BACK_EXTRAS, lines: BACK_LINES },
].map((f) => ({ ...f, paths: f.shapes.flatMap(([name, polys]) => polys.map((points) => [name, smoothPath(points)])) }));

export default function InjuryMap({ areaOf, areaFill, onArea, size = 220 }) {
  return (
    <figure style={{ margin: 0 }} aria-hidden="true">
      <svg viewBox="0 0 210 200" style={{ width: '100%', maxWidth: size, display: 'block', margin: '0 auto' }}>
        {FIGURES.map(({ dx, extras, lines, paths }) => (
          <g key={dx} transform={`translate(${dx} 0)`}>
            {/* Every outline drawn thick in the skin tone fills the gaps
                between them, so it reads as one figure. */}
            <g className="body-under">
              {paths.map(([, d], i) => <path key={i} d={d} />)}
              {extras.map((d, i) => <path key={`x-${i}`} d={d} />)}
            </g>
            {paths.map(([name, d], i) => {
              const area = areaOf(name);
              return <path key={i} d={d} fill={(area && areaFill[area]) || (name === 'head' ? 'var(--body-head)' : 'var(--body)')} stroke="var(--body-line)" strokeWidth={0.4} style={area ? { cursor: 'pointer' } : undefined} onClick={area ? () => onArea(area) : undefined} />;
            })}
            <g className="body-detail">{lines.map((d, i) => <path key={i} d={d} />)}</g>
          </g>
        ))}
      </svg>
    </figure>
  );
}
