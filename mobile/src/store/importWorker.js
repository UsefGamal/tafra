// Reads a big Apple Health export away from the screen, so the app stays
// smooth and Cancel works. It gets the file, and sends { part } while
// reading, then { parsed } or { error: code }.
import { readAppleHealth } from '../lib/appleHealth.js';
import { CsvError } from '../lib/csv.js';

self.onmessage = async ({ data: { file, today } }) => {
  let last = 0;
  const onRead = (part) => {
    if (part - last < 0.01 && part < 1) return;
    last = part;
    self.postMessage({ part });
  };
  try {
    self.postMessage({ parsed: await readAppleHealth(file, { today, onRead }) });
  } catch (err) {
    self.postMessage({ error: err instanceof CsvError ? err.code : 'read' });
  }
};
