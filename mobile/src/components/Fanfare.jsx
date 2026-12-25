import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';

import { newBadges, recordBadges } from '../lib/achievements.js';
import { todayISO } from '../lib/dates.js';
import { questsOn } from '../lib/quests.js';
import { rankSeries, syncRanks } from '../lib/ranks.js';
import { feedback } from '../store/feedback.js';
import { useFinishBadges } from '../store/finishBadges.js';
import { t, tc } from '../lib/i18n.js';
import { content, useData } from '../store/useData.js';
import Icon from './Icon.jsx';

const BADGE_CHECK_DELAY_MS = 600;

/** Watches for newly earned badges, records them, and shows a card with a
 * fanfare. The very first check (data from before badges existed) records
 * what's already earned quietly. During a workout the card waits until it
 * is finished or discarded, so it never covers the rest timer (E6-S1).
 * On the finish card the badges join that card instead of covering it, and
 * elsewhere the card sits at the top with no dim layer, away from Start and
 * the thumb (design laws plan #4, #5).
 * A rank letter earned (lib/ranks.js) is kept here too, never while a
 * workout runs. It never gets the card: on the finish card it joins the
 * badge row with the 'rare' chime, anywhere else it is kept quietly and
 * shows on Stats. The first check (no settings.ranks yet) is quiet. */
export default function Fanfare() {
  const location = useLocation();
  const onFinish = location.pathname.startsWith('/history/') && Boolean(location.state?.finished);
  const addFinish = useFinishBadges((s) => s.add);
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const activeWorkoutId = useData((s) => s.activeWorkoutId);
  const [queued, setQueued] = useState([]);
  const [shown, setShown] = useState(null);
  const finishRef = useRef(onFinish);
  useEffect(() => { finishRef.current = onFinish; }, [onFinish]);
  // The inputs the ranks were last checked with: a water tap re-checks nothing.
  const rankInputs = useRef(null);

  // Checking every badge reads the whole history, so it waits until saves
  // pause (FEEL-1): logging a set stays one short task, and a run of quick
  // saves is checked once.
  useEffect(() => {
    const id = setTimeout(() => {
      const now = useData.getState().data;
      const today = todayISO();
      const fresh = newBadges(now, today);
      const first = !now.achievements;
      if (fresh.length || first) update((d) => recordBadges({ ...d, achievements: d.achievements || {} }, fresh.map((b) => b.id), today));
      // Quests off (Settings > Modules) means no badge or rank pop-ups:
      // they are still recorded, quietly, so turning Quests on doesn't
      // bring a pile of old ones (red-team U-F4).
      const quiet = !questsOn(now);
      const queue = first || quiet ? [] : [...fresh];
      const inputs = [now.workouts, now.body_logs, now.health_daily, now.fitness_tests, now.profile, now.safety, now.exercises, now.settings?.ranks, today];
      const same = rankInputs.current && inputs.every((x, i) => x === rankInputs.current[i]);
      if (!useData.getState().activeWorkoutId && !same) {
        rankInputs.current = inputs;
        const series = rankSeries(now, today, content.training);
        const ranks = syncRanks(now, today, content.training, series);
        const firstRanks = !now.settings?.ranks;
        if (ranks.ups.length || firstRanks) {
          // The first check writes the key, even empty, so a later rise is no longer "first".
          update((d) => {
            const r = syncRanks(d, today, content.training, series).data;
            return r.settings?.ranks ? r : { ...r, settings: { ...(r.settings || {}), ranks: {} } };
          });
          if (!firstRanks && !quiet && finishRef.current) queue.push(...ranks.ups.map((u) => ({ id: `rank-${u.key}-${u.letter}`, rank: true, label: t('rank.up', { name: t(`scores.${u.key}`), letter: u.letter }), note: '' })));
        }
      }
      if (queue.length) setQueued((q) => [...q, ...queue]);
    }, BADGE_CHECK_DELAY_MS);
    return () => clearTimeout(id);
  }, [data, update]);

  useEffect(() => {
    if (activeWorkoutId || !queued.length) return;
    if (onFinish) {
      addFinish(queued);
      setQueued([]);
      feedback(queued.every((b) => b.rank) ? 'rankUp' : 'pr');
      return;
    }
    // A rank-up never gets its own card: off the finish card it is already kept.
    const cards = queued.filter((b) => !b.rank);
    setQueued([]);
    if (!cards.length) return;
    setShown(cards);
    feedback('pr');
  }, [activeWorkoutId, queued, onFinish, addFinish]);

  // A workout starting while a card shows: put the card away until the
  // workout is over, so it never covers the first exercise (UX-04).
  useEffect(() => {
    if (!activeWorkoutId || !shown) return;
    setQueued((q) => [...shown, ...q]);
    setShown(null);
  }, [activeWorkoutId, shown]);

  // One interrupt at a time (design laws plan #4): while a sheet is open
  // (What's new, a weigh-in) the card waits, and its 5 seconds start after.
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!shown) return undefined;
    const tick = () => setBlocked(Boolean(document.querySelector('.sheet')));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [shown]);

  useEffect(() => {
    if (!shown || blocked) return undefined;
    const id = setTimeout(() => setShown(null), 5000);
    return () => clearTimeout(id);
  }, [shown, blocked]);

  if (!shown || blocked) return null;
  const top = shown[shown.length - 1];
  return (
    <div role="status">
    <button type="button" className="fanfare" onClick={() => setShown(null)}>
      <span className="medal"><Icon name="trophy" /></span>
      <span className="grow" style={{ textAlign: 'start' }}>
        <strong><bdi>{shown.length > 1 ? t('fanfare.many', { n: shown.length }) : t('fanfare.one')}</bdi>: <bdi>{tc(top.label)}</bdi></strong>
        <div className="muted small">{tc(top.note)}</div>
      </span>
    </button>
    </div>
  );
}
