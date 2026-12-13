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

function pinLockedShopFirst<
  T extends PublicPharmacy & { distance_meters: number; isLockedShop?: boolean },
>(
  list: T[],
  allCandidates: PublicPharmacy[],
  lockedShopCode: string,
  lat: number,
  lng: number,
  buildLockedItem: (shop: PublicPharmacy, distanceMeters: number) => T
): T[] {
  if (!lockedShopCode) return list;
  const targetCode = lockedShopCode.trim().toUpperCase();
  const idx = list.findIndex(
    (p) => p.partner_code.toUpperCase() === targetCode
  );
  if (idx >= 0) {
    const pinned = { ...list[idx], isLockedShop: true };
    return [pinned, ...list.filter((_, i) => i !== idx)];
  }
  const found = allCandidates.find(
    (p) => p.partner_code.toUpperCase() === targetCode
  );
  if (!found) return list;
  const dist = computeHaversineDistanceMeters(lat, lng, found.lat, found.lng);
  return [buildLockedItem(found, dist), ...list];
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
      // Security rule: NEVER select secret_pin
      const { data, error } = await supabase
        .from('pharmacies')
        .select(PUBLIC_PHARMACY_COLUMNS)
        .eq('is_open', true);

      if (!error && Array.isArray(data) && data.length > 0) {
        for (const row of data) {
          const safe = sanitizePatientPharmacyRow(row);
          merged.set(safe.id, safe);
          const existing = pharmaciesStore.get(safe.id);
          pharmaciesStore.set(safe.id, {
            ...safe,
            secret_pin: existing?.secret_pin || '',
            created_at: existing?.created_at || nowIso,
          });
        }
      }

      // If lockedShopCode was requested and not in open list, fetch it directly
      if (
        lockedShopCode &&
        !Array.from(merged.values()).some(
          (p) => p.partner_code.toUpperCase() === lockedShopCode.toUpperCase()
        )
      ) {
        const { data: lockedRow } = await supabase
          .from('pharmacies')
          .select(PUBLIC_PHARMACY_COLUMNS)
          .ilike('partner_code', lockedShopCode)
          .maybeSingle();

        if (lockedRow && lockedRow.id) {
          const safe = sanitizePatientPharmacyRow(lockedRow);
          merged.set(safe.id, safe);
        }
      }
    } catch {
      // Fall back to in-memory verified pharmacies
    }
  }

  for (const p of pharmaciesStore.values()) {
    const isLockedMatch =
      Boolean(lockedShopCode) &&
      p.partner_code.toUpperCase() === lockedShopCode!.toUpperCase();
    if ((p.is_open || isLockedMatch) && !merged.has(p.id)) {
      // Avoid duplicating partner_code if DB has a real UUID for the same partner_code (e.g. NDX-DEMO)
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
      return NextResponse.json({ error: 'Hold not found.' }, { status: 404 });
    }
    return NextResponse.json(
      { hold },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // 2) Authenticated Partner Counter Queue Lookup (`GET /api/pharmacy-radar?pharmacyId=...`)
  const partnerPharmacyId = (sp.get('pharmacyId') || '').trim();
  if (partnerPharmacyId) {
    const session = await verifyPartnerSession();
    if (!session || session.pharmacyId !== partnerPharmacyId) {
      return NextResponse.json(
        { error: 'Unauthorized partner session.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    let rows: PharmacyStockStatusRow[] = [];
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('pharmacy_stock_status')
          .select(STOCK_STATUS_COLUMNS)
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

    const mergedMap = new Map<string, PharmacyStockStatusRow>();
    for (const r of rows) mergedMap.set(r.id, r);
    for (const r of stockStore.values()) {
      if (
        r.pharmacy_id === partnerPharmacyId &&
        new Date(r.expires_at).getTime() > nowMs &&
        !mergedMap.has(r.id)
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

    return NextResponse.json(
      {
        pharmacy: localPharm ? sanitizePatientPharmacyRow(localPharm) : null,
        rows: activeRows,
        incomingRequests,
        cachedResponses,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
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

  const candidatePharmacies = await fetchAllOpenCandidatePharmacies(
    supabase,
    nowIso,
    lockedShopCode
  );

  const {
    pharmacies: rawNearby,
    outsideRadiusFallback,
    effectiveRadiusKm,
    autoExpandedRadius,
  } = filterNearbyPharmaciesWithFallback(
    candidatePharmacies,
    lat,
    lng,
    radiusKm
  );

  // Ensure lockedShopCode is pinned first, and when outsideRadiusFallback is true include NDX-DEMO if present
  let nearbyPharmacies = pinLockedShopFirst(
    rawNearby.map((p) => ({ ...p, isLockedShop: false as boolean })),
    candidatePharmacies,
    lockedShopCode,
    lat,
    lng,
    (shop, distanceMeters) => ({
      ...sanitizePatientPharmacyRow(shop),
      distance_meters: distanceMeters,
      isLockedShop: true,
    })
  );

  // Always make sure NDX-DEMO is surfaced when outsideRadiusFallback triggers or in showcase mode
  if (
    (!brandName || outsideRadiusFallback) &&
    !nearbyPharmacies.some(
      (p) => p.partner_code.toUpperCase() === 'NDX-DEMO'
    )
  ) {
    const demoShop = candidatePharmacies.find(
      (p) => p.partner_code.toUpperCase() === 'NDX-DEMO'
    );
    if (demoShop) {
      nearbyPharmacies = [
        ...nearbyPharmacies,
        {
          ...sanitizePatientPharmacyRow(demoShop),
          distance_meters: computeHaversineDistanceMeters(
            lat,
            lng,
            demoShop.lat,
            demoShop.lng
          ),
          isLockedShop: lockedShopCode === 'NDX-DEMO',
        },
      ];
    }
  }

  const pharmacyIds = nearbyPharmacies.map((p) => p.id);
  const allActiveRowsById = new Map<string, PharmacyStockStatusRow>();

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
        for (const row of statusRows as PharmacyStockStatusRow[]) {
          stockStore.set(row.id, row);
          allActiveRowsById.set(row.id, row);
        }
      }
    } catch {
      // Fall through to in-memory active rows
    }
  }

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

  const enrichedPharmacies: RadarPharmacyItem[] = nearbyPharmacies.map((p) => {
    const samples = samplesByPharmacy.get(p.id) || [];
    return {
      ...sanitizePatientPharmacyRow(p),
      distance_meters: p.distance_meters,
      isLockedShop: Boolean(p.isLockedShop),
      activeStockCount: samples.length,
      sampleInStockMedicines: samples.slice(0, 8),
      stock_status: stockByPharmacyId.get(p.id) || null,
    };
  });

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
        return NextResponse.json(
          {
            error:
              'অনুগ্রহ করে অন্তত একটি ঔষধ নির্বাচন করুন (Please provide at least one medicine).',
          },
          { status: 400 }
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

      const candidatePharmacies = await fetchAllOpenCandidatePharmacies(
        supabase,
        nowIso,
        lockedShopCode
      );

      const {
        pharmacies: rawNearby,
        outsideRadiusFallback,
        effectiveRadiusKm,
        autoExpandedRadius,
      } = filterNearbyPharmaciesWithFallback(
        candidatePharmacies,
        lat,
        lng,
        radiusKm
      );

      const nearbyWithPin = pinLockedShopFirst(
        rawNearby
          .slice(0, 10)
          .map((p) => ({ ...p, isLockedShop: false as boolean })),
        candidatePharmacies,
        lockedShopCode,
        lat,
        lng,
        (shop, distanceMeters) => ({
          ...sanitizePatientPharmacyRow(shop),
          distance_meters: distanceMeters,
          isLockedShop: true,
        })
      ).slice(0, 10);

      const pharmacyIds = nearbyWithPin.map((p) => p.id);
      const activeRowsById = new Map<string, PharmacyStockStatusRow>();

      if (supabase && pharmacyIds.length > 0) {
        try {
          const { data: statusRows, error: statusErr } = await supabase
            .from('pharmacy_stock_status')
            .select(STOCK_STATUS_COLUMNS)
            .in('pharmacy_id', pharmacyIds)
            .gt('expires_at', nowIso);

          if (!statusErr && Array.isArray(statusRows)) {
            for (const row of statusRows as PharmacyStockStatusRow[]) {
              stockStore.set(row.id, row);
              activeRowsById.set(row.id, row);
            }
          }
        } catch {
          // Fall through
        }
      }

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

      const activeRows = Array.from(activeRowsById.values());
      const enrichedBatchPharmacies: BatchRadarPharmacyItem[] =
        nearbyWithPin.map((p) => ({
          ...sanitizePatientPharmacyRow(p),
          distance_meters: p.distance_meters,
          isLockedShop: Boolean(p.isLockedShop),
          medicineStatuses: buildPharmacyMedicineStatuses(
            p.id,
            medicines,
            activeRows,
            nowMs
          ),
        }));

      const ranked = rankBatchPharmacies(enrichedBatchPharmacies, medicines);
      // Keep locked shop pinned first even after ranking
      const finalPharmacies = lockedShopCode
        ? [
            ...ranked.filter((p) => p.isLockedShop),
            ...ranked.filter((p) => !p.isLockedShop),
          ]
        : ranked;

      const areaNames = resolveAreaNameFromCoords(lat, lng);
      return NextResponse.json({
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
        return NextResponse.json(
          {
            error:
              'অনুগ্রহ করে অন্তত একটি ঔষধ ও ফার্মেসি নির্বাচন করুন (pharmacyIds and medicines are required).',
          },
          { status: 400 }
        );
      }

      let returnedRows: PharmacyStockStatusRow[] = [];

      if (supabase) {
        try {
          const rpcMedicinesPayload = medicines.map((m) => ({
            brand_id: m.brandId ?? null,
            brand_name: m.brandName,
            generic_name: m.genericName || null,
            strength: m.strength || '',
            dosage_form: m.dosageForm || 'Tablet',
          }));

          const { data: rpcData, error: rpcErr } = await supabase.rpc(
            'ping_pharmacy_stock_batch',
            {
              p_pharmacy_ids: pharmacyIds,
              p_medicines: rpcMedicinesPayload,
              p_patient_lat: patientLat,
              p_patient_lng: patientLng,
              p_batch_id: batchId,
            }
          );

          if (!rpcErr && Array.isArray(rpcData) && rpcData.length > 0) {
            returnedRows = (rpcData as PharmacyStockStatusRow[]).map((row) => ({
              ...row,
              batch_id: row.batch_id ?? batchId,
            }));
            for (const row of returnedRows) {
              stockStore.set(row.id, row);
            }
          }
        } catch {
          // Fall through
        }
      }

      if (returnedRows.length === 0) {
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

      return NextResponse.json({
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
        return NextResponse.json(
          { error: 'Pharmacy and medicine name are required to place a hold.' },
          { status: 400 }
        );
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
          }
        } catch {
          // Fall through to direct table insert
        }

        if (!createdHold) {
          try {
            const pickupCode = generateHoldPickupCode();
            const expiresAt = new Date(nowMs + 30 * 60 * 1000).toISOString();
            const { data: insData, error: insErr } = await supabase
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

            if (!insErr && insData) {
              const raw = insData as Record<string, unknown>;
              const qty = Number(
                raw.quantity ?? raw.quantity_requested ?? quantity
              );
              createdHold = {
                ...(raw as unknown as StockHoldRow),
                quantity: Number.isFinite(qty) && qty > 0 ? qty : quantity,
              };
            }
          } catch {
            // Fall through to in-memory hold store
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
      return NextResponse.json(
        { hold: createdHold },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // =========================================================================
    // 1. action: "PING_STOCK"
    // =========================================================================
    if (action === 'PING_STOCK') {
      const pharmacyIds: string[] = Array.isArray(body.pharmacyIds)
        ? body.pharmacyIds.map(String).filter(Boolean).slice(0, 12)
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
      const normTargetStrength = normalizeStrengthKey(strength);

      for (const pharmacyId of pharmacyIds) {
        let resolvedRow: PharmacyStockStatusRow | null = null;
        let wasCacheHit = false;

        const existingLocal = Array.from(stockStore.values()).find(
          (r) =>
            r.pharmacy_id === pharmacyId &&
            r.brand_name_snapshot.trim().toLowerCase() ===
              brandName.toLowerCase() &&
            (!normTargetStrength ||
              !normalizeStrengthKey(r.strength_snapshot) ||
              normalizeStrengthKey(r.strength_snapshot) === normTargetStrength)
        );

        if (
          existingLocal &&
          existingLocal.status !== 'PENDING' &&
          new Date(existingLocal.expires_at).getTime() > nowMs
        ) {
          resolvedRow = existingLocal;
          wasCacheHit = true;
        }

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
            // Fall through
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
    // 2. action: "PARTNER_RESPOND_BATCH" (Authorized via HttpOnly Cookie ONLY)
    // =========================================================================
    if (action === 'PARTNER_RESPOND_BATCH') {
      if (!verifyPartnerSameOriginOrAjax(req)) {
        return NextResponse.json(
          { error: 'Invalid request origin.' },
          { status: 403 }
        );
      }
      const session = await verifyPartnerSession();
      if (!session) {
        return NextResponse.json(
          { error: 'Unauthorized partner session.' },
          { status: 401 }
        );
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
        return NextResponse.json(
          { error: 'At least one valid response is required.' },
          { status: 400 }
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

      return NextResponse.json(
        {
          rows: updatedRows,
          stockStatuses: updatedRows,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // =========================================================================
    // 3. action: "PARTNER_RESPOND" (Authorized via HttpOnly Cookie ONLY)
    // =========================================================================
    if (action === 'PARTNER_RESPOND') {
      if (!verifyPartnerSameOriginOrAjax(req)) {
        return NextResponse.json(
          { error: 'Invalid request origin.' },
          { status: 403 }
        );
      }
      const session = await verifyPartnerSession();
      if (!session) {
        return NextResponse.json(
          { error: 'Unauthorized partner session.' },
          { status: 401 }
        );
      }

      const requestId = String(body.requestId || '').trim();
      const newStatus = String(
        body.newStatus || ''
      ).trim() as PharmacyStockStatusType;

      if (!requestId || !VALID_STOCK_STATUSES.includes(newStatus)) {
        return NextResponse.json(
          { error: 'Invalid requestId or newStatus.' },
          { status: 400 }
        );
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
          return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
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

      return NextResponse.json(
        { stockStatus: updatedRow },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // =========================================================================
    // 4. action: "PARTNER_TOGGLE_OPEN" (Authorized via HttpOnly Cookie ONLY)
    // =========================================================================
    if (action === 'PARTNER_TOGGLE_OPEN') {
      if (!verifyPartnerSameOriginOrAjax(req)) {
        return NextResponse.json(
          { error: 'Invalid request origin.' },
          { status: 403 }
        );
      }
      const session = await verifyPartnerSession();
      if (!session) {
        return NextResponse.json(
          { error: 'Unauthorized partner session.' },
          { status: 401 }
        );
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
            return NextResponse.json(
              { pharmacy: safe },
              { headers: { 'Cache-Control': 'no-store' } }
            );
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
        return NextResponse.json(
          { pharmacy: sanitizePatientPharmacyRow(nextLocal) },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }

      return NextResponse.json(
        {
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
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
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
