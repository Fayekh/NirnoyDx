import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  DEFAULT_PATIENT_COORDS,
  buildPharmacyMedicineStatuses,
  computeTtlExpiryIso,
  ensureDynamicRadiusPharmaciesAroundCoords,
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
} from '@/lib/pharmacy-radar-engine';
import {
  isAnalyticsConsentAllowed,
  resolvePharmacyCoarseLocation,
  trackStockEvent,
} from '@/lib/analytics-ingest';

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
      strength: rec.strength
        ? String(rec.strength).trim().slice(0, 50)
        : '',
      dosageForm: rec.dosageForm
        ? String(rec.dosageForm).trim().slice(0, 50)
        : undefined,
    });
    if (cleaned.length >= 15) break;
  }
  return cleaned;
}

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
          .select(STOCK_STATUS_COLUMNS)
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
    // 0A. action: "LOOKUP_BATCH" (Prescription-Wide Multi-Medicine Stock Lookup)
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
      const nowIso = new Date(nowMs).toISOString();

      let dbPharmacies: PublicPharmacy[] = [];
      if (supabase) {
        try {
          // Security rule: NEVER select secret_pin
          const { data, error } = await supabase
            .from('pharmacies')
            .select(PUBLIC_PHARMACY_COLUMNS)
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

      // Cap batch lookup at 10 pharmacies
      const nearbyPharmacies = rawNearby.slice(0, 10);
      const pharmacyIds = nearbyPharmacies.map((p) => p.id);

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
          // Fall through to in-memory active rows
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
        nearbyPharmacies.map((p) => {
          const medicineStatuses = buildPharmacyMedicineStatuses(
            p.id,
            medicines,
            activeRows,
            nowMs
          );
          return {
            ...sanitizePatientPharmacyRow(p),
            distance_meters: p.distance_meters,
            medicineStatuses,
          };
        });

      const rankedPharmacies = rankBatchPharmacies(
        enrichedBatchPharmacies,
        medicines
      );
      const areaNames = resolveAreaNameFromCoords(lat, lng);

      return NextResponse.json({
        pharmacies: rankedPharmacies,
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
    // 0B. action: "PING_BATCH" (Prescription-Wide Multi-Medicine Stock Ping)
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

      // 1. Try live Supabase RPC `ping_pharmacy_stock_batch`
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
          // Fall through to deterministic anti-spam batch evaluation
        }
      }

      // 2. Fallback / ensure every requested (pharmacy, medicine) pair is covered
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
    // 0C. action: "PARTNER_RESPOND_BATCH" (Shopkeeper 1-Tap Batch Reply)
    // =========================================================================
    if (action === 'PARTNER_RESPOND_BATCH') {
      const partnerCode = String(body?.partnerCode || '')
        .trim()
        .toUpperCase();
      const secretPin = String(body?.secretPin || '').trim();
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

      if (!partnerCode || !secretPin || validResponses.length === 0) {
        return NextResponse.json(
          {
            error:
              'অবৈধ রিকোয়েস্ট তথ্য (Missing responses, partnerCode, or secretPin).',
          },
          { status: 400 }
        );
      }

      let updatedRows: PharmacyStockStatusRow[] = [];

      if (supabase) {
        try {
          const { data: rpcData, error: rpcErr } = await supabase.rpc(
            'respond_pharmacy_stock_batch',
            {
              p_responses: validResponses.map((r) => ({
                request_id: r.requestId,
                new_status: r.newStatus,
              })),
              p_partner_code: partnerCode,
              p_secret_pin: secretPin,
            }
          );

          if (!rpcErr && Array.isArray(rpcData) && rpcData.length > 0) {
            updatedRows = rpcData as PharmacyStockStatusRow[];
            for (const row of updatedRows) {
              stockStore.set(row.id, row);
            }
          }
        } catch {
          // Fall through to local verified partner update
        }
      }

      if (updatedRows.length === 0) {
        // Verify partner credentials server-side
        let verifiedPharmacyId: string | null = null;
        const matchedPartner = Array.from(pharmaciesStore.values()).find(
          (p) =>
            p.partner_code.toUpperCase() === partnerCode &&
            p.secret_pin === secretPin
        );

        if (matchedPartner) {
          verifiedPharmacyId = matchedPartner.id;
        } else if (supabase) {
          try {
            const { data: verifiedRow } = await supabase
              .from('pharmacies')
              .select('id')
              .ilike('partner_code', partnerCode)
              .eq('secret_pin', secretPin)
              .maybeSingle();
            if (verifiedRow?.id) {
              verifiedPharmacyId = String(verifiedRow.id);
            }
          } catch {
            // Keep null
          }
        }

        if (!verifiedPharmacyId) {
          return NextResponse.json(
            {
              error:
                'অননুমোদিত পার্টনার পিন বা আইডি (Unauthorized partner credentials).',
            },
            { status: 401 }
          );
        }

        const nowIso = new Date(nowMs).toISOString();
        for (const item of validResponses) {
          const existingReq = stockStore.get(item.requestId);
          if (existingReq && existingReq.pharmacy_id !== verifiedPharmacyId) {
            continue;
          }
          const expiresIso = computeTtlExpiryIso(item.newStatus, nowMs);
          const nextRow: PharmacyStockStatusRow = existingReq
            ? {
                ...existingReq,
                status: item.newStatus,
                updated_at: nowIso,
                expires_at: expiresIso,
              }
            : {
                id: item.requestId,
                pharmacy_id: verifiedPharmacyId,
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
          stockStore.set(nextRow.id, nextRow);
          updatedRows.push(nextRow);
        }
      }

      if (
        updatedRows.length > 0 &&
        isAnalyticsConsentAllowed(req, body as Record<string, unknown>)
      ) {
        const partnerPharm =
          Array.from(pharmaciesStore.values()).find(
            (p) => p.partner_code.toUpperCase() === partnerCode
          ) ||
          (updatedRows[0]?.pharmacy_id
            ? pharmaciesStore.get(updatedRows[0].pharmacy_id)
            : undefined);
        const pharmLoc = resolvePharmacyCoarseLocation(
          partnerPharm
            ? {
                address: partnerPharm.address,
                lat: partnerPharm.lat,
                lng: partnerPharm.lng,
              }
            : undefined
        );
        for (const row of updatedRows) {
          trackStockEvent({
            division: pharmLoc.division,
            areaName: pharmLoc.areaName,
            brandName: row.brand_name_snapshot,
            genericName: row.generic_name_snapshot,
            strength: row.strength_snapshot,
            stockStatus: row.status,
          });
        }
      }

      return NextResponse.json({
        rows: updatedRows,
        stockStatuses: updatedRows,
      });
    }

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

      if (
        updatedRow &&
        isAnalyticsConsentAllowed(req, body as Record<string, unknown>)
      ) {
        const partnerPharm =
          matchedPartner ||
          (updatedRow.pharmacy_id
            ? pharmaciesStore.get(updatedRow.pharmacy_id)
            : undefined);
        const pharmLoc = resolvePharmacyCoarseLocation(
          partnerPharm
            ? {
                address: partnerPharm.address,
                lat: partnerPharm.lat,
                lng: partnerPharm.lng,
              }
            : undefined
        );
        trackStockEvent({
          division: pharmLoc.division,
          areaName: pharmLoc.areaName,
          brandName: updatedRow.brand_name_snapshot,
          genericName: updatedRow.generic_name_snapshot,
          strength: updatedRow.strength_snapshot,
          stockStatus: updatedRow.status,
        });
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
