// Delete everything (audit QA-2, DATA-5): every copy on the phone goes,
// Health Connect records are named by this copy's key, Android's own
// settings are cleared, and nothing is written back afterwards.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { Capacitor } from '@capacitor/core';

Capacitor.getPlatform = () => 'android';
const calls = [];
const files = { DATA: ['fitness-os-data.json', 'mirror.json', { name: 'photos', type: 'directory' }, { name: 'exercise-media', type: 'directory' }], CACHE: ['export.csv'] };
globalThis.__capacitorPlugins.Filesystem = {
  readdir: async ({ directory }) => ({ files: files[directory] || [] }),
  deleteFile: async ({ path, directory }) => { calls.push(`delete:${directory}/${path}`); },
  rmdir: async ({ path, directory, recursive }) => { calls.push(`rmdir:${directory}/${path}:${recursive}`); },
};
globalThis.__capacitorPlugins.Health = { deleteWorkouts: async (arg) => { calls.push(['health', arg]); return {}; } };
globalThis.__capacitorPlugins.RestTimer = {
  stop: async () => { calls.push('timer:stop'); },
  pendingLogs: async () => ({ logs: ['a'] }),
  forgetLogs: async ({ logs }) => { if (logs[0] === 'a') calls.push('timer:logs'); },
};
// One native step failing must not stop the rest.
globalThis.__capacitorPlugins.AppInfo = { wipe: async () => { calls.push('native:wipe'); throw new Error('older APK'); } };
let reloaded = 0;
globalThis.window = { location: { pathname: '/', hash: '', replace(h) { this.hash = h; }, reload() { reloaded += 1; } } };
if (typeof globalThis.sessionStorage === 'undefined') globalThis.sessionStorage = { clear() { calls.push('session:clear'); } };

localStorage.clear();
const data = JSON.parse(readFileSync(new URL('../lib/fixtures/v1-sample.json', import.meta.url), 'utf8'));
data.settings = { ...data.settings, health: { enabled: true, record_key: 'k9', deleted_workouts: [999] } };
localStorage.setItem('fitness-os-data-v1', JSON.stringify(data));
localStorage.setItem('fitness-os-other', 'x');
const { useData } = await import('./useData.js');
const { deleteEverything } = await import('./wipe.js');
await useData.getState().hydrate();

test('Delete everything removes every copy and clears Android settings', async () => {
  const ids = useData.getState().data.workouts.map((w) => w.id);
  assert.ok(ids.length > 0, 'fixture has workouts');
  await deleteEverything({ health: true, backups: true });

  // Health Connect: every workout plus the deletes still to send, by key.
  const [, sent] = calls.find((c) => Array.isArray(c) && c[0] === 'health');
  assert.deepEqual(new Set(sent.ids), new Set([...ids, 999]));
  assert.deepEqual(sent.keys, sent.ids.map((id) => `fitness-os-workout-k9-${id}`));
  // Files in the app's own folders, folders too.
  for (const c of ['delete:DATA/fitness-os-data.json', 'delete:DATA/mirror.json', 'rmdir:DATA/photos:true', 'rmdir:DATA/exercise-media:true', 'delete:CACHE/export.csv', 'timer:stop', 'timer:logs', 'native:wipe']) {
    assert.ok(calls.includes(c), `${c} missing: ${JSON.stringify(calls)}`);
  }
  // The rest timer is stopped before the files go, Android settings after.
  assert.ok(calls.indexOf('timer:stop') < calls.indexOf('delete:DATA/fitness-os-data.json'));
  assert.ok(calls.indexOf('native:wipe') > calls.indexOf('delete:CACHE/export.csv'));
  assert.equal(localStorage.length, 0);
  assert.equal(reloaded, 1);
  assert.equal(window.location.hash, '/#/');
});

test('nothing is saved after Delete everything', async () => {
  useData.getState().update((d) => ({ ...d, settings: { ...d.settings, came_back: true } }));
  await new Promise((r) => setTimeout(r, 1200));
  assert.equal(localStorage.length, 0);
});

test('Health Connect rows stay when the person keeps them', async () => {
  calls.length = 0;
  await deleteEverything({ health: false });
  assert.ok(!calls.some((c) => Array.isArray(c)));
});
