import { useEffect, useMemo, useState } from 'react';

import InfoButton from './InfoButton.jsx';
import Ring from './Ring.jsx';
import Sheet from './Sheet.jsx';
import { hm } from '../lib/activity.js';
import { bodyScores, SCORE_KEYS } from '../lib/bodyScores.js';
import { entryFor } from '../lib/catalogue.js';
import { dayMonth, formatNumber } from '../lib/dates.js';
import { t, tc } from '../lib/i18n.js';
import { questsOn } from '../lib/quests.js';
import { BAND_MIN, bandsFor, capOf, nextStep, RANK_KEYS, rankSeries, storedRank, syncRanks } from '../lib/ranks.js';
import { useCatalogue } from '../store/catalogue.js';
import { content, useData } from '../store/useData.js';
import HoloCard from './HoloCard.jsx';

const liftNames = (lifts) => {
  const names = lifts.map((l) => t(`scores.lift.${l}`));
  return names.length > 1 ? t('scores.and', { a: names.slice(0, -1).join(t('list.sep')), b: names[names.length - 1] }) : names[0];
};

/** The meta line under a score: where it came from, or what to log. */
function metaOf(key, s) {
  if (s.value == null) return t(`scores.do.${s.missing}`);
  const b = s.basis || {};
  if (b.held) return t('scores.from.held', { date: dayMonth(b.held.since) });
  if (b.kind === 'lifts') return t('scores.from.lifts', { lifts: liftNames(b.lifts) });
  if (b.kind === 'test') return t('scores.from.test', { date: dayMonth(b.date) });
  if (key === 'stamina') return b.watch ? t('scores.from.staminaWatch') : `${t('scores.from.stamina')} · ${t('scores.noWatch')}`;
  if (key === 'recovery') return b.watch ? t('scores.from.recoveryWatch') : `${t('scores.from.recovery')} · ${t('scores.noWatch')}`;
  return t('scores.from.mobility');
}

/** "up 8 since 8 Sep", "Compare from 3 Mar", or Recovery's "7-day avg 68". */
function sideOf(key, s) {
  if (s.value == null) return null;
  if (key === 'recovery') return s.avg7 != null ? t('scores.avg7', { n: s.avg7 }) : null;
  if (s.then == null) return s.compareFrom ? t('scores.first', { date: dayMonth(s.compareFrom) }) : null;
  const d = s.value - s.then;
  const date = dayMonth(s.since);
  return d > 0 ? t('scores.vs90.up', { n: d, date }) : d < 0 ? t('scores.vs90.down', { n: -d, date }) : t('scores.vs90.same', { date });
}

/** One line of the sheet for a part of a score. */
function partLine(p) {
  switch (p.key) {
    case 'aerobic': return [t('scores.part.aerobic', { n: p.minutes, goal: p.goal }), t('scores.part.aerobicMeta')];
    case 'steady': return [t('scores.part.steady', { n: p.weeks }), null];
    case 'watch': return [t('scores.part.watch', { steps: formatNumber(p.steps) }), p.hrLow ? t('scores.part.watchHr') : null];
    case 'stretch': return [t('scores.part.stretch', { n: p.days, goal: p.goal }), null];
    case 'cooldown': return [t('scores.part.cooldown', { n: p.done, of: p.of }), null];
    case 'check': return [t('scores.part.check', { date: dayMonth(p.date) }), p.weak.length ? t('scores.part.checkWeak', { areas: p.weak.map((x) => tc(x)).join(t('list.sep')) }) : t('scores.part.checkFull')];
    case 'sleep': return [t('scores.part.sleep', { time: hm(p.minutes) }), p.short ? t('scores.part.sleepMeta', { n: p.short }) : null];
    case 'load': return [t('scores.part.load', { n: p.of - p.over, of: p.of }), null];
    case 'deload': return [t('scores.part.deload', { n: p.weeks }), t('scores.part.deloadMeta')];
    case 'light': return [t('scores.part.light', { n: p.days }), t('scores.part.lightMeta')];
    case 'effort': return [p.rpe != null ? t('scores.part.effort', { rpe: p.rpe }) : t('scores.part.effortNone'), t(p.pain ? 'scores.part.pain' : 'scores.part.noPain')];
    default: return [p.key, null];
  }
}

