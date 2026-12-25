import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  DEFAULT_PATIENT_COORDS,
  buildPharmacyMedicineStatuses,
  computeHaversineDistanceMeters,
  computeTtlExpiryIso,
  evaluateAntiSpamPing,
  filterNearbyPharmaciesWithFallback,
  getInMemoryPharmaciesMap,
  getInMemoryStockStatusMap,
  getRadarSupabaseServerClient,
  matchStockRowToMedicine,
  rankBatchPharmacies,
  resolveAreaNameFromCoords,
  sanitizePatientPharmacyRow,
  sortRadarPharmacies,
  type BatchMedicineInput,
  type BatchRadarPharmacyItem,
  type PharmacyStockStatusRow,
  type PharmacyStockStatusType,
  type PublicPharmacy,
  type RadarPharmacyItem,
  type SampleInStockMedicine,
} from '@/lib/pharmacy-radar-engine';
import {
  isAnalyticsConsentAllowed,
  resolvePharmacyCoarseLocation,
  trackStockEvent,
} from '@/lib/analytics-ingest';
import {
  verifyPartnerSameOriginOrAjax,
  verifyPartnerSession,
} from '@/lib/partner-auth';
import {
  isPrescriptionRequiredMedicine,
  normalizeStrengthKey,
  type StockHoldRow,
} from '@/lib/pharmacy-ops-helpers';
import {
  generateHoldPickupCode,
  getInMemoryBatchesMap,
  getInMemoryHoldsMap,
} from '@/lib/pharmacy-ops-store';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
};

function jsonNoStore(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

const VALID_STOCK_STATUSES: PharmacyStockStatusType[] = [
  'PENDING',
  'ENOUGH',
  'LOW',
  'OUT',
  'ALT_AVAILABLE',
];

const VALID_PARTNER_RESPONSE_STATUSES: Exclude<
  PharmacyStockStatusType,
  'PENDING'
>[] = ['ENOUGH', 'LOW', 'OUT', 'ALT_AVAILABLE'];

const PUBLIC_PHARMACY_COLUMNS =
  'id, partner_code, name, owner_name, phone, address, lat, lng, is_claimed, is_open, is_universal_demo';

const PUBLIC_PHARMACY_COLUMNS_LEGACY =
  'id, partner_code, name, owner_name, phone, address, lat, lng, is_claimed, is_open';

const STOCK_STATUS_COLUMNS =
  'id, pharmacy_id, brand_id, brand_name_snapshot, generic_name_snapshot, strength_snapshot, dosage_form_snapshot, status, batch_id, patient_lat, patient_lng, updated_at, expires_at';

function sanitizeBatchMedicinesInput(raw: unknown): BatchMedicineInput[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: BatchMedicineInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const brandName = String(rec.brandName || '').trim();
    if (!brandName) continue;
    const brandIdRaw = Number(rec.brandId);
    cleaned.push({
      brandId:
        rec.brandId !== null &&
        rec.brandId !== undefined &&
        Number.isFinite(brandIdRaw)
          ? brandIdRaw
          : null,
      brandName: brandName.slice(0, 100),
      genericName: rec.genericName
        ? String(rec.genericName).trim().slice(0, 120)
        : undefined,
      strength: rec.strength ? String(rec.strength).trim().slice(0, 50) : '',
      dosageForm: rec.dosageForm
        ? String(rec.dosageForm).trim().slice(0, 50)
        : undefined,
    });
    if (cleaned.length >= 15) break;
  }
  return cleaned;
}

function deriveStockSource(
  row: PharmacyStockStatusRow,
  batchBrandKeys: Set<string>
): 'COUNTER' | 'STOCK_BILL' {
  if (row.id.startsWith('stock-bill-')) return 'STOCK_BILL';
  const key = `${row.pharmacy_id}::${row.brand_name_snapshot.trim().toLowerCase()}::${normalizeStrengthKey(row.strength_snapshot)}`;
  if (batchBrandKeys.has(key) && row.patient_lat === null) {
    return 'STOCK_BILL';
  }
  if (row.patient_lat === null && row.patient_lng === null && !row.batch_id) {
    return 'STOCK_BILL';
  }
  return 'COUNTER';
}

type AssembledRadarCandidate = PublicPharmacy & {
  isLockedShop: boolean;
  isUniversalDemo: boolean;
  distance_meters: number | null;
  distanceKm: number | null;
};

function assembleRadarPharmacies(params: {
  candidatePharmacies: PublicPharmacy[];
  lat: number;
  lng: number;
  radiusKm: number;
  lockedShopCode: string;
  division?: string;
  maxLocal?: number;
}): {
  pharmacies: AssembledRadarCandidate[];
  outsideRadiusFallback: boolean;
  effectiveRadiusKm: number;
  autoExpandedRadius: boolean;
} {
  const {
    candidatePharmacies,
    lat,
    lng,
    radiusKm,
    lockedShopCode,
    division,
    maxLocal,
  } = params;

  const normalizedDivision = (division || '').trim().toLowerCase();

  // Bypass both radius and division filters for any open universal demo pharmacy.
  const universalDemoCandidates = candidatePharmacies.filter(
    (p) => Boolean(p.is_universal_demo) && p.is_open === true
  );

  let localCandidates = candidatePharmacies.filter(
    (p) => !p.is_universal_demo && p.is_open === true
  );
  if (normalizedDivision) {
    localCandidates = localCandidates.filter((p) =>
      `${p.address || ''} ${p.name || ''}`
        .toLowerCase()
        .includes(normalizedDivision)
    );
  }

  const {
    pharmacies: rawLocalNearby,
    outsideRadiusFallback,
    effectiveRadiusKm,
    autoExpandedRadius,
  } = filterNearbyPharmaciesWithFallback(localCandidates, lat, lng, radiusKm);

  const cappedLocalNearby =
    typeof maxLocal === 'number' && maxLocal > 0
      ? rawLocalNearby.slice(0, maxLocal)
      : rawLocalNearby;

  const assembled: AssembledRadarCandidate[] = [];
  const seenIds = new Set<string>();
  const seenCodes = new Set<string>();

  const pushUnique = (
    shop: PublicPharmacy,
    opts: { isLockedShop: boolean; rawDistanceMeters: number | null }
  ) => {
    const normCode = shop.partner_code.trim().toUpperCase();
    if (seenIds.has(shop.id) || (normCode && seenCodes.has(normCode))) {
      return;
    }
    seenIds.add(shop.id);
    if (normCode) {
      seenCodes.add(normCode);
    }

    const safe = sanitizePatientPharmacyRow(shop);
    const isUniversalDemo = Boolean(safe.is_universal_demo);
    const distanceMeters = isUniversalDemo
      ? null
      : typeof opts.rawDistanceMeters === 'number' &&
          Number.isFinite(opts.rawDistanceMeters)
        ? opts.rawDistanceMeters
        : null;
    const distanceKm =
      isUniversalDemo || distanceMeters === null
        ? null
        : Number((distanceMeters / 1000).toFixed(2));

    assembled.push({
      ...safe,
      isLockedShop: opts.isLockedShop,
      isUniversalDemo,
      distance_meters: distanceMeters,
      distanceKm,
    });
  };

  // 1. Explicitly requested lockedShopCode (?shop=CODE) — even if currently closed
  if (lockedShopCode) {
    const targetCode = lockedShopCode.trim().toUpperCase();
    const lockedShop = candidatePharmacies.find(
      (p) => p.partner_code.trim().toUpperCase() === targetCode
    );
    if (lockedShop) {
      const dist = Boolean(lockedShop.is_universal_demo)
        ? null
        : computeHaversineDistanceMeters(lat, lng, lockedShop.lat, lockedShop.lng);
      pushUnique(lockedShop, { isLockedShop: true, rawDistanceMeters: dist });
    }
  }

  // 2. All open universal demo pharmacies (deduplicated against lockedShopCode)
  for (const demoShop of universalDemoCandidates) {
    pushUnique(demoShop, { isLockedShop: false, rawDistanceMeters: null });
  }

  // 3. Real local nearby pharmacies (deduplicated)
  for (const localShop of cappedLocalNearby) {
    pushUnique(localShop, {
      isLockedShop: false,
      rawDistanceMeters: localShop.distance_meters,
    });
  }

  return {
    pharmacies: sortRadarPharmacies(assembled),
    outsideRadiusFallback,
    effectiveRadiusKm,
    autoExpandedRadius,
  };
}

