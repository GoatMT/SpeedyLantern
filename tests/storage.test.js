import test from 'node:test';
import assert from 'node:assert/strict';
import { clearProgress, loadProgress, saveProgress } from '../src/storage.js';
import { createCareer } from '../src/career.js';

test('fallback storage preserves progress when IndexedDB is unavailable', async () => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
  try {
    const progress = { career: createCareer('Test Driver'), settings: { quality: 'low' } };
    await saveProgress(progress);
    assert.deepEqual(await loadProgress(), progress);
  } finally {
    delete globalThis.localStorage;
  }
});

test('local save can be cleared when deleting an account', async () => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
  try {
    await saveProgress({ career: createCareer('Delete Me') });
    await clearProgress();
    assert.equal(await loadProgress(), null);
  } finally {
    delete globalThis.localStorage;
  }
});
