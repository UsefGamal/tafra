import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';

import BodyMap from '../components/BodyMap.jsx';
import Icon from '../components/Icon.jsx';
import MuscleTags from '../components/MuscleTags.jsx';
import { capitalize, entryFor, thumbOf } from '../lib/catalogue.js';
import { exerciseGroups, GROUPS16 } from '../lib/muscleGroups.js';
import { OwnThumb } from '../components/OwnMedia.jsx';
import { hasFiles } from '../lib/exerciseMedia.js';
import { useMediaFiles } from '../store/exerciseMedia.js';
import * as D from '../lib/data.js';
import { t, tc, nums } from '../lib/i18n.js';
import { TAG_GROUPS } from '../lib/muscles.js';
import { useCatalogue } from '../store/catalogue.js';
import { content, useData } from '../store/useData.js';
import Catalogue from './Catalogue.jsx';
import useViewState from '../components/useViewState.js';
import { findsMove } from '../lib/arabicMoves.js';
import MoveName from '../components/MoveName.jsx';

// The six groups an exercise you add yourself is saved with.
export const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core'];
const LIT = { lit: 'color-mix(in srgb, var(--accent) 85%, transparent)' };
// A muscle page's add form starts on the one of the six that lists under
// that muscle again (lib/muscleGroups.js OLD_GROUP); others start on Chest.
const SIX = { chest: 'Chest', back: 'Back', shoulders: 'Shoulders', biceps: 'Arms', triceps: 'Arms', abs: 'Core', quads: 'Legs', hamstrings: 'Legs', glutes: 'Legs' };

