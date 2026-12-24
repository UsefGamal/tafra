import Icon from './Icon.jsx';

/** A group that folds under its own title row. `tag` is the short word that
 * stays readable while it is closed. */
export default function Fold({ id, title, tag = null, open, onToggle, children }) {
  return (
    <section className="fold">
      <h2 className="fold-head">
        <button type="button" className="list-row" aria-expanded={open} aria-controls={`fold-${id}`} onClick={onToggle}>
          <div className="grow">{title}</div>{tag ? <span className="chip">{tag}</span> : null}<Icon name="chev" className={`icon chev${open ? ' open' : ''}`} />
        </button>
      </h2>
      {open ? <div id={`fold-${id}`}>{children}</div> : null}
    </section>
  );
}
