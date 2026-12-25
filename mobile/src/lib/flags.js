// Feature flags (E1-S5). A flag lets unfinished work merge without
// reaching anyone: it is on in debug builds and off in release builds,
// and a route behind an off flag is left out of the router, so it can't
// be opened by a link, a reminder or a widget either.
//
// To add one: put it in FLAGS with release: false while it is being
// built, wrap its route or entry point in flagOn(), and flip release to
// true (or delete the flag) when it ships.

export const FLAGS = {
  // Example kept so the mechanism stays tested; remove when a real flag lands.
  example_lab: { release: false, note: 'A test screen that only debug builds show' },
  // BAK-1: off in release builds until it has passed on a Samsung, a
  // Xiaomi and an Infinix (the committee's ship rule).
  auto_backup: { release: false, note: 'Automatic backup to a folder the person picks' },
  // T-23: Send backup asks for a passphrase and encrypts by default (D-09).
  // Off in release builds until a sent backup has been restored on a fresh
  // install on the A55 and one other phone (T-14); then set release: true.
  send_passphrase: { release: false, note: 'Send backup encrypts with a passphrase by default' },
  // The Arabic version (docs/ARABIC.md). While off, everyone gets English,
  // also with profile.locale 'ar' in the data.
  arabic: { release: false, note: 'language switch in Settings' },
  // The Arabic safety, health and backup lines (i18n/ar.review.js) before a
  // native reader has approved them. Never set release: true here.
  arabic_drafts: { release: false, note: 'safety lines waiting for approval' },
};

/** Whether `name` is on for a build. `release` is true for signed release
 * builds (vite.config.js sets __RELEASE__ from FITNESS_OS_RELEASE). */
export function flagOn(name, { release }) {
  const flag = FLAGS[name];
  if (!flag) return false;
  return release ? flag.release === true : true;
}

/** Routes without a flag, plus flagged ones whose flag is on. */
export function routesFor(routes, build) {
  return routes.filter((r) => !r.flag || flagOn(r.flag, build));
}
