import assert from 'node:assert/strict';
import test from 'node:test';

import * as X from './exerciseMedia.js';

const photo = { kind: 'photo', file: 'exercise-media/7-1.jpg', thumb: 'exercise-media/7-1-t.jpg', w: 1080, h: 810, bytes: 200000 };
const video = { ...photo, kind: 'video', file: 'exercise-media/7-2.mp4' };
const data = { exercises: [{ id: 1, name: 'Bench Press' }, { id: 7, name: 'Cable Y raise', custom: true, media: photo }] };

test('only files the app wrote pass, and photo and video match their file', () => {
  assert.deepEqual(X.cleanMedia({ ...photo, extra: 1 }), photo);
  assert.deepEqual(X.cleanMedia(video), video);
  for (const file of ['fitness-os-data.json', 'exercise-media/../x.jpg', 'exercise-media/a/b.jpg', 'https://x.com/a.jpg', 'progress-photos/a.jpg', null]) {
    assert.equal(X.cleanMedia({ ...photo, file }), null, String(file));
    assert.equal(X.cleanMedia({ ...photo, thumb: file }), null, String(file));
  }
  assert.equal(X.cleanMedia({ ...photo, kind: 'video' }), null);
  assert.equal(X.cleanMedia({ ...video, kind: 'photo' }), null);
  assert.equal(X.cleanMedia({ ...video, thumb: video.file }), null);
  assert.equal(X.cleanMedia({ ...photo, kind: 'x' }), null);
  assert.equal(X.cleanMedia('x'), null);
  assert.deepEqual(X.cleanMedia({ ...photo, w: 'a', h: -1, bytes: NaN }), { ...photo, w: 0, h: 0, bytes: 0 });
  assert.deepEqual(X.cleanExerciseMedia([{ id: 1, media: { kind: 'x' } }, { id: 2 }, { id: 3, media: photo }]), [{ id: 1 }, { id: 2 }, { id: 3, media: photo }]);
});

test('set, read and take off an exercise picture', () => {
  const files = new Set(['7-1.jpg', '7-1-t.jpg', '7-2.mp4']);
  assert.equal(X.mediaOf(data, 'Bench Press', files), null);
  assert.deepEqual(X.mediaOf(X.setMedia(data, 1, video), 'Bench Press', files), video);
  // Capitals and dashes may differ; the exact name wins.
  assert.deepEqual(X.mediaOf(data, 'Cable Y-Raise', files), photo);
  assert.deepEqual(X.mediaOf(data, 'Cable Y raises', files), photo);
  assert.equal(X.mediaOf(data, 'Cable Y raise hold', files), null);
  const cyr = { exercises: [{ id: 1, name: 'Жим 1', media: photo }] };
  assert.equal(X.mediaOf(cyr, 'Тяга 1', files), null);
  assert.deepEqual(X.mediaOf(cyr, 'жим-1', files), photo);
  assert.equal(X.mediaOf(data, '', files), null);
  // A backup opened on another phone: the record is there, the file isn't.
  assert.equal(X.mediaOf(data, 'Cable Y raise', new Set()), null);
  assert.equal(X.mediaOf(data, 'Cable Y raise', new Set(['7-1.jpg'])), null);
  assert.ok(!('media' in X.setMedia(data, 7, null).exercises[1]));
  assert.ok(!('media' in X.withoutMedia(data.exercises)[1]));
});

test('files another exercise still uses are never deleted', () => {
  assert.deepEqual(X.filesToDelete(X.setMedia(data, 7, null), photo), [photo.file, photo.thumb]);
  assert.deepEqual(X.filesToDelete(data, photo), []);
  assert.deepEqual(X.filesToDelete(data, { file: 'fitness-os-data.json', thumb: 'progress-photos/a.jpg' }), []);
  assert.deepEqual(X.filesToDelete(data, null), []);
});

test('a restored backup keeps the pictures already on this phone', () => {
  const old = { exercises: [{ id: 1, name: 'Bench Press' }, { id: 9, name: 'Cable Y raise', custom: true }] };
  assert.deepEqual(X.keepMedia(data, old).exercises[1], { id: 9, name: 'Cable Y raise', custom: true, media: photo });
  assert.equal(X.keepMedia({ exercises: [] }, data), data);
  // Not in the backup at all: it comes along under a free id.
  assert.deepEqual(X.keepMedia(data, { exercises: [{ id: 7, name: 'Bench Press' }] }).exercises, [{ id: 7, name: 'Bench Press' }, { ...data.exercises[1], id: 8 }]);
  assert.equal(X.keepMedia(data, null), null);
});

test('limits: kind, 60 seconds, 100 MB', () => {
  assert.equal(X.kindOfFile({ type: 'image/heic' }), 'photo');
  assert.equal(X.kindOfFile({ type: 'video/mp4' }), 'video');
  assert.equal(X.kindOfFile({ type: 'application/pdf' }), null);
  assert.equal(X.videoProblem({ bytes: 5e6, seconds: 60.3 }), null);
  assert.equal(X.videoProblem({ bytes: 5e6, seconds: 61 }), 'tooLong');
  assert.equal(X.videoProblem({ bytes: 5e6, seconds: Infinity }), null);
  assert.equal(X.videoProblem({ bytes: X.MAX_VIDEO_BYTES + 1, seconds: 5 }), 'tooBig');
});

test('size words and the box shape', () => {
  assert.equal(X.megabytes(1000), '0.1');
  assert.equal(X.megabytes(2.44 * 1048576), '2.4');
  assert.equal(X.megabytes(31.6 * 1048576), '32');
  assert.equal(X.boxRatio(null), 4 / 3);
  assert.equal(X.boxRatio({ w: 1080, h: 1920 }), 3 / 4);
  assert.equal(X.cardRatio({ w: 1080, h: 1920 }), 1);
  assert.equal(X.boxRatio({ w: 1600, h: 900 }), 16 / 9);
});

test('what your pictures take, less the one being replaced', () => {
  const two = X.setMedia(data, 1, { ...video, bytes: 9e6 });
  const files = new Set(['7-1.jpg', '7-1-t.jpg', '7-2.mp4']);
  assert.deepEqual(X.mediaUse(two, files), { bytes: 9.2e6, biggest: 'Bench Press' });
  assert.deepEqual(X.mediaUse(two, new Set()), { bytes: 0, biggest: null });
  assert.deepEqual(X.mediaUse(two, files, 1), { bytes: 200000, biggest: 'Cable Y raise' });
  assert.deepEqual(X.mediaUse({ exercises: [] }, files), { bytes: 0, biggest: null });
  assert.ok(X.MAX_ALL_BYTES >= 2 * X.MAX_VIDEO_BYTES);
});
