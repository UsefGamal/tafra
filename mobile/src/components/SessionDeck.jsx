import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';

import Icon from './Icon.jsx';
import SessionArt from './SessionArt.jsx';
import Sheet from './Sheet.jsx';
import { bringToFront, DECK_SIZE, deckOrder, deckPins, swipeDeck, togglePin } from '../lib/sessionDeck.js';
import { t, tc } from '../lib/i18n.js';
import { useData } from '../store/useData.js';

// Home (Dec 2026): the other sessions as a fanned deck of mesh-colour cards,
// each with its own drawn scene (SessionArt.jsx),
// right under today's workout. Tap the top card to start it, swipe it
// sideways for the next, or tap a card peeking behind to bring it up.
const SWIPE = 60; // px of drag that counts as a swipe, not a tap
// The "See all" sheet's groups (layout A, Dec 2026): sessions to follow, then sports to log.
const LOG_KEYS = ['cardio', 'padel', 'sport'];

/** The deck of pinned sessions (up to DECK_SIZE) and the "See all" sheet
 * that starts any session and pins it to the deck. */
export default function SessionDeck({ sessions, restDay, logged, onStart }) {
  const all = Object.keys(sessions);
  const saved = useData((s) => s.data.settings?.deck_pins);
  const pins = deckPins({ settings: { deck_pins: saved } }, all);
  const [open, setOpen] = useState(false);
  return (
    <section className="session-deck" aria-labelledby="deck-title">
      <div className="deck-head">
        <h2 className="section-title" id="deck-title">{t('home.deckTitle')}</h2>
        {pins.length < all.length ? (
          <button type="button" className="deck-all" aria-label={t('home.deckAllLabel', { n: all.length })} onClick={() => setOpen(true)}>{t('home.deckAll', { n: all.length })} <Icon name="chev" /></button>
        ) : null}
      </div>
      <Deck key={pins.join()} keys={pins} sessions={sessions} restDay={restDay} logged={logged} onStart={onStart} />
      {open ? <AllSessions sessions={sessions} pins={pins} onClose={() => setOpen(false)} onStart={(k) => { setOpen(false); onStart(k); }} /> : null}
    </section>
  );
}

/** Every session as a tile: tap to start, the star pins it to Home. */
function AllSessions({ sessions, pins, onClose, onStart }) {
  const update = useData((s) => s.update);
  const all = Object.keys(sessions);
  const [note, setNote] = useState(null);
  const noteRef = useRef(null);
  // A star tapped low in the sheet: bring its note into view.
  useEffect(() => { if (note) noteRef.current?.scrollIntoView?.({ block: 'nearest' }); }, [note]);
  const pin = (key) => {
    const on = pins.includes(key);
    if (!on && pins.length >= DECK_SIZE) { setNote(t('deck.full', { n: DECK_SIZE })); return; }
    if (on && pins.length <= 1) { setNote(t('deck.lastPin')); return; }
    setNote(null);
    update((d) => togglePin(d, key, all));
  };
  const group = (title, keys) => (
    <>
      <div className="section-label">{tc(title)}</div>
      <div className="all-grid">
        {keys.map((key) => {
          const s = sessions[key];
          const on = pins.includes(key);
          return (
            <div key={key} className={`all-tile deck-${key}`}>
              <button type="button" className="all-start" onClick={() => onStart(key)}>
                <SessionArt type={key} />
                <span className="all-name">{tc(s.label)}</span>
                <span className="all-min">{s.minutes} {t('home.deckMin')}</span>
              </button>
              <button type="button" className={`all-pin${on ? ' on' : ''}`} aria-pressed={on} aria-label={t('deck.pin', { label: s.label })} onClick={() => pin(key)}><Icon name="star" /></button>
            </div>
          );
        })}
      </div>
    </>
  );
  return (
    <Sheet title={t('deck.allTitle')} onClose={onClose}>
      <p className="muted small" style={{ margin: '0 4px 8px' }}>{t('deck.pinNote', { n: DECK_SIZE })}</p>
      <p ref={noteRef} className={note ? 'small deck-note-line' : 'sr-only'} role="status">{tc(note)}</p>
      {group(t('deck.follow'), all.filter((k) => !LOG_KEYS.includes(k)))}
      {group(t('deck.log'), all.filter((k) => LOG_KEYS.includes(k)))}
    </Sheet>
  );
}

function Deck({ keys, sessions, restDay, logged, onStart }) {
  const doneKeys = logged.map((w) => w.workout_type);
  const [order, setOrder] = useState(() => deckOrder(keys, { restDay, logged: doneKeys }));
  const [dx, setDx] = useState(0);
  const drag = useRef(null);
  const swallow = useRef(false); // a swipe ends in a click: don't start the session

  const down = (e) => { drag.current = { x: e.clientX, y: e.clientY, moved: false }; };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const x = e.clientX - d.x;
    if (!d.moved && Math.abs(x) > 8 && Math.abs(x) > Math.abs(e.clientY - d.y)) d.moved = true;
    if (d.moved) setDx(x);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved && Math.abs(dx) > SWIPE) setOrder((o) => swipeDeck(o, dx < 0 ? 1 : -1));
    setDx(0);
    swallow.current = Boolean(d?.moved);
  };
  const tapTop = (key) => {
    if (swallow.current) { swallow.current = false; return; }
    onStart(key);
  };

  const shown = order.slice(0, 3);
  return (
    <div className="deck">
        {shown.map((key, i) => {
          const s = sessions[key];
          const done = logged.find((w) => w.workout_type === key);
          const note = done ? `${t('home.loggedToday')}${done.duration_min ? ` · ${done.duration_min} ${t('home.deckMin')}` : ''}` : s.note;
          const body = (
            <>
              <SessionArt type={key} />
              <span className="deck-min" aria-hidden="true">{done ? <Icon name="check" /> : `${s.minutes} ${t('home.deckMin')}`}</span>
              <span className="deck-name">{tc(s.label)}</span>
              <span className="deck-note">{tc(note)}</span>
              {done ? null : <span className="sr-only">{`${s.minutes} ${t('home.deckMin')}`}</span>}
            </>
          );
          const style = i === 0 && dx ? { translate: `${dx}px 0`, rotate: `${dx / 18}deg`, transition: 'none' } : undefined;
          const cls = `deck-card deck-${key} deck-pos-${i}`;
          if (i > 0) {
            return (
              <button key={key} type="button" className={cls} aria-label={`${t('home.deckShow', { label: s.label })}, ${s.minutes} ${t('home.deckMin')}`} onClick={() => setOrder((o) => bringToFront(o, key))}>{body}</button>
            );
          }
          if (done) return <Link key={key} to={`/history/${done.id}`} className={cls} style={style}>{body}</Link>;
          return (
            <button key={key} type="button" className={cls} style={style}
              onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={() => tapTop(key)}>
              {body}
            </button>
          );
        })}
    </div>
  );
}
