import { useMemo } from 'react';
import { Link } from 'react-router';

import BodyMap from '../components/BodyMap.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Icon from '../components/Icon.jsx';
import MuscleTags from '../components/MuscleTags.jsx';
import { filterCatalogue, isStretch, thumbOf } from '../lib/catalogue.js';
import { t, tc } from '../lib/i18n.js';
import { countByGroup, GROUP16, GROUPS16, musclesOfGroup } from '../lib/muscleGroups.js';
import { MUSCLE, anglesOf, musclesOf, targetText } from '../lib/muscles.js';
import { useCatalogue } from '../store/catalogue.js';
import useViewState from '../components/useViewState.js';
import MoveName from '../components/MoveName.jsx';

const PAGE = 40;

/** The 16 groups as rows, each with its muscles lit on a small map and
 * how many exercises work it (BeFit items 10 and 17). */
export function ByMuscle({ counts, onPick }) {
  // Swipe cards (Dec 2026, trendy round 2 features): the 16 groups as a
  // sideways row of cards, each with its muscles lit, snapping one by one.
  return (
    <>
      <div className="section-label">{t('library.byMuscle')}</div>
      <div className="r-carousel muscle-cards" role="list" aria-label={t('library.byMuscle')}>
        {GROUPS16.map((g) => (
          <div key={g.key} role="listitem" className="m-card-item">
            <button type="button" className="r-card m-card" onClick={() => onPick(g.key)}>
              <span className="muscle-thumb" aria-hidden="true"><BodyMap bare zoom primary={g.muscles} size={96} label="" /></span>
              <span className="r-card-name">{tc(g.label)}</span>
              {counts ? <span className="r-card-meta">{counts.stretch[g.key] ? t('mg.countStretch', { n: counts.train[g.key], s: counts.stretch[g.key] }) : t('mg.count', { n: counts.train[g.key] })}</span> : null}
            </button>
          </div>
        ))}
      </div>
    </>
  );
}

/** The whole bundled catalogue, with photos. Rendered inside Library.
 * `muscle` is one of the 16 groups; with none picked and nothing typed,
 * the groups come first. */
export default function Catalogue({ q, muscle, equipment = '', onPick }) {
  const { catalogue, error } = useCatalogue();
  // Kept for coming back from an exercise (lib/viewMemory.js), with how far
  // the list was opened, so the scroll lands on the same row.
  const [limit, setLimit] = useViewState('cat-limit', PAGE);
  const [pickedMuscle, setPickedMuscle] = useViewState('cat-muscle', null);
  const [pickedAngle, setPickedAngle] = useViewState('cat-angle', null);
  // Training first; stretches are their own list (Yusuf, 19 Nov).
  const [kind, setKind] = useViewState('cat-kind', 'train');
  const counts = useMemo(() => {
    if (!catalogue) return null;
    const of = (stretch) => countByGroup(catalogue.exercises.filter((e) => isStretch(e) === stretch).map((e) => ({ main: musclesOf(e) })));
    return { train: of(false), stretch: of(true) };
  }, [catalogue]);
  if (error) return <div className="card empty">{t('library.noPhotos')}</div>;
  if (!catalogue) return <div className="card empty">{t('library.loading')}</div>;
  if (!muscle && !q.trim() && !equipment && onPick) return <ByMuscle counts={counts} onPick={onPick} />;
  // A finer muscle only counts while its group is the one picked. A group
  // with one muscle (Chest, Biceps) goes straight to its angles.
  const inGroup = muscle ? musclesOfGroup(muscle).map((k) => MUSCLE[k]) : [];
  const only = inGroup.length === 1 ? inGroup[0].key : null;
  const fine = only || (pickedMuscle && inGroup.some((m) => m.key === pickedMuscle) ? pickedMuscle : null);
  const angles = fine ? anglesOf(fine) : [];
  const angle = angles.some((a) => a.key === pickedAngle) ? pickedAngle : null;
  const both = filterCatalogue(catalogue.exercises, { q, group16: muscle, equipment: equipment || null, muscle: fine, angle });
  const stretches = both.filter(isStretch).length;
  // A muscle with no stretches (or only stretches) shows what it has.
  const shownKind = kind === 'stretch' ? (stretches ? 'stretch' : 'train') : (both.length - stretches || !stretches ? 'train' : 'stretch');
  const list = both.filter((e) => (shownKind === 'stretch') === isStretch(e));
  const chip = (on, label, onClick) => (
    <button key={label} type="button" className={`chip-btn${on ? ' on' : ''}`} aria-pressed={on} onClick={() => { onClick(); setLimit(PAGE); }}>{tc(label)}</button>
  );
  return (
    <>
      <div className="seg" role="group" aria-label={t('kind.label')} style={{ marginBottom: 12 }}>
        {[['train', both.length - stretches], ['stretch', stretches]].map(([k, n]) => (
          <button key={k} type="button" className={shownKind === k ? 'on' : ''} aria-pressed={shownKind === k} onClick={() => { setKind(k); setLimit(PAGE); }}>{t(`kind.${k}`, { n })}</button>
        ))}
      </div>
      {inGroup.length > 1 ? (
        <div className="chip-row" role="group" aria-label={t('muscles.pick')}>
          {chip(!fine, t('muscles.all', { group: GROUP16[muscle].label }), () => setPickedMuscle(null))}
          {inGroup.map((m) => chip(fine === m.key, m.label, () => { setPickedMuscle(m.key); setPickedAngle(null); }))}
        </div>
      ) : null}
      {angles.length ? (
        <div className="chip-row" role="group" aria-label={t('muscles.angle')}>
          {chip(!angle, t('muscles.anyAngle'), () => setPickedAngle(null))}
          {angles.map((a) => chip(angle === a.key, a.label, () => setPickedAngle(a.key)))}
        </div>
      ) : null}
      <div className="section-label">{t('muscles.count', { n: list.length })}</div>
      <div className="list">
        {list.slice(0, limit).map((e) => (
          <Link key={e.id} to={`/catalogue/${encodeURIComponent(e.id)}`} className="list-row">
            {thumbOf(e) ? <img className="thumb" src={`exercise-db/${thumbOf(e)}`} alt="" loading="lazy" decoding="async" /> : <span className="thumb blank" />}
            <div className="grow"><div><MoveName name={e.name} /></div><MuscleTags target={{ main: musclesOf(e) }} /><div className="meta">{[isStretch(e) ? t('kind.tag') : null, targetText(e), tc(e.equipment)].filter(Boolean).join(' · ')}</div></div>
            <Icon name="chev" className="icon chev" />
          </Link>
        ))}
        {!list.length ? <EmptyState art="search" className="in-list" note={t('empty.search')} /> : null}
      </div>
      {list.length > limit ? <button type="button" className="btn secondary" onClick={() => setLimit(limit + PAGE)}>{t('catalogue.showMoreLeft', { x: list.length - limit })}</button> : null}
      <p className="muted small" style={{ margin: '12px 16px' }}>{t('catalogue.photosAndInstructionsFreeexercisedbPublic')}</p>
    </>
  );
}
