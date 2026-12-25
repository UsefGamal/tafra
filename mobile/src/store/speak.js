// Says a spoken cue (UX-16) with the phone's own offline voice: the Speech
// plugin on the phone (which stays quiet on silent unless headphones are
// in), the browser's speechSynthesis in a browser. Follows Settings >
// Training > Sounds > Spoken cues; never throws.
import { voiceOn } from '../lib/cues.js';
import { plainText } from '../lib/i18n.js';
import { trainingSettings } from '../lib/training.js';
import { isNative, Speech } from './native.js';
import { useData } from './useData.js';

export function speak(text) {
  if (!text || !voiceOn(trainingSettings(useData.getState().data))) return;
  if (isNative()) {
    Speech.speak({ text: plainText(text) }).catch(() => {}); // an older APK without the plugin: the beeps still play
    return;
  }
  try {
    const synth = globalThis.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    synth.speak(new SpeechSynthesisUtterance(plainText(text)));
  } catch { /* no voice here */ }
}

export function stopSpeaking() {
  if (isNative()) {
    Speech.stop().catch(() => {});
    return;
  }
  try { globalThis.speechSynthesis?.cancel(); } catch { /* nothing to stop */ }
}
