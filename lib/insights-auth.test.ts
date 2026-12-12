import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INSIGHTS_SESSION_TTL_MS,
  RATE_LIMIT_MAX_FAILED_ATTEMPTS,
  RATE_LIMIT_WINDOW_MS,
  checkAuthRateLimit,
  claimInitialPassphrase,
  clearFailedAuthAttempts,
  createSignedSessionToken,
  isPassphraseConfigured,
  recordFailedAuthAttempt,
  resetAuthStateForTests,
  verifyPassphrase,
  verifySessionToken,
} from './insights-auth';

test('verifyPassphrase uses constant-time comparison against INSIGHTS_ADMIN_SECRET', () => {
  const prevAdmin = process.env.INSIGHTS_ADMIN_SECRET;
  const prevCookie = process.env.INSIGHTS_COOKIE_SECRET;
  try {
    resetAuthStateForTests();
    process.env.INSIGHTS_ADMIN_SECRET = 'test-passphrase-2026-secure';
    process.env.INSIGHTS_COOKIE_SECRET = 'cookie-signing-key-test-only';

    assert.equal(isPassphraseConfigured(), true);
    assert.equal(verifyPassphrase('test-passphrase-2026-secure'), true);
    assert.equal(verifyPassphrase('test-passphrase-2026-wrong'), false);
    assert.equal(verifyPassphrase('short'), false);
    assert.equal(verifyPassphrase(''), false);
  } finally {
    if (prevAdmin === undefined) delete process.env.INSIGHTS_ADMIN_SECRET;
    else process.env.INSIGHTS_ADMIN_SECRET = prevAdmin;
    if (prevCookie === undefined) delete process.env.INSIGHTS_COOKIE_SECRET;
    else process.env.INSIGHTS_COOKIE_SECRET = prevCookie;
  }
});

test('one-time runtime passphrase claim works only when INSIGHTS_ADMIN_SECRET is unset', () => {
  const prevAdmin = process.env.INSIGHTS_ADMIN_SECRET;
  try {
    delete process.env.INSIGHTS_ADMIN_SECRET;
    resetAuthStateForTests();

    assert.equal(isPassphraseConfigured(), false);
    assert.equal(claimInitialPassphrase('short').ok, false);

    const first = claimInitialPassphrase('initial-runtime-secret-99');
    assert.equal(first.ok, true);
    assert.equal(isPassphraseConfigured(), true);
    assert.equal(verifyPassphrase('initial-runtime-secret-99'), true);
    assert.equal(verifyPassphrase('other-secret'), false);

    const second = claimInitialPassphrase('another-secret-override');
    assert.equal(second.ok, false);
  } finally {
    resetAuthStateForTests();
    if (prevAdmin === undefined) delete process.env.INSIGHTS_ADMIN_SECRET;
    else process.env.INSIGHTS_ADMIN_SECRET = prevAdmin;
  }
});

test('HMAC session token verifies valid tokens and rejects tampered or expired tokens', () => {
  const prevCookie = process.env.INSIGHTS_COOKIE_SECRET;
  try {
    process.env.INSIGHTS_COOKIE_SECRET = 'hmac-unit-test-secret-key';
    const baseNow = 1_700_000_000_000;
    const token = createSignedSessionToken(baseNow);

    assert.equal(verifySessionToken(token, baseNow + 1000), true);
    assert.equal(
      verifySessionToken(token, baseNow + INSIGHTS_SESSION_TTL_MS - 1000),
      true
    );
    assert.equal(
      verifySessionToken(token, baseNow + INSIGHTS_SESSION_TTL_MS + 1000),
      false
    );

    const [payload, sig] = token.split('.');
    assert.equal(verifySessionToken(`${payload}x.${sig}`, baseNow + 1000), false);
    assert.equal(verifySessionToken(`${payload}.${sig}x`, baseNow + 1000), false);
    assert.equal(verifySessionToken('malformed-token', baseNow + 1000), false);
    assert.equal(verifySessionToken('', baseNow + 1000), false);
  } finally {
    if (prevCookie === undefined) delete process.env.INSIGHTS_COOKIE_SECRET;
    else process.env.INSIGHTS_COOKIE_SECRET = prevCookie;
  }
});

test('IP sliding-window rate limiter blocks after 8 failed attempts per 15 minutes', () => {
  resetAuthStateForTests();
  const ip = '203.0.113.42';
  const baseNow = 1_700_000_000_000;

  for (let i = 0; i < RATE_LIMIT_MAX_FAILED_ATTEMPTS; i++) {
    const pre = checkAuthRateLimit(ip, baseNow + i * 1000);
    assert.equal(pre.allowed, true);
    recordFailedAuthAttempt(ip, baseNow + i * 1000);
  }

  const blocked = checkAuthRateLimit(ip, baseNow + 10_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec > 0);

  // After 15 minutes window passes, attempts expire
  const recovered = checkAuthRateLimit(
    ip,
    baseNow + RATE_LIMIT_WINDOW_MS + 60_000
  );
  assert.equal(recovered.allowed, true);

  clearFailedAuthAttempts(ip);
});
