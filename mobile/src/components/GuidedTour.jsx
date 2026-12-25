import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { todayISO } from '../lib/dates.js';
import { t } from '../lib/i18n.js';
import { holdModal } from '../lib/modal.js';
import { pushOverlay } from '../lib/overlays.js';
import { moduleOn } from '../lib/data.js';
import { PAGE_NAME, finishTour, placeTip, stopTarget, tourStops } from '../lib/tour.js';
import { tap } from '../store/feedback.js';
import { useData } from '../store/useData.js';

const PAD = 6; // light around the control

const clampSpot = (r, top, bottom) => {
  const t = Math.max(r.top, top);
  const b = Math.min(r.top + r.height, bottom);
  return b - t < 8 ? null : { ...r, top: t, height: b - t, bottom: b };
};
const present = () => [...document.querySelectorAll('[data-tour]')].map((el) => el.getAttribute('data-tour'));
const find = (name) => (name ? document.querySelector(`[data-tour="${name}"]`) : null);
const route = () => (window.location.hash || '#/').slice(1).split('?')[0] || '/';
const go = (page) => { if (route() !== page) window.location.hash = `#${page}`; };
// Where the tour was, so it carries on after the app comes back from the
// background (the intro replays then and unmounts the tour for a moment).
let resumeAt = 0;
const TICK = 60; // ms between looks for the stop's control
const SETTLE = 5; // looks while the page draws (300 ms)
const WAIT = 20; // then give up on a control that never shows (1.2 s)

/** The guided tour (ONB-3): the screen dims, a spotlight lands on one
 * control at a time with a tip card beside it, page by page: Home, Plan,
 * Start, Meals, Library, Stats and Settings, each opened in turn. Next, a
 * tap on the lit control or on the dim goes on; Back goes back; Skip (or
 * Android Back) ends it on Home. Which stops, and where the tip goes, is
 * lib/tour.js. */
