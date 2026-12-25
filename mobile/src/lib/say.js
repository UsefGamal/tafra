// Weight advice as a sentence (lib/progression.js and friends). The key and
// the values travel with the text, so a later step (a machine's stack, an
// import) can change a value and say it again in any language, instead of
// replacing words inside the sentence. Pure; tested through its users.
import { t } from './i18n.js';

/** { reason, said } to spread into a target. */
export function say(key, vars = {}) {
  return { reason: t(key, vars), said: { key, vars } };
}

/** The target with some values of its sentence changed (and another
 * sentence, when `key` is given). A target without one is returned as is. */
export function resay(target, vars, key = target?.said?.key) {
  if (!target?.said) return target;
  return { ...target, ...say(key, { ...target.said.vars, ...vars }) };
}
