// A move's picture (lib/movePicture.js). A clip plays its loop over a still
// frame; with two photo poses the big picture swaps start and end every
// 1.5 s. Both are CSS only, and still under Reduce motion.

/** @param {{ picture: any, size?: 'big' | 'thumb' }} props */
export default function MovePicture({ picture, size = 'big' }) {
  const thumb = size === 'thumb';
  // A thumb keeps its place with no picture (or before the photos load), so rows line up.
  if (!picture) return thumb ? <div className="move-pic thumb" aria-hidden="true" /> : null;
  const cls = `move-pic ${thumb ? 'thumb' : 'big'} ${picture.kind}`;
  const srcs = thumb ? [picture.thumb || picture.srcs[0]] : picture.srcs;
  return (
    <div className={cls} aria-hidden="true">
      {srcs.map((src, i) => (
        <img key={src} src={src} alt="" className={i === 1 ? (picture.kind === 'clip' ? 'clip-loop' : 'pose-end') : undefined} loading={thumb ? 'lazy' : undefined} onError={(e) => { e.currentTarget.hidden = true; }} />
      ))}
    </div>
  );
}
