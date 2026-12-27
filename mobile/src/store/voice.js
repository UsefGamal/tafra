// Voice logging (trendy pack): asks the phone's own speech screen for the
// words. No microphone permission in Tafra, nothing sent anywhere. In a
// browser there is no speech screen, so the mic buttons stay hidden (the
// e2e harness may set globalThis.__tafraVoice to stand in for it).
import { locale } from '../lib/i18n.js';
import { isNative, Speech } from './native.js';

export const voiceAvailable = () => isNative() || typeof globalThis.__tafraVoice === 'function';

/** The words heard, or '' (cancelled, nothing heard, no speech app). */
export async function listen(prompt = '') {
  try {
    if (typeof globalThis.__tafraVoice === 'function') return String(await globalThis.__tafraVoice(prompt) || '');
    const r = await Speech.listen({ prompt, lang: locale() === 'ar' ? 'ar-EG' : 'en-US' });
    return typeof r?.text === 'string' ? r.text : '';
  } catch {
    return '';
  }
}
