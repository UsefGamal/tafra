import { useEffect, useRef, useState } from 'react';

import { announce } from '../lib/announce.js';
import { addCustomExercise, exerciseByName } from '../lib/data.js';
import { MAX_ALL_BYTES, MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS, mediaUse, megabytes, setMedia } from '../lib/exerciseMedia.js';
import { t } from '../lib/i18n.js';
import { deleteOldMedia, MediaError, storeMedia, useMediaFiles } from '../store/exerciseMedia.js';
import { useData } from '../store/useData.js';
import ConfirmSheet from './ConfirmSheet.jsx';
import Icon from './Icon.jsx';
import Sheet, { useCloseSheet } from './Sheet.jsx';

/** Add, change or remove your own photo or video on an exercise, picked from the phone's own picker. Add opens the picker straight away.
 * No camera button: the WebView's camera leaves a second copy, with its
 * location, outside the app's private storage. The file input lives here,
 * not in the sheet, so it is still on the page when the picker comes back.
 * `missing`: the record is here, the files aren't. `add` stands in for `ex`
 * on a catalogue exercise you don't have yet ({ name, muscle_group,
 * equipment }): saving a picture adds it to your Library.
 * @param {{ ex?: any, add?: any, missing?: boolean }} props */
export default function OwnMediaEditor({ ex = null, add = null, missing = false }) {
  const update = useData((s) => s.update);
  const [sheet, setSheet] = useState(null); // 'change' | 'remove'
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const input = useRef(null);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  const used = () => mediaUse(useData.getState().data, useMediaFiles.getState().files, ex?.id);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setMsg('');
    announce(t('own.saving'));
    try {
      const media = await storeMedia(file, ex?.id ?? 'new', used().bytes);
      let old = null;
      let kept = false;
      update((d) => {
        const next = ex ? d : addCustomExercise(d, add);
        const row = ex ? next.exercises.find((x) => x.id === ex.id && x.name === ex.name) : exerciseByName(next, add.name);
        old = row?.media || null;
        kept = Boolean(row);
        return row ? setMedia(next, row.id, media) : d;
      });
      // A backup was opened meanwhile and this exercise isn't in it.
      if (!kept) { await deleteOldMedia(media); throw new MediaError('save'); }
      announce(t('own.saved'));
      if (old) await deleteOldMedia(old);
    } catch (err) {
      const reason = err?.reason || 'save';
      const use = used();
      const why = t(`own.err.${reason}`, { seconds: MAX_VIDEO_SECONDS, mb: megabytes(reason === 'full' ? MAX_ALL_BYTES : MAX_VIDEO_BYTES), used: megabytes(use.bytes), name: use.biggest || '' });
      if (live.current) setMsg(why); else announce(why);
    }
    if (live.current) setBusy(false);
  };
  const remove = () => {
    const old = ex.media;
    update((d) => setMedia(d, ex.id, null));
    deleteOldMedia(old);
  };
  const has = Boolean(ex?.media) && !missing;
  const open = () => { setMsg(''); if (has) setSheet('change'); else input.current?.click(); };
  return (
    <div className="own-edit">
      {missing ? <p className="muted small own-gone">{t('own.missing')}</p> : null}
      <button type="button" className="btn secondary small" disabled={busy} onClick={open}>
        <Icon name="camera" /> {t(busy ? 'own.saving' : has ? 'own.change' : 'own.add')}
      </button>
      {msg ? <p className="small own-error" role="alert">{msg}</p> : null}
      {has ? null : <p className="muted small">{t('own.note', { seconds: MAX_VIDEO_SECONDS })}{ex ? '' : ` ${t('own.noteAdds')}`}</p>}
      <input ref={input} type="file" accept="image/*,video/*" hidden onChange={pick} />
      {sheet === 'change' ? (
        <Sheet title={t('own.change')} onClose={() => setSheet((s) => (s === 'change' ? null : s))}>
          <Choices media={ex.media} onAny={() => input.current?.click()} onRemove={() => setSheet('remove')} />
        </Sheet>
      ) : null}
      {sheet === 'remove' ? <ConfirmSheet title={t('own.removeTitle')} body={t('own.removeBody')} action={t('own.remove')} onConfirm={remove} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

function Choices({ media, onAny, onRemove }) {
  const close = useCloseSheet(() => {});
  return (
    <>
      <div className="list">
        {/* The click comes first: a file picker only opens from the tap itself. */}
        <button type="button" className="list-row" onClick={() => { onAny(); close(); }}><Icon name="upload" /><div className="grow">{t('own.choose')}</div></button>
        <button type="button" className="list-row own-remove" onClick={onRemove}><Icon name="trash" /><div className="grow"><div>{t('own.remove')}</div>{media?.bytes ? <div className="meta">{t('own.size', { mb: megabytes(media.bytes) })}</div> : null}</div></button>
      </div>
      <p className="muted small" style={{ margin: '12px 4px 0' }}>{t('own.note', { seconds: MAX_VIDEO_SECONDS })}</p>
    </>
  );
}
