import { useEffect, useRef, useState } from 'react';

import { boxRatio } from '../lib/exerciseMedia.js';
import { t } from '../lib/i18n.js';
import { useMediaUrl } from '../store/exerciseMedia.js';
import { reducedMotion } from '../store/motionFx.js';
import Icon from './Icon.jsx';

/** Your own photo or video of an exercise, big. A video loops with no sound;
 * tap to pause. With Reduce motion or a low battery it waits for a tap.
 * `fallback` shows when the file isn't on this phone (a backup from another
 * phone), and `onMissing` says so once. */
export default function OwnMedia({ media, name, compact = false, fallback = null, onMissing = undefined }) {
  const src = useMediaUrl(media.file);
  const poster = useMediaUrl(media.kind === 'video' ? media.thumb : null);
  const [broken, setBroken] = useState(null);
  const missing = src === null || broken === media.file;
  const tell = useRef(onMissing);
  tell.current = onMissing;
  useEffect(() => { if (missing) tell.current?.(media.file); }, [missing, media.file]);
  if (missing) return fallback;
  const style = compact ? undefined : { aspectRatio: String(boxRatio(media)) };
  const cls = `own-media${compact ? ' compact' : ''}`;
  if (media.kind === 'photo') {
    return <div className={cls} style={style}>{src ? <img src={src} alt={t('own.photoAlt', { name })} decoding="async" onError={() => setBroken(media.file)} /> : null}</div>;
  }
  return <Loop key={media.file} src={src} poster={poster} name={name} cls={cls} style={style} onError={() => setBroken(media.file)} />;
}

function Loop({ src, poster, name, cls, style, onError }) {
  const ref = useRef(null);
  const [still] = useState(() => reducedMotion() || document.documentElement.classList.contains('low-power'));
  const [playing, setPlaying] = useState(false);
  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };
  return (
    <button type="button" className={cls} style={style} onClick={toggle} aria-label={t(playing ? 'own.pause' : 'own.play', { name })}>
      {src ? (
        <video ref={ref} src={src} poster={poster || undefined} muted loop playsInline autoPlay={!still} preload="metadata"
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={onError} />
      ) : null}
      {src && !playing ? <span className="own-play" aria-hidden="true"><Icon name="play" /></span> : null}
    </button>
  );
}

/** The small picture for a list row or a workout card; `fallback` while
 * there is no file for it on this phone. */
export function OwnThumb({ media, className = undefined, fallback = null }) {
  const src = useMediaUrl(media.thumb);
  const [broken, setBroken] = useState(null);
  if (src === null || broken === media.thumb) return fallback;
  return src ? <img className={className} src={src} alt="" decoding="async" onError={() => setBroken(media.thumb)} /> : <span className={className} />;
}