/** "12 to B", "Keep 60+ for 3 weekly checks to reach B", or the top line. */
function nextLine(k, step, cap) {
  if (!step) return null;
  if (step.kind === 'top') return t(cap === 'S' ? 'rank.top' : 'rank.topPractice', { letter: cap });
  if (step.kind === 'gap') return t('rank.next', { n: step.n, letter: step.letter });
  return t('rank.hold', { min: step.min, weeks: step.weeks, letter: step.letter });
}

/** The rank part of the sheet: the kept letter, today's score, the next
 * step, the band table and what a letter means. */
function RankPart({ k, s, rank }) {
  const data = useData((st) => st.data);
  if (!RANK_KEYS.includes(k)) return <p className="muted small">{t('rank.noneRecovery')}</p>;
  const cap = capOf(k, data, content.training);
  const letters = bandsFor(k, data, content.training);
  const top = (i) => (i + 1 < letters.length ? BAND_MIN[letters[i + 1]] - 1 : 100);
  // With no score today the head above already says "Not enough data yet".
  const key = s.value == null ? (rank?.on ? 'rank.reachedOnly' : 'rank.letter') : rank?.on ? 'rank.reached' : 'rank.kept';
  const head = rank ? t(key, { letter: rank.letter, date: rank.on ? dayMonth(rank.on) : '', now: s.value }) : t('rank.none');
  const step = nextLine(k, nextStep(k, rank?.letter || null, s.value, data, content.training), cap);
  return (
    <div className="rank-part">
      {rank?.letter ? <HoloCard big={rank.letter} label={t(`scores.${k}`)} sub={t('rank.cardSub')} share={{ big: rank.letter, label: t(`scores.${k}`), sub: t('rank.cardSub'), file: `tafra-rank-${k}.png` }} /> : null}
      <div className="rank-head"><bdi>{head}</bdi></div>
      {step ? <div className="muted small">{step}</div> : null}
      <div className="section-label rank-bands-label">{t('rank.bands')}</div>
      <ol className="rank-bands" aria-label={t('rank.bands')}>
        {letters.map((l, i) => (
          <li key={l} className={rank?.letter === l ? 'on' : undefined} aria-current={rank?.letter === l ? 'true' : undefined}>
            <strong>{l}</strong>
            <span className="muted small"><bdi>{t('rank.range', { lo: BAND_MIN[l], hi: top(i) })}</bdi></span>
          </li>
        ))}
      </ol>
      <p className="muted small">{t(k === 'strength' ? 'rank.meaning.strength' : 'rank.meaning.guide')}</p>
      {k === 'mobility' && cap !== 'S' ? <p className="muted small">{t('rank.capNote')}</p> : null}
    </div>
  );
}

function ScoreSheet({ k, s, rank, showRanks = true, onClose }) {
  const side = sideOf(k, s);
  const b = s.value != null ? s.basis || {} : {};
  let rows = [];
  if (b.kind === 'lifts') rows = b.parts.map((p) => ({ key: p.key, label: t('scores.part.lift', { lift: t(`scores.liftName.${p.key}`), ratio: p.ratio }), meta: t('scores.part.liftMeta'), pts: t('scores.now', { n: p.value }) }));
  else if (b.kind === 'test') rows = [{ key: 'test', label: t('scores.part.test', { date: dayMonth(b.date), level: t(`ftest.level.${b.level}`) }), meta: null, pts: t('scores.now', { n: s.value }) }];
  else if (b.parts) rows = b.parts.map((p) => { const [label, meta] = partLine(p); return { key: p.key, label, meta, pts: t('scores.outOf', { n: Math.round(p.points), max: p.max }) }; });
  const rescaled = (k === 'stamina' || k === 'recovery') && s.value != null && !b.watch;
  return (
    <Sheet title={t('scores.sheetTitle')} onClose={onClose} focusBody>
      <div className="score-sheet-head">
        <strong>{t(`scores.${k}`)}</strong>
        <span className={s.value == null ? 'muted' : 'score-num'}>{s.value == null ? t('scores.notEnough') : <bdi>{t('scores.now', { n: s.value })}</bdi>}</span>
      </div>
      {s.value == null ? null : <p className="muted small">{side ? <>{side}<br /></> : null}{metaOf(k, s)}</p>}
      {s.value == null ? <p className="muted small">{t('scores.notEnoughSheet', { do: t(`scores.do.${s.missing}`) })}</p> : null}
      {showRanks ? <RankPart k={k} s={s} rank={rank} /> : null}
      {rows.length ? (
        <div className="list score-parts">
          {rows.map((r) => (
            <div key={r.key} className="list-row">
              <div className="grow"><div>{tc(r.label)}</div>{r.meta ? <div className="meta">{r.meta}</div> : null}</div>
              <span className="muted small"><bdi>{r.pts}</bdi></span>
            </div>
          ))}
        </div>
      ) : null}
      {rescaled ? <p className="muted small">{t('scores.rescaled')}</p> : null}
      {b.held ? <p className="muted small">{t('scores.heldNote', { date: dayMonth(b.held.since) })}</p> : null}
      {k === 'mobility' ? <p className="small">{t(b.measured ? 'scores.measuredNote' : 'scores.practiceNote')}</p> : null}
      <p className="muted small">{t(`scores.how.${k}`)}</p>
      {k === 'strength' ? <p className="muted small">{t('scores.how.strengthTest')}</p> : null}
    </Sheet>
  );
}

