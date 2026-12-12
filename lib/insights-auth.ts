import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';

export const INSIGHTS_SESSION_COOKIE = 'nirnoydx_insights_session';
export const INSIGHTS_SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours
export const INSIGHTS_SESSION_TTL_MS = INSIGHTS_SESSION_TTL_SECONDS * 1000;

export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const RATE_LIMIT_MAX_FAILED_ATTEMPTS = 8;

interface InsightsSessionPayload {
  role: 'insights_admin';
  exp: number;
}

interface ClaimedRuntimeAdminHash {
  salt: Buffer;
  derivedKey: Buffer;
}

interface GlobalInsightsAuthState {
  fallbackCookieSecret?: Buffer;
  claimedAdminHash?: ClaimedRuntimeAdminHash;
  failedAttemptsByIp: Map<string, number[]>;
}

const globalForInsightsAuth = globalThis as typeof globalThis & {
  __nirnoydxInsightsAuth?: GlobalInsightsAuthState;
};

function getAuthState(): GlobalInsightsAuthState {
  if (!globalForInsightsAuth.__nirnoydxInsightsAuth) {
    globalForInsightsAuth.__nirnoydxInsightsAuth = {
      failedAttemptsByIp: new Map<string, number[]>(),
    };
  }
  return globalForInsightsAuth.__nirnoydxInsightsAuth;
}

function getConfiguredAdminSecret(): string {
  return (process.env.INSIGHTS_ADMIN_SECRET || '').trim();
}

function getCookieSigningKey(): Buffer {
  const configured = (process.env.INSIGHTS_COOKIE_SECRET || '').trim();
  if (configured.length > 0) {
    return crypto.createHash('sha256').update(configured, 'utf8').digest();
  }
  const state = getAuthState();
  if (!state.fallbackCookieSecret) {
    // Ephemeral process-lifetime secret if INSIGHTS_COOKIE_SECRET is unset
    state.fallbackCookieSecret = crypto.randomBytes(32);
  }
  return state.fallbackCookieSecret;
}

/**
 * Returns whether an admin passphrase is already configured via environment
 * variable or one-time runtime setup.
 */
export function isPassphraseConfigured(): boolean {
  if (getConfiguredAdminSecret().length > 0) {
    return true;
  }
  return Boolean(getAuthState().claimedAdminHash);
}

/**
 * Allows one-time atomic admin passphrase setup ONLY when INSIGHTS_ADMIN_SECRET
 * is not configured in environment variables and no passphrase has been claimed yet.
 */
export function claimInitialPassphrase(passphrase: string): {
  ok: boolean;
  reason?: string;
} {
  if (getConfiguredAdminSecret().length > 0) {
    return { ok: false, reason: 'already_configured' };
  }
  const state = getAuthState();
  if (state.claimedAdminHash) {
    return { ok: false, reason: 'already_claimed' };
  }
  const trimmed = passphrase.trim();
  if (trimmed.length < 8) {
    return { ok: false, reason: 'too_short' };
  }
  const salt = crypto.randomBytes(16);
  const derivedKey = crypto.scryptSync(trimmed, salt, 32);
  state.claimedAdminHash = { salt, derivedKey };
  return { ok: true };
}

/**
 * Constant-time SHA-256 passphrase comparison using crypto.timingSafeEqual
 * so comparison duration never leaks secret length or character prefixes.
 */
export function verifyPassphrase(input: string): boolean {
  if (typeof input !== 'string' || input.length === 0) {
    return false;
  }

  const configuredSecret = getConfiguredAdminSecret();
  if (configuredSecret.length > 0) {
    const inputDigest = crypto.createHash('sha256').update(input, 'utf8').digest();
    const expectedDigest = crypto
      .createHash('sha256')
      .update(configuredSecret, 'utf8')
      .digest();
    return crypto.timingSafeEqual(inputDigest, expectedDigest);
  }

  const claimed = getAuthState().claimedAdminHash;
  if (!claimed) {
    return false;
  }

  const candidateKey = crypto.scryptSync(input.trim(), claimed.salt, 32);
  if (candidateKey.length !== claimed.derivedKey.length) {
    return false;
  }
  return crypto.timingSafeEqual(candidateKey, claimed.derivedKey);
}

function signEncodedPayload(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', getCookieSigningKey())
    .update(encodedPayload, 'utf8')
    .digest('base64url');
}

/**
 * Generates a signed HMAC-SHA256 session token valid for 12 hours.
 */