async function fetchAllOpenCandidatePharmacies(
  supabase: ReturnType<typeof getRadarSupabaseServerClient>,
  nowIso: string,
  lockedShopCode?: string
): Promise<PublicPharmacy[]> {
  const pharmaciesStore = getInMemoryPharmaciesMap();
  const merged = new Map<string, PublicPharmacy>();

  if (supabase) {
    try {
      // Security rule: NEVER select secret_pin. Strictly filter is_open = true.
      let { data, error } = await supabase
        .from('pharmacies')
        .select(PUBLIC_PHARMACY_COLUMNS)
        .eq('is_open', true);

      if (error && /is_universal_demo/i.test(error.message || '')) {
        const legacyRes = await supabase
          .from('pharmacies')
          .select(PUBLIC_PHARMACY_COLUMNS_LEGACY)
          .eq('is_open', true);
        data = legacyRes.data as typeof data;
        error = legacyRes.error;
      }

      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const safe = sanitizePatientPharmacyRow(row);
          if (!safe.is_open) continue;
          merged.set(safe.id, safe);
          const existing = pharmaciesStore.get(safe.id);
          pharmaciesStore.set(safe.id, {
            ...safe,
            secret_pin: existing?.secret_pin || '',
            created_at: existing?.created_at || nowIso,
          });
        }

        // Only when lockedShopCode is explicitly requested via URL (?shop=CODE) and not in the open list,
        // fetch that specific shop directly so we can show it with is_open: false ("Currently Closed").
        if (
          lockedShopCode &&
          !Array.from(merged.values()).some(
            (p) => p.partner_code.toUpperCase() === lockedShopCode.toUpperCase()
          )
        ) {
          let { data: lockedRow, error: lockedErr } = await supabase
            .from('pharmacies')
            .select(PUBLIC_PHARMACY_COLUMNS)
            .ilike('partner_code', lockedShopCode)
            .maybeSingle();

          if (lockedErr && /is_universal_demo/i.test(lockedErr.message || '')) {
            const legacyLocked = await supabase
              .from('pharmacies')
              .select(PUBLIC_PHARMACY_COLUMNS_LEGACY)
              .ilike('partner_code', lockedShopCode)
              .maybeSingle();
            lockedRow = legacyLocked.data as typeof lockedRow;
            lockedErr = legacyLocked.error;
          }

          if (!lockedErr && lockedRow && lockedRow.id) {
            const safe = sanitizePatientPharmacyRow(lockedRow);
            merged.set(safe.id, safe);
            const existing = pharmaciesStore.get(safe.id);
            pharmaciesStore.set(safe.id, {
              ...safe,
              secret_pin: existing?.secret_pin || '',
              created_at: existing?.created_at || nowIso,
            });
          }
        }

        // Live database is authoritative: NEVER merge stale in-memory seeded rows back in
        // (doing so would resurrect closed pharmacies like NDX-DEMO when is_open = false).
        return Array.from(merged.values());
      }

      if (error) {
        console.error(
          '[pharmacy-radar] Failed to query open pharmacies:',
          error
        );
      }
    } catch (err) {
      console.error('[pharmacy-radar] Exception querying open pharmacies:', err);
    }
  }

  // Offline / no-Supabase fallback only
  for (const p of pharmaciesStore.values()) {
    const isLockedMatch =
      Boolean(lockedShopCode) &&
      p.partner_code.toUpperCase() === lockedShopCode!.toUpperCase();
    if ((p.is_open || isLockedMatch) && !merged.has(p.id)) {
      const sameCodeExists = Array.from(merged.values()).some(
        (existing) =>
          existing.partner_code.toUpperCase() === p.partner_code.toUpperCase()
      );
      if (!sameCodeExists) {
        merged.set(p.id, sanitizePatientPharmacyRow(p));
      }
    }
  }

  return Array.from(merged.values());
}

