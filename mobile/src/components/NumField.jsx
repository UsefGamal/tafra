// A number you type. A plain text box with the number keyboard, because
// type="number" throws away digits from an Arabic keyboard and reads "62,5"
// as 625. While you type it shows exactly what you typed; `onChange` gets an
// event whose value is a plain number as text ("62.5"), or '' for none yet.
import { useState } from 'react';

import { cleanNumber } from '../lib/digits.js';

const same = (a, b) => String(a) === String(b) || (a !== '' && b !== '' && Number(a) === Number(b));

export default function NumField({ value, onChange, onFocus, onBlur, inputMode = 'decimal', ...rest }) {
  const [draft, setDraft] = useState(null); // { text, sent } while typing
  const now = value ?? '';
  const change = (e) => {
    const sent = cleanNumber(e.target.value, { whole: inputMode === 'numeric' });
    setDraft({ text: e.target.value, sent });
    onChange?.({ target: { value: sent } });
  };
  const blur = (e) => { setDraft(null); onBlur?.(e); };
  // Changed from outside (a -/+ button, a limit): that wins over the typing.
  const shown = draft && same(draft.sent, now) ? draft.text : now;
  return <input {...rest} type="text" inputMode={inputMode} autoComplete="off" value={shown} onChange={change} onFocus={onFocus} onBlur={blur} />;
}