export function createSignedSessionToken(nowMs: number = Date.now()): string {
  const payload: InsightsSessionPayload = {
    role: 'insights_admin',
    exp: nowMs + INSIGHTS_SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const signature = signEncodedPayload(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

/**
 * Verifies a signed session token's HMAC signature with timingSafeEqual
 * and enforces expiration and role checks.
 */
export function verifySessionToken(
  token: string | undefined | null,
  nowMs: number = Date.now()
): boolean {
  if (!token || typeof token !== 'string') {
    return false;
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return false;
  }
  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    return false;
  }

  const expectedSignature = signEncodedPayload(encodedPayload);
  const providedBuf = Buffer.from(providedSignature, 'utf8');
  const expectedBuf = Buffer.from(expectedSignature, 'utf8');

  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return false;
  }

  try {
    const decodedJson = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    const parsed = JSON.parse(decodedJson) as Partial<InsightsSessionPayload>;
    if (parsed.role !== 'insights_admin') {
      return false;
    }
    if (typeof parsed.exp !== 'number' || !Number.isFinite(parsed.exp)) {
      return false;
    }
    return parsed.exp > nowMs;
  } catch {
    return false;
  }
}

/**
 * Reads the HttpOnly `nirnoydx_insights_session` cookie on the server
 * via `next/headers` and verifies its signature and expiration.
 */
export async function verifyInsightsSession(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(INSIGHTS_SESSION_COOKIE)?.value;
    return verifySessionToken(token);
  } catch {
    return false;
  }
}

/**
 * Extracts best-effort client IP from reverse proxy headers for rate limiting.
 */
export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown-ip';
}

/**
 * Sliding-window IP rate limiter (max 8 failed attempts per 15 minutes).
 */
export function checkAuthRateLimit(
  ip: string,
  nowMs: number = Date.now()
): { allowed: boolean; retryAfterSec: number; remaining: number } {
  const state = getAuthState();
  const cutoff = nowMs - RATE_LIMIT_WINDOW_MS;
  const existing = (state.failedAttemptsByIp.get(ip) || []).filter(
    (ts) => ts > cutoff
  );
  if (existing.length > 0) {
    state.failedAttemptsByIp.set(ip, existing);
  } else {
    state.failedAttemptsByIp.delete(ip);
  }

  if (existing.length >= RATE_LIMIT_MAX_FAILED_ATTEMPTS) {
    const oldest = existing[0];
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - nowMs) / 1000)
    );
    return { allowed: false, retryAfterSec, remaining: 0 };
  }

  return {
    allowed: true,
    retryAfterSec: 0,
    remaining: Math.max(0, RATE_LIMIT_MAX_FAILED_ATTEMPTS - existing.length),
  };
}

export function recordFailedAuthAttempt(
  ip: string,
  nowMs: number = Date.now()
): void {
  const state = getAuthState();
  const cutoff = nowMs - RATE_LIMIT_WINDOW_MS;
  const existing = (state.failedAttemptsByIp.get(ip) || []).filter(
    (ts) => ts > cutoff
  );
  existing.push(nowMs);
  state.failedAttemptsByIp.set(ip, existing);
}

export function clearFailedAuthAttempts(ip: string): void {
  getAuthState().failedAttemptsByIp.delete(ip);
}

export function resetAuthStateForTests(): void {
  const state = getAuthState();
  state.failedAttemptsByIp.clear();
  state.claimedAdminHash = undefined;
}

/**
 * Builds HttpOnly cookie attributes that work both on top-level localhost/HTTPS
 * and inside embedded cross-site HTTPS iframes (SameSite=None; Secure; Partitioned).
 */
export function buildInsightsCookieOptions(
  req: NextRequest,
  maxAge: number = INSIGHTS_SESSION_TTL_SECONDS
): {
  httpOnly: true;
  secure: boolean;
  sameSite: 'strict' | 'none';
  partitioned?: boolean;
  path: '/';
  maxAge: number;
} {
  const proto =
    req.headers.get('x-forwarded-proto') ||
    req.nextUrl.protocol.replace(':', '');
  const secFetchSite = req.headers.get('sec-fetch-site') || '';
  const isHttps = proto === 'https';
  const isCrossSiteIframe = isHttps && secFetchSite === 'cross-site';

  if (isCrossSiteIframe) {
    return {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      partitioned: true,
      path: '/',
      maxAge,
    };
  }

  return {
    httpOnly: true,
    secure: isHttps || process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge,
  };
}

/**
 * CSRF protection for cookie-authenticated state-changing endpoints.
 * Requires either matching Origin vs Host/X-Forwarded-Host or explicit
 * X-Requested-With: XMLHttpRequest custom header (non-CORS-safelisted).
 */
export function verifySameOriginOrAjax(req: NextRequest): boolean {
  const xrw = req.headers.get('x-requested-with');
  if (xrw && xrw.toLowerCase() === 'xmlhttprequest') {
    return true;
  }

  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (!origin || !host) {
    return false;
  }

  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