/** Stats > Overview's first card: four scores from the logs (lib/bodyScores.js).
 * Recomputed only when the logs it reads change, never on each render. */
export default function BodyScores({ data, today }) {
  const { catalogue } = useCatalogue();
  const [open, setOpen] = useState(null);
  const { workouts, body_logs: bodyLogs, health_daily: daily, fitness_tests: tests, profile, safety, exercises, program } = data;
  const scores = useMemo(() => {
    const entryOf = catalogue ? (name) => entryFor(name, content.training, catalogue.byId) : () => null;
    const slim = { workouts, body_logs: bodyLogs, health_daily: daily, fitness_tests: tests, profile, safety, exercises, program };
    return bodyScores(slim, today, content.training, entryOf);
  }, [workouts, bodyLogs, daily, tests, profile, safety, exercises, program, today, catalogue]);
  // Ranks (lib/ranks.js): keep any letter earned, the way Today syncs habits.
  // Never during a workout, so a rank-up waits for the finish card (Fanfare).
  const update = useData((st) => st.update);
  const activeWorkoutId = useData((st) => st.activeWorkoutId);
  const series = useMemo(() => rankSeries({ workouts, body_logs: bodyLogs, health_daily: daily, fitness_tests: tests, profile, safety, exercises }, today, content.training), [workouts, bodyLogs, daily, tests, profile, safety, exercises, today]);
  useEffect(() => {
    if (activeWorkoutId) return;
    const cur = useData.getState().data;
    if (syncRanks(cur, today, content.training, series).ups.length) update((d) => syncRanks(d, today, content.training, series).data);
  }, [series, today, activeWorkoutId, update]);
  // Quests off (T-45) hides ranks too; earned letters stay stored.
  const showRanks = questsOn(data);
  const ranks = showRanks ? Object.fromEntries(RANK_KEYS.map((k) => [k, storedRank(data, k, content.training)])) : {};
  return (
    <>
      <div className="section-head score-head">
        <h2 className="section-title">{t('scores.title')}</h2>
        <InfoButton title={t('scores.title')}><p>{t('scores.info')}</p></InfoButton>
      </div>
      <div className="card score-rings" data-scores="">
        {SCORE_KEYS.map((k) => {
          const s = scores[k];
          const name = t(`scores.${k}`);
          const rank = ranks[k] ? `, ${t('rank.letter', { letter: ranks[k].letter })}` : '';
          return (
            <button key={k} type="button" className="score-ring" data-score={k} onClick={() => setOpen(k)}>
              <Ring value={(s.value ?? 0) / 100} size={58} stroke={11} tone={k === 'recovery' ? 'nile' : 'accent'}>{s.value ?? t('wavg.dash')}</Ring>
              <span className="bento-label">{tc(name)}</span>
              <span className="sr-only">{s.value == null ? t('scores.notEnough') : `${t('scores.of100', { n: s.value })}${rank}`}</span>
            </button>
          );
        })}
      </div>
      {open ? <ScoreSheet k={open} s={scores[open]} rank={ranks[open] || null} showRanks={showRanks} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
