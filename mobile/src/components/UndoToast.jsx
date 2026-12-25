import { useEffect } from 'react';

import { t, tc } from '../lib/i18n.js';
import { UNDO_MS, useUndo } from '../store/undo.js';
import { useData } from '../store/useData.js';
import Icon from './Icon.jsx';
import Toast from './Toast.jsx';

/** The 7 s Undo bar after a delete (store/undo.js), the same one the live
 * workout shows after a set is deleted. Mounted once beside the tab bar,
 * so changing page neither restarts nor doubles it. `place`: 'pill' or
 * 'timer' lifts it over the workout pill or the rest timer. The live
 * workout has its own bar, so this one waits off that page. */
export default function UndoToast({ place = '', hidden = false }) {
  const item = useUndo((s) => s.item);
  const clear = useUndo((s) => s.clear);
  const update = useData((s) => s.update);
  const data = useData((s) => s.data);
  const stale = Boolean(item && data !== item.data);
  useEffect(() => {
    if (!item) return undefined;
    if (stale) { clear(); return undefined; }
    const id = setTimeout(clear, Math.max(0, item.endsAt - Date.now()));
    return () => clearTimeout(id);
  }, [item, stale, clear]);
  if (!item || stale || hidden) return null;
  return (
    <Toast key={item.id} className={`undo-toast${place ? ` over-${place}` : ''}`} ms={UNDO_MS} onDismiss={clear}>
      {tc(item.label)}
      <button type="button" className="undo" onClick={() => { const revert = item.revert; clear(); update(revert); }}><Icon name="undo" className="icon" /> {t('workout.undo')}</button>
    </Toast>
  );
}
