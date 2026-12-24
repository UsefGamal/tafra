import { useState } from 'react';

import { t } from '../lib/i18n.js';
import ExercisePhotos from './ExercisePhotos.jsx';
import LoopVideo from './LoopVideo.jsx';
import OwnMedia from './OwnMedia.jsx';

/** The big picture of an exercise (lib/movePicture.js exercisePicture), the
 * same on its page, its catalogue page and in the workout (`compact`). One
 * whose file is missing or won't play gives way to the next.
 * @param {{ picture: any, name: string, compact?: boolean }} props */
export default function ExercisePicture({ picture, name, compact = false }) {
  const [broken, setBroken] = useState(null);
  if (!picture) return null;
  const next = <ExercisePicture picture={picture.next} name={name} compact={compact} />;
  if (picture.kind === 'own') return <OwnMedia media={picture.media} name={name} compact={compact} fallback={next} />;
  if (picture.kind === 'clip') {
    if (broken === picture.src) return next;
    return <LoopVideo key={picture.src} src={picture.src} poster={picture.still} name={name} className={`own-media clip${compact ? ' compact' : ''}`} onError={() => setBroken(picture.src)} />;
  }
  const other = picture.entry && picture.entry.name.toLowerCase() !== name.toLowerCase() ? picture.entry.name : null;
  return (
    <>
      <ExercisePhotos key={picture.srcs[0]} srcs={picture.srcs} name={name} compact={compact} />
      {other && !compact ? <p className="muted small" style={{ margin: '-6px 4px 12px' }}>{t('pic.closest', { name: other })}</p> : null}
    </>
  );
}
