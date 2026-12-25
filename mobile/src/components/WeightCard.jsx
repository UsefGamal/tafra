import { Link } from 'react-router';

import { daysBetween, formatDate } from '../lib/dates.js';
import { trendChange } from '../lib/home.js';
import { t, tc } from '../lib/i18n.js';
import { currentGoal } from '../lib/macros.js';
import { milestones } from '../lib/milestones.js';
import { paceRange } from '../lib/pace.js';
import { atGoal, changeGood, goalLeftKey, goalProgress } from '../lib/progress.js';
import { celebratesWeightLoss } from '../lib/safety.js';
import Icon from './Icon.jsx';
import RollNumber from './RollNumber.jsx';

const STALE_DAYS = 7; // after a week without a weigh-in the date is worth a line

/** Home's weight summary: the latest weigh-in, how the trend moved and the
 * way to the goal. The pace, the chart and the history are on Stats > Body,
 * which the card opens. */
export default function WeightCard({ data, today, onLog }) {
  const goal = currentGoal(data);
  const p = goalProgress(data.body_logs, goal, today);
  const head = (
    <div className="section-head weight-head">
      <h2 className="section-title">{t('home.weightTitle')}</h2>
      <span className="row" style={{ gap: 0 }}>
        <Link to="/photos" className="icon-btn" aria-label={t('home.weightPhoto')}><Icon name="camera" /></Link>
        {p ? <button type="button" className="icon-btn tone-accent" aria-label={t('home.weightLog')} onClick={onLog}><Icon name="plus" /></button> : null}
      </span>
    </div>
  );
  if (!p) {
    // Nothing logged yet: the card is the button that logs the first one (UX-03).
    return (
      <section data-tour="weight">
        {head}
        <div className="card">
          <button type="button" className="btn secondary" onClick={onLog}><Icon name="plus" /> {t('home.weightFirst')}</button>
        </div>
      </section>
    );
  }
  const pr = paceRange(data.body_logs, goal, today);
  const status = atGoal(p) ? 'reached' : pr.ready ? pr.status : 'early';
  const change = trendChange(p.series);
  const good = change && changeGood(p.mode, change.kg, status);
  const toGoal = p.target != null && p.mode !== 'maintain';
  const share = Math.round((p.share_done ?? 0) * 100);
  const ms = milestones(p, today, { since: goal?.set_on, celebrate: celebratesWeightLoss(data, today) });
  // One quiet line, only when there is something to do or to know.
  const note = status === 'early' ? (pr.reason === 'water' ? t('home.weightWater') : t(pr.reason === 'span' ? 'home.weighSpan' : pr.need === 1 ? 'home.weighOne' : 'home.weighMore', { n: pr.need }))
    : daysBetween(p.latest_date, today) > STALE_DAYS ? t('home.lastWeighed', { date: formatDate(p.latest_date) }) : null;
  return (
    <section data-tour="weight">
      {head}
      <Link to="/stats?tab=body" className="card hero-card weight-card">
        <span className="row between">
          {/* The big number is the last weigh-in; "to go" counts from it, as Stats > Body does. */}
          <span className="hero-value"><span className="num"><RollNumber value={p.latest} /></span><span className="unit">{t('home.kg')}</span></span>
          {change ? <span className={`chip${good ? ' accent' : ''}`}><span aria-hidden="true">{change.kg < 0 ? '▼' : change.kg > 0 ? '▲' : '='}</span><span className="sr-only">{t(change.kg < 0 ? 'bento.down' : change.kg > 0 ? 'bento.up' : 'home.same')}</span> {t('home.changeIn', { kg: Math.abs(change.kg), days: change.days })}</span> : null}
        </span>
        {toGoal ? (
          <>
            <span className="progress" role="progressbar" aria-label={t('goal.title')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={share}><span style={{ transform: `scaleX(${share / 100})` }} /></span>
            <span className="row between small weight-ends">
              <span className="muted"><span className="sr-only">{t('home.weightStart')} </span>{p.start}</span>
              {p.left_kg == null ? null : <strong>{t(goalLeftKey(p), { kg: p.left_kg })}</strong>}
              <span className="muted"><span className="sr-only">{t('home.weightGoal')} </span><bdi dir="ltr">{t('home.goalRange', { low: p.low, high: p.high })}</bdi></span>
            </span>
          </>
        ) : null}
        {ms?.fresh ? <span className="small milestone-line fresh"><Icon name="medal" className="icon" /><span>{t('milestone.fresh', { kg: ms.fresh.kg })}</span></span> : null}
        {note ? <span className="muted small weight-note">{tc(note)}</span> : null}
      </Link>
    </section>
  );
}
