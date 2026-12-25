import { useEffect, useRef, useState } from 'react';

import { typeDuration, typedAt } from '../lib/typedLine.js';
import { reducedMotion } from '../store/motionFx.js';
import { tc } from '../lib/i18n.js';

/** One line that types itself out once (lib/typedLine.js), then stays as
 * plain text. It waits while a pop-up, the tour or the intro covers the
 * page, so it types where it can be seen; `onShown` runs when it starts.
 * A tap shows it all. Reduced motion shows it all at once. Screen readers
 * get the whole sentence once (the typing is hidden from them), and the
 * full text holds the space from the start, so nothing below moves. */
export default function TypedLine({ text, onShown, className = '' }) {
  const ref = useRef(null);
  const [shown, setShown] = useState('');
  const [done, setDone] = useState(false);
  const shownCb = useRef(onShown);
  useEffect(() => { shownCb.current = onShown; }, [onShown]);

  useEffect(() => {
    let frame = 0;
    let wait = 0;
    let start = 0;
    const byWord = document.documentElement.dir === 'rtl';
    const total = typeDuration(text);
    const covered = () => Boolean(ref.current?.closest('[inert]') || document.querySelector('.intro'));
    const tick = () => {
      const elapsed = Date.now() - start;
      setShown(typedAt(text, elapsed, { byWord }));
      if (elapsed >= total) { setDone(true); return; }
      frame = requestAnimationFrame(tick);
    };
    const begin = () => {
      if (covered()) { wait = setTimeout(begin, 200); return; }
      shownCb.current?.();
      if (reducedMotion()) { setShown(text); setDone(true); return; }
      start = Date.now();
      tick();
    };
    begin();
    return () => { cancelAnimationFrame(frame); clearTimeout(wait); };
  }, [text]);

  const finish = () => { if (!done) { setShown(text); setDone(true); } };
  const view = done ? text : shown;
  return (
    // A tap on the line only hurries it; the words are there for TalkBack already.
    <p ref={ref} className={`typed-line ${className}`.trim()} dir="auto" onClick={finish}>
      <span className="sr-only">{tc(text)}</span>
      <span className="typed-ghost" aria-hidden="true">{tc(text)}</span>
      <span className="typed-text" aria-hidden="true">{view}</span>
    </p>
  );
}
