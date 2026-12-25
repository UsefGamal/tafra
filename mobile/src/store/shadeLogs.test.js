// Sets logged from the workout notification, across the app being killed
// (FIX-1): each run of the app is a worker thread with its own memory. What
// outlives it is what outlives a killed app: localStorage (with the fake
// file in it) and the queue in the notification service.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const KEY = 'fitness-os-data-v1';
const FILE = 'fitness-os-fake-fs';

if (!isMainThread) await app(workerData);

/** One run of the app: open it, take the queue, and stop at `killAt`. */
async function app({ disk, queue, killAt }) {
  const { Capacitor } = await import('@capacitor/core');
  Capacitor.getPlatform = () => 'android';
  for (const [k, v] of Object.entries(disk)) localStorage.setItem(k, v);
  const end = () => {
    const out = {};
    for (let i = 0; i < localStorage.length; i += 1) out[localStorage.key(i)] = localStorage.getItem(localStorage.key(i));
    parentPort.postMessage({ disk: out, queue });
    process.exit(0);
  };
  const kill = (at) => { if (at === killAt) end(); };
  globalThis.__capacitorPlugins.RestTimer = {
    pendingLogs: async () => { kill('read'); return { logs: [...queue] }; },
    forgetLogs: async ({ logs }) => {
      kill('saved');
      for (const l of logs) if (queue.includes(l)) queue.splice(queue.indexOf(l), 1);
      return {};
    },
    state: async () => ({ endsAt: 0, pausedLeft: 0, label: '', skipped: false }),
  };
  const { useData } = await import('./useData.js');
  const { useTimer } = await import('./useTimer.js');
  await useData.getState().hydrate();
  if (killAt === 'memory') useData.subscribe(() => kill('memory'));
  await Promise.all([useTimer.getState().sync(), useTimer.getState().sync()]); // the event and the return to the app together
  if (killAt === 'deleted') {
    const { deleteSet } = await import('../lib/data.js');
    const w = useData.getState().data.workouts.at(-1);
    useData.getState().update((d) => deleteSet(d, w.id, w.sets.at(-1).id));
    await useTimer.getState().sync();
  }
  await new Promise((r) => setTimeout(r, 900)); // the 400 ms save, then the file's 300 ms
  end();
}

const run = (disk, queue, killAt = 'never') => new Promise((ok, no) => {
  const w = new Worker(new URL(import.meta.url), { workerData: { disk, queue, killAt } });
  w.once('message', ok);
  w.once('error', no);
});

/** What the next start reads: the newest of the two copies. */
const workoutOf = (disk) => {
  const copies = [disk[KEY], JSON.parse(disk[FILE] || '{}')['fitness-os-data.json']].filter(Boolean).map((s) => JSON.parse(s));
  return copies.sort((a, b) => (b.saved_at || 0) - (a.saved_at || 0))[0].workouts.at(-1);
};
const setsOf = (disk) => workoutOf(disk).sets;

if (isMainThread) {
  const { readFileSync } = await import('node:fs');
  const { todayISO } = await import('../lib/dates.js');
  const start = Date.now() - 20 * 60000;
  const base = JSON.parse(readFileSync(new URL('../lib/fixtures/v1-sample.json', import.meta.url), 'utf8'));
  const exercise = base.exercises[0].id;
  const disk = (extra = {}) => ({ [KEY]: JSON.stringify({ ...base, workouts: [...base.workouts, { id: 900, log_date: todayISO(), started_at: start, finished_at: null, sets: [], ...extra }] }) });
  const log = (n, t = Date.now()) => JSON.stringify({ w: 900, e: exercise, n, r: 8, kg: 60, s: null, t });

  test('a set logged in the shade is added once and then forgotten there', async () => {
    const a = await run(disk(), [log(1)]);
    assert.equal(setsOf(a.disk).length, 1);
    assert.deepEqual(a.queue, []);
  });

  for (const at of ['read', 'memory', 'saved']) {
    test(`killed at "${at}": the next start has the set exactly once`, async () => {
      const a = await run(disk(), [log(1)], at);
      const b = await run(a.disk, a.queue);
      assert.equal(setsOf(b.disk).length, 1);
      assert.deepEqual(b.queue, []);
      const c = await run(b.disk, b.queue);
      assert.equal(setsOf(c.disk).length, 1);
    });
  }

  const undo = (l, at = Date.now()) => JSON.stringify({ ...JSON.parse(l), undo: true, at });

  for (const at of ['never', 'read', 'memory', 'saved']) {
    test(`Undo set of a set already in the app, killed at "${at}": it is gone, and stays gone`, async () => {
      const first = log(1);
      const a = await run(disk(), [first]);
      const b = await run(a.disk, [undo(first)], at);
      const c = await run(b.disk, b.queue);
      assert.equal(setsOf(c.disk).length, 0);
      assert.deepEqual(c.queue, []);
    });
    test(`logged, undone and logged again before the app read any, killed at "${at}": one set`, async () => {
      const t0 = Date.now() - 30_000;
      const first = log(1, t0);
      const a = await run(disk(), [first, undo(first, t0 + 5000), log(1, t0 + 15_000)], at);
      const b = await run(a.disk, a.queue);
      assert.deepEqual(setsOf(b.disk).map((s) => s.done_at), [t0 + 15_000]);
      assert.deepEqual(b.queue, []);
    });
  }

  test('every set came from the notification and the app opens the next day: the workout and its sets are there', async () => {
    const began = Date.now() - 30 * 3600000;
    const yesterday = { log_date: '2020-01-01', started_at: began };
    const a = await run(disk(yesterday), [log(1, began + 5 * 60000), log(2, began + 9 * 60000)], 'read');
    const b = await run(a.disk, a.queue);
    assert.equal(setsOf(b.disk).length, 2);
    assert.ok(workoutOf(b.disk).auto_closed);
    const first = log(1, began + 5 * 60000);
    const c = await run(disk(yesterday), [first, undo(first, began + 6 * 60000)]);
    assert.notEqual(workoutOf(c.disk).id, 900, 'nothing logged in the end: dropped as before');
  });

  test('a failed file save keeps the set in the queue until one lands', async () => {
    const a = await run({ ...disk(), [`${FILE}-full`]: '1' }, [log(1)]);
    assert.equal(a.queue.length, 1);
    const { [`${FILE}-full`]: _full, ...roomy } = a.disk;
    const b = await run(roomy, a.queue);
    assert.equal(setsOf(b.disk).length, 1);
    assert.deepEqual(b.queue, []);
  });

  test('a set deleted in the app does not come back from a queue that could not be cleared', async () => {
    const a = await run({ ...disk(), [`${FILE}-full`]: '1' }, [log(1)], 'deleted');
    assert.equal(setsOf(a.disk).length, 0);
  });

  test('a set tapped before the workout was closed still counts', async () => {
    const a = await run(disk({ finished_at: start + 10 * 60000, duration_min: 10, auto_closed: true }), [log(1, start + 15 * 60000)]);
    const w = workoutOf(a.disk);
    assert.equal(w.sets.length, 1);
    assert.deepEqual([w.finished_at, w.duration_min], [start + 15 * 60000, 15], 'and it ended no earlier than that set');
    assert.deepEqual(a.queue, []);
  });
}
