import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

import StatsBadges from '../components/StatsBadges.jsx';
import StatsBody from '../components/StatsBody.jsx';
import StatsMuscles from '../components/StatsMuscles.jsx';
import StatsOverview from '../components/StatsOverview.jsx';
import StatsStrength from '../components/StatsStrength.jsx';
import * as D from '../lib/data.js';
import { t } from '../lib/i18n.js';
import { statsTabs } from '../lib/statsView.js';
import { questsOn } from '../lib/quests.js';
import { useData } from '../store/useData.js';
import PullRefresh from '../components/PullRefresh.jsx';
import { healthSettings, syncHealth } from '../store/phoneSync.js';
import { isNative } from '../store/native.js';
import { useToday } from '../store/today.js';
import useViewState from '../components/useViewState.js';

export default function Stats() {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const today = useToday();
  const weightOn = D.moduleOn(data, 'weight') && data.safety?.hide_weight !== true;
  // The tabs come first and stay pinned, so picking one changes what is on
  // screen (UX-21). ?tab=body opens straight on the weigh-ins (UX-03).
  const [params, setParams] = useSearchParams();
  const tabs = statsTabs(weightOn, questsOn(data));
  // Opened from the tab bar (no ?tab): the tab you were on last (Yusuf, 27 Nov).
  const [lastTab, setLastTab] = useViewState('tab', tabs[0]);
  const tab = tabs.includes(params.get('tab')) ? params.get('tab') : tabs.includes(lastTab) ? lastTab : tabs[0];
  const setTab = (k) => { setLastTab(k); setParams(k === tabs[0] ? {} : { tab: k }, { replace: true }); };
  // Pull to refresh reads Health Connect again, so only on the phone with it on.
  const pullOn = useData((s) => isNative() && healthSettings(s.data).enabled);
  const refresh = useCallback(() => syncHealth().catch(() => null), []);

  return (
    <div className="page">
      <PullRefresh enabled={pullOn} onRefresh={refresh} label={t('stats.refreshing')} />
      <h1 className="page-title tab-title">{t('tab.stats')}</h1>
      <div className="seg stats-tabs" data-tour="stats-tabs" role="tablist" aria-label={t('tab.stats')}>
        {tabs.map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(`stats.tab.${k}`)}</button>)}
      </div>
      {tab === 'overview' ? <StatsOverview data={data} update={update} today={today} tabs={tabs} onTab={setTab} /> : null}
      {tab === 'muscles' ? <StatsMuscles data={data} today={today} /> : null}
      {tab === 'strength' ? <StatsStrength data={data} today={today} weightOn={weightOn} /> : null}
      {tab === 'body' && weightOn ? <StatsBody data={data} update={update} today={today} /> : null}
      {tab === 'badges' ? <StatsBadges data={data} today={today} /> : null}
    </div>
  );
}
