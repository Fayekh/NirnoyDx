import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import type { NextRequest, NextResponse } from 'next/server';

export const PARTNER_SESSION_COOKIE = 'nirnoydx_partner_session';
export const PARTNER_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
export const PARTNER_SESSION_TTL_MS = PARTNER_SESSION_TTL_SECONDS * 1000;

export interface PartnerSessionPayload {
  pharmacyId: string;
  partnerCode: string;
  shopName: string;
  division: string;
  areaName: string;
  exp: number;
}

let cachedFallbackCookieSecret: string | null = null;

function getPartnerCookieSecret(): string {
  const configured = (
    process.env.PARTNER_COOKIE_SECRET ||
    process.env.INSIGHTS_COOKIE_SECRET ||
    ''
  ).trim();
  if (configured.length >= 16) {
    return configured;
  }
  // Ephemeral per-process random fallback if env secret is absent during local preview
  if (!cachedFallbackCookieSecret) {
    cachedFallbackCookieSecret = crypto.randomBytes(32).toString('hex');
  }
  return cachedFallbackCookieSecret;
}

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

function signPayloadSegment(payloadB64: string, secret: string): string {
  const mac = crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest();
  return toBase64Url(mac);
}

export function createPartnerSessionToken(
  input: Omit<PartnerSessionPayload, 'exp'> & { exp?: number },
  nowMs = Date.now()
): string {
  const payload: PartnerSessionPayload = {
    pharmacyId: String(input.pharmacyId || '').trim(),
    partnerCode: String(input.partnerCode || '').trim().toUpperCase(),
    shopName: String(input.shopName || '').trim() || 'Partner Pharmacy',
    division: String(input.division || '').trim() || 'Dhaka',
    areaName: String(input.areaName || '').trim() || 'Urban Center',
    exp:
      typeof input.exp === 'number' && Number.isFinite(input.exp)
        ? input.exp
        : nowMs + PARTNER_SESSION_TTL_MS,
  };
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const sigB64 = signPayloadSegment(payloadB64, getPartnerCookieSecret());
  return `${payloadB64}.${sigB64}`;
}

export function verifyPartnerSessionToken(
  token: string | null | undefined,
  nowMs = Date.now()
): PartnerSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payloadB64, providedSigB64] = parts;
  if (!payloadB64 || !providedSigB64) return null;

  try {
    const expectedSigB64 = signPayloadSegment(
      payloadB64,
      getPartnerCookieSecret()
    );
    const providedBuf = fromBase64Url(providedSigB64);
    const expectedBuf = fromBase64Url(expectedSigB64);
    if (
      providedBuf.length === 0 ||
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      return null;
    }

    const decoded = JSON.parse(
      fromBase64Url(payloadB64).toString('utf8')
    ) as Partial<PartnerSessionPayload>;

    if (
      !decoded ||
      typeof decoded.pharmacyId !== 'string' ||
      !decoded.pharmacyId.trim() ||
      typeof decoded.partnerCode !== 'string' ||
      !decoded.partnerCode.trim() ||
      typeof decoded.exp !== 'number' ||
      !Number.isFinite(decoded.exp) ||
      decoded.exp <= nowMs
    ) {
      return null;
    }

    return {
      pharmacyId: decoded.pharmacyId.trim(),
      partnerCode: decoded.partnerCode.trim().toUpperCase(),
      shopName: String(decoded.shopName || 'Partner Pharmacy').trim(),
      division: String(decoded.division || 'Dhaka').trim(),
      areaName: String(decoded.areaName || 'Urban Center').trim(),
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

export async function verifyPartnerSession(): Promise<PartnerSessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(PARTNER_SESSION_COOKIE)?.value;
    return verifyPartnerSessionToken(token);
  } catch {
    return null;
  }
}

export function buildPartnerCookieOptions(
  req: NextRequest,
  maxAgeSeconds: number
): {
  httpOnly: boolean;
  sameSite: 'strict' | 'none';
  secure: boolean;
  path: string;
  maxAge: number;
  partitioned?: boolean;
} {
  const forwardedProto = req.headers.get('x-forwarded-proto') || '';
  const isHttps =
    forwardedProto.includes('https') ||
    req.nextUrl.protocol === 'https:' ||
    process.env.NODE_ENV === 'production';

  const secFetchSite = (req.headers.get('sec-fetch-site') || '').toLowerCase();
  const isCrossSiteIframe = secFetchSite === 'cross-site' && isHttps;

  return {
    httpOnly: true,
    sameSite: isCrossSiteIframe ? 'none' : 'strict',
    secure: isHttps,
    path: '/',
    maxAge: maxAgeSeconds,
    ...(isCrossSiteIframe ? { partitioned: true } : {}),
  };
}

export function createPartnerCookie(
  res: NextResponse,
  req: NextRequest,
  payload: Omit<PartnerSessionPayload, 'exp'> & { exp?: number }
): string {
  const token = createPartnerSessionToken(payload);
  res.cookies.set(
    PARTNER_SESSION_COOKIE,
    token,
    buildPartnerCookieOptions(req, PARTNER_SESSION_TTL_SECONDS)
  );
  return token;
}

export function clearPartnerCookie(
  res: NextResponse,
  req: NextRequest
): void {
  res.cookies.set(
    PARTNER_SESSION_COOKIE,
    '',
    buildPartnerCookieOptions(req, 0)
  );
}

export function verifyPartnerSameOriginOrAjax(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const requestedWith = req.headers.get('x-requested-with');

  if (requestedWith === 'XMLHttpRequest') {
    return true;
  }

  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host;
    } catch {
      return false;
    }
  }

  // Allow non-browser or same-origin server calls with no Origin header
  return !origin;
}
