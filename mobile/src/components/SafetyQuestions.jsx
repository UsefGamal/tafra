import { t } from '../lib/i18n.js';
import { areaOfOutline, flipArea } from '../lib/injuryMap.js';
import { INJURY_AREAS, questionsFor } from '../lib/safety.js';
import BodyMap from './BodyMap.jsx';
import Switch from './Switch.jsx';

const PICKED = 'color-mix(in srgb, var(--orange) 80%, transparent)';

/** The safety check's yes/no questions (SAFE-1). `answers` is
 * { key: true | false }; it lives in the caller's memory only and is never
 * saved. `gender` leaves out the questions that don't fit (no pregnancy
 * question for a man). */
export default function SafetyQuestions({ answers, onChange, gender = null }) {
  const pick = (key, value) => () => onChange({ ...answers, [key]: value });
  return (
    <div className="safety-list">
      {questionsFor(gender).map((q) => (
        <div key={q.key} className="safety-q" role="group" aria-label={t(`safety.q.${q.key}`)}>
          <div className="safety-text">{t(`safety.q.${q.key}`)}</div>
          <div className="seg safety-seg">
            <button type="button" className={answers[q.key] === true ? 'on' : ''} aria-pressed={answers[q.key] === true} onClick={pick(q.key, true)}>{t('safety.yes')}</button>
            <button type="button" className={answers[q.key] === false ? 'on' : ''} aria-pressed={answers[q.key] === false} onClick={pick(q.key, false)}>{t('safety.no')}</button>
          </div>
          {q.key === 'injury' && answers.injury === true ? (
            <InjuryAreas picked={answers.injury_areas || []} onFlip={(area) => onChange({ ...answers, injury_areas: flipArea(answers.injury_areas, area) })} />
          ) : null}
        </div>
      ))}
      {/* Not a question, so answeredAll and SCREEN_VERSION stay as they are.
          Only a tick turns it on (lib/safety.js applyScreening). */}
      <button type="button" role="switch" aria-checked={answers.low_impact === true} className="safety-q safety-tick" onClick={() => onChange({ ...answers, low_impact: answers.low_impact !== true })}>
        <span className="grow"><span className="safety-text">{t('safety.lowImpact')}</span><span className="meta">{t('safety.lowImpactNote')}</span></span>
        <Switch on={answers.low_impact === true} />
      </button>
    </div>
  );
}

/** Injury map B: tap the body or a chip; both stay in step. The map is
 * hidden from TalkBack, which reads the chips. */
export function InjuryAreas({ picked, onFlip }) {
  const fill = Object.fromEntries(picked.map((area) => [area, PICKED]));
  return (
    <div className="safety-areas">
      <div className="safety-map">
        <BodyMap bare size={220} areaOf={areaOfOutline} areaFill={fill} onArea={onFlip} hidden />
      </div>
      <div className="story-chips" role="group" aria-label={t('story.areasTitle')}>
        {INJURY_AREAS.map((area) => {
          const on = picked.includes(area);
          return <button key={area} type="button" className={`story-chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onFlip(area)}>{t(`safety.area.${area}`)}</button>;
        })}
      </div>
    </div>
  );
}
