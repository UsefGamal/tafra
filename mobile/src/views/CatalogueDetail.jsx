import { Link, useNavigate, useParams } from 'react-router';

import AddToWorkout from '../components/AddToWorkout.jsx';
import Alternatives from '../components/Alternatives.jsx';
import BodyMap from '../components/BodyMap.jsx';
import ExercisePicture from '../components/ExercisePicture.jsx';
import Icon from '../components/Icon.jsx';
import OwnMediaEditor from '../components/OwnMediaEditor.jsx';
import { capitalize, groupOf, isStretch } from '../lib/catalogue.js';
import { t, tc } from '../lib/i18n.js';
import { hasFiles } from '../lib/exerciseMedia.js';
import { exercisePicture } from '../lib/movePicture.js';
import { ANGLES, MUSCLE, angleOf, helpersOf, musclesOf } from '../lib/muscles.js';

export const labels = (keys) => keys.map((m) => tc(MUSCLE[m]?.label || capitalize(m))).join(t('list.sep'));
import * as D from '../lib/data.js';
import { useCatalogue } from '../store/catalogue.js';
import { useMediaFiles } from '../store/exerciseMedia.js';
import { isAdvanced } from '../lib/levels.js';
import { trainingSettings } from '../lib/training.js';
import { content, useData } from '../store/useData.js';
import useViewState from '../components/useViewState.js';
import HowToSteps from '../components/HowToSteps.jsx';
import MoveName from '../components/MoveName.jsx';

const TABS = ['target', 'howto', 'equipment'];

/** The exercise page's three tabs (BeFit item 5): Target (the map and the
 * muscles), How to (the steps), Equipment (what it needs, and other ways
 * to train the same muscles). `map` and `others` come from the page. */
export function ExerciseTabs({ entry, target = null, map, others = null }) {
  const [tab, setTab] = useViewState('tab', 'target');
  const main = target ? target.main : entry ? musclesOf(entry) : [];
  const helpers = target ? target.helpers : entry ? helpersOf(entry) : [];
  const angle = target ? target.angle : entry ? angleOf(entry) : null;
  const data = useData((s) => s.data);
  const advanced = entry ? isAdvanced(entry.level, trainingSettings(data).level) : false;
  const steps = entry?.instructions || [];
  return (
    <>
      <div className="seg" role="tablist" aria-label={t('ex.tabs')} style={{ marginBottom: 12 }}>
        {TABS.map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(`ex.tab.${k}`)}</button>)}
      </div>
      {tab === 'target' ? (
        <>
          <section className="card">{map}</section>
          {main.length ? (
            <div className="card small">
              <div><span className="muted">{t('muscles.works')}</span> {labels(main)}</div>
              {angle ? <div><span className="muted">{t('muscles.focus')}</span> {tc(ANGLES[angle].label)}</div> : null}
              {helpers.length ? <div><span className="muted">{t('muscles.also')}</span> {labels(helpers)}</div> : null}
            </div>
          ) : null}
        </>
      ) : null}
      {tab === 'howto' ? (
        steps.length
          ? <HowToSteps className="card steps" steps={steps} />
          : <div className="card empty">{t('ex.noSteps')}</div>
      ) : null}
      {tab === 'equipment' ? (
        <>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6, margin: '0 0 12px' }}>
            {entry && isStretch(entry) ? <span className="chip accent">{t('kind.tag')}</span> : null}
            <span className="chip">{capitalize(entry?.equipment || 'body only')}</span>
            {entry?.level ? <span className="chip">{capitalize(entry.level)}</span> : null}
            {advanced ? <span className="chip warn">{t('levels.advanced')}</span> : null}
            {entry?.mechanic ? <span className="chip">{capitalize(entry.mechanic)}</span> : null}
            {entry?.force ? <span className="chip">{capitalize(entry.force)}</span> : null}
          </div>
          {others}
        </>
      ) : null}
    </>
  );
}

export default function CatalogueDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const { catalogue, error } = useCatalogue();
  const { files, read } = useMediaFiles();
  const back = <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> {t('nav.back')}</button>;
  if (error) return <div className="page">{back}<div className="card empty">{t('catalogueDetail.theExercisePhotosArentIn')}</div></div>;
  if (!catalogue) return <div className="page">{back}<div className="card empty">{t('catalogueDetail.loading')}</div></div>;
  const entry = catalogue.byId.get(id);
  if (!entry) return <div className="page">{back}<div className="card empty">{t('catalogueDetail.exerciseNotFound')}</div></div>;
  const mine = D.exerciseByName(data, entry.name);
  const here = Boolean(mine?.media) && hasFiles(mine.media, files);

  return (
    <div className="page">
      {back}
      <h1 className="page-title" style={{ marginTop: 4 }}><MoveName name={entry.name} /></h1>
      <ExercisePicture picture={exercisePicture({ name: entry.name, entry, media: here ? mine.media : null, training: content.training })} name={entry.name} />
      <OwnMediaEditor key={entry.id} ex={mine} add={{ name: entry.name, muscle_group: groupOf(entry), equipment: entry.equipment }} missing={read && Boolean(mine?.media) && !here} />
      <ExerciseTabs
        entry={entry}
        map={<BodyMap primary={musclesOf(entry)} secondary={helpersOf(entry)} focus={angleOf(entry)} label={t('muscles.mapLabel', { muscles: labels(musclesOf(entry)) })} />}
        others={<Alternatives key={entry.id} entry={entry} catalogue={catalogue} />}
      />
      <AddToWorkout name={entry.name} group={groupOf(entry)} equipment={entry.equipment} />
      {mine ? (
        <Link to={`/library/${mine.id}`} className="btn secondary"><Icon name="book" /> {t('catalogueDetail.inYourLibrary')}</Link>
      ) : (
        <button type="button" className="btn secondary" onClick={() => update((d) => D.addCustomExercise(d, { name: entry.name, muscle_group: groupOf(entry), equipment: entry.equipment }))}>
          <Icon name="plus" /> {t('catalogueDetail.addToYourLibrary')}
        </button>
      )}
    </div>
  );
}
