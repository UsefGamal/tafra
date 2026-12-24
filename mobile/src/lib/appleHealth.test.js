// Apple Health's export: the ZIP, the scanner, and what is kept.
import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateRawSync } from 'node:zlib';

import en from '../i18n/en.js';
import { healthScanner, isAppleFile, readAppleHealth } from './appleHealth.js';

const today = '2026-12-24';
const DTD = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE HealthData [\n<!-- it\'s "Export Version: 14 -->\n<!ELEMENT HealthData (Record|Workout)*>\n<!ATTLIST Record\n  type CDATA #REQUIRED\n>\n<!ENTITY a "aaaa"><!ENTITY b "&a;&a;<Record type=>">\n]>\n<HealthData locale="en_GB">\n';
const xml = (...rows) => `${DTD}${rows.join('\n')}\n</HealthData>\n`;
const rec = (type, value, unit, at) => `<Record type="HKQuantityTypeIdentifier${type}" sourceName="Ali's >iPhone< ü" device="&lt;&lt;HKDevice: 0x28&gt;, name:a > b&gt;" unit="${unit}" creationDate="2020-01-01 00:00:00 +0100" startDate="${at}" endDate="${at}" value="${value}"/>`;
const wo = (kind, minutes, at, inner = '', more = '') => `<Workout workoutActivityType="HKWorkoutActivityType${kind}" duration="${minutes}" durationUnit="min" sourceName="W" startDate="${at}" endDate="${at}"${more}>${inner}</Workout>`;
const dist = (kind, sum, unit) => `<WorkoutStatistics type="HKQuantityTypeIdentifierDistance${kind}" startDate="2024-03-05 07:00:00 +0200" startDate="x" sum="${sum}" unit="${unit}"/>`;
const scan = (text, size = text.length) => {
  const s = healthScanner({ today });
  for (let i = 0; i < text.length; i += size) s.push(text.slice(i, i + size));
  return s.finish();
};
const FULL = xml(
  rec('StepCount', 900, 'count', '2024-03-05 08:00:00 +0200'),
  rec('BodyMass', 76.55, 'kg', '2024-03-05 08:00:00 +0200'),
  rec('BodyMass', 77.1, 'kg', '2024-03-05 06:00:00 +0200'),
  rec('BodyMass', 170, 'lb', '2024-03-07 23:59:00 +0100'),
  rec('WaistCircumference', 0.9, 'm', '2024-03-07 09:00:00 +0100'),
  wo('Running', 30.4, '2024-03-05 07:00:00 +0200', dist('WalkingRunning', 5.2, 'km')),
  wo('Yoga', 45, '2024-03-06 07:00:00 +0200'),
  wo('Soccer', 90, '2024-03-06 19:00:00 +0200'),
);
const code = async (fn) => { try { await fn(); return null; } catch (err) { return err.code; } };

/** A small ZIP writer: [[name, text, { stored, zip64, encrypted }]]. */
function zip(files) {
  const parts = [];
  const dir = [];
  let at = 0;
  for (const [name, text, o = {}] of files) {
    const raw = Buffer.from(text);
    const body = o.stored ? raw : deflateRawSync(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(o.stored ? 0 : 8, 8);
    local.writeUInt16LE(name.length, 26);
    const extra = o.zip64 ? Buffer.alloc(28) : Buffer.alloc(0);
    if (o.zip64) { extra.writeUInt16LE(1, 0); extra.writeUInt16LE(24, 2); [raw.length, body.length, at].forEach((v, i) => extra.writeBigUInt64LE(BigInt(v), 4 + i * 8)); }
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(o.encrypted ? 1 : 0, 8);
    c.writeUInt16LE(o.stored ? 0 : 8, 10);
    c.writeUInt32LE(o.zip64 ? 0xffffffff : body.length, 20);
    c.writeUInt32LE(o.zip64 ? 0xffffffff : raw.length, 24);
    c.writeUInt16LE(name.length, 28);
    c.writeUInt16LE(extra.length, 30);
    c.writeUInt32LE(o.zip64 ? 0xffffffff : at, 42);
    dir.push(c, Buffer.from(name), extra);
    parts.push(local, Buffer.from(name), body);
    at += 30 + name.length + body.length;
  }
  const d = Buffer.concat(dir);
  const tail = [];
  if (files.some((f) => f[2]?.zip64)) {
    const big = Buffer.alloc(56);
    big.writeUInt32LE(0x06064b50, 0);
    big.writeBigUInt64LE(BigInt(d.length), 40);
    big.writeBigUInt64LE(BigInt(at), 48);
    const loc = Buffer.alloc(20);
    loc.writeUInt32LE(0x07064b50, 0);
    loc.writeBigUInt64LE(BigInt(at + d.length), 8);
    tail.push(big, loc);
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt32LE(tail.length ? 0xffffffff : d.length, 12);
  end.writeUInt32LE(tail.length ? 0xffffffff : at, 16);
  return new Blob([...parts, d, ...tail, end]);
}

test('weight, waist and sessions, in our units, on the date written', () => {
  const p = scan(FULL);
  assert.deepEqual(p.body, [{ date: '2024-03-05', weight_kg: 76.6 }, { date: '2024-03-07', weight_kg: 77.1, waist_cm: 90 }]);
  assert.deepEqual(p.workouts.map((w) => [w.date, w.type, w.label, w.minutes, w.cardio]), [
    ['2024-03-05', 'cardio', 'Run', 30, { distance_km: 5.2 }], ['2024-03-06', 'yoga', 'Yoga', 45, null], ['2024-03-06', 'sport', 'Football', 90, null],
  ]);
  assert.equal(p.skipped, 0);
});

test('the same wherever the text is cut', () => {
  const whole = JSON.stringify(scan(FULL));
  for (const size of [1, 2, 3, 7, 19, 64, 1000]) assert.equal(JSON.stringify(scan(FULL, size)), whole, `pieces of ${size}`);
});

test('left out: other activities, short ones, odd units, bad dates', () => {
  const at = '2024-03-05 07:00:00 +0200';
  const p = scan(xml(wo('TraditionalStrengthTraining', 60, at), wo('Running', 9, at), wo('Running', 700, at), wo('Running', 30, '2027-01-01 07:00:00 +0200'), wo('constructor', 30, at),
    rec('BodyMass', 80, 'parsec', at), rec('BodyMass', 8000, 'kg', at), rec('BodyMass', '80x', 'kg', at), rec('BodyMass', 80, 'kg', '2024-02-31 07:00:00 +0200')));
  assert.deepEqual([p.workouts, p.body, p.skipped], [[], [], 9]);
});

test('older files: distance on the workout; one that closes itself; one never closed', () => {
  const p = scan(xml(wo('Cycling', 40, '2020-03-05 07:00:00 +0200', '', ' totalDistance="10" totalDistanceUnit="mi"'),
    '<Workout workoutActivityType="HKWorkoutActivityTypeWalking" duration="1200" durationUnit="s" startDate="2020-03-06 07:00:00 +0200"/>',
    '<Workout workoutActivityType="HKWorkoutActivityTypeWalking" duration="20" durationUnit="min" startDate="2020-03-07 07:00:00 +0200">',
    wo('Rowing', 20, '2020-03-08 07:00:00 +0200')));
  assert.deepEqual(p.workouts.map((w) => [w.label, w.minutes, w.cardio]), [['Cycling', 40, { distance_km: 16.09 }], ['Walk', 20, null], ['Walk', 20, null], ['Rowing', 20, null]]);
});

test('a session saved by two apps is one, the longer', () => {
  const p = scan(xml(wo('Running', 30, '2024-03-05 07:00:00 +0200'), wo('Running', 34, '2024-03-05 06:59:00 +0200'), wo('Walking', 20, '2024-03-05 07:35:00 +0200'), wo('Yoga', 20, '2024-03-05 05:35:00 +0000')));
  assert.deepEqual(p.workouts.map((w) => [w.label, w.minutes]), [['Run', 34], ['Walk', 20]]);
  assert.equal(p.skipped, 2);
});

test('cut short, or another XML: refused', async () => {
  assert.equal(await code(() => scan(FULL.slice(0, -200))), 'broken');
  assert.equal(await code(() => scan('<?xml version="1.0"?><gpx></gpx>')), 'unknown');
  assert.equal(await code(() => scan(xml(`<Record type="${'x'.repeat(70000)}`))), 'broken');
});

test('a ZIP: packed, stored, ZIP64, a name in another language, pieces cut inside letters', async () => {
  const want = JSON.stringify(scan(FULL));
  const read = async (files) => JSON.stringify(await readAppleHealth(zip(files), { today }));
  const cda = ['apple_health_export/export_cda.xml', '<ClinicalDocument>'.repeat(9999)];
  assert.equal(await read([cda, ['apple_health_export/export.xml', FULL]]), want);
  assert.equal(await read([['apple_health_export/Exportieren.xml', FULL, { stored: true }]]), want);
  assert.equal(await read([['a/export.xml', FULL, { zip64: true }]]), want);
  assert.equal(await read([['a/big.xml', `<other>${'x>'.repeat(99999)}`], ['a/export.xml', FULL]]), want);
  const parts = [];
  const long = xml(...Array(3000).fill(rec('StepCount', 1, 'count', '2024-03-05 08:00:00 +0200')), rec('BodyMass', 80, 'kg', '2024-03-05 08:00:00 +0200'));
  const p = await readAppleHealth(new Blob([long]), { today, onRead: (n) => parts.push(n) });
  assert.equal(p.body.length, 1);
  assert.ok(parts.length > 2 && parts.at(-1) === 1);
});

test('a ZIP that is cut, locked or has no export is refused, with words for each', async () => {
  const whole = zip([['a/export.xml', FULL]]);
  assert.equal(await code(() => readAppleHealth(whole.slice(0, whole.size - 40), { today })), 'broken');
  assert.equal(await code(() => readAppleHealth(zip([['a/export.xml', FULL, { encrypted: true }]]), { today })), 'broken');
  assert.equal(await code(() => readAppleHealth(zip([['a/export.txt', FULL]]), { today })), 'unknown');
  const bytes = new Uint8Array(await whole.arrayBuffer());
  bytes.fill(0xff, 60, 90);
  assert.equal(await code(() => readAppleHealth(new Blob([bytes]), { today })), 'broken');
  for (const c of ['broken', 'unknown', 'bigZip', 'rows', 'read']) assert.ok(en[`import.err.${c}`], c);
});

test('known by its first bytes', () => {
  const b = (s) => new TextEncoder().encode(s);
  assert.equal(isAppleFile(b('PK\u0003\u0004')), true);
  assert.equal(isAppleFile(b(DTD.slice(0, 64))), true);
  assert.equal(isAppleFile(b('Date,Exercise,Category')), false);
});

test('a file that goes away while it is read ends with an error', async () => {
  const whole = zip([['a/export.xml', FULL + ' '.repeat(100), {}]]);
  let reads = 0;
  const lost = { size: whole.size, slice: (...a) => { const part = whole.slice(...a); return { size: part.size, arrayBuffer: () => part.arrayBuffer(), slice: () => ({ arrayBuffer: () => { reads += 1; return Promise.reject(new Error('NotReadableError')); } }) }; } };
  await assert.rejects(readAppleHealth(/** @type {any} */ (lost), { today }), /NotReadable/);
  assert.equal(reads, 1);
});
