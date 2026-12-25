// "Your muscles" in 3D (Stats > Muscles): turn the body with a finger, tap a
// muscle to read its week. The page's list stays the full version without
// sight, so the figure is hidden from TalkBack. The flat map takes its place
// while it loads and whenever 3D can't run.
// Shared under CC BY-SA 4.0, see public/body3d/LICENSE.txt.
import { useEffect, useRef, useState } from 'react';

import { bodyViewer } from './body3dGl.js';
import BodyMap from './BodyMap.jsx';
import Sheet from './Sheet.jsx';
import { dragAngle, isTap, PART_GROUP, parseModel, partColours, SLOW_FRAMES, START_ANGLE, tooSlow, turnBy, viewAt, VIEWS } from '../lib/body3d.js';
import { t, tc } from '../lib/i18n.js';
import { GROUP16 } from '../lib/muscleGroups.js';
import { stillPictures } from '../store/motionFx.js';

// Set once this phone has shown it can't: no second try until the app restarts.
let gaveUp = false;
let model = null;

async function loadModel() {
  if (!model) {
    const res = await fetch('body3d/body-v1.bin');
    if (!res.ok) throw new Error(`body3d ${res.status}`);
    model = parseModel(await res.arrayBuffer());
  }
  return model;
}

/** Reads CSS colours (variables, color-mix) as the numbers the shader takes,
 * each painted over the plain body like on the flat map. */
function readColours(fill) {
  const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const probe = document.body.appendChild(document.createElement('i'));
  // Reduce Motion's near-zero transitions would hand back the colour before.
  probe.style.setProperty('transition', 'none', 'important');
  const paint = (css) => { probe.style.color = css; pen.fillStyle = getComputedStyle(probe).color; pen.fillRect(0, 0, 1, 1); };
  const over = (css) => { paint('var(--body)'); if (css) paint(css); return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); };
  const plain = over(null);
  const colours = Object.fromEntries(Object.entries(fill).map(([k, css]) => [k, over(css)]));
  probe.remove();
  return { plain, colours };
}

/** The canvas and the finger. `turn` is a ref the view buttons call. */
function Figure({ fill, picked, onPick, onView, onReady, onFail, turn }) {
  const box = useRef(null);
  const now = useRef(/** @type {any} */ ({}));
  now.current = { ...now.current, onPick, onView, onReady, onFail };
  const paint = useRef(() => {});

  useEffect(() => {
    const read = () => {
      const { plain, colours } = readColours(fill);
      now.current.colours = partColours(colours, plain, picked);
      now.current.light = document.documentElement.dataset.theme === 'light';
      paint.current();
    };
    read();
    // Auto theme can change while the sheet is open.
    const theme = new MutationObserver(read);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-palette'] });
    return () => theme.disconnect();
  }, [fill, picked]);

  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('data-noswipe', '');
    box.current.append(canvas);
    let viewer = null;
    let losses = 0;
    let ended = false;
    let raf = 0;
    let waiting = 0;
    let angle = now.current.angle ?? START_ANGLE;
    let finger = null;
    const gaps = [];

    const draw = () => {
      if (!viewer) return;
      viewer.draw(angle, now.current.colours, now.current.light);
      now.current.angle = angle;
      now.current.onView(viewAt(angle));
    };
    paint.current = draw;
    const fail = () => { gaveUp = true; if (!ended) now.current.onFail(); };
    const start = (m) => {
      viewer = null;
      try { viewer = m && bodyViewer(canvas, m); } catch { /* the driver refused: the flat map stays */ }
      if (!viewer) { fail(); return; }
      size();
      now.current.onReady(true);
    };
    const size = () => {
      const r = document.documentElement.classList.contains('low-power') ? 1 : Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * r));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * r));
      draw();
    };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    // Steps until `step(ms since the last frame)` says it is done.
    const run = (step) => {
      stop();
      let last = performance.now();
      let first = true;
      const frame = (time) => {
        // Frames that follow each other say how fast this phone draws; a
        // drag doesn't, it waits for the finger.
        if (!first && gaps.length < SLOW_FRAMES) {
          gaps.push(time - last);
          if (tooSlow(gaps)) { fail(); return; }
        }
        first = false;
        const ms = Math.min(40, Math.max(0, time - last));
        last = time;
        const more = step(ms);
        draw();
        raf = more ? requestAnimationFrame(frame) : 0;
      };
      raf = requestAnimationFrame(frame);
    };

    turn.current = (to) => {
      const from = angle;
      const by = turnBy(from, to);
      if (stillPictures()) { stop(); angle = from + by; draw(); return; }
      let spent = 0;
      run((ms) => { spent = Math.min(380, spent + ms); angle = from + by * (1 - (1 - spent / 380) ** 3); return spent < 380; });
    };

    const down = (e) => {
      if (finger) return;
      stop();
      canvas.setPointerCapture(e.pointerId);
      finger = { id: e.pointerId, x: e.clientX, y: e.clientY, angle, since: e.timeStamp, moved: 0, lastX: e.clientX, lastTime: e.timeStamp, speed: 0 };
    };
    const move = (e) => {
      if (finger?.id !== e.pointerId) return;
      const dx = e.clientX - finger.x;
      finger.moved = Math.max(finger.moved, Math.hypot(dx, e.clientY - finger.y));
      if (finger.moved < 8) return;
      const ms = e.timeStamp - finger.lastTime;
      if (ms > 0) {
        finger.speed = 0.6 * finger.speed + (0.4 * (e.clientX - finger.lastX)) / ms;
        finger.lastX = e.clientX;
        finger.lastTime = e.timeStamp;
      }
      angle = dragAngle(finger.angle, dx, canvas.clientWidth);
      raf ||= requestAnimationFrame(() => { raf = 0; draw(); });
    };
    const up = (e) => {
      if (finger?.id !== e.pointerId) return;
      const f = finger;
      finger = null;
      if (f.moved < 8) {
        if (!viewer || !isTap(f.moved, e.timeStamp - f.since)) return;
        const r = canvas.getBoundingClientRect();
        const k = canvas.width / r.width;
        now.current.onPick(PART_GROUP[viewer.pick(angle, (e.clientX - r.left) * k, (e.clientY - r.top) * k, Math.round(12 * k))]);
        return;
      }
      if (stillPictures() || e.timeStamp - f.lastTime > 60) return;
      let speed = (-f.speed * Math.PI) / canvas.clientWidth;
      run((ms) => { angle += speed * ms; speed *= Math.exp(-ms / 160); return Math.abs(speed) > 1e-4; });
    };
    const cancel = () => { finger = null; };
    // Android can take the graphics memory back while the app is away, and
    // gives it again on return. Twice while in view, or not given back, means
    // the flat map until the sheet is opened again.
    const wait = () => { waiting = setTimeout(() => { if (document.hidden) wait(); else now.current.onFail(); }, 3000); };
    const lost = (e) => {
      if (ended) return;
      e.preventDefault();
      stop();
      viewer = null;
      if (!document.hidden) losses += 1;
      if (losses > 1) { now.current.onFail(); return; }
      now.current.onReady(false);
      clearTimeout(waiting);
      wait();
    };
    const restored = () => { clearTimeout(waiting); if (!ended && losses < 2) start(model); };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    const watch = new ResizeObserver(size);
    watch.observe(box.current);
    loadModel().then((m) => { if (!ended) start(m); }, () => { if (!ended) now.current.onFail(); });
    return () => {
      ended = true;
      stop();
      clearTimeout(waiting);
      watch.disconnect();
      viewer?.close();
      canvas.remove();
      paint.current = () => {};
    };
  }, [turn]);

  return <div ref={box} className="body3d-canvas" aria-hidden="true" />;
}

