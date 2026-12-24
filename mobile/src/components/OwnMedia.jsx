import { useState } from 'react';

import { boxRatio, cardRatio } from '../lib/exerciseMedia.js';
import { t } from '../lib/i18n.js';
import { useMediaUrl } from '../store/exerciseMedia.js';
import LoopVideo from './LoopVideo.jsx';

/** Your own photo or video of an exercise, big. A video loops with no sound;
 * tap to pause. With Reduce motion or a low battery it waits for a tap.
 * Callers check the files are here (mediaOf); `fallback` is for one that
 * can't be read. */
export default function OwnMedia({ media, name, compact = false, fallback = null }) {
  const src = useMediaUrl(media.file);
  const poster = useMediaUrl(media.kind === 'video' ? media.thumb : null);
  const [broken, setBroken] = useState(null);
  if (src === null || broken === media.file) return fallback;
  const style = { aspectRatio: String(compact ? cardRatio(media) : boxRatio(media)) };
  const cls = `own-media${compact ? ' compact' : ''}`;
  if (media.kind === 'photo') {
    return <div className={cls} style={style}>{src ? <img src={src} alt={t('own.photoAlt', { name })} decoding="async" onError={() => setBroken(media.file)} /> : null}</div>;
  }
  return <LoopVideo key={media.file} src={src} poster={poster} name={name} own className={cls} style={style} onError={() => setBroken(media.file)} />;
}

/** The small picture for a list row or a workout card; `fallback` while
 * there is no file for it on this phone. */
export function OwnThumb({ media, className = undefined, fallback = null }) {
  const src = useMediaUrl(media.thumb);
  const [broken, setBroken] = useState(null);
  if (src === null || broken === media.thumb) return fallback;
  return src ? <img className={className} src={src} alt="" decoding="async" onError={() => setBroken(media.thumb)} /> : <span className={className} />;
}
