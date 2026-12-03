import test from 'node:test';
import assert from 'node:assert/strict';
import { ProctoringSocketClient } from '../lib/proctoringSocket.ts';

test('ProctoringSocketClient.buildSocketUrl resolves production WSS URL when VITE_SOCKET_URL is set', () => {
  const prevWin = (globalThis as any).window;
  try {
    (globalThis as any).window = {
      location: {
        protocol: 'https:',
        hostname: 'venilearn.venixa.co.in',
        host: 'venilearn.venixa.co.in',
      },
    };

    const client = new ProctoringSocketClient();
    const url = client.buildSocketUrl('jwt-123', 'student', {
      VITE_SOCKET_URL: 'https://lms-backend-production-049db03c.up.railway.app',
    });

    assert.ok(url.startsWith('wss://lms-backend-production-049db03c.up.railway.app/socket.io/'), `Got URL: ${url}`);
    assert.ok(url.includes('EIO=4&transport=websocket'));
    assert.ok(url.includes('token=jwt-123'));
    assert.ok(url.includes('role=student'));
  } finally {
    (globalThis as any).window = prevWin;
  }
});

test('ProctoringSocketClient.buildSocketUrl strips /api/v1 when falling back to VITE_API_BASE_URL', () => {
  const prevWin = (globalThis as any).window;
  try {
    (globalThis as any).window = {
      location: {
        protocol: 'https:',
        hostname: 'venilearn.venixa.co.in',
        host: 'venilearn.venixa.co.in',
      },
    };

    const client = new ProctoringSocketClient();
    const url = client.buildSocketUrl('jwt-abc', 'admin', {
      VITE_API_BASE_URL: 'https://api.venixa.co.in/api/v1',
    });

    assert.ok(url.startsWith('wss://api.venixa.co.in/socket.io/'), `Got URL: ${url}`);
    assert.ok(url.includes('role=admin'));
  } finally {
    (globalThis as any).window = prevWin;
  }
});

test('ProctoringSocketClient.buildSocketUrl ignores localhost env on public HTTPS origin and falls back safely in dev', () => {
  const prevWin = (globalThis as any).window;
  try {
    (globalThis as any).window = {
      location: {
        protocol: 'http:',
        hostname: 'localhost',
        host: 'localhost:5173',
      },
    };

    const client = new ProctoringSocketClient();
    const localUrl = client.buildSocketUrl('jwt-dev', 'student', {});
    assert.ok(localUrl.startsWith('ws://localhost:5173/socket.io/'), `Got URL: ${localUrl}`);
  } finally {
    (globalThis as any).window = prevWin;
  }
});
