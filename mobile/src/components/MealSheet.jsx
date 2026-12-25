import { Link } from 'react-router';

import { t, tc } from '../lib/i18n.js';
import { ingredientLine } from '../lib/mealsList.js';
import { portionsOf } from '../lib/portions.js';
import { content } from '../store/useData.js';
import Icon from './Icon.jsx';
import { MealThumb } from './MealPhoto.jsx';
import Sheet from './Sheet.jsx';

const N = content.nutrition;

const ACTIONS = {
  recipe: ['book', 'meals.recipe'],
  back: ['back', 'meals.backToPlan'],
  cook: ['flame', 'cook.open'],
  undoCook: ['flame', 'cook.undoRow'],
  add: ['plus', 'extra.add'],
  other: ['meals', 'other.open'],
  change: ['meals', 'meals.changeOther'],
};

/** One meal, opened from its row on Meals (red-team 3b, option A): what is
 * in it (one wrapped line of amounts, so every action fits a 360px screen), then Swap, then every other action as a quiet row. `actions` comes
 * from lib/mealsList.js sheetActions; `onAction(id)` does the work. */
export default function MealSheet({ title, slotLine, opt, custom, hideKcal, swapTo, actions, notes, onAction, onClose }) {
  const kcal = custom ? custom.kcal : Math.round(opt.kcal);
  const protein = custom ? custom.protein : Math.round(opt.protein);
  return (
    <Sheet title={tc(title)} onClose={onClose}>
      <div className="msheet-head">
        {custom ? null : <MealThumb photo={opt.photo} />}
        <div className="grow">
          <div className="muted small">{slotLine}</div>
          <div className="muted small">{t(hideKcal ? 'meals.proteinOnly' : 'meals.kcalProtein', { kcal, protein })}</div>
          {notes.map((n) => <div key={n} className="muted small">{n}</div>)}
        </div>
      </div>
      {custom ? null : (
        <>
          <div className="msheet-label">{t('meals.ingredients')}</div>
          <p className="msheet-items">
            {portionsOf(opt).map(([key, n], i, all) => {
              const { name, amount } = ingredientLine(key, n, N.food_names);
              // The dot ends a line, never starts one.
              const tail = `${amount ? `\u00a0${amount}` : ''}${i < all.length - 1 ? '\u00a0·' : ''}`;
              return (
                <span key={key}>
                  <span className="msheet-item">{tc(name)}{tail ? <span className="muted">{tail}</span> : null}</span>
                  {i < all.length - 1 ? ' ' : null}
                </span>
              );
            })}
          </p>
          <Link to={swapTo} className="btn msheet-swap"><Icon name="swap" /> {t('meals.swap')}</Link>
        </>
      )}
      <div className="msheet-acts">
        {actions.map((id) => {
          const [icon, key] = ACTIONS[id];
          return (
            <button key={id} type="button" className="msheet-act" onClick={() => onAction(id)}>
              <Icon name={icon} className="icon lead" />
              <span className="grow">{t(key)}</span>
              <Icon name="chev" className="icon chev" />
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
