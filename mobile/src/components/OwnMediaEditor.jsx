import { useEffect, useRef, useState } from 'react';

import { MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS, megabytes, setMedia } from '../lib/exerciseMedia.js';
import { t } from '../lib/i18n.js';
import { deleteMedia, storeMedia } from '../store/exerciseMedia.js';
import { useData } from '../store/useData.js';
import ConfirmSheet from './ConfirmSheet.jsx';
import Icon from './Icon.jsx';
import Sheet, { useCloseSheet } from './Sheet.jsx';

/** Add, change or remove your own photo or video on an exercise you added.
 * The file inputs live here, not in the sheet, so they are still on the page
 * when the camera comes back. `missing`: the record is here, the file isn't. */
export default function OwnMediaEditor({ ex, missing = false }) {
  const update = useData((s) => s.update);
  const [sheet, setSheet] = useState(null); // 'pick' | 'remove'
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const photo = useRef(null);
  const video = useRef(null);
  const any = useRef(null);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setMsg('');
    try {
      const media = await storeMedia(file, ex.id);
      // The new one is saved before the old files go, so a failure keeps the old.
      let old = null;
      update((d) => { old = d.exercises.find((x) => x.id === ex.id)?.media || null; return setMedia(d, ex.id, media); });
      if (old) await deleteMedia(old);
    } catch (err) {
      if (live.current) setMsg(t(`own.err.${err?.reason || 'save'}`, { seconds: MAX_VIDEO_SECONDS, mb: megabytes(MAX_VIDEO_BYTES) }));
    }
    if (live.current) setBusy(false);
  };
  const remove = () => {
    const old = ex.media;
    update((d) => setMedia(d, ex.id, null));
    deleteMedia(old);
  };
  const has = Boolean(ex.media) && !missing;
  return (
    <div className="own-edit">
      {missing ? <p className="muted small">{t('own.missing')}</p> : null}
      <button type="button" className="btn secondary small" disabled={busy} onClick={() => { setMsg(''); setSheet('pick'); }}>
        <Icon name="camera" /> {t(busy ? 'own.saving' : has ? 'own.change' : 'own.add')}
      </button>
      {msg ? <p className="small own-error" role="alert">{msg}</p> : null}
      <input ref={photo} type="file" accept="image/*" capture="environment" hidden onChange={pick} data-own="photo" />
      <input ref={video} type="file" accept="video/*" capture="environment" hidden onChange={pick} data-own="video" />
      <input ref={any} type="file" accept="image/*,video/*" hidden onChange={pick} data-own="any" />
      {sheet === 'pick' ? (
        <Sheet title={t(has ? 'own.change' : 'own.add')} onClose={() => setSheet((s) => (s === 'pick' ? null : s))}>
          <Choices
            media={ex.media}
            onPhoto={() => photo.current?.click()}
            onVideo={() => video.current?.click()}
            onAny={() => any.current?.click()}
            onRemove={() => setSheet('remove')}
          />
        </Sheet>
      ) : null}
      {sheet === 'remove' ? <ConfirmSheet title={t('own.removeTitle')} body={t('own.removeBody')} action={t('own.remove')} onConfirm={remove} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

function Choices({ media, onPhoto, onVideo, onAny, onRemove }) {
  const close = useCloseSheet(() => {});
  // The click comes first: a file picker only opens from the tap itself.
  const go = (fn) => () => { fn(); close(); };
  return (
    <>
      <div className="list">
        <button type="button" className="list-row" onClick={go(onPhoto)}><Icon name="camera" /><div className="grow">{t('own.takePhoto')}</div></button>
        <button type="button" className="list-row" onClick={go(onVideo)}><Icon name="video" /><div className="grow"><div>{t('own.takeVideo')}</div><div className="meta">{t('own.videoLimit', { seconds: MAX_VIDEO_SECONDS })}</div></div></button>
        <button type="button" className="list-row" onClick={go(onAny)}><Icon name="upload" /><div className="grow">{t('own.choose')}</div></button>
        {media ? <button type="button" className="list-row own-remove" onClick={onRemove}><Icon name="trash" /><div className="grow"><div>{t('own.remove')}</div>{media.bytes ? <div className="meta">{t('own.size', { mb: megabytes(media.bytes) })}</div> : null}</div></button> : null}
      </div>
      <p className="muted small" style={{ margin: '12px 4px 0' }}>{t('own.note')}</p>
    </>
  );
}
