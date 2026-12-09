import { NextRequest, NextResponse } from 'next/server';
import {
  DEFAULT_PATIENT_COORDS,
  computeTtlExpiryIso,
  ensureDynamicRadiusPharmaciesAroundCoords,
  evaluateAntiSpamPing,
  filterNearbyPharmaciesWithFallback,
  getInMemoryPharmaciesMap,
  getInMemoryStockStatusMap,
  getRadarSupabaseServerClient,
  resolveAreaNameFromCoords,
  sanitizePatientPharmacyRow,
  type PharmacyStockStatusRow,
  type PharmacyStockStatusType,
  type PublicPharmacy,
  type RadarPharmacyItem,
} from '@/lib/pharmacy-radar-engine';

export const dynamic = 'force-dynamic';

const VALID_STOCK_STATUSES: PharmacyStockStatusType[] = [
  'PENDING',
  'ENOUGH',
  'LOW',
  'OUT',
  'ALT_AVAILABLE',
];

/**
 * GET /api/pharmacy-radar
 * 1) If `pharmacyId` is provided (`mode=partner_queue`):
 *    Returns all active (`expires_at > NOW()`) rows from `public.pharmacy_stock_status`
 *    for that pharmacy, split into `incomingRequests` (`status === 'PENDING'`) and
 *    `cachedResponses` (`status !== 'PENDING'`).
 * 2) Otherwise (Patient Radar Lookup):
 *    Query params: `lat`, `lng`, `radiusKm` (default `1.5`), `brandName`, `strength`, `brandId`.
 *    Selects ONLY `id, partner_code, name, owner_name, phone, address, lat, lng, is_claimed, is_open`
 *    (never `secret_pin`), computes Haversine `distance_meters`, filters by `radiusKm` with
 *    closest-5 fallback (`outsideRadiusFallback: true`), and attaches `stock_status`.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const supabase = getRadarSupabaseServerClient();
  const pharmaciesStore = getInMemoryPharmaciesMap();
  const stockStore = getInMemoryStockStatusMap();
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  // Partner Counter Queue Lookup (`GET /api/pharmacy-radar?pharmacyId=...`)
  const partnerPharmacyId = (sp.get('pharmacyId') || '').trim();
  if (partnerPharmacyId) {
    let rows: PharmacyStockStatusRow[] = [];

    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('pharmacy_stock_status')
          .select(
            'id, pharmacy_id, brand_id, brand_name_snapshot, generic_name_snapshot, strength_snapshot, dosage_form_snapshot, status, patient_lat, patient_lng, updated_at, expires_at'
          )
          .eq('pharmacy_id', partnerPharmacyId)
          .gt('expires_at', nowIso)
          .order('updated_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          rows = data as PharmacyStockStatusRow[];
          for (const r of rows) {
            stockStore.set(r.id, r);
          }
        }
      } catch {
        // Fall back to synchronized server store
      }
    }

    // Merge with in-memory store for any rows created in this session
    const mergedMap = new Map<string, PharmacyStockStatusRow>();
    for (const r of rows) {
      mergedMap.set(r.id, r);
    }
    for (const r of stockStore.values()) {
      if (
        r.pharmacy_id === partnerPharmacyId &&
        new Date(r.expires_at).getTime() > nowMs
      ) {
        mergedMap.set(r.id, r);
      }
    }

    const activeRows = Array.from(mergedMap.values()).sort(
      (a, b) =>
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    );

    const incomingRequests = activeRows.filter((r) => r.status === 'PENDING');
    const cachedResponses = activeRows.filter((r) => r.status !== 'PENDING');

    const localPharm = pharmaciesStore.get(partnerPharmacyId);

    return NextResponse.json({
      pharmacy: localPharm ? sanitizePatientPharmacyRow(localPharm) : null,
      rows: activeRows,
      incomingRequests,
      cachedResponses,
    });
  }

  // Patient Radar Lookup
  const rawLat = Number.parseFloat(sp.get('lat') || '');
  const rawLng = Number.parseFloat(sp.get('lng') || '');
  const rawRadius = Number.parseFloat(sp.get('radiusKm') || '1');

  const lat = Number.isFinite(rawLat) ? rawLat : DEFAULT_PATIENT_COORDS.lat;
  const lng = Number.isFinite(rawLng) ? rawLng : DEFAULT_PATIENT_COORDS.lng;
  const radiusKm =
    Number.isFinite(rawRadius) && rawRadius > 0 ? rawRadius : 1;

  const brandName = (sp.get('brandName') || '').trim();
  const strength = (sp.get('strength') || '').trim();

  let dbPharmacies: PublicPharmacy[] = [];

  if (supabase) {
    try {
      // Security rule: NEVER select secret_pin for patient queries
      const { data, error } = await supabase
        .from('pharmacies')
        .select(
          'id, partner_code, name, owner_name, phone, address, lat, lng, is_claimed, is_open'
        )
        .eq('is_open', true);

      if (!error && Array.isArray(data) && data.length > 0) {
        dbPharmacies = data.map((row) => sanitizePatientPharmacyRow(row));
        for (const p of dbPharmacies) {
          const existing = pharmaciesStore.get(p.id);
          pharmaciesStore.set(p.id, {
            ...p,
            secret_pin: existing?.secret_pin || '111222',
            created_at: existing?.created_at || nowIso,
          });
        }
      }
    } catch {
      // Fall back to in-memory partner pharmacies
    }
  }

  // Merge with local seed store so all 1km / 3km / 5km radius rings are populated
  const mergedPharmaciesById = new Map<string, PublicPharmacy>();
  for (const p of dbPharmacies) {
    mergedPharmaciesById.set(p.id, p);
  }
  for (const p of pharmaciesStore.values()) {
    if (p.is_open && !mergedPharmaciesById.has(p.id)) {
      mergedPharmaciesById.set(p.id, sanitizePatientPharmacyRow(p));
    }
  }

  const candidatePharmacies = ensureDynamicRadiusPharmaciesAroundCoords(
    Array.from(mergedPharmaciesById.values()),
    lat,
    lng
  );

  const {
    pharmacies: nearbyPharmacies,
    outsideRadiusFallback,
    effectiveRadiusKm,
    autoExpandedRadius,
  } = filterNearbyPharmaciesWithFallback(candidatePharmacies, lat, lng, radiusKm);

  const pharmacyIds = nearbyPharmacies.map((p) => p.id);
  const stockByPharmacyId = new Map<
    string,
    {
      id: string;
      status: PharmacyStockStatusType;
      updated_at: string;
      expires_at: string;
    }
  >();

  if (brandName && pharmacyIds.length > 0) {
    const lowerBrand = brandName.toLowerCase();
    const lowerStrength = strength.toLowerCase();

    if (supabase) {
      try {
        const { data: statusRows, error: statusErr } = await supabase
          .from('pharmacy_stock_status')
          .select(
            'id, pharmacy_id, brand_id, brand_name_snapshot, generic_name_snapshot, strength_snapshot, dosage_form_snapshot, status, patient_lat, patient_lng, updated_at, expires_at'
          )
          .in('pharmacy_id', pharmacyIds)
          .ilike('brand_name_snapshot', brandName)
          .gt('expires_at', nowIso);

        if (!statusErr && Array.isArray(statusRows)) {
          for (const row of statusRows as PharmacyStockStatusRow[]) {
            stockStore.set(row.id, row);
            const rowStrength = (row.strength_snapshot || '').toLowerCase();
            if (
              !lowerStrength ||
              !rowStrength ||
              rowStrength === lowerStrength
            ) {
              stockByPharmacyId.set(row.pharmacy_id, {
                id: row.id,
                status: row.status,
                updated_at: row.updated_at,
                expires_at: row.expires_at,
              });
            }
          }
        }
      } catch {
        // Fall through to in-memory stock status check
      }
    }

    // Also check in-memory store for active non-expired rows
    for (const row of stockStore.values()) {
      if (!pharmacyIds.includes(row.pharmacy_id)) continue;
      if (new Date(row.expires_at).getTime() <= nowMs) continue;
      if (row.brand_name_snapshot.trim().toLowerCase() !== lowerBrand) continue;

      const rowStrength = (row.strength_snapshot || '').trim().toLowerCase();
      if (lowerStrength && rowStrength && rowStrength !== lowerStrength) {
        continue;
      }

      const prev = stockByPharmacyId.get(row.pharmacy_id);
      if (
        !prev ||
        new Date(row.updated_at).getTime() >=
          new Date(prev.updated_at).getTime()
      ) {
        stockByPharmacyId.set(row.pharmacy_id, {
          id: row.id,
          status: row.status,
          updated_at: row.updated_at,
          expires_at: row.expires_at,
        });
      }
    }
  }

  const enrichedPharmacies: RadarPharmacyItem[] = nearbyPharmacies.map((p) => ({
    ...sanitizePatientPharmacyRow(p),
    distance_meters: p.distance_meters,
    stock_status: stockByPharmacyId.get(p.id) || null,
  }));

  const areaNames = resolveAreaNameFromCoords(lat, lng);

  return NextResponse.json({
    pharmacies: enrichedPharmacies,
    outsideRadiusFallback,
    effectiveRadiusKm,
    autoExpandedRadius,
    patientCoords: { lat, lng },
    locationNameEn: areaNames.nameEn,
    locationNameBn: areaNames.nameBn,
    radiusKm: effectiveRadiusKm,
  });
}

/**
 * POST /api/pharmacy-radar
 * Action Dispatcher:
 * - PING_STOCK
 * - PARTNER_LOGIN
 * - PARTNER_RESPOND
 * - PARTNER_TOGGLE_OPEN
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || '').trim().toUpperCase();
    const supabase = getRadarSupabaseServerClient();
    const pharmaciesStore = getInMemoryPharmaciesMap();
    const stockStore = getInMemoryStockStatusMap();
    const nowMs = Date.now();

    // =========================================================================
    // 1. action: "PING_STOCK"
    // =========================================================================
    if (action === 'PING_STOCK') {
      const pharmacyIds: string[] = Array.isArray(body.pharmacyIds)
        ? body.pharmacyIds.map(String).filter(Boolean)
        : [];
      const brandName = String(body.brandName || '').trim();
      const genericName = body.genericName
        ? String(body.genericName).trim()
        : null;
      const strength = body.strength ? String(body.strength).trim() : '';
      const dosageForm = body.dosageForm
        ? String(body.dosageForm).trim()
        : null;
      const brandId =
        typeof body.brandId === 'number' && Number.isFinite(body.brandId)
          ? body.brandId
          : null;
      const patientLat = Number.isFinite(Number(body.patientLat))
        ? Number(body.patientLat)
        : DEFAULT_PATIENT_COORDS.lat;
      const patientLng = Number.isFinite(Number(body.patientLng))
        ? Number(body.patientLng)
        : DEFAULT_PATIENT_COORDS.lng;

      if (!brandName || pharmacyIds.length === 0) {
        return NextResponse.json(
          {
            error:
              'অনুগ্রহ করে ঔষধের নাম এবং অন্তত একটি ফার্মেসি নির্বাচন করুন (brandName and pharmacyIds are required).',
          },
          { status: 400 }
        );
      }

      const results: PharmacyStockStatusRow[] = [];
      const cacheHits: PharmacyStockStatusRow[] = [];
      const livePings: PharmacyStockStatusRow[] = [];

      for (const pharmacyId of pharmacyIds) {
        let resolvedRow: PharmacyStockStatusRow | null = null;
        let wasCacheHit = false;

        // First check if we have a valid non-pending cached entry in memory
        const existingLocal = Array.from(stockStore.values()).find(
          (r) =>
            r.pharmacy_id === pharmacyId &&
            r.brand_name_snapshot.toLowerCase() === brandName.toLowerCase() &&
            (r.strength_snapshot || '').toLowerCase() === strength.toLowerCase()
        );

        if (
          existingLocal &&
          existingLocal.status !== 'PENDING' &&
          new Date(existingLocal.expires_at).getTime() > nowMs
        ) {
          resolvedRow = existingLocal;
          wasCacheHit = true;
        }

        // Try live Supabase RPC `ping_pharmacy_stock` if configured
        if (!wasCacheHit && supabase) {
          try {
            const { data: rpcData, error: rpcErr } = await supabase.rpc(
              'ping_pharmacy_stock',
              {
                p_pharmacy_id: pharmacyId,
                p_brand_id: brandId,
                p_brand_name: brandName,
                p_generic_name: genericName,
                p_strength: strength,
                p_dosage_form: dosageForm,
                p_patient_lat: patientLat,
                p_patient_lng: patientLng,
              }
            );

            const rowCandidate = Array.isArray(rpcData) ? rpcData[0] : rpcData;
            if (!rpcErr && rowCandidate && rowCandidate.id) {
              resolvedRow = rowCandidate as PharmacyStockStatusRow;
              wasCacheHit = resolvedRow.status !== 'PENDING';
              stockStore.set(resolvedRow.id, resolvedRow);
            }
          } catch {
            // Fall through to deterministic anti-spam evaluation
          }
        }

        if (!resolvedRow) {
          const evaluated = evaluateAntiSpamPing(
            existingLocal,
            {
              pharmacyId,
              brandId,
              brandName,
              genericName,
              strength,
              dosageForm,
              patientLat,
              patientLng,
            },
            nowMs
          );
          resolvedRow = evaluated.row;
          wasCacheHit = evaluated.cacheHit;
          stockStore.set(resolvedRow.id, resolvedRow);
        }

        results.push(resolvedRow);
        if (wasCacheHit || resolvedRow.status !== 'PENDING') {
          cacheHits.push(resolvedRow);
        } else {
          livePings.push(resolvedRow);
        }
      }

      return NextResponse.json({
        results,
        cacheHits,
        livePings,
      });
    }

    // =========================================================================
    // 2. action: "PARTNER_LOGIN"
    // =========================================================================
    if (action === 'PARTNER_LOGIN') {
      const partnerCode = String(body.partnerCode || '')
        .trim()
        .toUpperCase();
      const secretPin = String(body.secretPin || '').trim();
      const hasCoords =
        typeof body.lat === 'number' &&
        Number.isFinite(body.lat) &&
        typeof body.lng === 'number' &&
        Number.isFinite(body.lng);
      const lat = hasCoords ? Number(body.lat) : null;
      const lng = hasCoords ? Number(body.lng) : null;
      const shopName = body.shopName ? String(body.shopName).trim() : null;
      const phone = body.phone ? String(body.phone).trim() : null;
      const address = body.address ? String(body.address).trim() : null;

      if (!partnerCode || !secretPin) {
        return NextResponse.json(
          {
            error:
              'পার্টনার আইডি এবং ৬-ডিজিট পিন প্রদান করুন (Partner ID and 6-Digit PIN are required).',
          },
          { status: 400 }
        );
      }

      // 1) Try live Supabase RPC `verify_pharmacy_partner`
      if (supabase) {
        try {
          const { data: rpcPharm, error: rpcErr } = await supabase.rpc(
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
            const safePharm = sanitizePatientPharmacyRow(candidate);
            pharmaciesStore.set(safePharm.id, {
              ...safePharm,
              secret_pin: secretPin,
              created_at:
                candidate.created_at || new Date(nowMs).toISOString(),
            });
            return NextResponse.json({ pharmacy: safePharm });
          }
        } catch {
          // Fall through to pre-issued partner store verification
        }
      }

      // 2) Verify against pre-issued partner store
      const matched = Array.from(pharmaciesStore.values()).find(
        (p) =>
          p.partner_code.toUpperCase() === partnerCode &&
          p.secret_pin === secretPin
      );

      if (!matched) {
        return NextResponse.json(
          {
            error:
              'ভুল পার্টনার আইডি অথবা পিন! ডেমো টেস্টের জন্য NDX-1001 এবং পিন 111222 ব্যবহার করুন (Invalid Partner ID or 6-Digit PIN).',
          },
          { status: 401 }
        );
      }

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

      return NextResponse.json({
        pharmacy: sanitizePatientPharmacyRow(updatedRecord),
      });
    }

    // =========================================================================
    // 3. action: "PARTNER_RESPOND"
    // =========================================================================
    if (action === 'PARTNER_RESPOND') {
      const requestId = String(body.requestId || '').trim();
      const newStatus = String(
        body.newStatus || ''
      ).trim() as PharmacyStockStatusType;
      const partnerCode = String(body.partnerCode || '')
        .trim()
        .toUpperCase();
      const secretPin = String(body.secretPin || '').trim();

      if (
        !requestId ||
        !VALID_STOCK_STATUSES.includes(newStatus) ||
        !partnerCode ||
        !secretPin
      ) {
        return NextResponse.json(
          {
            error:
              'অবৈধ রিকোয়েস্ট তথ্য (Missing requestId, valid newStatus, partnerCode, or secretPin).',
          },
          { status: 400 }
        );
      }

      // Verify partner credentials
      const matchedPartner = Array.from(pharmaciesStore.values()).find(
        (p) =>
          p.partner_code.toUpperCase() === partnerCode &&
          p.secret_pin === secretPin
      );

      let updatedRow: PharmacyStockStatusRow | null = null;

      if (supabase) {
        try {
          const { data: rpcData, error: rpcErr } = await supabase.rpc(
            'respond_pharmacy_stock',
            {
              p_request_id: requestId,
              p_new_status: newStatus,
              p_partner_code: partnerCode,
              p_secret_pin: secretPin,
            }
          );

          const candidate = Array.isArray(rpcData) ? rpcData[0] : rpcData;
          if (!rpcErr && candidate && candidate.id) {
            updatedRow = candidate as PharmacyStockStatusRow;
            stockStore.set(updatedRow.id, updatedRow);
          }
        } catch {
          // Fall through to deterministic server store update
        }
      }

      if (!updatedRow) {
        if (!matchedPartner) {
          return NextResponse.json(
            {
              error:
                'অননুমোদিত পার্টনার পিন বা আইডি (Unauthorized partner credentials).',
            },
            { status: 401 }
          );
        }

        const existingReq = stockStore.get(requestId);
        const nowIso = new Date(nowMs).toISOString();
        const expiresIso = computeTtlExpiryIso(newStatus, nowMs);

        if (existingReq) {
          updatedRow = {
            ...existingReq,
            status: newStatus,
            updated_at: nowIso,
            expires_at: expiresIso,
          };
        } else {
          updatedRow = {
            id: requestId,
            pharmacy_id: matchedPartner.id,
            brand_id: body.brandId ?? null,
            brand_name_snapshot: String(body.brandName || 'Medicine'),
            generic_name_snapshot: body.genericName
              ? String(body.genericName)
              : null,
            strength_snapshot: String(body.strength || ''),
            dosage_form_snapshot: body.dosageForm
              ? String(body.dosageForm)
              : null,
            status: newStatus,
            patient_lat: DEFAULT_PATIENT_COORDS.lat,
            patient_lng: DEFAULT_PATIENT_COORDS.lng,
            updated_at: nowIso,
            expires_at: expiresIso,
          };
        }

        stockStore.set(updatedRow.id, updatedRow);
      }

      return NextResponse.json({
        stockStatus: updatedRow,
      });
    }

    // =========================================================================
    // 4. action: "PARTNER_TOGGLE_OPEN"
    // =========================================================================
    if (action === 'PARTNER_TOGGLE_OPEN') {
      const pharmacyId = String(body.pharmacyId || '').trim();
      const partnerCode = String(body.partnerCode || '')
        .trim()
        .toUpperCase();
      const secretPin = String(body.secretPin || '').trim();
      const isOpen = Boolean(body.isOpen);

      if (!pharmacyId || !partnerCode || !secretPin) {
        return NextResponse.json(
          {
            error:
              'ফার্মেসি আইডি ও পার্টনার পিন প্রয়োজন (pharmacyId, partnerCode, and secretPin are required).',
          },
          { status: 400 }
        );
      }

      const matchedPartner = Array.from(pharmaciesStore.values()).find(
        (p) =>
          (p.id === pharmacyId ||
            p.partner_code.toUpperCase() === partnerCode) &&
          p.partner_code.toUpperCase() === partnerCode &&
          p.secret_pin === secretPin
      );

      if (supabase) {
        try {
          // Validate credentials inside PostgreSQL filter — never select `secret_pin`
          const { data: verifyRows } = await supabase
            .from('pharmacies')
            .select('id, partner_code')
            .eq('id', pharmacyId)
            .ilike('partner_code', partnerCode)
            .eq('secret_pin', secretPin)
            .maybeSingle();

          if (verifyRows && verifyRows.id) {
            const { data: updatedDb } = await supabase
              .from('pharmacies')
              .update({ is_open: isOpen })
              .eq('id', pharmacyId)
              .select(
                'id, partner_code, name, owner_name, phone, address, lat, lng, is_claimed, is_open'
              )
              .single();

            if (updatedDb) {
              const safe = sanitizePatientPharmacyRow(updatedDb);
              pharmaciesStore.set(safe.id, {
                ...safe,
                secret_pin: secretPin,
                created_at:
                  matchedPartner?.created_at || new Date(nowMs).toISOString(),
              });
              return NextResponse.json({ pharmacy: safe });
            }
          }
        } catch {
          // Fall through to server store update
        }
      }

      if (!matchedPartner) {
        return NextResponse.json(
          {
            error:
              'পার্টনার যাচাই ব্যর্থ হয়েছে (Partner credentials do not match pharmacyId).',
          },
          { status: 401 }
        );
      }

      const updatedLocal = {
        ...matchedPartner,
        is_open: isOpen,
      };
      pharmaciesStore.set(updatedLocal.id, updatedLocal);

      return NextResponse.json({
        pharmacy: sanitizePatientPharmacyRow(updatedLocal),
      });
    }

    return NextResponse.json(
      { error: `Unsupported action: ${action}` },
      { status: 400 }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Internal pharmacy radar error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
