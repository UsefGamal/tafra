import { t, tc } from '../lib/i18n.js';
import Icon from './Icon.jsx';
import MovePicture from './MovePicture.jsx';
import Sheet, { useCloseSheet } from './Sheet.jsx';
import MoveName from './MoveName.jsx';

/** One exercise of a made workout: its picture, why it is there, keep it,
 * change it for another that fits, or take it out. */
export default function MadeMoveSheet({ pick, line, behind, note, picture, swaps, picOf, canRemove, onKeep, onSwap, onRemove, onClose }) {
  return (
    <Sheet title={tc(pick.name)} onClose={onClose}>
      <Body {...{ pick, line, behind, note, picture, swaps, picOf, canRemove, onKeep, onSwap, onRemove, onClose }} />
    </Sheet>
  );
}

function Body({ pick, line, behind, note, picture, swaps, picOf, canRemove, onKeep, onSwap, onRemove, onClose }) {
  const close = useCloseSheet(onClose);
  const then = (fn) => () => { fn(); close(); };
  return (
    <div className="stack">
      {picture ? <MovePicture picture={picture} name={pick.name} /> : null}
      <p className="muted small" style={{ margin: '10px 4px 0' }}>{tc(line)}{note ? `. ${tc(note)}` : ''}{behind ? <><br />{behind}</> : null}</p>
      <button type="button" className={`chip-btn${pick.locked ? ' on' : ''}`} aria-pressed={pick.locked} onClick={onKeep}><Icon name="lock" /> {t('make.keep')}</button>
      {swaps.length ? (
        <>
          <div className="section-label">{t('make.swapFor')}</div>
          <div className="list inset">
            {swaps.map((s) => (
              <button key={s.name} type="button" className="list-row" onClick={then(() => onSwap(s.name))}>
                <MovePicture picture={picOf(s.name)} size="thumb" />
                <div className="grow"><MoveName name={s.name} /></div>
                <Icon name="swap" className="icon chev" />
              </button>
            ))}
          </div>
        </>
      ) : <p className="muted small" style={{ margin: '10px 4px 0' }}>{t('make.noSwaps')}</p>}
      {canRemove ? <button type="button" className="btn ghost" onClick={then(onRemove)}><Icon name="x" /> {t('make.remove')}</button> : null}
    </div>
  );
}
