import { NextRequest, NextResponse } from 'next/server';
import {
  clearPartnerCookie,
  createPartnerCookie,
  verifyPartnerSameOriginOrAjax,
  verifyPartnerSession,
} from '@/lib/partner-auth';
import {
  getAnalyticsSupabaseAdmin,
  resolvePharmacyCoarseLocation,
} from '@/lib/analytics-ingest';
import {
  getInMemoryPharmaciesMap,
  sanitizePatientPharmacyRow,
  type PublicPharmacy,
} from '@/lib/pharmacy-radar-engine';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, private',
};

const PUBLIC_PHARMACY_COLUMNS =
  'id, partner_code, name, owner_name, phone, address, lat, lng, is_claimed, is_open';

function jsonNoStore(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

/**
 * GET /api/pharmacy-auth
 * Validates the HttpOnly `nirnoydx_partner_session` cookie and fetches fresh shop status
 * via SUPABASE_SERVICE_ROLE_KEY (never returning `secret_pin`).
 */
export async function GET() {
  const session = await verifyPartnerSession();
  if (!session) {
    return jsonNoStore({ authenticated: false, pharmacy: null }, 200);
  }

  const supabaseAdmin = getAnalyticsSupabaseAdmin();
  const pharmaciesStore = getInMemoryPharmaciesMap();
  let pharmacy: PublicPharmacy | null = null;

  if (supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('pharmacies')
        .select(PUBLIC_PHARMACY_COLUMNS)
        .eq('id', session.pharmacyId)
        .maybeSingle();

      if (!error && data && data.id) {
        pharmacy = sanitizePatientPharmacyRow(data);
        const existing = pharmaciesStore.get(pharmacy.id);
        pharmaciesStore.set(pharmacy.id, {
          ...pharmacy,
          secret_pin: existing?.secret_pin || '',
          created_at: existing?.created_at || new Date().toISOString(),
        });
      }
    } catch {
      // Fall back to in-memory record
    }
  }

  if (!pharmacy) {
    const local =
      pharmaciesStore.get(session.pharmacyId) ||
      Array.from(pharmaciesStore.values()).find(
        (p) => p.partner_code.toUpperCase() === session.partnerCode.toUpperCase()
      );
    if (local) {
      pharmacy = sanitizePatientPharmacyRow(local);
    } else {
      pharmacy = {
        id: session.pharmacyId,
        partner_code: session.partnerCode,
        name: session.shopName,
        owner_name: null,
        phone: null,
        address: session.areaName,
        lat: 23.7515,
        lng: 90.386,
        is_claimed: true,
        is_open: true,
      };
    }
  }

  return jsonNoStore({
    authenticated: true,
    pharmacy,
    session: {
      pharmacyId: session.pharmacyId,
      partnerCode: session.partnerCode,
      shopName: pharmacy.name,
      division: session.division,
      areaName: session.areaName,
    },
  });
}

/**
 * POST /api/pharmacy-auth
 * Verifies Partner ID + PIN via `verify_pharmacy_partner` RPC (using SUPABASE_SERVICE_ROLE_KEY),
 * issues an HttpOnly HMAC-SHA256 signed session cookie, and returns sanitized shop metadata.
 */
