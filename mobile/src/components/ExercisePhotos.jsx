import { useEffect, useState } from 'react';

import { t, tc } from '../lib/i18n.js';
import { stillPictures } from '../store/motionFx.js';
import Icon from './Icon.jsx';

/** Photos of an exercise, big. Two (start and end) swap every 1.1 s to show
 * the movement; tap to pause. With Reduce motion or a low battery the first
 * one waits for a tap. */
export default function ExercisePhotos({ srcs, name, compact = false }) {
  const [frame, setFrame] = useState(0);
  const [paused, setPaused] = useState(stillPictures);
  const n = srcs.length;
  useEffect(() => {
    if (n < 2 || paused) return undefined;
    const id = setInterval(() => setFrame((f) => (f + 1) % n), 1100);
    return () => clearInterval(id);
  }, [n, paused]);
  const cls = `photos${compact ? ' compact' : ''}`;
  if (n < 2) return n ? <div className={cls}><img src={srcs[0]} alt={tc(name)} decoding="async" className="on" /></div> : null;
  return (
    <button type="button" className={cls} onClick={() => setPaused(!paused)} aria-label={t(paused ? 'pic.play' : 'pic.pause', { name })}>
      {srcs.map((src, i) => <img key={src} src={src} alt="" decoding="async" className={i === frame % n ? 'on' : ''} />)}
      {paused ? <span className="play-mark" aria-hidden="true"><Icon name="play" /></span> : null}
    </button>
  );
}
