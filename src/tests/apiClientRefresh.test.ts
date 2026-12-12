import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AUTH_SESSION_EXPIRED_EVENT, AUTH_SESSION_KEY, LOGGED_OUT_KEY } from '../lib/authConstants.ts';

class MemoryStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, String(value));
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

const runtime = globalThis as any;
const originalFetch = runtime.fetch;
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalSessionStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

function installBrowserState(token: string): { events: string[]; sessionStorage: MemoryStorage } {
  const sessionStorage = new MemoryStorage();
  const localStorage = new MemoryStorage();
  const events: string[] = [];
  sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify({
    userId: 'test-user',
    token,
    expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
  }));
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: sessionStorage });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: localStorage });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { dispatchEvent: (event: Event) => events.push(event.type) },
  });
  return { events, sessionStorage };
}

function makeJwt(exp: number): string {
  return `header.${btoa(JSON.stringify({ exp })).replace(/=/g, '')}.signature`;
}

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 401 ? 'Unauthorized' : 'OK',
    headers: { get: () => 'application/json' },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

afterEach(() => {
  runtime.fetch = originalFetch;
  for (const [key, descriptor] of [
    ['window', originalWindow],
    ['sessionStorage', originalSessionStorage],
    ['localStorage', originalLocalStorage],
  ] as const) {
    if (descriptor) {
      Object.defineProperty(globalThis, key, descriptor);
    } else {
      delete runtime[key];
    }
  }
});

describe('API client authentication recovery', () => {
  it('shares one refresh across parallel 401 responses and retries with the new token', async () => {
    const oldToken = makeJwt(Math.floor(Date.now() / 1000) + 3600);
    const newToken = makeJwt(Math.floor(Date.now() / 1000) + 7200);
    const { sessionStorage } = installBrowserState(oldToken);
    const { apiClient, clearApiClientCache } = await import('../lib/apiClient.ts');
    clearApiClientCache();

    let refreshCalls = 0;
    const queueTokens: string[] = [];
    runtime.fetch = async (input: string, init: RequestInit = {}) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh-token')) {
        refreshCalls++;
        await new Promise((resolve) => setTimeout(resolve, 10));
        return jsonResponse(200, {
          success: true,
          data: { accessToken: newToken },
        });
      }

      queueTokens.push((init.headers as Record<string, string>).Authorization);
      const isFreshToken = (init.headers as Record<string, string>).Authorization === `Bearer ${newToken}`;
      return isFreshToken
        ? jsonResponse(200, { success: true, statusCode: 200, message: 'ok', data: [] })
        : jsonResponse(401, { success: false, statusCode: 401, message: 'Invalid or expired access token', code: 'UNAUTHORIZED' });
    };

    await Promise.all([
      apiClient.get('/grading/queue?test=parallel-a', undefined, 0),
      apiClient.get('/grading/queue?test=parallel-b', undefined, 0),
    ]);

    assert.equal(refreshCalls, 1);
    assert.equal(queueTokens.filter((token) => token === `Bearer ${oldToken}`).length, 2);
    assert.equal(queueTokens.filter((token) => token === `Bearer ${newToken}`).length, 2);
    assert.equal(JSON.parse(sessionStorage.getItem(AUTH_SESSION_KEY) || '{}').token, newToken);
  });

  it('clears stale auth state and notifies the app when refresh is rejected', async () => {
    const token = makeJwt(Math.floor(Date.now() / 1000) + 3600);
    const { events, sessionStorage } = installBrowserState(token);
    const { apiClient, clearApiClientCache, ApiError } = await import('../lib/apiClient.ts');
    clearApiClientCache();

    runtime.fetch = async (input: string) => String(input).endsWith('/auth/refresh-token')
      ? jsonResponse(401, { success: false, statusCode: 401, message: 'Invalid refresh token', code: 'UNAUTHORIZED' })
      : jsonResponse(401, { success: false, statusCode: 401, message: 'Invalid or expired access token', code: 'UNAUTHORIZED' });

    await assert.rejects(
      apiClient.get('/grading/queue?test=expired', undefined, 0),
      (error: unknown) => error instanceof ApiError && error.code === 'SESSION_EXPIRED'
    );

    assert.equal(sessionStorage.getItem(AUTH_SESSION_KEY), null);
    assert.equal(sessionStorage.getItem(LOGGED_OUT_KEY), 'true');
    assert.deepEqual(events, [AUTH_SESSION_EXPIRED_EVENT]);
  });
});
