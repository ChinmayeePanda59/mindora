import test from 'node:test';
import assert from 'node:assert/strict';
import {
  apiClient,
  normalizeApiError,
  setUnauthorizedHandler,
  setStoredToken,
  getStoredToken,
  TOKEN_STORAGE_KEY,
} from '../src/api/client.js';
import { ROLE_META, ROLE_NAV_ITEMS } from '../src/config/navigation.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
}

test('ROLE_META and ROLE_NAV_ITEMS define all 4 role shells with unique routes', () => {
  const expectedRoles = ['student', 'mentor', 'counsellor', 'admin'];
  for (const role of expectedRoles) {
    assert.ok(ROLE_META[role], `Missing ROLE_META for ${role}`);
    assert.ok(ROLE_META[role].homePath.startsWith(`/${role}`));
    const items = ROLE_NAV_ITEMS[role];
    assert.ok(Array.isArray(items) && items.length >= 3, `Expected >=3 nav items for ${role}`);
    const paths = items.map((i) => i.to);
    assert.equal(new Set(paths).size, paths.length, `Duplicate nav path in ${role}`);
    assert.ok(paths.every((p) => p.startsWith(`/${role}`)));
  }
});

test('normalizeApiError maps HTTP, 503, network, and client errors cleanly', () => {
  const httpErr = normalizeApiError({
    response: { status: 403, data: { error: 'FORBIDDEN', message: 'Access denied.' } },
  });
  assert.equal(httpErr.status, 403);
  assert.equal(httpErr.code, 'FORBIDDEN');
  assert.equal(httpErr.message, 'Access denied.');

  const unavailableErr = normalizeApiError({
    response: { status: 503, data: {} },
  });
  assert.equal(unavailableErr.status, 503);
  assert.match(unavailableErr.message, /temporarily unavailable/i);

  const networkErr = normalizeApiError({ request: {} });
  assert.equal(networkErr.code, 'NETWORK_ERROR');
  assert.match(networkErr.message, /Unable to reach/i);
});

test('apiClient attaches Authorization Bearer header and triggers unauthorized handler on 401', async () => {
  const originalWindow = globalThis.window;
  globalThis.window = { localStorage: createMemoryStorage() };

  let expiredCalled = false;
  setUnauthorizedHandler((err) => {
    expiredCalled = true;
    assert.equal(err.status, 401);
  });

  try {
    setStoredToken('jwt-test-token-123');
    assert.equal(globalThis.window.localStorage.getItem(TOKEN_STORAGE_KEY), 'jwt-test-token-123');
    assert.equal(getStoredToken(), 'jwt-test-token-123');

    // Run request interceptor directly
    const reqHandler = apiClient.interceptors.request.handlers[0].fulfilled;
    const config = reqHandler({ headers: {} });
    assert.equal(config.headers.Authorization, 'Bearer jwt-test-token-123');

    // Run response error interceptor for expired session (non-login route)
    const resRejected = apiClient.interceptors.response.handlers[0].rejected;
    await assert.rejects(
      () =>
        resRejected({
          response: { status: 401, data: { error: 'INVALID_TOKEN', message: 'Session expired.' } },
          config: { url: '/checkins' },
        }),
      (err) => err.status === 401 && err.code === 'INVALID_TOKEN'
    );
    assert.equal(expiredCalled, true);

    // Login 401 should NOT trigger session-expired global handler
    expiredCalled = false;
    await assert.rejects(() =>
      resRejected({
        response: { status: 401, data: { error: 'INVALID_CREDENTIALS', message: 'Bad login' } },
        config: { url: '/auth/login' },
      })
    );
    assert.equal(expiredCalled, false);
  } finally {
    setUnauthorizedHandler(null);
    globalThis.window = originalWindow;
  }
});
