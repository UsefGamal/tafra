/** The picture of an on/off switch, for a row that turns one setting on or
 * off. The row itself is the button (role="switch", aria-checked), so the
 * whole line takes the tap. A round tick stays for picking from a list. */
export default function Switch({ on }) {
  return <span className={`switch${on ? ' on' : ''}`} aria-hidden="true" />;
}