export async function POST(req: NextRequest) {
  if (!verifyPartnerSameOriginOrAjax(req)) {
    return jsonNoStore({ error: 'Invalid request origin.' }, 403);
  }

  try {
    const body = await req.json();
    const partnerCode = String(body?.partnerCode || '')
      .trim()
      .toUpperCase();
    const secretPin = String(body?.secretPin || '').trim();

    if (!partnerCode || !secretPin) {
      return jsonNoStore(
        {
          error:
            'পার্টনার আইডি এবং ৬-ডিজিট পিন প্রদান করুন (Partner ID and 6-Digit PIN are required).',
        },
        400
      );
    }

    const hasCoords =
      typeof body?.lat === 'number' &&
      Number.isFinite(body.lat) &&
      typeof body?.lng === 'number' &&
      Number.isFinite(body.lng);
    const lat = hasCoords ? Number(body.lat) : null;
    const lng = hasCoords ? Number(body.lng) : null;
    const shopName = body?.shopName ? String(body.shopName).trim() : null;
    const phone = body?.phone ? String(body.phone).trim() : null;
    const address = body?.address ? String(body.address).trim() : null;

    const supabaseAdmin = getAnalyticsSupabaseAdmin();
    const pharmaciesStore = getInMemoryPharmaciesMap();
    let verifiedPharmacy: PublicPharmacy | null = null;
    let dbAttemptedAndRejected = false;

    if (supabaseAdmin) {
      try {
        const { data: rpcPharm, error: rpcErr } = await supabaseAdmin.rpc(
          'verify_pharmacy_partner',
          {
            p_partner_code: partnerCode,
            p_secret_pin: secretPin,
            p_lat: lat,
            p_lng: lng,
            p_shop_name: shopName,
            p_phone: phone,
            p_address: address,
          }
        );

        const candidate = Array.isArray(rpcPharm) ? rpcPharm[0] : rpcPharm;
        if (!rpcErr && candidate && candidate.id) {
          verifiedPharmacy = sanitizePatientPharmacyRow(candidate);
          pharmaciesStore.set(verifiedPharmacy.id, {
            ...verifiedPharmacy,
            secret_pin: '',
            created_at: candidate.created_at || new Date().toISOString(),
          });
        } else if (!rpcErr && !candidate) {
          dbAttemptedAndRejected = true;
        }
      } catch {
        // Fall through to local seed check if RPC is unreachable
      }
    }

    // Fallback check against pre-issued/demo store (when DB is offline or demo row is not yet in DB)
    if (!verifiedPharmacy) {
      const matched = Array.from(pharmaciesStore.values()).find(
        (p) =>
          p.partner_code.toUpperCase() === partnerCode &&
          p.secret_pin === secretPin
      );

      if (matched && (!dbAttemptedAndRejected || partnerCode === 'NDX-DEMO')) {
        const updatedRecord = {
          ...matched,
          lat: lat !== null ? lat : matched.lat,
          lng: lng !== null ? lng : matched.lng,
          name: shopName || matched.name,
          phone: phone || matched.phone,
          address: address || matched.address,
          is_claimed: lat !== null && lng !== null ? true : matched.is_claimed,
        };
        pharmaciesStore.set(updatedRecord.id, updatedRecord);
        verifiedPharmacy = sanitizePatientPharmacyRow(updatedRecord);
      }
    }

    if (!verifiedPharmacy) {
      return jsonNoStore(
        {
          error:
            'ভুল পার্টনার আইডি অথবা পিন (Invalid Partner ID or 6-Digit PIN).',
        },
        401
      );
    }

    const loc = resolvePharmacyCoarseLocation({
      address: verifiedPharmacy.address,
      lat: verifiedPharmacy.lat,
      lng: verifiedPharmacy.lng,
    });

    const res = jsonNoStore({
      authenticated: true,
      pharmacy: verifiedPharmacy,
      session: {
        pharmacyId: verifiedPharmacy.id,
        partnerCode: verifiedPharmacy.partner_code,
        shopName: verifiedPharmacy.name,
        division: loc.division,
        areaName: loc.areaName,
      },
    });

    createPartnerCookie(res, req, {
      pharmacyId: verifiedPharmacy.id,
      partnerCode: verifiedPharmacy.partner_code,
      shopName: verifiedPharmacy.name,
      division: loc.division,
      areaName: loc.areaName,
    });

    return res;
  } catch {
    return jsonNoStore({ error: 'Could not verify partner login.' }, 400);
  }
}

/**
 * DELETE /api/pharmacy-auth
 * Signs out the current Pharmacy Partner session and clears the HttpOnly cookie.
 */
export async function DELETE(req: NextRequest) {
  if (!verifyPartnerSameOriginOrAjax(req)) {
    return jsonNoStore({ error: 'Invalid request origin.' }, 403);
  }
  const res = jsonNoStore({ authenticated: false, signedOut: true }, 200);
  clearPartnerCookie(res, req);
  return res;
}
