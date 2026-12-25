import { useState } from 'react';

import Icon from './Icon.jsx';
import Sheet from './Sheet.jsx';
import { t, tc } from '../lib/i18n.js';

/** The round "i" beside a title: the explanation opens in a sheet, so the
 * page itself shows only the number. Not for safety limits or backup
 * warnings, which stay on the page. */
export default function InfoButton({ title, children }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="icon-btn info-btn" aria-haspopup="dialog" aria-label={t('info.about', { title })} onClick={() => setOpen(true)}><Icon name="info" /></button>
      {open ? <Sheet title={tc(title)} onClose={() => setOpen(false)} focusBody><div className="info-body">{children}</div></Sheet> : null}
    </>
  );
}
