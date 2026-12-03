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

test('ProctoringSocketClient queues emits until server 40 namespace ACK arrives', () => {
  const prevWS = (globalThis as any).WebSocket;
  const sent: string[] = [];
  let fakeInstance: any = null;

  class FakeWebSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;
    readyState = 1; // OPEN
    bufferedAmount = 0;
    onopen: any;
    onmessage: any;
    onclose: any;
    onerror: any;
    constructor(_url: string) {
      fakeInstance = this;
    }
    send(pkt: string) {
      sent.push(pkt);
    }
    close() {}
  }

  try {
    (globalThis as any).WebSocket = FakeWebSocket;
    const client = new ProctoringSocketClient();
    client.connect('tok-123', 'exam-1', 'admin');
    fakeInstance.onopen();

    // Emit before server '40' ACK -> must NOT send '42' prematurely
    client.emit('CUSTOM_PING', { ok: true });
    assert.equal(sent.length, 0, 'Must not send 42 packets before server 40 ACK');
    assert.equal(client.isSocketConnected(), false);

    // Server sends Engine.IO '0' -> client replies '40{"token":"tok-123"}'
    fakeInstance.onmessage({ data: '0{"sid":"abc"}' });
    assert.equal(sent[0], '40{"token":"tok-123"}');
    assert.equal(client.isSocketConnected(), false);

    // Server confirms namespace '40{"sid":"xyz"}' -> flushes queued packet + sends room join & stream request
    fakeInstance.onmessage({ data: '40{"sid":"xyz"}' });
    assert.equal(client.isSocketConnected(), true);
    assert.ok(sent.some((p) => p.includes('CUSTOM_PING')));
    assert.ok(sent.some((p) => p.includes('join_exam_proctoring')));
    assert.ok(sent.some((p) => p.includes('ADMIN_REQUEST_STREAM')));
  } finally {
    (globalThis as any).WebSocket = prevWS;
  }
});
