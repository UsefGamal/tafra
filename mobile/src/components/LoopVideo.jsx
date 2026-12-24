import { useEffect, useRef, useState } from 'react';

import { t } from '../lib/i18n.js';
import { stillPictures } from '../store/motionFx.js';
import Icon from './Icon.jsx';

let playingNow = null; // one plays at a time, whichever screen it is on

/** A silent looping video that fills its box: your own (OwnMedia) or a
 * bundled clip of the move. Tap to pause. With Reduce motion or a low
 * battery it shows its poster and waits for a tap. It stops while the app
 * is hidden or the phone is locked.
 * @param {{ src?: string | null, poster?: string | null, name: string, own?: boolean, className: string, style?: import('react').CSSProperties, onError: () => void }} props */
export default function LoopVideo({ src, poster, name, own = false, className, style, onError }) {
  const ref = useRef(/** @type {HTMLVideoElement | null} */ (null));
  const [still] = useState(stillPictures);
  const [playing, setPlaying] = useState(!still); // about to, until it's known to wait
  const resume = useRef(false); // stopped because the app was hidden
  useEffect(() => {
    const onHide = () => {
      const v = ref.current;
      if (!v) return;
      if (document.hidden) {
        if (!v.paused) resume.current = true;
        v.pause();
      } else if (resume.current) {
        resume.current = false;
        v.play().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);
  const started = (v) => {
    // Follow along can move on while the phone is locked: wait for it to come back.
    if (document.hidden) {
      resume.current = true;
      v.pause();
      return;
    }
    if (playingNow !== v) playingNow?.pause();
    playingNow = v;
    setPlaying(true);
  };
  // The video starts to load while React is still drawing the page, so it can
  // fail or play before the handlers below hear of it: look once when it's in.
  useEffect(() => {
    const v = ref.current;
    if (v?.error) onError();
    else if (v && !v.paused) started(v);
    return () => { if (playingNow === v) playingNow = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };
  const label = own ? (playing ? 'own.pause' : 'own.play') : playing ? 'pic.pause' : 'pic.play';
  // aria-live off: Follow along sits in a live region, and a clip that starts isn't news.
  return (
    <button type="button" className={className} style={style} onClick={toggle} aria-label={t(label, { name })} aria-live="off">
      {src ? (
        <video ref={ref} src={src} poster={poster || undefined} muted loop playsInline autoPlay={!still} preload="metadata"
          onPlay={(e) => started(e.currentTarget)} onPause={() => setPlaying(false)} onCanPlayThrough={(e) => { if (e.currentTarget.paused) setPlaying(false); }} onError={onError} />
      ) : null}
      {src && !playing ? <span className="play-mark" aria-hidden="true"><Icon name="play" /></span> : null}
    </button>
  );
}
