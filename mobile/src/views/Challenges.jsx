import { useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { askName, ChallengeRing } from '../components/ChallengeBits.jsx';
import Icon from '../components/Icon.jsx';
import InfoButton from '../components/InfoButton.jsx';
import Sheet, { useCloseSheet } from '../components/Sheet.jsx';
import { announce } from '../lib/announce.js';
import { activeChallenge, challengeList, challengeState, PICKS, startChallenge } from '../lib/challenges.js';
import { addDays, formatDate, weekStart } from '../lib/dates.js';
import { t, tc } from '../lib/i18n.js';
import { activePlan } from '../lib/plan.js';
import { content, useData } from '../store/useData.js';
import { useToday } from '../store/today.js';

/** Challenges: the catalogue, one at a time (lib/challenges.js). */
export default function Challenges() {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const navigate = useNavigate();
  const today = useToday();
  const [open, setOpen] = useState(null);
  const active = activeChallenge(data, content);
  const st = active ? challengeState(data, active, today, activePlan(data, content)) : null;
  const list = challengeList(data, content, today);

  return (
    <div className="page">
      <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> {t('common.back')}</button>
      <div className="row info-head"><h1 className="page-title">{t('chal.title')}</h1><InfoButton title={t('chal.title')}><p>{t('chal.intro')}</p></InfoButton></div>
      {active ? (
        <>
          <div className="section-label">{t('chal.running')}</div>
          <div className="list">
            <Link to="/challenge" className="list-row">
              <ChallengeRing n={active.start > today ? 0 : st.dayNumber} days={st.days} />
              <div className="grow">
                <div className="habit-name">{tc(active.def.name)}</div>
                <div className="muted small">{active.start > today ? t('chal.notYet', { date: formatDate(active.start) }) : t('chal.dayOf', { n: st.dayNumber, days: st.days })}</div>
              </div>
              <Icon name="chev" className="icon chev" />
            </Link>
          </div>
          <p className="muted small" style={{ margin: '-4px 16px 12px' }}>{t('chal.oneAtATime', { name: active.def.name })}</p>
        </>
      ) : null}
      <div className="list">
        {list.map((c) => (
          <button key={c.id} type="button" className="list-row" disabled={Boolean(active)} onClick={() => setOpen(c)}>
            <span className="session-icon small rest" aria-hidden="true"><Icon name={c.icon} /></span>
            <div className="grow">
              <div className="habit-name">{tc(c.name)}</div>
              <div className="muted small">{t('chal.days', { n: c.days })} · {tc(c.line)}</div>
            </div>
            <Icon name="chev" className="icon chev" />
          </button>
        ))}
      </div>
      {open ? (
        <StartSheet
          def={open}
          today={today}
          nextWeek={addDays(weekStart(today, data), 7)}
          onStart={(start, pick) => {
            update((d) => startChallenge(d, content, open.id, start, pick, today));
            announce(start === today ? t('chal.started', { name: open.name }) : t('chal.startsOn', { name: open.name, date: formatDate(start) }));
            navigate('/challenge');
          }}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}

function StartSheet({ def, today, nextWeek, onStart, onClose }) {
  return (
    <Sheet title={`${tc(def.name)} · ${t('chal.days', { n: def.days })}`} onClose={onClose}>
      <StartForm def={def} today={today} nextWeek={nextWeek} onStart={onStart} onClose={onClose} />
    </Sheet>
  );
}

function StartForm({ def, today, nextWeek, onStart, onClose }) {
  const close = useCloseSheet(onClose);
  const [start, setStart] = useState(today);
  const [pick, setPick] = useState(def.pick ? 'mobility' : null);
  const asks = [...new Set(def.asks.flat())].filter((a) => a !== 'pick');
  return (
    <div className="habit-sheet">
      <p style={{ margin: '0 0 6px' }}>{tc(def.about)}</p>
      <p className="muted small" style={{ margin: 0 }}>{def.source}</p>
      {asks.length ? (
        <>
          <div className="section-label">{t('chal.eachDay')}</div>
          <ul className="chal-asks">
            {asks.map((a) => (
              <li key={a}><span className="chip">{a === 'training' || a === 'hydration' ? t('chal.auto') : t('chal.hand')}</span> {askName(a)}</li>
            ))}
          </ul>
        </>
      ) : null}
      {def.pick ? (
        <>
          <div className="section-label" id="chal-pick">{t('chal.pickWhat')}</div>
          <div className="chip-row wrap" role="group" aria-labelledby="chal-pick">
            {PICKS.map((k) => <button key={k} type="button" className="chip" aria-pressed={k === pick} onClick={() => setPick(k)}>{askName(k)}</button>)}
          </div>
        </>
      ) : null}
      <div className="section-label" id="chal-when">{t('chal.startWhen')}</div>
      <div className="chip-row wrap" role="group" aria-labelledby="chal-when">
        <button type="button" className="chip" aria-pressed={start === today} onClick={() => setStart(today)}>{t('chal.today')}</button>
        {def.ramadan_only ? null : <button type="button" className="chip" aria-pressed={start === nextWeek} onClick={() => setStart(nextWeek)}>{t('chal.nextWeek', { date: formatDate(nextWeek) })}</button>}
      </div>
      <p className="muted small" style={{ margin: '12px 0 14px' }}>{t('chal.rule')}</p>
      <button type="button" className="btn" onClick={() => { onStart(start, pick); close(); }}>{t('chal.start')}</button>
    </div>
  );
}