export default function Library() {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  // The search, muscle and map come back as they were (Yusuf, 27 Nov).
  const [q, setQ] = useViewState('q', '');
  const [muscle, setMuscle] = useViewState('muscle', null);
  // Equipment (UX compare item 15): filters your exercises and the photo catalogue together.
  const [equipment, setEquipment] = useViewState('cat-equipment', '');
  const query = useDeferredValue(q); // typing stays instant while the list catches up
  const [showMap, setShowMap] = useViewState('map', false);
  const { catalogue } = useCatalogue();
  const files = useMediaFiles((s) => s.files);
  // The picked group's chip scrolls into sight (picked from By muscle or the map).
  const chips = useRef(null);
  useEffect(() => {
    const on = chips.current?.querySelector('.chip-btn.on');
    if (on && chips.current.scrollWidth > chips.current.clientWidth) chips.current.scrollLeft = Math.max(0, on.offsetLeft - chips.current.offsetLeft - 16);
  }, [muscle]);
  const [newName, setNewName] = useState('');
  // What you pick in the select holds only on the muscle it was picked on.
  const [picked, setPicked] = useState(null);
  const newMuscle = picked?.on === muscle ? picked.value : (muscle && SIX[muscle]) || 'Chest';
  const setNewMuscle = (value) => setPicked({ on: muscle, value });
  const bests = useMemo(() => D.personalBests(data), [data]);
  // Your exercises by the 16 groups: the hand-checked muscles, else the
  // catalogue's, else the group you saved it with.
  const mainOf = useMemo(() => {
    const m = new Map();
    for (const e of data.exercises) m.set(e.id, exerciseGroups(e, content.training, catalogue ? entryFor(e.name, content.training, catalogue.byId) : null).main);
    return m;
  }, [data.exercises, catalogue]);
  // With no muscle or search, only the ones you added yourself show above
  // the groups (or all of yours while the photos load or are missing).
  const filtered = !!(muscle || query.trim() || equipment);
  // The catalogue's kinds, or your own exercises' while the photos are missing.
  const kinds = useMemo(() => [...new Set((catalogue ? catalogue.exercises : data.exercises).map((e) => (e.equipment || 'other').toLowerCase()))].sort(), [catalogue, data.exercises]);
  // Your own exercises say "Bodyweight", the photo catalogue "body only".
  const ALIAS = catalogue ? { bodyweight: 'body only', kettlebell: 'kettlebells', band: 'bands' } : {};
  const own = (e) => { const k = (e.equipment || 'other').toLowerCase(); return ALIAS[k] || k; };
  const gear = (e) => (catalogue ? entryFor(e.name, content.training, catalogue.byId)?.equipment : null) || own(e);
  const list = data.exercises
    .filter((e) => (filtered || !catalogue || e.custom))
    .filter((e) => (!muscle || mainOf.get(e.id)?.includes(muscle)) && findsMove(query, `${e.name} ${tc(e.name)}`))
    .filter((e) => !equipment || gear(e) === equipment)
    .sort((a, b) => a.name.localeCompare(b.name));

  // Your own picture first, then the catalogue's.
  const rowThumb = (e) => {
    const own = e.media && hasFiles(e.media, files);
    const c = catalogue ? thumbOf(entryFor(e.name, content.training, catalogue.byId)) : null;
    let stock = null;
    if (c) stock = <img className="thumb" src={`exercise-db/${c}`} alt="" loading="lazy" decoding="async" />;
    else if (catalogue || own) stock = <span className="thumb blank" />;
    return own ? <OwnThumb media={e.media} className="thumb" fallback={stock} /> : stock;
  };

  const add = (e) => {
    e.preventDefault();
    update((d) => D.addCustomExercise(d, { name: newName, muscle_group: newMuscle }));
    setNewName('');
    setPicked(null);
  };

  return (
    <div className="page">
      <h1 className="page-title tab-title">{t('library.library')}</h1>
      <input type="text" placeholder={t('library.searchExercises')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('aria.searchExercises')} style={{ marginBottom: 12 }} data-tour="library-search" />
      {/* Search and muscle chips first; the body map opens on request so the list starts on the first screen (UX-25). */}
      <div ref={chips} data-tour="library-chips" className="chip-row scroll" role="group" aria-label={t('library.filter')}>
        <button type="button" className={`chip-btn${!muscle ? ' on' : ''}`} aria-pressed={!muscle} onClick={() => setMuscle(null)}>{t('library.all')}</button>
        {GROUPS16.map((g) => (
          <button key={g.key} type="button" className={`chip-btn${muscle === g.key ? ' on' : ''}`} aria-pressed={muscle === g.key} onClick={() => setMuscle(muscle === g.key ? null : g.key)}>{tc(g.label)}</button>
        ))}
      </div>
      {kinds.length ? (
        <select value={equipment} onChange={(e) => setEquipment(e.target.value)} aria-label={t('aria.equipment')} style={{ margin: '12px 0 4px' }}>
          <option value="">{t('library.anyEquipment')}</option>
          {kinds.map((k) => <option key={k} value={k}>{capitalize(k)}</option>)}
        </select>
      ) : null}
      <button type="button" className="btn ghost small" style={{ paddingInlineStart: 4, marginBottom: 8 }} aria-expanded={showMap} onClick={() => setShowMap(!showMap)}><Icon name="person" /> {t(showMap ? 'library.hideMap' : 'library.showMap')}</button>
      {showMap ? (
        <section className="card">
          <BodyMap fine groupFill={muscle ? { [muscle]: LIT.lit } : null} onPick={(g) => setMuscle(muscle === g ? null : g)} label={t('library.mapLabel')} />
        </section>
      ) : null}
      {/* One Library (Yusuf, 29 Nov): your own exercises sit at the top of
          each muscle and of a search, the photo catalogue under them. */}
      {list.length ? (
      <>
      <div className="section-label">{t(filtered || !catalogue ? 'library.yours' : 'library.yourOwn', { n: list.length })}</div>
      <div className="list" style={{ marginBottom: 12 }}>
        {list.map((e) => {
          const b = bests.get(e.id);
          return (
            <Link key={e.id} to={`/library/${e.id}`} className="list-row">
              {rowThumb(e)}
              <div className="grow"><div><MoveName name={e.name} /></div>{TAG_GROUPS.includes(e.muscle_group) ? <><MuscleTags groups={[e.muscle_group]} />{e.equipment ? <div className="meta">{tc(e.equipment)}</div> : null}</> : <div className="meta">{tc(e.muscle_group)}{e.equipment ? ` · ${tc(e.equipment)}` : ''}</div>}</div>
              {b ? <span className="meta">{nums(`${b.weight_kg} × ${b.reps}`)}</span> : null}
              <Icon name="chev" className="icon chev" />
            </Link>
          );
        })}
      </div>
      </>
      ) : null}
      <Catalogue q={query} muscle={muscle} equipment={equipment} onPick={setMuscle} />
      <form className="card stack" onSubmit={add}>
        <strong>{t('library.add')}</strong>
        <input type="text" placeholder={t('library.name')} value={newName} onChange={(e) => setNewName(e.target.value)} aria-label={t('aria.newExercise')} />
        <select value={newMuscle} onChange={(e) => setNewMuscle(e.target.value)} aria-label={t('aria.muscleGroup')}>{MUSCLES.map((m) => <option key={m} value={m}>{tc(m)}</option>)}</select>
        <button type="submit" className="btn secondary" disabled={!newName.trim()}>{t('library.add2')}</button>
      </form>
    </div>
  );
}
