// Food label scan: a photo from the phone's own camera app (a file input,
// so no camera permission), read on the phone by the LabelReader plugin.
// The camera's copy of the photo is deleted once read. In a browser there is no reader, so the
// button stays hidden (the e2e harness may set globalThis.__tafraLabel).
import { parseLabel } from '../lib/foodLabel.js';
import { clearCameraPhotos, isNative, LabelReader } from './native.js';

export const labelScanAvailable = () => isNative() || typeof globalThis.__tafraLabel === 'function';

// Small print needs about 16 px a letter; more only costs time and memory.
const MAX_SIDE = 2000;

/** The photo as a base64 JPEG, turned upright and no larger than needed. */
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  } finally {
    bitmap.close?.();
  }
}

/** The nutrition table in the photo (lib/foodLabel.js), or null. */
export async function readLabel(file) {
  if (typeof globalThis.__tafraLabel === 'function') return parseLabel(await globalThis.__tafraLabel());
  try {
    const { words } = await LabelReader.read({ image: await shrink(file) });
    return parseLabel(words);
  } finally {
    clearCameraPhotos();
  }
}
