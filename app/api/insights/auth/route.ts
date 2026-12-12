import { NextRequest, NextResponse } from 'next/server';
import {
  INSIGHTS_SESSION_COOKIE,
  buildInsightsCookieOptions,
  checkAuthRateLimit,
  claimInitialPassphrase,
  clearFailedAuthAttempts,
  createSignedSessionToken,
  getClientIp,
  isPassphraseConfigured,
  recordFailedAuthAttempt,
  verifyInsightsSession,
  verifyPassphrase,
  verifySameOriginOrAjax,
} from '@/lib/insights-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, private',
};

export async function GET() {
  const authenticated = await verifyInsightsSession();
  const setupRequired = !isPassphraseConfigured();

  return NextResponse.json(
    {
      authenticated,
      setupRequired,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  if (!verifySameOriginOrAjax(req)) {
    return NextResponse.json(
      { error: 'Invalid request origin.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const ip = getClientIp(req);
  const limit = checkAuthRateLimit(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many failed attempts. Try again in ${Math.ceil(
          limit.retryAfterSec / 60
        )} minute(s).`,
        retryAfterSec: limit.retryAfterSec,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          'Retry-After': String(limit.retryAfterSec),
        },
      }
    );
  }

  let passphrase = '';
  let isInitialSetup = false;
  try {
    const body = (await req.json()) as {
      passphrase?: unknown;
      setup?: unknown;
    };
    passphrase = typeof body?.passphrase === 'string' ? body.passphrase : '';
    isInitialSetup = body?.setup === true;
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!passphrase.trim()) {
    return NextResponse.json(
      { error: 'Enter the access passphrase.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  // One-time runtime setup ONLY if INSIGHTS_ADMIN_SECRET is unset and unclaimed
  if (!isPassphraseConfigured()) {
    if (!isInitialSetup) {
      return NextResponse.json(
        {
          error: 'Initial admin passphrase setup is required.',
          setupRequired: true,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    const claim = claimInitialPassphrase(passphrase);
    if (!claim.ok) {
      const msg =
        claim.reason === 'too_short'
          ? 'Passphrase must be at least 8 characters.'
          : 'Passphrase is already configured.';
      return NextResponse.json(
        { error: msg },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
  } else if (!verifyPassphrase(passphrase)) {
    recordFailedAuthAttempt(ip);
    return NextResponse.json(
      { error: 'Incorrect passphrase.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  clearFailedAuthAttempts(ip);
  const token = createSignedSessionToken();
  const response = NextResponse.json(
    { authenticated: true, setupRequired: false },
    { status: 200, headers: NO_STORE_HEADERS }
  );

  response.cookies.set(
    INSIGHTS_SESSION_COOKIE,
    token,
    buildInsightsCookieOptions(req)
  );
  return response;
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOriginOrAjax(req)) {
    return NextResponse.json(
      { error: 'Invalid request origin.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const response = NextResponse.json(
    { authenticated: false },
    { status: 200, headers: NO_STORE_HEADERS }
  );

  response.cookies.set(
    INSIGHTS_SESSION_COOKIE,
    '',
    buildInsightsCookieOptions(req, 0)
  );
  return response;
}
