import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import Fold from '../components/Fold.jsx';
import Icon from '../components/Icon.jsx';
import InfoButton from '../components/InfoButton.jsx';
import { addDays, formatDate } from '../lib/dates.js';
import * as D from '../lib/data.js';
import { t, tc } from '../lib/i18n.js';
import { mealStart } from '../lib/meals.js';
import { dayFor } from '../lib/mealLibrary.js';
import { planFit } from '../lib/portions.js';
import { picksFrom, shoppingList, shoppingStart } from '../lib/shopping.js';
import { content, useData } from '../store/useData.js';
import { useToday } from '../store/today.js';
import { shoppingDay } from '../lib/leftovers.js';
import { isStaple, listText, pantryFull, splitPantry, togglePantry } from '../lib/pantry.js';
import { shareText } from '../store/share.js';
import { announce } from '../lib/announce.js';

export default function Shopping() {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const navigate = useNavigate();
  const today = useToday();
  // The list's first day: its ticks stay with it (lib/shopping.js).
  const week = shoppingStart(data.shopping, today);
  // Only the option picked for each meal, A when nothing is picked (UX-18).
  const planStart = mealStart(data, content.nutrition);
  // Portions fitted to the person's target (FIT-1), so the list buys what the Meals page shows.
  const all = useMemo(() => {
    const fit = planFit(data, content.nutrition, today);
    // Swaps from the meal library count too (lib/mealLibrary.js).
    // Cooked twice: bought double on the day, nothing for the leftover (lib/leftovers.js).
    const dayOf = (date) => shoppingDay(dayFor(date, data, content.nutrition, today, fit).day, date, data);
    return shoppingList(week, content.nutrition, 7, picksFrom(data.meal_logs), planStart, dayOf);
  }, [today, week, data, planStart]);
  // Staples always at home leave the list (lib/pantry.js).
  // While marking, every row stays where it is (marked ones lit), and the
  // staples move to "At home already" once Done is tapped.
  const [staples, setStaples] = useState(false); // marking staples instead of ticking
  const split = splitPantry(all, data);
  const groups = staples ? all : split.groups;
  const atHome = staples ? [] : split.atHome;
  const toBuy = split.groups;
  const checked = D.shoppingChecked(data, week);
  // Groups already finished when the page opens are folded. One finished now
  // stays put, so the rows never move under the thumb. Clear, or a new week,
  // starts with nothing folded.
  const [folded, setFolded] = useState(() => ({ week, names: new Set(split.groups.filter((g) => g.items.every((i) => checked.has(i.key))).map((g) => g.name)) }));
  const [opened, setOpened] = useState(null);
  const text = listText(toBuy, checked, t('shop.shareTitle', { from: formatDate(week), to: formatDate(addDays(week, 6)) }));
  const total = toBuy.reduce((n, g) => n + g.items.length, 0);
  const got = toBuy.reduce((n, g) => n + g.items.filter((i) => checked.has(i.key)).length, 0);

  return (
    <div className="page">
      <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> {t('nav.back')}</button>
      <div className="row info-head"><h1 className="page-title">{t('shop.title')}</h1><InfoButton title={t('shop.title')}><p>{t('shop.picks')}</p><p>{t('shop.resetNote')}</p></InfoButton></div>
      <p className="page-sub">{t('shop.range', { from: formatDate(week), to: formatDate(addDays(week, 6)) })} <Link to="/meals" style={{ textDecoration: 'underline' }}>{t('shop.change')}</Link></p>
      <section className="card">
        <div className="row between" style={{ marginBottom: 10 }}>
          <strong>{t('shopping.ofInTheBasket', { got, total })}</strong>
          {got || data.shopping?.checked?.length ? <button type="button" className="btn ghost small" onClick={() => { setFolded({ week, names: new Set() }); update((d) => ({ ...d, shopping: { week, checked: [] } })); }}>{t('shopping.clear')}</button> : null}
        </div>
        <div className="progress"><span style={{ transform: `scaleX(${(total ? (got / total) * 100 : 0) / 100})` }} /></div>
        <div className="row" style={{ gap: 8, marginTop: 12 }}>
          <button type="button" className="btn secondary small grow" disabled={!text} onClick={() => shareText(t('shop.title'), text)}><Icon name="upload" /> {t('shop.share')}</button>
          <button type="button" className={`btn small grow ${staples ? '' : 'secondary'}`} aria-pressed={staples} onClick={() => setStaples(!staples)}><Icon name="home" /> {t(staples ? 'shop.staplesDone' : 'shop.staples')}</button>
        </div>
        {staples ? <p className="muted small" style={{ margin: '8px 0 0' }}>{t(pantryFull(data) ? 'shop.staplesFull' : 'shop.staplesNote')}</p> : null}
      </section>
      {groups.map((g, at) => {
        const list = (
          <div className="list">
            {g.items.map((i) => {
              const on = checked.has(i.key);
              return (
                staples ? (
                  <button key={i.key} type="button" className="list-row" aria-pressed={isStaple(data, i.key)} onClick={() => { const was = isStaple(data, i.key); update((d) => togglePantry(d, i.key)); announce(t(was ? 'shop.unmarked' : 'shop.marked', { name: i.name })); }}>
                    <Icon name="home" className={`icon ${isStaple(data, i.key) ? 'tone-accent' : 'muted'}`} />
                    <div className="grow">{tc(i.name)}</div>
                    <span className="meta">{i.qty}</span>
                  </button>
                ) : (
                <button key={i.key} type="button" className="list-row" aria-pressed={on} onClick={() => update((d) => D.toggleShopping(d, week, i.key))}>
                  <span className={`check${on ? ' on' : ''}`}>{on ? <Icon name="check" /> : null}</span>
                  <div className="grow" style={on ? { color: 'var(--muted)', textDecoration: 'line-through' } : null}>{tc(i.name)}</div>
                  <span className="meta">{i.qty}</span>
                </button>
                )
              );
            })}
          </div>
        );
        const left = g.items.filter((i) => !checked.has(i.key)).length;
        return !staples && folded.week === week && folded.names.has(g.name) ? (
          <div key={g.name} className="fold-gap">
            <Fold id={`shop-${at}`} title={tc(g.name)} tag={left ? t('shop.groupLeft', { n: left }) : t('shop.groupDone', { n: g.items.length })} open={opened === g.name} onToggle={() => setOpened(opened === g.name ? null : g.name)}>{list}</Fold>
          </div>
        ) : (
          <div key={g.name}>
            <div className="section-label">{tc(g.name)}</div>
            {list}
          </div>
        );
      })}
      {atHome.length ? (
        <div>
          <div className="section-label">{t('shop.atHome')}</div>
          <div className="list">
            {atHome.map((i) => (
              <button key={i.key} type="button" className="list-row" onClick={() => { update((d) => togglePantry(d, i.key)); announce(t('shop.unmarked', { name: i.name })); }}>
                <Icon name="home" className="icon tone-accent" />
                <div className="grow muted">{tc(i.name)}</div>
                <span className="meta">{t('shop.putBack')}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
