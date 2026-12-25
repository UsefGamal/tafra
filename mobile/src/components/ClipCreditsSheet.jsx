import { t, tc } from '../lib/i18n.js';
import { CC_BY_SA_URL, safeOutside, wgerUrl } from '../lib/links.js';
import Icon from './Icon.jsx';
import Sheet from './Sheet.jsx';

/** Who filmed the gym clips: the author, the licence, what we changed, and
 * each move with a link to its original (the licence asks for all of it).
 * @param {{ credits: [string, number][], onClose: () => void }} props */
export default function ClipCreditsSheet({ credits, onClose }) {
  return (
    <Sheet title={t('about.clipsTitle')} onClose={onClose}>
      <p className="muted small" style={{ margin: '0 4px 12px' }}>{t('about.clipsBody')}</p>
      <div className="list">
        <a className="list-row" href={safeOutside(CC_BY_SA_URL)} target="_blank" rel="noreferrer"><div className="grow"><div>{t('about.clipsLicence')}</div><div className="meta">{t('about.clipsLicenceNote')}</div></div><Icon name="chev" className="icon chev" /></a>
      </div>
      <div className="section-label">{t('about.clipsMoves')}</div>
      <div className="list">
        {credits.map(([move, id]) => <a key={move} className="list-row" href={wgerUrl(id)} target="_blank" rel="noreferrer"><div className="grow">{tc(move)}</div><Icon name="chev" className="icon chev" /></a>)}
      </div>
    </Sheet>
  );
}
