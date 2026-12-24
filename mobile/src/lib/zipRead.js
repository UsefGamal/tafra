// Reads one file out of a ZIP without unpacking the rest, for Apple Health's
// export.zip (its XML can pass 1 GB). Only the directory is read whole; the
// file itself comes in small pieces. Pure (a Blob in, bytes out);
// zipRead.test.js.
import { CsvError } from './csv.js';

export const ZIP_MAX_BYTES = 1024 ** 3;
export const UNZIPPED_MAX_BYTES = 4 * 1024 ** 3;
const DIRECTORY_MAX = 64 * 1024 * 1024;
const PIECE = 64 * 1024;

const bytes = async (blob, from, size) => {
  if (!(from >= 0) || !(size >= 0) || from + size > blob.size) throw new CsvError('broken');
  return new DataView(await blob.slice(from, from + size).arrayBuffer());
};

/** The first bytes of a ZIP file. */
export const isZip = (head) => head[0] === 0x50 && head[1] === 0x4b && head[2] === 3 && head[3] === 4;

/** The files in a ZIP: [{ name, method, encrypted, packed, size, at }].
 * @param {Blob} blob */
export async function zipEntries(blob) {
  if (blob.size > ZIP_MAX_BYTES) throw new CsvError('bigZip');
  const tailSize = Math.min(blob.size, 65557);
  const tail = await bytes(blob, blob.size - tailSize, tailSize);
  let end = tailSize - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new CsvError('broken');
  let size = tail.getUint32(end + 12, true);
  let at = tail.getUint32(end + 16, true);
  // ZIP64: the real numbers are in a longer record, found by a locator.
  if (end >= 20 && tail.getUint32(end - 20, true) === 0x07064b50) {
    const big = await bytes(blob, Number(tail.getBigUint64(end - 12, true)), 56);
    if (big.getUint32(0, true) !== 0x06064b50) throw new CsvError('broken');
    size = Number(big.getBigUint64(40, true));
    at = Number(big.getBigUint64(48, true));
  }
  if (size > DIRECTORY_MAX) throw new CsvError('broken');
  const dir = await bytes(blob, at, size);
  const out = [];
  for (let i = 0; i + 46 <= size && dir.getUint32(i, true) === 0x02014b50;) {
    const [nameLen, extraLen, noteLen] = [dir.getUint16(i + 28, true), dir.getUint16(i + 30, true), dir.getUint16(i + 32, true)];
    const next = i + 46 + nameLen + extraLen + noteLen;
    if (next > size) throw new CsvError('broken');
    const e = {
      name: new TextDecoder().decode(new Uint8Array(dir.buffer, i + 46, nameLen)),
      encrypted: (dir.getUint16(i + 8, true) & 1) === 1,
      method: dir.getUint16(i + 10, true),
      packed: dir.getUint32(i + 20, true),
      size: dir.getUint32(i + 24, true),
      at: dir.getUint32(i + 42, true),
    };
    // ZIP64 numbers, in this order, only for the ones that didn't fit.
    for (let x = i + 46 + nameLen, stop = x + extraLen; x + 4 <= stop; x += 4 + dir.getUint16(x + 2, true)) {
      if (dir.getUint16(x, true) !== 1) continue;
      let v = x + 4;
      for (const k of ['size', 'packed', 'at']) {
        if (e[k] !== 0xffffffff) continue;
        if (v + 8 > stop) throw new CsvError('broken');
        e[k] = Number(dir.getBigUint64(v, true));
        v += 8;
      }
    }
    out.push(e);
    i = next;
  }
  return out;
}

/** The unpacked bytes of one entry, piece by piece. `onRead` hears how much
 * of the packed file has been read (0 to 1).
 * @param {Blob} blob @param {any} entry @param {(part: number) => void} [onRead] */
export async function* readEntry(blob, entry, onRead = () => {}) {
  if (entry.encrypted || ![0, 8].includes(entry.method)) throw new CsvError('broken');
  const local = await bytes(blob, entry.at, 30);
  if (local.getUint32(0, true) !== 0x04034b50) throw new CsvError('broken');
  const from = entry.at + 30 + local.getUint16(26, true) + local.getUint16(28, true);
  if (from + entry.packed > blob.size) throw new CsvError('broken');
  const packed = blob.slice(from, from + entry.packed);
  const plain = entry.method === 0 ? readBlob(packed, onRead) : inflate(packed, onRead);
  let n = 0;
  for await (const piece of plain) {
    n += piece.byteLength;
    if (n > UNZIPPED_MAX_BYTES) throw new CsvError('bigZip');
    yield piece;
  }
}

/** A blob in small pieces.
 * @param {Blob} blob @param {(part: number) => void} [onRead] */
export async function* readBlob(blob, onRead = () => {}) {
  for (let i = 0; i < blob.size; i += PIECE) {
    yield new Uint8Array(await blob.slice(i, i + PIECE).arrayBuffer());
    onRead(Math.min(1, (i + PIECE) / blob.size));
  }
}

/** Bad packed data is a damaged file; anything else is one that can't be read
 * any more (a Drive file that went away). */
const failure = (err) => (err instanceof CsvError ? err : err instanceof TypeError ? new CsvError('broken') : err);

async function* inflate(packed, onRead) {
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  let failed = null;
  // Fed by hand, one piece at a time, so a file that unpacks to far more
  // than its size never piles up.
  (async () => {
    for await (const piece of readBlob(packed, onRead)) { await writer.ready; await writer.write(piece); }
    await writer.close();
  })().catch((err) => { failed = err; writer.abort(err).catch(() => {}); });
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      yield value;
    }
  } catch (err) {
    throw failure(failed || err);
  } finally {
    reader.cancel().catch(() => {});
  }
  if (failed) throw failure(failed);
}
