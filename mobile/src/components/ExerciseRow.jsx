import { Link } from 'react-router';

import { t } from '../lib/i18n.js';
import { tagGroups, targetLabel } from '../lib/muscles.js';
import { repsLeft } from '../lib/repsLeft.js';
import BodyMap from './BodyMap.jsx';
import Icon from './Icon.jsx';
import MuscleTags from './MuscleTags.jsx';

/** One exercise in a plan day: a small body map of the muscles it
 * targets (main bright, helpers dim, the angle when known), name, target muscle, sets x reps and
 * RIR (rest times show in the workout). Taps open the exercise (Library first, then the catalogue). */
export default function ExerciseRow({ ex, target, to }) {
  const groups = tagGroups(target);
  const detail = targetLabel(target);
  // The muscle names say the group (Home and Plan simplify): with names,
  // the tags shrink to their coloured shapes; without, the tag words stay.
  const showDetail = detail && !(groups.length === 1 && detail === groups[0]);
  // Each part stays whole, so a narrow row breaks between them, not inside "reps left".
  const meta = [t('plan.meta', { sets: ex.sets, reps: ex.reps }), repsLeft(ex.rir)].filter(Boolean)
    .map((part, i, all) => <span key={part}><span className="nowrap">{part}{i < all.length - 1 ? ' ·' : ''}</span>{i < all.length - 1 ? ' ' : ''}</span>);
  const body = (
    <>
      <div className="ex-thumb map" aria-hidden="true">
        {target ? <BodyMap bare zoom primary={target.main} secondary={target.helpers} focus={target.angle} size={68} /> : <Icon name="dumbbell" />}
      </div>
      <div className="grow">
        <div className="ex-name">{ex.pair ? <span className="pair">{ex.pair}</span> : null}{ex.name}</div>
        {target ? <div className="ex-target"><MuscleTags groups={groups} shapes={Boolean(showDetail)} />{showDetail ? <span className="ex-detail">{detail}</span> : null}</div> : null}
        <div className="ex-meta">{meta}</div>
        {ex.low_impact ? <div className="ex-meta"><span className="chip small">{t('safety.lowImpactSwap')}</span></div> : null}
        {ex.swapped_from ? <div className="ex-meta">{t('plan.instead', { name: ex.swapped_from })}</div> : null}
        {ex.note ? <div className="ex-note"><Icon name="info" className="icon" /> {ex.note}</div> : null}
        {ex.film_form ? <div className="ex-meta"><Icon name="video" className="icon inline" /> {t('plan.film')}</div> : null}
      </div>
      {to ? <Icon name="chev" className="icon chev" /> : null}
    </>
  );
  return to ? <Link to={to} className="ex-row">{body}</Link> : <div className="ex-row">{body}</div>;
}
