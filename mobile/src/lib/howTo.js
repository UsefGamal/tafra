import { locale, translated } from './i18n.js';

/**
 * The how-to steps of a move with their numbers stripped, and whether they
 * can only be read in English. A few steps are shared between moves, so one
 * missing step keeps the whole move in English: never half and half.
 */
export function howToLines(steps) {
  const lines = (steps || []).map((s) => String(s).replace(/^\d+\.\s*/, ''));
  return { lines, english: locale() !== 'en' && !lines.every(translated) };
}
