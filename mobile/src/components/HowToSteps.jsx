// The numbered steps of a move. The moves in the ready-made routines have them
// in Arabic; most other catalogue moves have them in English only, which then
// read left to right under a line that says so (lib/howTo.js).
import { howToLines } from '../lib/howTo.js';
import { t, tc } from '../lib/i18n.js';

export default function HowToSteps({ steps, className }) {
  const { lines, english } = howToLines(steps);
  if (!english) return <ol className={className}>{lines.map((s, i) => <li key={i}>{tc(s)}</li>)}</ol>;
  return (
    <>
      <p className="muted small" style={{ margin: '0 4px 8px' }}>{t('steps.inEnglish')}</p>
      <ol className={className} lang="en" dir="ltr">{lines.map((s, i) => <li key={i}>{s}</li>)}</ol>
    </>
  );
}
