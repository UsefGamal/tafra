// An exercise name. In Arabic the English one stands small under it, because
// gyms, machines and videos use the English names (docs/ARABIC.md). Used on
// the exercise pages, the Library, the swap lists and in the workout; plan
// days, chips and widgets show the one name only.
import { tc } from '../lib/i18n.js';

export default function MoveName({ name }) {
  const shown = tc(name);
  if (shown === name) return shown;
  return <>{shown} <span className="move-en" lang="en" dir="ltr">{name}</span></>;
}