/** `fill`: { group: colour or null }. `fact(group)`: { tag, line } for the
 * tapped muscle (tag may be null). `onExercises(group)` opens its exercises,
 * `onList` goes to the list on the page. */
export default function Body3DSheet({ modes, legend, fill, empty, fact, onExercises, onList, onClose }) {
  const [state, setState] = useState(gaveUp ? 'off' : 'loading');
  const [picked, setPicked] = useState(/** @type {string | null} */ (null));
  const [view, setView] = useState(/** @type {string | null} */ (null));
  const turn = useRef(/** @type {(to: number) => void} */ (() => {}));
  const pick = (g) => { if (!empty) setPicked((was) => (g && g !== was ? g : null)); };
  const f = picked ? fact(picked) : null;
  return (
    <Sheet title={t('body3d.title')} onClose={onClose}>
      {modes}
      <div className="body3d">
        {state === 'on' ? null : <div className="body3d-flat"><BodyMap bare fine groupFill={fill} label={t('body3d.title')} onPick={state === 'off' ? pick : undefined} /></div>}
        {state === 'off' ? null : <Figure fill={fill} picked={picked} onPick={pick} onView={setView} turn={turn} onReady={(ok) => setState(ok ? 'on' : 'loading')} onFail={() => setState('off')} />}
        {state !== 'on' ? null : (
          <div className="seg body3d-views">
            {Object.keys(VIEWS).map((k) => <button key={k} type="button" className={view === k ? 'on' : ''} aria-pressed={view === k} onClick={() => turn.current(VIEWS[k])}>{t(`body3d.${k}`)}</button>)}
          </div>
        )}
      </div>
      {state === 'off' ? <p className="muted small body3d-off" role="status">{t('body3d.off')}</p> : null}
      {legend}
      <div className="body3d-fact">
        <div className="grow" role="status">
          {f ? <><strong>{tc(GROUP16[picked].label)}</strong> {f.tag ? <span className="chip">{f.tag}</span> : null}<small>{tc(f.line)}</small></> : <span className="muted">{t(empty ? 'body3d.empty' : state === 'off' ? 'body3d.tap' : 'body3d.hint')}</span>}
        </div>
        <button type="button" className="btn ghost" onClick={() => (f ? onExercises(picked) : onList())}>{t(f ? 'body3d.exercises' : 'body3d.list')}</button>
      </div>
    </Sheet>
  );
}
