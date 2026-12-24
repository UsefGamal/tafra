// Numbers typed on an Arabic or Persian keyboard: ٠-٩, ۰-۹, the decimal
// sign ٫ and the thousands sign ٬. The app stores and shows 0-9.

const DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;

/** "٦٢٫٥" -> "62.5"; everything else in the text stays. */
export function westernDigits(text) {
  return String(text ?? '')
    .replace(DIGITS, (d) => String(d.charCodeAt(0) & 0xf))
    .replace(/(\d)\u066B(?=\d|$)/g, '$1.')
    .replace(/(\d)\u066C(?=\d)/g, '$1');
}

/** What a number field hands on for typed text: a plain number as text, or
 * '' while there is none yet ("", "-", "."). In a decimal field a comma
 * (or an Arabic one, ،) is the decimal sign ("62,5" -> "62.5"); in a whole-number one it groups
 * thousands ("1,500" -> "1500"). */
export function cleanNumber(text, { whole = false } = {}) {
  const s = westernDigits(text).replace(/[,\u060C]/g, whole ? '' : '.').replace(/[^\d.-]/g, '');
  const [, minus, int, frac] = /^(-?)(\d*)(?:\.(\d*))?/.exec(s);
  if (!int && !frac) return '';
  return `${minus}${int || '0'}${frac ? `.${frac}` : ''}`;
}
