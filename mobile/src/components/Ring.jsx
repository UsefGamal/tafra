import { tc } from '../lib/i18n.js';

const BOX = 100;

/** A progress ring: `value` from 0 to 1, with an optional short text in the
 * middle. Always give the numbers in words too, in `label` or beside it. */
export default function Ring({ value, size, stroke = 10, tone = 'accent', className = '', label, children }) {
  const r = BOX / 2 - stroke / 2 - 1;
  const c = 2 * Math.PI * r;
  const part = Math.max(0, Math.min(1, value || 0));
  return (
    <svg className={`p-ring tone-${tone}${className ? ` ${className}` : ''}`} viewBox={`0 0 ${BOX} ${BOX}`} width={size} height={size} role={label ? 'img' : undefined} aria-label={tc(label)} aria-hidden={label ? undefined : true}>
      <circle cx="50" cy="50" r={r} strokeWidth={stroke} className="p-ring-track" />
      {part ? <circle cx="50" cy="50" r={r} strokeWidth={stroke} className="p-ring-fill" strokeDasharray={c} strokeDashoffset={c * (1 - part)} transform="rotate(-90 50 50)" /> : null}
      {children != null ? <text x="50" y="57" textAnchor="middle" className="p-ring-t">{children}</text> : null}
    </svg>
  );
}
