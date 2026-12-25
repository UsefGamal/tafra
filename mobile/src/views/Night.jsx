import { useNavigate } from 'react-router';

import Icon from '../components/Icon.jsx';
import StarDust from '../components/StarDust.jsx';
import { todayISO } from '../lib/dates.js';
import { t, tc } from '../lib/i18n.js';
import { nightState, sessionOn, tomorrowOf } from '../lib/night.js';
import { activePlan } from '../lib/plan.js';
import { effectiveTimes } from '../lib/ramadan.js';
import { programDayFor, sessionKeyOn } from '../lib/schedule.js';
import { content, useData } from '../store/useData.js';

const DEPS = { activePlan, sessionKeyOn, programDayFor, effectiveTimes };
const BEFORE_BED = ['night.kit', 'night.water', 'night.phone'];

/** Wind down (Dec 2026): the bedtime reminder opens this quiet, starry
 * screen: tomorrow's session and its time, when to be in bed, and three
 * small things to do first. Nothing here changes data. */
export default function Night() {
  const data = useData((s) => s.data);
  const navigate = useNavigate();
  const today = todayISO();
  const n = new Date();
  const nowMin = n.getHours() * 60 + n.getMinutes();
  const day = tomorrowOf(today, nowMin);
  const next = sessionOn(data, content, day, DEPS);
  const { bed } = nightState(nowMin, next);
  return (
    <div className="page night-page">
      <StarDust count={80} />
      <Icon name="moon" className="icon night-moon" />
      <h1 className="page-title">{t('night.title')}</h1>
      {next ? (
        <section className="night-next">
          <div className="muted small">{t('night.tomorrow')}</div>
          <div className="night-session"><bdi>{tc(next.label)}</bdi></div>
          {next.time ? <div className="night-time">{next.time}</div> : null}
          {bed ? <p className="small" style={{ margin: '8px 0 0' }}>{t('night.bed', { bed })}</p> : null}
        </section>
      ) : (
        <section className="night-next"><p style={{ margin: 0 }}>{t('night.rest')}</p></section>
      )}
      <div className="section-label">{t('night.before')}</div>
      <ul className="night-list">
        {BEFORE_BED.map((k) => <li key={k}><Icon name="check" className="icon" /> {t(k)}</li>)}
      </ul>
      <button type="button" className="btn secondary" onClick={() => navigate('/')}>{t('night.home')}</button>
    </div>
  );
}
