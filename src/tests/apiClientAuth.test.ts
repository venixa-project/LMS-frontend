import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readStoredAuthSession } from '../lib/authSession.ts';

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  key(index: number): string | null {
    return Array.from(this.values.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    this.values.set(key, String(value));
  }
}

function withStorage<T>(sessionToken: string | null, localToken: string | null, callback: () => T): T {
  const originalSessionStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const sessionStorage = new MemoryStorage();
  const localStorage = new MemoryStorage();
  if (sessionToken) sessionStorage.setItem('auth', JSON.stringify({ token: sessionToken }));
  if (localToken) localStorage.setItem('auth', JSON.stringify({ token: localToken }));
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: sessionStorage });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: localStorage });

  try {
    return callback();
  } finally {
    if (originalSessionStorage) {
      Object.defineProperty(globalThis, 'sessionStorage', originalSessionStorage);
    } else {
      delete (globalThis as typeof globalThis & { sessionStorage?: Storage }).sessionStorage;
    }
    if (originalLocalStorage) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    } else {
      delete (globalThis as typeof globalThis & { localStorage?: Storage }).localStorage;
    }
  }
}

it('prefers the active sessionStorage auth token over stale localStorage data', () => {
  const stored = withStorage('active-session-token', 'stale-local-token', () =>
    readStoredAuthSession('auth')
  );
  assert.equal(stored?.session.token, 'active-session-token');
});

it('falls back to legacy localStorage auth sessions', () => {
  const stored = withStorage(null, 'legacy-session-token', () =>
    readStoredAuthSession('auth')
  );
  assert.equal(stored?.session.token, 'legacy-session-token');
});
