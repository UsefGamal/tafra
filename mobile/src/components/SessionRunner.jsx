import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

import Icon from './Icon.jsx';
import { t, tc } from '../lib/i18n.js';
import { elapsedMs } from '../lib/liveSession.js';
import { clock } from '../lib/training.js';
import { useLiveSession } from '../store/liveSession.js';

/** The session's clock, ticking once a second while it runs. */
export function useSessionClock(session) {
  const [now, setNow] = useState(() => Date.now());
  const running = Boolean(session) && !session.pausedAt;
  useEffect(() => {
    setNow(Date.now());
    if (!running) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running, session?.pausedAt]);
  return session ? clock(Math.floor(elapsedMs(session, now) / 1000)) : '';
}

/** A small pill back to the session being timed, on every other page.
 * `hidden` while a rest or an interval run shows its own pill. */
export default function SessionRunner({ hidden = false }) {
  const session = useLiveSession((s) => s.session);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const shown = Boolean(session) && !hidden && pathname !== `/session/${session.type}`;
  const time = useSessionClock(shown ? session : null);
  if (!shown) return null;
  return (
    <div className="timer-pill">
      <button type="button" className="pill-open" onClick={() => navigate(`/session/${session.type}`)} aria-label={t('session.pillOpen')}>
        <Icon name="play" />
        <span className="t" role="timer" aria-live="off">{time}</span>
        <span className="pill-what">{session.pausedAt ? t('pill.paused') : tc(session.label)}</span>
      </button>
      <button type="button" className="pill-btn" onClick={() => useLiveSession.getState().setPaused(!session.pausedAt)}>{session.pausedAt ? t('shade.resume') : t('shade.pause')}</button>
    </div>
  );
}
