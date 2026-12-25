import { useEffect, useRef, useState } from 'react';

import Icon from './Icon.jsx';
import { t, tc } from '../lib/i18n.js';

import { tiltFromPhone, tiltFromPoint } from '../lib/tilt.js';
import { drawHoloPicture } from '../store/holoPicture.js';
import { shareImage } from '../store/share.js';

const resting = () => {
  const root = document.documentElement;
  return root.dataset.motion === 'reduce' || root.classList.contains('low-power')
    || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
};

/** Holographic card (Dec 2026, trendy round 2): a rank letter or badge that
 * leans and shines with the phone's tilt or a finger drag. The tilt sensor
 * is listened to only while the card is on screen; under reduced motion or
 * a low battery it stays flat with a still shine. Decoration only: the
 * same words are in the sheet as text. `share` ({ big | icon, label, sub,
 * file }) adds a "Share as picture" button under it. */
export default function HoloCard({ big, label, sub, share = null, small = false }) {
  const ref = useRef(null);
  const [saved, setSaved] = useState('');
  const sendPicture = async () => {
    setSaved('');
    try {
      const url = drawHoloPicture(share);
      const r = await shareImage(t('holo.shareTitle'), share.file, url);
      setSaved(r === 'downloaded' ? 'saved' : '');
    } catch {
      setSaved('failed');
    }
  };
  useEffect(() => {
    const el = ref.current;
    if (!el || resting()) return undefined;
    let raf = 0;
    let next = null;
    let touched = 0;
    const put = (v) => {
      if (!v) return;
      next = v;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        el.style.setProperty('--rx', `${next.rx}deg`);
        el.style.setProperty('--ry', `${next.ry}deg`);
        el.style.setProperty('--shine', `${next.shine}%`);
      });
    };
    const move = (e) => {
      const r = el.getBoundingClientRect();
      touched = Date.now();
      put(tiltFromPoint((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height));
    };
    const leave = () => put(tiltFromPoint(0.5, 0.5));
    const orient = (e) => { if (Date.now() - touched > 1200) put(tiltFromPhone(e.beta, e.gamma)); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointercancel', leave);
    window.addEventListener('deviceorientation', orient);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('pointercancel', leave);
      window.removeEventListener('deviceorientation', orient);
    };
  }, []);
  return (
    <>
    <div className="holo-wrap" aria-hidden="true">
      <div ref={ref} className={`holo${small ? ' holo-num' : ''}`}>
        <span className="holo-big">{big}</span>
        {label ? <span className="holo-label">{tc(label)}</span> : null}
        {sub ? <span className="holo-sub">{tc(sub)}</span> : null}
      </div>
    </div>
    {share ? (
      <div className="holo-share">
        <button type="button" className="btn secondary small" onClick={sendPicture}><Icon name="share" /> {t('holo.share')}</button>
        <span className="muted small" role="status">{saved ? t(saved === 'failed' ? 'holo.failed' : 'holo.saved') : ''}</span>
      </div>
    ) : null}
    </>
  );
}