/**
 * GET /api/pharmacy-radar
 * 1) `holdId`: returns live status of a single 30-min stock hold (safe minimal fields).
 * 2) `pharmacyId`: authenticated partner counter queue lookup (requires HttpOnly cookie).
 * 3) Patient Radar Lookup:
 *    - Supports `radiusKm` (`0.5`, `1`, `2`, default `1`) and optional `lockedShopCode`.
 *    - Normalizes strength spacing (`20 mg` === `20mg`).
 *    - Pins `lockedShopCode` first with `isLockedShop: true`.
 *    - Attaches `activeStockCount` & `sampleInStockMedicines` for `/medicines` verified showcase.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const supabase = getRadarSupabaseServerClient();
  const pharmaciesStore = getInMemoryPharmaciesMap();
  const stockStore = getInMemoryStockStatusMap();
  const holdsStore = getInMemoryHoldsMap();
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  // 1) Patient Live Stock Hold Polling (`GET /api/pharmacy-radar?holdId=...`)
  const holdId = (sp.get('holdId') || '').trim();
  if (holdId) {
    let hold: StockHoldRow | null = null;
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('stock_holds')
          .select('*')
          .eq('id', holdId)
          .maybeSingle();
        if (!error && data) {
          const raw = data as Record<string, unknown>;
          const qty = Number(raw.quantity ?? raw.quantity_requested ?? 1);
          hold = {
            ...(raw as unknown as StockHoldRow),
            quantity: Number.isFinite(qty) && qty > 0 ? qty : 1,
          };
          holdsStore.set(hold.id, hold);
        }
      } catch {
        // Fall through to local store
      }
    }
    if (!hold) {
      hold = holdsStore.get(holdId) || null;
    }
    if (!hold) {
      return jsonNoStore({ error: 'Hold not found.' }, 404);
    }
    return jsonNoStore({ hold });
  }

  // 2) Authenticated Partner Counter Queue Lookup (`GET /api/pharmacy-radar?pharmacyId=...`)
  const partnerPharmacyId = (sp.get('pharmacyId') || '').trim();
  if (partnerPharmacyId) {
    const session = await verifyPartnerSession();
    if (!session || session.pharmacyId !== partnerPharmacyId) {
      return jsonNoStore({ error: 'Unauthorized partner session.' }, 401);
    }

    let rows: PharmacyStockStatusRow[] = [];
    let dbLoaded = false;
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('pharmacy_stock_status')
          .select(STOCK_STATUS_COLUMNS)
          .eq('pharmacy_id', partnerPharmacyId)
          .gt('expires_at', nowIso)
          .order('updated_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          dbLoaded = true;
          rows = data as PharmacyStockStatusRow[];
          for (const r of rows) {
            stockStore.set(r.id, r);
          }
        }
      } catch {
        // Fall back to synchronized server store
      }
    }

    const mergedMap = new Map<string, PharmacyStockStatusRow>();
    for (const r of rows) mergedMap.set(r.id, r);
    if (!dbLoaded) {
      for (const r of stockStore.values()) {
        if (
          r.pharmacy_id === partnerPharmacyId &&
          new Date(r.expires_at).getTime() > nowMs &&
          !mergedMap.has(r.id)
        ) {
          mergedMap.set(r.id, r);
        }
      }
    }

    const activeRows = Array.from(mergedMap.values()).sort((a, b) => {
      const aPending = a.status === 'PENDING' ? 0 : 1;
      const bPending = b.status === 'PENDING' ? 0 : 1;
      if (aPending !== bPending) return aPending - bPending;
      return (
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      );
    });
    const incomingRequests = activeRows.filter((r) => r.status === 'PENDING');
    const cachedResponses = activeRows.filter((r) => r.status !== 'PENDING');
    const localPharm = pharmaciesStore.get(partnerPharmacyId);

    return jsonNoStore({
      pharmacy: localPharm ? sanitizePatientPharmacyRow(localPharm) : null,
      rows: activeRows,
      incomingRequests,
      cachedResponses,
    });
  }

  // 3) Patient Radar Lookup
  const rawLat = Number.parseFloat(sp.get('lat') || '');
  const rawLng = Number.parseFloat(sp.get('lng') || '');
  const rawRadius = Number.parseFloat(sp.get('radiusKm') || '1');

  const lat = Number.isFinite(rawLat) ? rawLat : DEFAULT_PATIENT_COORDS.lat;
  const lng = Number.isFinite(rawLng) ? rawLng : DEFAULT_PATIENT_COORDS.lng;
  const radiusKm =
    Number.isFinite(rawRadius) && rawRadius > 0 ? rawRadius : 1;

  const brandName = (sp.get('brandName') || '').trim();
  const strength = (sp.get('strength') || '').trim();
  const lockedShopCode = (sp.get('lockedShopCode') || '').trim().toUpperCase();
  const division = (sp.get('division') || '').trim();

  const candidatePharmacies = await fetchAllOpenCandidatePharmacies(
    supabase,
    nowIso,
    lockedShopCode
  );

  const {
    pharmacies: nearbyPharmacies,
    outsideRadiusFallback,
    effectiveRadiusKm,
    autoExpandedRadius,
  } = assembleRadarPharmacies({
    candidatePharmacies,
    lat,
    lng,
    radiusKm,
    lockedShopCode,
    division,
  });

  const pharmacyIds = nearbyPharmacies.map((p) => p.id);
  const allActiveRowsById = new Map<string, PharmacyStockStatusRow>();
  let dbStockLoaded = false;

  if (supabase && pharmacyIds.length > 0) {
    try {
      const { data: statusRows, error: statusErr } = await supabase
        .from('pharmacy_stock_status')
        .select(STOCK_STATUS_COLUMNS)
        .in('pharmacy_id', pharmacyIds)
        .gt('expires_at', nowIso)
        .order('updated_at', { ascending: false })
        .limit(400);

      if (!statusErr && Array.isArray(statusRows)) {
        dbStockLoaded = true;
        for (const row of statusRows as PharmacyStockStatusRow[]) {
          stockStore.set(row.id, row);
          allActiveRowsById.set(row.id, row);
        }
      }
    } catch {
      // Fall through to in-memory active rows
    }
  }

  if (!dbStockLoaded && !supabase) {
    for (const row of stockStore.values()) {
      if (!pharmacyIds.includes(row.pharmacy_id)) continue;
      if (new Date(row.expires_at).getTime() <= nowMs) continue;
      const prev = allActiveRowsById.get(row.id);
      if (
        !prev ||
        new Date(row.updated_at).getTime() >= new Date(prev.updated_at).getTime()
      ) {
        allActiveRowsById.set(row.id, row);
      }
    }
  }

  const activeRows = Array.from(allActiveRowsById.values());

  // Collect batch brand keys so we can distinguish "Updated from stock bill" vs "Updated from counter"
  const batchBrandKeys = new Set<string>();
  const batchesStore = getInMemoryBatchesMap();
  for (const b of batchesStore.values()) {
    if (pharmacyIds.includes(b.pharmacy_id)) {
      batchBrandKeys.add(
        `${b.pharmacy_id}::${b.brand_name.trim().toLowerCase()}::${normalizeStrengthKey(b.strength)}`
      );
    }
  }
  if (supabase && pharmacyIds.length > 0 && brandName) {
    try {
      const { data: matchedBatches } = await supabase
        .from('pharmacy_batches')
        .select('pharmacy_id, brand_name, strength')
        .in('pharmacy_id', pharmacyIds)
        .ilike('brand_name', brandName)
        .limit(50);
      if (Array.isArray(matchedBatches)) {
        for (const mb of matchedBatches) {
          batchBrandKeys.add(
            `${mb.pharmacy_id}::${String(mb.brand_name || '').trim().toLowerCase()}::${normalizeStrengthKey(mb.strength)}`
          );
        }
      }
    } catch {
      // Non-fatal
    }
  }

  // Match requested brandName + normalized strength (e.g. "20 mg" === "20mg")
  const stockByPharmacyId = new Map<
    string,
    NonNullable<RadarPharmacyItem['stock_status']>
  >();

  if (brandName && pharmacyIds.length > 0) {
    const lowerBrand = brandName.trim().toLowerCase().replace(/\s+/g, ' ');
    const normTargetStrength = normalizeStrengthKey(strength);

    for (const row of activeRows) {
      const rowBrand = (row.brand_name_snapshot || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
      if (rowBrand !== lowerBrand) continue;

      const normRowStrength = normalizeStrengthKey(row.strength_snapshot);
      if (
        normTargetStrength &&
        normRowStrength &&
        normRowStrength !== normTargetStrength
      ) {
        continue;
      }

      const prev = stockByPharmacyId.get(row.pharmacy_id);
      if (
        !prev ||
        new Date(row.updated_at).getTime() >= new Date(prev.updated_at).getTime()
      ) {
        stockByPharmacyId.set(row.pharmacy_id, {
          id: row.id,
          status: row.status,
          updated_at: row.updated_at,
          expires_at: row.expires_at,
          source: deriveStockSource(row, batchBrandKeys),
        });
      }
    }
  }

  // Build per-pharmacy active in-stock summary chips (used by `/medicines` verified showcase)
  const samplesByPharmacy = new Map<string, SampleInStockMedicine[]>();
  for (const row of activeRows) {
    if (row.status !== 'ENOUGH' && row.status !== 'LOW') continue;
    const list = samplesByPharmacy.get(row.pharmacy_id) || [];
    const dedupKey = `${row.brand_name_snapshot.trim().toLowerCase()}::${normalizeStrengthKey(row.strength_snapshot)}`;
    if (
      !list.some(
        (m) =>
          `${m.brandName.trim().toLowerCase()}::${normalizeStrengthKey(m.strength)}` ===
          dedupKey
      )
    ) {
      list.push({
        brandId: row.brand_id,
        brandName: row.brand_name_snapshot,
        genericName: row.generic_name_snapshot,
        strength: row.strength_snapshot || '',
        dosageForm: row.dosage_form_snapshot,
        status: row.status,
        updatedAt: row.updated_at,
      });
      samplesByPharmacy.set(row.pharmacy_id, list);
    }
  }

  const enrichedPharmacies: RadarPharmacyItem[] = sortRadarPharmacies(
    nearbyPharmacies.map((p) => {
      const safe = sanitizePatientPharmacyRow(p);
      const samples = samplesByPharmacy.get(p.id) || [];
      return {
        ...safe,
        isOpen: safe.is_open,
        isUniversalDemo: p.isUniversalDemo,
        distanceKm: p.distanceKm,
        distance_meters: p.distance_meters,
        isLockedShop: Boolean(p.isLockedShop),
        activeStockCount: samples.length,
        sampleInStockMedicines: samples.slice(0, 8),
        stock_status: stockByPharmacyId.get(p.id) || null,
      };
    })
  );

  const areaNames = resolveAreaNameFromCoords(lat, lng);

  return jsonNoStore({
    pharmacies: enrichedPharmacies,
    outsideRadiusFallback,
    effectiveRadiusKm,
    autoExpandedRadius,
    patientCoords: { lat, lng },
    locationNameEn: areaNames.nameEn,
    locationNameBn: areaNames.nameBn,
    radiusKm: effectiveRadiusKm,
    lockedShopCode: lockedShopCode || null,
  });
}

/**
 * POST /api/pharmacy-radar
 * Action Dispatcher:
 * - LOOKUP_BATCH (Patient multi-medicine prescription lookup, supports lockedShopCode)
 * - PING_BATCH (Patient multi-medicine ping)
 * - PING_STOCK (Patient single-medicine ping)
 * - REQUEST_HOLD (Patient 30-min stock hold -> calls `create_stock_hold` RPC)
 * - PARTNER_RESPOND (Cookie-authenticated pharmacist 1-tap reply)
 * - PARTNER_RESPOND_BATCH (Cookie-authenticated pharmacist batch reply)
 * - PARTNER_TOGGLE_OPEN (Cookie-authenticated shop open/closed toggle)
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || '').trim().toUpperCase();
    const supabase = getRadarSupabaseServerClient();
    const pharmaciesStore = getInMemoryPharmaciesMap();
    const stockStore = getInMemoryStockStatusMap();
    const holdsStore = getInMemoryHoldsMap();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // =========================================================================
    // 0A. action: "LOOKUP_BATCH"
    // =========================================================================
    if (action === 'LOOKUP_BATCH') {
      const medicines = sanitizeBatchMedicinesInput(body?.medicines);
      if (medicines.length === 0) {
        return jsonNoStore(
          {
            error:
              'অনুগ্রহ করে অন্তত একটি ঔষধ নির্বাচন করুন (Please provide at least one medicine).',
          },
          400
        );
      }

      const rawLat = Number(body?.lat);
      const rawLng = Number(body?.lng);
      const rawRadius = Number(body?.radiusKm ?? 1);
      const lat = Number.isFinite(rawLat) ? rawLat : DEFAULT_PATIENT_COORDS.lat;
      const lng = Number.isFinite(rawLng) ? rawLng : DEFAULT_PATIENT_COORDS.lng;
      const radiusKm =
        Number.isFinite(rawRadius) && rawRadius > 0 ? rawRadius : 1;
      const lockedShopCode = String(body?.lockedShopCode || '')
        .trim()
        .toUpperCase();
      const division = String(body?.division || '').trim();

      const candidatePharmacies = await fetchAllOpenCandidatePharmacies(
        supabase,
        nowIso,
        lockedShopCode
      );

      const {
        pharmacies: assembledBatch,
        outsideRadiusFallback,
        effectiveRadiusKm,
        autoExpandedRadius,
      } = assembleRadarPharmacies({
        candidatePharmacies,
        lat,
        lng,
        radiusKm,
        lockedShopCode,
        division,
        maxLocal: 10,
      });

      const nearbyWithPin = assembledBatch.slice(0, 12);
      const pharmacyIds = nearbyWithPin.map((p) => p.id);
      const activeRowsById = new Map<string, PharmacyStockStatusRow>();
      let dbBatchRowsLoaded = false;

      if (supabase && pharmacyIds.length > 0) {
        try {
          const { data: statusRows, error: statusErr } = await supabase
            .from('pharmacy_stock_status')
            .select(STOCK_STATUS_COLUMNS)
            .in('pharmacy_id', pharmacyIds)
            .gt('expires_at', nowIso);

          if (!statusErr && Array.isArray(statusRows)) {
            dbBatchRowsLoaded = true;
            for (const row of statusRows as PharmacyStockStatusRow[]) {
              stockStore.set(row.id, row);
              activeRowsById.set(row.id, row);
            }
          }
        } catch {
          // Fall through
        }
      }

      if (!dbBatchRowsLoaded && !supabase) {
        for (const row of stockStore.values()) {
          if (!pharmacyIds.includes(row.pharmacy_id)) continue;
          if (new Date(row.expires_at).getTime() <= nowMs) continue;
          const existing = activeRowsById.get(row.id);
          if (
            !existing ||
            new Date(row.updated_at).getTime() >=
              new Date(existing.updated_at).getTime()
          ) {
            activeRowsById.set(row.id, row);
          }
        }
      }

      const activeRows = Array.from(activeRowsById.values());
      const enrichedBatchPharmacies: BatchRadarPharmacyItem[] =
        nearbyWithPin.map((p) => {
          const safe = sanitizePatientPharmacyRow(p);
          return {
            ...safe,
            isOpen: safe.is_open,
            isUniversalDemo: p.isUniversalDemo,
            distanceKm: p.distanceKm,
            distance_meters: p.distance_meters,
            isLockedShop: Boolean(p.isLockedShop),
            medicineStatuses: buildPharmacyMedicineStatuses(
              p.id,
              medicines,
              activeRows,
              nowMs
            ),
          };
        });

      const finalPharmacies = rankBatchPharmacies(
        enrichedBatchPharmacies,
        medicines
      );

      const areaNames = resolveAreaNameFromCoords(lat, lng);
      return jsonNoStore({
        pharmacies: finalPharmacies,
        outsideRadiusFallback,
        effectiveRadiusKm,
        autoExpandedRadius,
        patientCoords: { lat, lng },
        locationNameEn: areaNames.nameEn,
        locationNameBn: areaNames.nameBn,
        radiusKm: effectiveRadiusKm,
      });
    }

    // =========================================================================
    // 0B. action: "PING_BATCH"
    // =========================================================================
    if (action === 'PING_BATCH') {
      const pharmacyIds: string[] = Array.isArray(body?.pharmacyIds)
        ? Array.from(
            new Set<string>(
              body.pharmacyIds
                .map((id: unknown) => String(id || '').trim())
                .filter((id: string): id is string => id.length > 0)
            )
          ).slice(0, 10)
        : [];
      const medicines = sanitizeBatchMedicinesInput(body?.medicines);
      const patientLat = Number.isFinite(Number(body?.patientLat))
        ? Number(body.patientLat)
        : DEFAULT_PATIENT_COORDS.lat;
      const patientLng = Number.isFinite(Number(body?.patientLng))
        ? Number(body.patientLng)
        : DEFAULT_PATIENT_COORDS.lng;
      const UUID_RE =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const rawBatchId =
        typeof body?.batchId === 'string' ? body.batchId.trim() : '';
      const batchId = UUID_RE.test(rawBatchId)
        ? rawBatchId
        : crypto.randomUUID();

      if (pharmacyIds.length === 0 || medicines.length === 0) {
        return jsonNoStore(
          {
            error:
              'অনুগ্রহ করে অন্তত একটি ঔষধ ও ফার্মেসি নির্বাচন করুন (pharmacyIds and medicines are required).',
          },
          400
        );
      }

      let returnedRows: PharmacyStockStatusRow[] = [];

      if (supabase) {
        // Verify target pharmacies are currently open before sending batch ping
        const { data: openCheckRows, error: openCheckErr } = await supabase
          .from('pharmacies')
          .select('id, is_open')
          .in('id', pharmacyIds);

        if (openCheckErr) {
          console.error(
            '[pharmacy-radar] Failed verifying pharmacy open status for PING_BATCH:',
            openCheckErr
          );
          return jsonNoStore(
            { error: openCheckErr.message || 'Failed to verify pharmacy status.' },
            500
          );
        }

        const openIds = (openCheckRows || [])
          .filter((row) => Boolean(row.is_open))
          .map((row) => String(row.id));

        if (openIds.length === 0) {
          return jsonNoStore({ error: 'PHARMACY_CLOSED' }, 400);
        }

        const rpcMedicinesPayload = medicines.map((m) => ({
          brand_id: m.brandId ?? null,
          brand_name: m.brandName,
          generic_name: m.genericName || null,
          strength: m.strength || '',
          dosage_form: m.dosageForm || 'Tablet',
        }));

        let { data: rpcData, error: rpcErr } = await supabase.rpc(
          'ping_pharmacy_stock_batch',
          {
            p_pharmacy_ids: openIds,
            p_medicines: rpcMedicinesPayload,
            p_patient_lat: patientLat,
            p_patient_lng: patientLng,
            p_batch_id: batchId,
          }
        );

        if (
          rpcErr &&
          rpcErr.code === '23503' &&
          String(rpcErr.message || '').includes('brand_id')
        ) {
          const retryRes = await supabase.rpc('ping_pharmacy_stock_batch', {
            p_pharmacy_ids: openIds,
            p_medicines: rpcMedicinesPayload.map((m) => ({
              ...m,
              brand_id: null,
            })),
            p_patient_lat: patientLat,
            p_patient_lng: patientLng,
            p_batch_id: batchId,
          });
          rpcData = retryRes.data;
          rpcErr = retryRes.error;
        }

        if (rpcErr) {
          console.error(
            '[pharmacy-radar] ping_pharmacy_stock_batch RPC failed:',
            rpcErr
          );
          const isClientErr =
            rpcErr.message?.includes('PHARMACY_CLOSED') ||
            rpcErr.code === '22P02' ||
            rpcErr.code === '23503';
          return jsonNoStore(
            { error: rpcErr.message || 'Failed to send batch stock request.' },
            isClientErr ? 400 : 500
          );
        }

        if (Array.isArray(rpcData)) {
          returnedRows = (rpcData as PharmacyStockStatusRow[]).map((row) => ({
            ...row,
            batch_id: row.batch_id ?? batchId,
          }));
          for (const row of returnedRows) {
            stockStore.set(row.id, row);
          }
        }
      } else {
        const computed: PharmacyStockStatusRow[] = [];
        for (const pharmacyId of pharmacyIds) {
          for (const med of medicines) {
            const existingLocal = Array.from(stockStore.values()).find(
              (r) =>
                r.pharmacy_id === pharmacyId &&
                matchStockRowToMedicine(r, med)
            );
            const evaluated = evaluateAntiSpamPing(
              existingLocal,
              {
                pharmacyId,
                brandId: med.brandId ?? null,
                brandName: med.brandName,
                genericName: med.genericName ?? null,
                strength: med.strength ?? '',
                dosageForm: med.dosageForm ?? 'Tablet',
                patientLat,
                patientLng,
                batchId,
              },
              nowMs
            );
            stockStore.set(evaluated.row.id, evaluated.row);
            computed.push(evaluated.row);
          }
        }
        returnedRows = computed;
      }

      const cacheHits = returnedRows.filter((r) => r.status !== 'PENDING');
      const livePings = returnedRows.filter((r) => r.status === 'PENDING');

      return jsonNoStore({
        results: returnedRows,
        cacheHits,
        livePings,
        batchId,
      });
    }

    // =========================================================================
    // 0C. action: "REQUEST_HOLD" (30-Minute Medicine Hold Reservation)
    // =========================================================================
    if (action === 'REQUEST_HOLD') {
      const pharmacyId = String(body?.pharmacyId || '').trim();
      const brandName = String(body?.brandName || '').trim().slice(0, 100);
      const genericName = body?.genericName
        ? String(body.genericName).trim().slice(0, 120)
        : null;
      const strength = body?.strength
        ? String(body.strength).trim().slice(0, 50)
        : '';
      const brandIdRaw = Number(body?.brandId);
      const brandId =
        body?.brandId !== null &&
        body?.brandId !== undefined &&
        Number.isFinite(brandIdRaw)
          ? brandIdRaw
          : null;
      const qtyRaw = Number(body?.quantity ?? 1);
      const quantity =
        Number.isFinite(qtyRaw) && qtyRaw > 0
          ? Math.min(20, Math.round(qtyRaw))
          : 1;

      if (!pharmacyId || !brandName) {
        return jsonNoStore(
          { error: 'Pharmacy and medicine name are required to place a hold.' },
          400
        );
      }

      if (supabase) {
        const { data: pharmRow, error: pharmErr } = await supabase
          .from('pharmacies')
          .select('id, is_open')
          .eq('id', pharmacyId)
          .maybeSingle();

        if (pharmErr) {
          console.error(
            '[pharmacy-radar] Failed checking pharmacy open status for REQUEST_HOLD:',
            pharmErr
          );
          return jsonNoStore(
            { error: pharmErr.message || 'Failed to verify pharmacy status.' },
            500
          );
        }
        if (!pharmRow) {
          return jsonNoStore({ error: 'Pharmacy not found.' }, 404);
        }
        if (!pharmRow.is_open) {
          return jsonNoStore({ error: 'PHARMACY_CLOSED' }, 400);
        }
      }

      const requiresRx = isPrescriptionRequiredMedicine(brandName, genericName);
      let createdHold: StockHoldRow | null = null;

      if (supabase) {
        try {
          const { data: rpcData, error: rpcErr } = await supabase.rpc(
            'create_stock_hold',
            {
              p_pharmacy_id: pharmacyId,
              p_brand_id: brandId,
              p_brand_name: brandName,
              p_generic_name: genericName,
              p_strength: strength,
              p_quantity: quantity,
            }
          );
          const candidate = Array.isArray(rpcData) ? rpcData[0] : rpcData;
          if (!rpcErr && candidate && candidate.id) {
            const raw = candidate as Record<string, unknown>;
            const qty = Number(
              raw.quantity ?? raw.quantity_requested ?? quantity
            );
            createdHold = {
              ...(raw as unknown as StockHoldRow),
              quantity: Number.isFinite(qty) && qty > 0 ? qty : quantity,
              requires_prescription:
                Boolean(raw.requires_prescription) || requiresRx,
            };
          } else if (rpcErr?.message?.includes('PHARMACY_CLOSED')) {
            return jsonNoStore({ error: 'PHARMACY_CLOSED' }, 400);
          }
        } catch {
          // Fall through to direct table insert
        }

        if (!createdHold) {
          const pickupCode = generateHoldPickupCode();
          const expiresAt = new Date(nowMs + 30 * 60 * 1000).toISOString();
          let { data: insData, error: insErr } = await supabase
            .from('stock_holds')
            .insert({
              pharmacy_id: pharmacyId,
              brand_id: brandId,
              brand_name: brandName,
              generic_name: genericName,
              strength,
              quantity_requested: quantity,
              pickup_code: pickupCode,
              status: 'REQUESTED',
              requires_prescription: requiresRx,
              expires_at: expiresAt,
            })
            .select('*')
            .single();

          if (
            insErr &&
            insErr.code === '23503' &&
            String(insErr.message || '').includes('brand_id') &&
            brandId !== null
          ) {
            const retryHold = await supabase
              .from('stock_holds')
              .insert({
                pharmacy_id: pharmacyId,
                brand_id: null,
                brand_name: brandName,
                generic_name: genericName,
                strength,
                quantity_requested: quantity,
                pickup_code: pickupCode,
                status: 'REQUESTED',
                requires_prescription: requiresRx,
                expires_at: expiresAt,
              })
              .select('*')
              .single();
            insData = retryHold.data;
            insErr = retryHold.error;
          }

          if (insErr) {
            console.error(
              '[pharmacy-radar] Failed to create stock hold:',
              insErr
            );
            return jsonNoStore(
              { error: insErr.message || 'Could not place stock hold.' },
              500
            );
          }

          if (insData) {
            const raw = insData as Record<string, unknown>;
            const qty = Number(
              raw.quantity ?? raw.quantity_requested ?? quantity
            );
            createdHold = {
              ...(raw as unknown as StockHoldRow),
              quantity: Number.isFinite(qty) && qty > 0 ? qty : quantity,
            };
          }
        }
      }

      if (!createdHold) {
        createdHold = {
          id: `hold-${crypto.randomUUID()}`,
          pharmacy_id: pharmacyId,
          brand_id: brandId,
          brand_name: brandName,
          generic_name: genericName,
          strength,
          quantity,
          pickup_code: generateHoldPickupCode(),
          status: 'REQUESTED',
          requires_prescription: requiresRx,
          created_at: nowIso,
          expires_at: new Date(nowMs + 30 * 60 * 1000).toISOString(),
          updated_at: nowIso,
        };
      }

      holdsStore.set(createdHold.id, createdHold);
      return jsonNoStore({ hold: createdHold });
    }

    // =========================================================================
    // 1. action: "PING" | "ASK_STOCK" | "PING_STOCK"
    // =========================================================================
    if (
      action === 'PING' ||
      action === 'ASK_STOCK' ||
      action === 'PING_STOCK'
    ) {
      const singlePharmacyId =
        typeof body?.pharmacyId === 'string' ? body.pharmacyId.trim() : '';
      const pharmacyIds: string[] = singlePharmacyId
        ? [singlePharmacyId]
        : Array.isArray(body?.pharmacyIds)
          ? Array.from(
              new Set<string>(
                body.pharmacyIds
                  .map((id: unknown) => String(id || '').trim())
                  .filter(Boolean)
              )
            ).slice(0, 12)
          : [];

      const brandName = String(body?.brandName || '').trim();
      const genericName = body?.genericName
        ? String(body.genericName).trim()
        : '';
      const strength = body?.strength ? String(body.strength).trim() : '';
      const dosageForm = body?.dosageForm ? String(body.dosageForm).trim() : '';
      const rawBrandId = Number(body?.brandId);
      const brandId =
        body?.brandId !== null &&
        body?.brandId !== undefined &&
        Number.isFinite(rawBrandId)
          ? rawBrandId
          : null;

      const rawLat = body?.lat ?? body?.patientLat;
      const rawLng = body?.lng ?? body?.patientLng;
      const patientLat =
        rawLat !== null &&
        rawLat !== undefined &&
        rawLat !== '' &&
        Number.isFinite(Number(rawLat))
          ? Number(rawLat)
          : null;
      const patientLng =
        rawLng !== null &&
        rawLng !== undefined &&
        rawLng !== '' &&
        Number.isFinite(Number(rawLng))
          ? Number(rawLng)
          : null;

      if (!brandName || pharmacyIds.length === 0) {
        return jsonNoStore(
          {
            error:
              'অনুগ্রহ করে ঔষধের নাম এবং অন্তত একটি ফার্মেসি নির্বাচন করুন (brandName and pharmacyId are required).',
          },
          400
        );
      }

      const results: PharmacyStockStatusRow[] = [];
      const cacheHits: PharmacyStockStatusRow[] = [];
      const livePings: PharmacyStockStatusRow[] = [];

      if (supabase) {
        // Strictly check live `is_open` status in `public.pharmacies` before pinging
        const { data: pharmRows, error: pharmErr } = await supabase
          .from('pharmacies')
          .select('id, is_open')
          .in('id', pharmacyIds);

        if (pharmErr) {
          console.error(
            '[pharmacy-radar] Failed to check pharmacy open status:',
            pharmErr
          );
          return jsonNoStore(
            { error: pharmErr.message || 'Failed to check pharmacy status.' },
            500
          );
        }

        const pharmById = new Map<string, boolean>();
        for (const pr of pharmRows || []) {
          pharmById.set(String(pr.id), Boolean(pr.is_open));
        }

        const openTargetIds: string[] = [];
        for (const pid of pharmacyIds) {
          if (!pharmById.has(pid)) {
            if (pharmacyIds.length === 1) {
              return jsonNoStore({ error: 'Pharmacy not found.' }, 404);
            }
            continue;
          }
          if (!pharmById.get(pid)) {
            if (pharmacyIds.length === 1) {
              return jsonNoStore({ error: 'PHARMACY_CLOSED' }, 400);
            }
            continue;
          }
          openTargetIds.push(pid);
        }

        if (openTargetIds.length === 0) {
          return jsonNoStore({ error: 'PHARMACY_CLOSED' }, 400);
        }

        for (const pharmacyId of openTargetIds) {
          let { data: rpcData, error: rpcErr } = await supabase.rpc(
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

          // If a synthetic/offline catalog brandId isn't present in `public.brands`,
          // retry with `p_brand_id: null` (name + strength snapshots remain authoritative).
          if (
            rpcErr &&
            rpcErr.code === '23503' &&
            String(rpcErr.message || '').includes('brand_id') &&
            brandId !== null
          ) {
            const retryRes = await supabase.rpc('ping_pharmacy_stock', {
              p_pharmacy_id: pharmacyId,
              p_brand_id: null,
              p_brand_name: brandName,
              p_generic_name: genericName,
              p_strength: strength,
              p_dosage_form: dosageForm,
              p_patient_lat: patientLat,
              p_patient_lng: patientLng,
            });
            rpcData = retryRes.data;
            rpcErr = retryRes.error;
          }

          if (rpcErr) {
            console.error(
              '[pharmacy-radar] ping_pharmacy_stock RPC failed:',
              {
                pharmacyId,
                brandName,
                strength,
                code: rpcErr.code,
                message: rpcErr.message,
                details: rpcErr.details,
              }
            );
            const isClientErr =
              rpcErr.message?.includes('PHARMACY_CLOSED') ||
              rpcErr.code === '22P02' ||
              rpcErr.code === '23503';
            return jsonNoStore(
              { error: rpcErr.message || 'Failed to ping pharmacy stock.' },
              isClientErr ? 400 : 500
            );
          }

          const rowCandidate = Array.isArray(rpcData) ? rpcData[0] : rpcData;
          if (!rowCandidate || !rowCandidate.id) {
            console.error(
              '[pharmacy-radar] ping_pharmacy_stock returned empty result:',
              { pharmacyId, brandName, rpcData }
            );
            return jsonNoStore(
              { error: 'Stock request did not return a valid status row.' },
              500
            );
          }

          const resolvedRow = rowCandidate as PharmacyStockStatusRow;
          stockStore.set(resolvedRow.id, resolvedRow);
          results.push(resolvedRow);
          if (resolvedRow.status !== 'PENDING') {
            cacheHits.push(resolvedRow);
          } else {
            livePings.push(resolvedRow);
          }
        }

        return jsonNoStore({
          stockStatus: results[0] ?? null,
          results,
          cacheHits,
          livePings,
        });
      }

      // Offline / no-Supabase fallback only
      const normTargetStrength = normalizeStrengthKey(strength);
      for (const pharmacyId of pharmacyIds) {
        const localPharm = pharmaciesStore.get(pharmacyId);
        if (localPharm && !localPharm.is_open) {
          if (pharmacyIds.length === 1) {
            return jsonNoStore({ error: 'PHARMACY_CLOSED' }, 400);
          }
          continue;
        }
        const existingLocal = Array.from(stockStore.values()).find(
          (r) =>
            r.pharmacy_id === pharmacyId &&
            r.brand_name_snapshot.trim().toLowerCase() ===
              brandName.toLowerCase() &&
            (!normTargetStrength ||
              !normalizeStrengthKey(r.strength_snapshot) ||
              normalizeStrengthKey(r.strength_snapshot) === normTargetStrength)
        );
        const evaluated = evaluateAntiSpamPing(
          existingLocal,
          {
            pharmacyId,
            brandId,
            brandName,
            genericName: genericName || null,
            strength,
            dosageForm: dosageForm || null,
            patientLat: patientLat ?? DEFAULT_PATIENT_COORDS.lat,
            patientLng: patientLng ?? DEFAULT_PATIENT_COORDS.lng,
          },
          nowMs
        );
        const resolvedRow = evaluated.row;
        stockStore.set(resolvedRow.id, resolvedRow);
        results.push(resolvedRow);
        if (evaluated.cacheHit || resolvedRow.status !== 'PENDING') {
          cacheHits.push(resolvedRow);
        } else {
          livePings.push(resolvedRow);
        }
      }

      return jsonNoStore({
        stockStatus: results[0] ?? null,
        results,
        cacheHits,
        livePings,
      });
    }

    // =========================================================================
    // 2. action: "PARTNER_RESPOND_BATCH" (Authorized via HttpOnly Cookie ONLY)
    // =========================================================================
    if (action === 'PARTNER_RESPOND_BATCH') {
      if (!verifyPartnerSameOriginOrAjax(req)) {
        return jsonNoStore({ error: 'Invalid request origin.' }, 403);
      }
      const session = await verifyPartnerSession();
      if (!session) {
        return jsonNoStore({ error: 'Unauthorized partner session.' }, 401);
      }

      const rawResponses = Array.isArray(body?.responses)
        ? body.responses.slice(0, 50)
        : [];
      const validResponses: Array<{
        requestId: string;
        newStatus: Exclude<PharmacyStockStatusType, 'PENDING'>;
      }> = [];

      for (const item of rawResponses) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const requestId = String(rec.requestId || '').trim();
        const newStatus = String(rec.newStatus || '').trim() as Exclude<
          PharmacyStockStatusType,
          'PENDING'
        >;
        if (
          requestId &&
          VALID_PARTNER_RESPONSE_STATUSES.includes(newStatus)
        ) {
          validResponses.push({ requestId, newStatus });
        }
      }

      if (validResponses.length === 0) {
        return jsonNoStore(
          { error: 'At least one valid response is required.' },
          400
        );
      }

      const updatedRows: PharmacyStockStatusRow[] = [];

      for (const item of validResponses) {
        const expiresIso = computeTtlExpiryIso(item.newStatus, nowMs);
        let updated: PharmacyStockStatusRow | null = null;

        if (supabase) {
          try {
            const { data, error } = await supabase
              .from('pharmacy_stock_status')
              .update({
                status: item.newStatus,
                updated_at: nowIso,
                expires_at: expiresIso,
              })
              .eq('id', item.requestId)
              .eq('pharmacy_id', session.pharmacyId)
              .select(STOCK_STATUS_COLUMNS)
              .maybeSingle();

            if (!error && data) {
              updated = data as PharmacyStockStatusRow;
            }
          } catch {
            // Fall through to local store
          }
        }

        if (!updated) {
          const existingReq = stockStore.get(item.requestId);
          if (existingReq && existingReq.pharmacy_id !== session.pharmacyId) {
            continue;
          }
          updated = existingReq
            ? {
                ...existingReq,
                status: item.newStatus,
                updated_at: nowIso,
                expires_at: expiresIso,
              }
            : {
                id: item.requestId,
                pharmacy_id: session.pharmacyId,
                brand_id: null,
                brand_name_snapshot: 'Medicine',
                generic_name_snapshot: null,
                strength_snapshot: '',
                dosage_form_snapshot: null,
                status: item.newStatus,
                batch_id: null,
                patient_lat: DEFAULT_PATIENT_COORDS.lat,
                patient_lng: DEFAULT_PATIENT_COORDS.lng,
                updated_at: nowIso,
                expires_at: expiresIso,
              };
        }

        stockStore.set(updated.id, updated);
        updatedRows.push(updated);
      }

      if (
        updatedRows.length > 0 &&
        isAnalyticsConsentAllowed(req, body as Record<string, unknown>)
      ) {
        for (const row of updatedRows) {
          trackStockEvent({
            division: session.division,
            areaName: session.areaName,
            brandName: row.brand_name_snapshot,
            genericName: row.generic_name_snapshot,
            strength: row.strength_snapshot,
            stockStatus: row.status,
          });
        }
      }

      return jsonNoStore({
        rows: updatedRows,
        stockStatuses: updatedRows,
      });
    }

    // =========================================================================
    // 3. action: "PARTNER_RESPOND" (Authorized via HttpOnly Cookie ONLY)
    // =========================================================================
    if (action === 'PARTNER_RESPOND') {
      if (!verifyPartnerSameOriginOrAjax(req)) {
        return jsonNoStore({ error: 'Invalid request origin.' }, 403);
      }
      const session = await verifyPartnerSession();
      if (!session) {
        return jsonNoStore({ error: 'Unauthorized partner session.' }, 401);
      }

      const requestId = String(body.requestId || '').trim();
      const newStatus = String(
        body.newStatus || ''
      ).trim() as PharmacyStockStatusType;

      if (!requestId || !VALID_STOCK_STATUSES.includes(newStatus)) {
        return jsonNoStore({ error: 'Invalid requestId or newStatus.' }, 400);
      }

      const expiresIso = computeTtlExpiryIso(newStatus, nowMs);
      let updatedRow: PharmacyStockStatusRow | null = null;

      if (supabase) {
        try {
          const { data, error } = await supabase
            .from('pharmacy_stock_status')
            .update({
              status: newStatus,
              updated_at: nowIso,
              expires_at: expiresIso,
            })
            .eq('id', requestId)
            .eq('pharmacy_id', session.pharmacyId)
            .select(STOCK_STATUS_COLUMNS)
            .maybeSingle();

          if (!error && data) {
            updatedRow = data as PharmacyStockStatusRow;
          }
        } catch {
          // Fall through
        }
      }

      if (!updatedRow) {
        const existingReq = stockStore.get(requestId);
        if (existingReq && existingReq.pharmacy_id !== session.pharmacyId) {
          return jsonNoStore({ error: 'Forbidden.' }, 403);
        }
        updatedRow = existingReq
          ? {
              ...existingReq,
              status: newStatus,
              updated_at: nowIso,
              expires_at: expiresIso,
            }
          : {
              id: requestId,
              pharmacy_id: session.pharmacyId,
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

      if (isAnalyticsConsentAllowed(req, body as Record<string, unknown>)) {
        trackStockEvent({
          division: session.division,
          areaName: session.areaName,
          brandName: updatedRow.brand_name_snapshot,
          genericName: updatedRow.generic_name_snapshot,
          strength: updatedRow.strength_snapshot,
          stockStatus: updatedRow.status,
        });
      }

      return jsonNoStore({ stockStatus: updatedRow });
    }

    // =========================================================================
    // 4. action: "PARTNER_TOGGLE_OPEN" (Authorized via HttpOnly Cookie ONLY)
    // =========================================================================
    if (action === 'PARTNER_TOGGLE_OPEN') {
      if (!verifyPartnerSameOriginOrAjax(req)) {
        return jsonNoStore({ error: 'Invalid request origin.' }, 403);
      }
      const session = await verifyPartnerSession();
      if (!session) {
        return jsonNoStore({ error: 'Unauthorized partner session.' }, 401);
      }

      const isOpen = Boolean(body.isOpen);
      const hasCoords =
        typeof body.lat === 'number' &&
        Number.isFinite(body.lat) &&
        typeof body.lng === 'number' &&
        Number.isFinite(body.lng);

      const updateFields: Record<string, unknown> = { is_open: isOpen };
      if (hasCoords) {
        updateFields.lat = Number(body.lat);
        updateFields.lng = Number(body.lng);
        updateFields.is_claimed = true;
      }

      if (supabase) {
        try {
          const { data: updatedDb, error } = await supabase
            .from('pharmacies')
            .update(updateFields)
            .eq('id', session.pharmacyId)
            .select(PUBLIC_PHARMACY_COLUMNS)
            .maybeSingle();

          if (!error && updatedDb) {
            const safe = sanitizePatientPharmacyRow(updatedDb);
            const existing = pharmaciesStore.get(safe.id);
            pharmaciesStore.set(safe.id, {
              ...safe,
              secret_pin: existing?.secret_pin || '',
              created_at: existing?.created_at || nowIso,
            });
            return jsonNoStore({ pharmacy: safe });
          }
        } catch {
          // Fall through to in-memory update
        }
      }

      const existingLocal = pharmaciesStore.get(session.pharmacyId);
      if (existingLocal) {
        const nextLocal = {
          ...existingLocal,
          is_open: isOpen,
          ...(hasCoords
            ? { lat: Number(body.lat), lng: Number(body.lng), is_claimed: true }
            : {}),
        };
        pharmaciesStore.set(nextLocal.id, nextLocal);
        return jsonNoStore({ pharmacy: sanitizePatientPharmacyRow(nextLocal) });
      }

      return jsonNoStore({
        pharmacy: {
          id: session.pharmacyId,
          partner_code: session.partnerCode,
          name: session.shopName,
          owner_name: null,
          phone: null,
          address: session.areaName,
          lat: hasCoords ? Number(body.lat) : DEFAULT_PATIENT_COORDS.lat,
          lng: hasCoords ? Number(body.lng) : DEFAULT_PATIENT_COORDS.lng,
          is_claimed: true,
          is_open: isOpen,
        },
      });
    }

    return jsonNoStore({ error: `Unsupported action: ${action}` }, 400);
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Internal pharmacy radar error';
    return jsonNoStore({ error: message }, 500);
  }
}
