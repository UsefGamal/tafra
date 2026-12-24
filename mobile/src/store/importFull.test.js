// Import on a phone too full for a snapshot (red-team 4.1): replaceAll says
// no, and nothing on the phone changes.
import assert from 'node:assert/strict';
import test from 'node:test';

const KEY = 'fitness-os-data-v1';
localStorage.clear();
const { useData } = await import('./useData.js');
const { mirrorIdle } = await import('./mirror.js');

test('no room for the snapshot: false, and the data stays as it was', async () => {
  await useData.getState().hydrate();
  useData.getState().update((d) => ({ ...d, workouts: [{ id: 1, log_date: '2026-12-01', sets: [], checklist_items: [] }] }));
  await mirrorIdle();
  const before = useData.getState().data;
  const files = localStorage.getItem('fitness-os-fake-fs');
  const local = localStorage.getItem(KEY);
  localStorage.setItem('fitness-os-fake-fs-full', '1');
  const done = await useData.getState().replaceAll({ ...before, workouts: [] }, 'import');
  assert.equal(done, false);
  assert.equal(await useData.getState().changeWithSnapshot((d) => ({ ...d, workouts: [] })), false, 'nor when old workouts are added');
  assert.equal(useData.getState().data, before, 'nothing replaced in memory');
  await mirrorIdle();
  assert.equal(localStorage.getItem('fitness-os-fake-fs'), files, 'no file changed');
  assert.equal(localStorage.getItem(KEY), local, 'the main copy is untouched');
});
