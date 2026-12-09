import test from 'node:test';
import assert from 'node:assert/strict';
import { createSafeStorage } from './safe-storage.ts';

test('createSafeStorage falls back cleanly to in-memory storage when native getter throws SecurityError', () => {
  const storage = createSafeStorage(() => {
    throw new Error('SecurityError: The operation is insecure.');
  });

  assert.equal(storage.getItem('missing'), null);
  storage.setItem('profile', 'Ayesha');
  assert.equal(storage.getItem('profile'), 'Ayesha');
  storage.removeItem('profile');
  assert.equal(storage.getItem('profile'), null);
});

test('createSafeStorage survives QuotaExceededError on setItem and keeps value in memory', () => {
  const brokenNative = {
    get length() {
      return 0;
    },
    key: () => null,
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
    clear: () => {
      throw new Error('SecurityError');
    },
  } as unknown as Storage;

  const storage = createSafeStorage(() => brokenNative);
  storage.setItem('lang', 'bn');
  assert.equal(storage.getItem('lang'), 'bn');
  storage.clear();
  assert.equal(storage.getItem('lang'), null);
});