export default function GuidedTour() {
  const update = useData((s) => s.update);
  const [stops] = useState(() => {
    const d = useData.getState().data;
    return tourStops({ meals: moduleOn(d, 'meals'), weight: moduleOn(d, 'weight') && !d.safety?.hide_weight }, { full: Boolean(d.settings?.tour?.full) });
  });
  // The control lit for this stop: undefined while the page draws.
  const [lit, setLit] = useState(undefined);
  const [i, setIndex] = useState(() => resumeAt);
  const setI = (n) => { resumeAt = n; setLit(undefined); setIndex(n); };
  const [dir, setDir] = useState(1);
  const [rect, setRect] = useState(null);
  const [tipH, setTipH] = useState(200);
  const card = useRef(null);

  const stop = stops[i];
  const end = (skipped) => { resumeAt = 0; go('/'); update((d) => finishTour(d, todayISO(), { skipped })); };
  useEffect(() => pushOverlay(() => end(true)), []);
  // Screen readers stay on the tour card, not the page behind (FLOW-1).
  const held = useRef(null);
  const tourRef = useCallback((node) => { held.current?.(); held.current = node ? holdModal(node) : null; }, []);
  // Both bars stay in place while the tour scrolls the page (styles.css).
  useEffect(() => {
    document.documentElement.classList.add('touring');
    return () => document.documentElement.classList.remove('touring');
  }, []);

  // Open the stop's page, then wait for its control. A control that never
  // shows (no meals planned today) is passed over, the way we were going.
  useEffect(() => {
    if (!stop) return undefined;
    setLit(undefined);
    go(stop.page);
    let n = 0;
    let id;
    const look = () => {
      const name = stopTarget(stop, present());
      n += 1;
      // A control lights once the page has drawn; a tab stop with no tab on
      // screen waits for the whole page (a slow first open) before it shows
      // in the middle.
      if (stop.target == null || (name && n >= SETTLE) || (name === null && n >= WAIT)) { setLit(name); return; }
      if (n > WAIT) {
        const to = i + dir;
        if (to < 0) setDir(1);
        else if (to >= stops.length) end(false);
        else setI(to);
        return;
      }
      id = setTimeout(look, TICK);
    };
    id = setTimeout(look, stop.target == null ? 0 : TICK);
    return () => clearTimeout(id);
  }, [i, dir]);

  // Bring the control into view, then light it; follow it on resize and
  // while the page slides in.
  useLayoutEffect(() => {
    const el = lit ? find(lit) : null;
    if (!el) { setRect(null); return undefined; }
    if (!el.closest('.tabbar')) el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const measure = () => {
      const r = el.getBoundingClientRect();
      setRect({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2, bottom: r.bottom + PAD });
    };
    measure();
    const raf = requestAnimationFrame(measure);
    const later = setTimeout(measure, 350);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { passive: true });
    return () => { cancelAnimationFrame(raf); clearTimeout(later); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure); };
  }, [lit]);

  // The card's height decides where it goes. It can change while it shows (a
  // font that loads late, larger text), so it is followed.
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return undefined;
    const size = () => setTipH(el.offsetHeight);
    size();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const seen = new ResizeObserver(size);
    seen.observe(el);
    return () => seen.disconnect();
  }, [i, lit]);

  useLayoutEffect(() => {
    // Focus the card once it shows, so TalkBack reads the new stop.
    if (lit !== undefined) card.current?.focus({ preventScroll: true });
  }, [i, lit]);

  if (!stop) return null;
  const ready = lit !== undefined;
  const last = i === stops.length - 1;
  const next = () => { if (!ready) return; tap(); if (last) end(false); else { setDir(1); setI(i + 1); } };
  const back = () => { if (i > 0) { setDir(-1); setI(i - 1); } };
  const rawSpot = lit ? rect : null;
  const css = getComputedStyle(document.documentElement);
  const sat = parseFloat(css.getPropertyValue('--sat')) || 0;
  const sab = parseFloat(css.getPropertyValue('--sab')) || 0;
  // The light stays clear of the status and nav bars when the page scrolls.
  const spot = rawSpot ? clampSpot(rawSpot, sat, window.innerHeight - sab) : null;
  const place = placeTip(spot, { height: window.innerHeight, top: sat, bottom: sab }, tipH);

  return (
    <div ref={tourRef} className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      {/* The dim, and a tap anywhere on it goes on. Hidden from TalkBack:
          the card's buttons do the same. */}
      <button type="button" className={`tour-dim${spot ? ' clear' : ''}`} tabIndex={-1} aria-hidden="true" onClick={next} />
      {spot ? (
        <button type="button" className="tour-spot" tabIndex={-1} aria-hidden="true" onClick={next}
          style={{ top: spot.top, left: spot.left, width: spot.width, height: spot.height }} />
      ) : null}
      <div ref={card} tabIndex={-1} className={`tour-card ${place.side}${ready ? '' : ' wait'}`} style={{ top: place.top }} key={stop.id} aria-busy={!ready}>
        <div className="tour-count">{t('tour.count', { page: t(PAGE_NAME[stop.page]), n: i + 1, of: stops.length })}</div>
        <h2 id="tour-title" className="tour-title">{t(`tour.${stop.id}.title`)}</h2>
        <p className="tour-body">{t(`tour.${stop.id}.body`)}</p>
        <div className="tour-dots" aria-hidden="true">{stops.map((s, n) => <span key={s.id} className={n === i ? 'on' : ''} />)}</div>
        <div className="tour-actions">
          {last ? <span /> : <button type="button" className="btn ghost small tour-skip" onClick={() => end(true)}>{t('tour.skip')}</button>}
          <div className="row" style={{ gap: 8 }}>
            {i > 0 ? <button type="button" className="btn secondary small tour-btn" onClick={back}>{t('setup.back')}</button> : null}
            <button type="button" className="btn small tour-btn" onClick={next}>{last ? t('tour.done') : i === 0 && stop.id === 'hello' ? t('tour.go') : t('setup.next')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
