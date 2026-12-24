// Starts importWorker.js on a file. { done, stop }: `done` gives the read
// file, or throws a CsvError; `stop` ends it at once. A minute without
// progress ends it too.
import { CsvError } from '../lib/csv.js';

const STUCK_MS = 60000;

/** @param {File} file @param {{ today: string, onPart: (part: number) => void }} opts */
export function readApple(file, { today, onPart }) {
  const worker = new Worker(new URL('./importWorker.js', import.meta.url), { type: 'module' });
  let timer = 0;
  const stop = () => { clearTimeout(timer); worker.terminate(); };
  const done = new Promise((resolve, reject) => {
    const fail = (code) => { stop(); reject(new CsvError(code)); };
    const wait = () => { clearTimeout(timer); timer = window.setTimeout(() => fail('read'), STUCK_MS); };
    wait();
    worker.onerror = () => fail('read');
    worker.onmessage = ({ data }) => {
      if (data.parsed) { stop(); resolve(data.parsed); } else if (data.error) fail(data.error);
      else { wait(); onPart(data.part); }
    };
    worker.postMessage({ file, today });
  });
  return { done, stop };
}
