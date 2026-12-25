// Says a spoken cue (UX-16) with the phone's own offline voice: the Speech
// plugin on the phone (which stays quiet on silent unless headphones are
// in), the browser's speechSynthesis in a browser. Follows Settings >
// Training > Sounds > Spoken cues; never throws.
import { voiceOn } from '../lib/cues.js';
import { locale, plainText } from '../lib/i18n.js';
import { trainingSettings } from '../lib/training.js';
import { isNative, Speech } from './native.js';
import { useData } from './useData.js';

export function speak(text) {
  if (!text || !voiceOn(trainingSettings(useData.getState().data))) return;
  if (isNative()) {
    Speech.speak({ text: plainText(text), lang: locale() }).catch(() => {}); // an older APK without the plugin: the beeps still play
    return;
  }
  try {
    const synth = globalThis.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const line = new SpeechSynthesisUtterance(plainText(text));
    if (locale() !== 'en') line.lang = locale();
    synth.speak(line);
  } catch { /* no voice here */ }
}

/** Can the phone say the cues in the app's language? An Arabic voice isn't
 * on every phone; an English one would read Arabic as noise. */
export async function canSpeak() {
  if (locale() === 'en' || !isNative()) return true;
  try { return (await Speech.has({ lang: locale() })).ok !== false; } catch { return true; }
}

export function stopSpeaking() {
  if (isNative()) {
    Speech.stop().catch(() => {});
    return;
  }
  try { globalThis.speechSynthesis?.cancel(); } catch { /* nothing to stop */ }
}
