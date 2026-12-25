import { t, tc } from '../lib/i18n.js';
import { painRecent } from '../lib/painNote.js';
import { isRecoveryWeek } from '../lib/recovery.js';
import { answerRecentBirth } from '../lib/safety.js';
import { offerUndo } from '../store/undo.js';
import Icon from './Icon.jsx';
import { useCloseSheet } from './Sheet.jsx';

// Shared by "Build a workout for me" and "Build a plan for me".

/** A chip that opens a sheet with one choice. */
export function Choice({ icon, label, aria, onClick }) {
  return <button type="button" className="chip-btn" aria-label={aria} aria-haspopup="dialog" onClick={onClick}><Icon name={icon} /> <span>{tc(label)}</span></button>;
}

/** One choice from a list; picking closes the sheet. */
export function Options({ items, value, onPick, onClose }) {
  const close = useCloseSheet(onClose);
  return (
    <div className="list inset">
      {items.map((o) => (
        <button key={o.id} type="button" className="list-row" aria-pressed={o.id === value} onClick={() => { onPick(o.id); close(); }}>
          <div className="grow">{o.note ? <><div>{tc(o.label)}</div><div className="meta">{tc(o.note)}</div></> : tc(o.label)}</div>
          {o.id === value ? <Icon name="check" className="icon tone-accent" /> : null}
        </button>
      ))}
    </div>
  );
}

/** What to read before Start: only what applies, one short card each.
 * `plan`: a whole week, so nothing about today. */
export function Notes({ data, update, today, ctx, onLimit, plan = false }) {
  const pain = painRecent(data, today);
  // One tap, and asked only once: a wrong tap can be undone.
  const birth = (yes) => {
    update((d) => answerRecentBirth(d, yes, today));
    offerUndo(t(yes ? 'make.birthYes' : 'make.birthNo'), (d) => {
      const { recent_birth: _a, recent_birth_until: _b, ...rest } = d.safety;
      return { ...d, safety: rest };
    });
  };
  const done = data.workouts.some((w) => w.log_date === today && (w.workout_type || 'gym') === 'gym' && w.finished_at);
  return (
    <>
      {ctx.birth === 'ask' ? (
        <section className="card stack">
          <strong>{t('make.birthQ')}</strong>
          <div className="row">
            <button type="button" className="btn secondary grow" onClick={() => birth(true)}>{t('make.yes')}</button>
            <button type="button" className="btn secondary grow" onClick={() => birth(false)}>{t('make.no')}</button>
          </div>
        </section>
      ) : null}
      {ctx.askSpot ? (
        <section className="card stack">
          <strong>{t('pain.limitTitle')}</strong>
          <p className="muted small">{t('make.spotNote')}</p>
          <button type="button" className="btn secondary small" onClick={onLimit}><Icon name="person" /> {t('make.spotGo')}</button>
        </section>
      ) : null}
      {pain ? (
        <section className="card small stack" role="note">
          {pain.twice ? <div><strong>{t('pain.twice')}</strong></div> : null}
          <div><span className="chip warn">{t('pain.lastTime')}</span> {tc(pain.note)}</div>
          <div className="muted">{t('pain.urgent')}</div>
          <button type="button" className="btn secondary small" onClick={onLimit}><Icon name="person" /> {t('pain.setLimit')}</button>
        </section>
      ) : null}
      {ctx.clearance || ctx.breathe ? (
        <section className="card small stack" role="note">
          {ctx.clearance ? <div><strong>{t('make.doctor')}</strong></div> : null}
          {ctx.breathe ? <div>{t('make.breathe')}</div> : null}
        </section>
      ) : null}
      {!plan && isRecoveryWeek(data, today) ? <div className="card small" role="note"><span className="chip warn">{t('recovery.chip')}</span> {t('recovery.short')}</div> : null}
      {!plan && done ? <p className="muted small" style={{ margin: '0 4px 10px' }}>{t('make.doneToday')}</p> : null}
    </>
  );
}
