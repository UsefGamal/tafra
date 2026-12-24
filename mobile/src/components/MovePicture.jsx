import { useState } from 'react';

import LoopVideo from './LoopVideo.jsx';
import OwnMedia from './OwnMedia.jsx';

// A move's picture in a list row or in Follow along (lib/movePicture.js). A
// clip or your own video plays as a loop; one that won't play gives way to the photo. With two
// photo poses the big picture swaps start and end every 1.5 s, in CSS only,
// and holds still under Reduce motion or a low battery.

/** @param {{ picture: any, name?: string, size?: 'big' | 'thumb' }} props */
export default function MovePicture({ picture, name = '', size = 'big' }) {
  const [broken, setBroken] = useState(null);
  const thumb = size === 'thumb';
  // A thumb keeps its place with no picture (or before the photos load), so rows line up.
  if (!picture) return thumb ? <div className="move-pic thumb" aria-hidden="true" /> : null;
  if (picture.kind === 'own') {
    const next = <MovePicture picture={picture.next} name={name} />;
    return <div className="move-own"><OwnMedia media={picture.media} name={name} compact fallback={next} /></div>;
  }
  if (picture.kind === 'clip' && !thumb) {
    if (broken === picture.src) return <MovePicture picture={picture.next} name={name} />;
    return <LoopVideo key={picture.src} src={picture.src} poster={picture.still} name={name} className="move-pic big clip" onError={() => setBroken(picture.src)} />;
  }
  const srcs = thumb ? [picture.thumb || picture.srcs[0]] : picture.srcs;
  return (
    <div className={`move-pic ${thumb ? 'thumb' : 'big'} ${picture.kind}`} aria-hidden="true">
      {srcs.map((src, i) => (
        <img key={src} src={src} alt="" className={i === 1 ? 'pose-end' : undefined} loading={thumb ? 'lazy' : undefined} onError={(e) => { e.currentTarget.hidden = true; }} />
      ))}
    </div>
  );
}
