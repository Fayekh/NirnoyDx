/**
 * Safe browser storage wrappers (`localStorage` and `sessionStorage`)
 * with automatic `try/catch` and in-memory fallback so incognito,
 * private-mode, or iframe-restricted browsers never crash the app.
 */

export interface SafeStorageAdapter {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  clear: () => void;
}

export function createSafeStorage(
  getNativeStorage: () => Storage | null | undefined
): SafeStorageAdapter {
  const memoryFallback = new Map<string, string>();

  const tryNative = (): Storage | null => {
    try {
      const storage = getNativeStorage();
      return storage ?? null;
    } catch {
      return null;
    }
  };

  return {
    getItem(key: string): string | null {
      const native = tryNative();
      if (native) {
        try {
          const val = native.getItem(key);
          if (val !== null) return val;
        } catch {
          // Fall back to in-memory map
        }
      }
      return memoryFallback.has(key) ? (memoryFallback.get(key) ?? null) : null;
    },

    setItem(key: string, value: string): void {
      memoryFallback.set(key, value);
      const native = tryNative();
      if (native) {
        try {
          native.setItem(key, value);
        } catch {
          // QuotaExceededError or SecurityError — value remains safely in memoryFallback
        }
      }
    },

    removeItem(key: string): void {
      memoryFallback.delete(key);
      const native = tryNative();
      if (native) {
        try {
          native.removeItem(key);
        } catch {
          // Ignore restricted storage errors
        }
      }
    },

    clear(): void {
      memoryFallback.clear();
      const native = tryNative();
      if (native) {
        try {
          native.clear();
        } catch {
          // Ignore restricted storage errors
        }
      }
    },
  };
}

export const safeLocalStorage: SafeStorageAdapter = createSafeStorage(() =>
  typeof window !== 'undefined' ? window.localStorage : null
);

export const safeSessionStorage: SafeStorageAdapter = createSafeStorage(() =>
  typeof window !== 'undefined' ? window.sessionStorage : null
);
