// The numbered steps of a move. Most catalogue moves have them in English
// only: in Arabic they then read left to right, under a line that says so.
import { locale, t, tc, translated } from '../lib/i18n.js';

export default function HowToSteps({ steps, className }) {
  const shown = steps.map((s) => s.replace(/^\d+\.\s*/, ''));
  if (locale() === 'en' || shown.some(translated)) return <ol className={className}>{shown.map((s, i) => <li key={i}>{tc(s)}</li>)}</ol>;
  return (
    <>
      <p className="muted small" style={{ margin: '0 4px 8px' }}>{t('steps.inEnglish')}</p>
      <ol className={className} lang="en" dir="ltr">{shown.map((s, i) => <li key={i}>{s}</li>)}</ol>
    </>
  );
}
