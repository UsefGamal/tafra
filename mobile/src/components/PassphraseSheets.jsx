import { useState } from 'react';

import { MIN_PASSPHRASE, passphraseProblem } from '../lib/backupCrypto.js';
import { t, tc } from '../lib/i18n.js';
import { setRecoveryPassphrase, unlockBackup } from '../store/autoBackup.js';
import Sheet from './Sheet.jsx';
import Icon from './Icon.jsx';

/** A passphrase box, with Show so a long phrase can be checked on a phone. */
function PassField({ label, value, onChange, show, autoComplete }) {
  return (
    <label className="field">
      <span>{tc(label)}</span>
      <input type={show ? 'text' : 'password'} value={value} autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** BAK-1: set the recovery passphrase for automatic backups (encrypted by
 * default, audit DEC-4). Saving makes the first encrypted backup and opens
 * it again with the passphrase alone; only a match leaves backup on.
 * `onPlain`, for a folder on the phone only, keeps the files unencrypted. */
export function SetPassphraseSheet({ onClose, onMsg, onPlain = null }) {
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const problem = passphraseProblem(pass, again);
  const save = async () => {
    setTried(true);
    if (problem || busy) return;
    setBusy(true);
    try {
      const out = await setRecoveryPassphrase(pass);
      onMsg(t(out.ok ? 'pass.done' : 'pass.failed'));
      onClose();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title={t('pass.title')} onClose={busy ? () => {} : onClose}>
      <p className="muted" style={{ marginTop: 0 }}>{t('pass.body')}</p>
      <p className="small warn" role="note">{t('pass.warn')}</p>
      <div className="stack">
        <PassField label={t('pass.label', { n: MIN_PASSPHRASE })} value={pass} onChange={setPass} show={show} autoComplete="new-password" />
        <PassField label={t('pass.again')} value={again} onChange={setAgain} show={show} autoComplete="new-password" />
        <label className="row small" style={{ gap: 8, minHeight: 44 }}><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> {t('pass.show')}</label>
        <div className="muted small">{t('pass.hint')}</div>
        {tried && problem ? <div className="warn" role="alert">{t(`pass.${problem}`, { n: MIN_PASSPHRASE })}</div> : null}
        <button type="button" className="btn" onClick={save} disabled={busy}>{busy ? t('pass.working') : t('pass.save')}</button>
        {onPlain ? <button type="button" className="btn secondary" onClick={onPlain} disabled={busy}>{t('pass.plain')}</button> : null}
        <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>{t('pass.cancel')}</button>
      </div>
    </Sheet>
  );
}

/** Open an encrypted backup with its recovery passphrase. */
export function UnlockSheet({ text, onOpen, onClose }) {
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const open = async () => {
    if (busy || !pass) return;
    setBusy(true);
    setError(null);
    try {
      onOpen(await unlockBackup(text, pass));
    } catch (err) {
      setError(err?.code === 'wrong_passphrase' ? 'unlock.wrong' : err?.code === 'newer' ? 'unlock.newer' : 'unlock.damaged');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title={t('unlock.title')} onClose={busy ? () => {} : onClose}>
      <p className="muted" style={{ marginTop: 0 }}>{t('unlock.body')}</p>
      <div className="stack">
        <PassField label={t('unlock.label')} value={pass} onChange={setPass} show={false} autoComplete="current-password" />
        {error ? <div className="warn" role="alert">{t(error)}</div> : null}
        <button type="button" className="btn" onClick={open} disabled={busy || !pass}>{busy ? t('unlock.working') : t('unlock.open')}</button>
        <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>{t('pass.cancel')}</button>
      </div>
    </Sheet>
  );
}

/** T-23 Send backup: encrypted with a passphrase by default (D-09); plain
 * stays a choice, with the warning. `onSend({ passphrase })` shares the
 * file; passphrase null sends it plain. */
export function SendPassphraseSheet({ onSend, onClose }) {
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const problem = passphraseProblem(pass, again);
  const go = async (passphrase) => {
    if (busy) return;
    if (passphrase != null) { setTried(true); if (problem) return; }
    setBusy(true);
    try {
      await onSend({ passphrase });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title={t('send.passTitle')} onClose={busy ? () => {} : onClose} dirty={Boolean(pass || again)}>
      <p className="muted" style={{ marginTop: 0 }}>{t('send.passBody')}</p>
      <p className="small warn" role="note">{t('send.passWarn')}</p>
      <div className="stack">
        <PassField label={t('pass.label', { n: MIN_PASSPHRASE })} value={pass} onChange={setPass} show={show} autoComplete="new-password" />
        <PassField label={t('pass.again')} value={again} onChange={setAgain} show={show} autoComplete="new-password" />
        <button type="button" role="checkbox" aria-checked={show} className="row small" style={{ gap: 10, minHeight: 44, background: 'none', border: 0, padding: 0, color: 'inherit' }} onClick={() => setShow(!show)}>
          <span className={`check${show ? ' on' : ''}`} aria-hidden="true">{show ? <Icon name="check" /> : null}</span>
          {t('pass.show')}
        </button>
        <div className="muted small">{t('send.passHint')}</div>
        {tried && problem ? <div className="warn" role="alert">{t(`pass.${problem}`, { n: MIN_PASSPHRASE })}</div> : null}
        <button type="button" className="btn" onClick={() => go(pass)} disabled={busy}>{busy ? t('send.passWorking') : t('send.passSend')}</button>
        <button type="button" className="btn secondary" onClick={() => go(null)} disabled={busy}>{t('send.passPlain')}</button>
        <div className="muted small">{t('send.passPlainNote')}</div>
        <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>{t('pass.cancel')}</button>
      </div>
    </Sheet>
  );
}
