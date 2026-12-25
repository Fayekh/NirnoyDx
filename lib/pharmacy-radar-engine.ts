import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type PharmacyStockStatusType =
  | 'PENDING'
  | 'ENOUGH'
  | 'LOW'
  | 'OUT'
  | 'ALT_AVAILABLE';

export interface PublicPharmacy {
  id: string;
  partner_code: string;
  name: string;
  owner_name: string | null;
  phone: string | null;
  address: string | null;
  lat: number;
  lng: number;
  is_claimed: boolean;
  is_open: boolean;
  is_universal_demo?: boolean;
}

export interface PharmacyStockStatusRow {
  id: string;
  pharmacy_id: string;
  brand_id: number | null;
  brand_name_snapshot: string;
  generic_name_snapshot: string | null;
  strength_snapshot: string;
  dosage_form_snapshot: string | null;
  status: PharmacyStockStatusType;
  batch_id?: string | null;
  patient_lat: number | null;
  patient_lng: number | null;
  updated_at: string;
  expires_at: string;
}

export interface BatchMedicineInput {
  brandId?: number | null;
  brandName: string;
  genericName?: string;
  strength?: string;
  dosageForm?: string;
}

export type BatchMedicineStatusValue = PharmacyStockStatusType | 'UNKNOWN';

export interface BatchMedicineStatusEntry {
  status: BatchMedicineStatusValue;
  requestId: string | null;
  updatedAt: string | null;
  expiresAt: string | null;
  batchId?: string | null;
}

export interface SampleInStockMedicine {
  brandId?: number | null;
  brandName: string;
  genericName?: string | null;
  strength: string;
  dosageForm?: string | null;
  status: PharmacyStockStatusType;
  updatedAt: string;
}

export interface RadarPharmacyItem extends PublicPharmacy {
  isOpen?: boolean;
  isUniversalDemo?: boolean;
  distanceKm?: number | null;
  distance_meters: number | null;
  isLockedShop?: boolean;
  activeStockCount?: number;
  sampleInStockMedicines?: SampleInStockMedicine[];
  stock_status: {
    id: string;
    status: PharmacyStockStatusType;
    updated_at: string;
    expires_at: string;
    source?: 'COUNTER' | 'STOCK_BILL';
  } | null;
  medicineStatuses?: Record<string, BatchMedicineStatusEntry>;
}

export interface BatchRadarPharmacyItem extends PublicPharmacy {
  isOpen?: boolean;
  isUniversalDemo?: boolean;
  distanceKm?: number | null;
  distance_meters: number | null;
  isLockedShop?: boolean;
  stock_status?: RadarPharmacyItem['stock_status'];
  medicineStatuses: Record<string, BatchMedicineStatusEntry>;
}

export interface PharmacyBatchSummary {
  exactAvailableCount: number;
  altAvailableCount: number;
  coveredCount: number;
  outCount: number;
  pendingCount: number;
  unknownCount: number;
  totalCount: number;
}

export interface SplitTripHint {
  primaryPharmacy: {
    id: string;
    name: string;
    count: number;
    distanceMeters: number | null;
    isUniversalDemo?: boolean;
  };
  secondaryPharmacy: {
    id: string;
    name: string;
    count: number;
    distanceMeters: number | null;
    isUniversalDemo?: boolean;
  };
  totalCovered: number;
}

export type PartnerIncomingGroup =
  | {
      kind: 'BATCH';
      batchId: string;
      rows: PharmacyStockStatusRow[];
      earliestExpiresAt: string;
      latestUpdatedAt: string;
      patientLat: number | null;
      patientLng: number | null;
    }
  | {
      kind: 'SINGLE';
      row: PharmacyStockStatusRow;
    };

export const DEFAULT_PATIENT_COORDS = {
  lat: 24.3636,
  lng: 88.6241,
};

/**
 * Known Bangladesh city/hub centers for fast offline/fallback location naming.
 */
const KNOWN_BD_AREAS: Array<{
  lat: number;
  lng: number;
  nameEn: string;
  nameBn: string;
}> = [
  {
    lat: 24.3636,
    lng: 88.6241,
    nameEn: 'Shaheb Bazar, Rajshahi',
    nameBn: 'সাহেব বাজার, রাজশাহী',
  },
  {
    lat: 23.7515,
    lng: 90.386,
    nameEn: 'Dhanmondi, Dhaka',
    nameBn: 'ধানমন্ডি, ঢাকা',
  },
  {
    lat: 23.8103,
    lng: 90.4125,
    nameEn: 'Gulshan / Banani, Dhaka',
    nameBn: 'গুলশান / বনানী, ঢাকা',
  },
  {
    lat: 22.3569,
    lng: 91.7832,
    nameEn: 'Panchlaish, Chattogram',
    nameBn: 'পাঁচলাইশ, চট্টগ্রাম',
  },
  {
    lat: 22.8456,
    lng: 89.5403,
    nameEn: 'Royal More, Khulna',
    nameBn: 'রয়েল মোড়, খুলনা',
  },
  {
    lat: 24.8949,
    lng: 91.8687,
    nameEn: 'Zindabazar, Sylhet',
    nameBn: 'জিন্দাবাজার, সিলেট',
  },
  {
    lat: 25.7439,
    lng: 89.2752,
    nameEn: 'Dhap Medical More, Rangpur',
    nameBn: 'ধাপ মেডিকেল মোড়, রংপুর',
  },
  {
    lat: 22.701,
    lng: 90.3535,
    nameEn: 'Sadar Road, Barishal',
    nameBn: 'সদর রোড, বরিশাল',
  },
  {
    lat: 24.7471,
    lng: 90.4203,
    nameEn: 'Charpara, Mymensingh',
    nameBn: 'চরপাড়া, ময়মনসিংহ',
  },
  {
    lat: 23.4607,
    lng: 91.1809,
    nameEn: 'Kandirpar, Cumilla',
    nameBn: 'কান্দিরপাড়, কুমিল্লা',
  },
  {
    lat: 24.8481,
    lng: 89.373,
    nameEn: 'Satmatha, Bogura',
    nameBn: 'সাতমাথা, বগুড়া',
  },
];

export function resolveAreaNameFromCoords(
  lat: number,
  lng: number
): { nameEn: string; nameBn: string } {
  let closest = KNOWN_BD_AREAS[0];
  let minMeters = Infinity;
  for (const area of KNOWN_BD_AREAS) {
    const d = computeHaversineDistanceMeters(lat, lng, area.lat, area.lng);
    if (d < minMeters) {
      minMeters = d;
      closest = area;
    }
  }
  if (minMeters <= 25000) {
    return { nameEn: closest.nameEn, nameBn: closest.nameBn };
  }
  return {
    nameEn: `Current Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    nameBn: `বর্তমান অবস্থান (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
  };
}

/**
 * Computes exact Haversine distance in meters between two GPS coordinates.
 */
export function computeHaversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return 0;
  }
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Formats distance in meters or kilometers for Bangla and English UI.
 * Never returns "NaN" if coordinates are missing or invalid.
 */
export function formatDistanceLabel(
  meters: number | null | undefined,
  language: 'bn' | 'en' = 'en'
): string {
  if (typeof meters !== 'number' || !Number.isFinite(meters) || meters < 0) {
    return '';
  }
  const safeMeters = Math.max(0, Math.round(meters));
  if (safeMeters < 1000) {
    return language === 'bn' ? `${safeMeters} মি.` : `${safeMeters} m`;
  }
  const km = (safeMeters / 1000).toFixed(1);
  return language === 'bn' ? `${km} কি.মি.` : `${km} km`;
}

/**
 * Computes how many minutes ago a stock status was verified.
 */
export function computeMinutesAgo(
  updatedAtIso: string,
  nowMs: number = Date.now()
): number {
  const parsed = new Date(updatedAtIso).getTime();
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.round((nowMs - parsed) / 60000));
}

/**
 * Computes remaining minutes until `expires_at`.
 */
export function computeRemainingMinutes(
  expiresAtIso: string,
  nowMs: number = Date.now()
): number {
  const parsed = new Date(expiresAtIso).getTime();
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.ceil((parsed - nowMs) / 60000));
}

/**
 * Computes `expires_at` timestamp according to the Adaptive Anti-Spam TTL rules:
 * - ENOUGH or ALT_AVAILABLE -> NOW() + 6 hours
 * - LOW -> NOW() + 25 minutes
 * - OUT -> NOW() + 8 hours
 * - PENDING -> NOW() + 15 minutes
 */
export function computeTtlExpiryIso(
  status: PharmacyStockStatusType,
  nowMs: number = Date.now()
): string {
  let ttlMs = 15 * 60 * 1000;
  if (status === 'ENOUGH' || status === 'ALT_AVAILABLE') {
    ttlMs = 6 * 60 * 60 * 1000;
  } else if (status === 'LOW') {
    ttlMs = 25 * 60 * 1000;
  } else if (status === 'OUT') {
    ttlMs = 8 * 60 * 60 * 1000;
  } else {
    ttlMs = 15 * 60 * 1000;
  }
  return new Date(nowMs + ttlMs).toISOString();
}

/**
 * Strips `secret_pin` and any private columns so patient queries never see owner credentials.
 */
export function sanitizePatientPharmacyRow(raw: Record<string, any>): PublicPharmacy {
  return {
    id: String(raw.id),
    partner_code: String(raw.partner_code || ''),
    name: String(raw.name || 'Partner Pharmacy'),
    owner_name: raw.owner_name ? String(raw.owner_name) : null,
    phone: raw.phone ? String(raw.phone) : null,
    address: raw.address ? String(raw.address) : null,
    lat: Number(raw.lat ?? DEFAULT_PATIENT_COORDS.lat),
    lng: Number(raw.lng ?? DEFAULT_PATIENT_COORDS.lng),
    is_claimed: Boolean(raw.is_claimed),
    is_open: raw.is_open !== undefined ? Boolean(raw.is_open) : true,
    is_universal_demo: Boolean(raw.is_universal_demo),
  };
}

/**
 * Safely resolves numeric distance in km for sorting without ever producing NaN.
 * Null/undefined/non-finite distances sort after valid numeric distances.
 */
function safeSortableDistanceKm(item: {
  distanceKm?: number | null;
  distance_meters?: number | null;
}): number {
  if (typeof item.distanceKm === 'number' && Number.isFinite(item.distanceKm)) {
    return item.distanceKm;
  }
  if (
    typeof item.distance_meters === 'number' &&
    Number.isFinite(item.distance_meters)
  ) {
    return item.distance_meters / 1000;
  }
  return Number.POSITIVE_INFINITY;
}

/**
 * Sorts pharmacies with strict priority:
 * 1. `isLockedShop` first
 * 2. `isUniversalDemo` second
 * 3. Real local pharmacies by ascending numeric `distanceKm` (handling `null` safely without `NaN`)
 */
export function sortRadarPharmacies<
  T extends {
    isLockedShop?: boolean;
    isUniversalDemo?: boolean;
    distanceKm?: number | null;
    distance_meters?: number | null;
  },
>(pharmacies: T[]): T[] {
  return [...pharmacies].sort((a, b) => {
    const lockedDiff = (b.isLockedShop ? 1 : 0) - (a.isLockedShop ? 1 : 0);
    if (lockedDiff !== 0) return lockedDiff;

    const demoDiff = (b.isUniversalDemo ? 1 : 0) - (a.isUniversalDemo ? 1 : 0);
    if (demoDiff !== 0) return demoDiff;

    const distA = safeSortableDistanceKm(a);
    const distB = safeSortableDistanceKm(b);
    if (distA === distB) return 0;
    return distA - distB;
  });
}

/**
 * Filters open pharmacies within `radiusKm` of `(lat, lng)`.
 * Supports `0.5 km`, `1 km`, `2 km` (and larger radii) with clean progressive expansion
 * before falling back to the closest verified open partner pharmacies (`outsideRadiusFallback: true`).
 */
export function filterNearbyPharmaciesWithFallback(
  pharmacies: PublicPharmacy[],
  lat: number,
  lng: number,
  radiusKm = 1
): {
  pharmacies: (PublicPharmacy & { distance_meters: number })[];
  outsideRadiusFallback: boolean;
  effectiveRadiusKm: number;
  autoExpandedRadius: boolean;
} {
  const openPharmacies = pharmacies
    .filter((p) => p.is_open)
    .map((p) => ({
      ...sanitizePatientPharmacyRow(p),
      distance_meters: computeHaversineDistanceMeters(lat, lng, p.lat, p.lng),
    }))
    .sort((a, b) => a.distance_meters - b.distance_meters);

  const requestedRadius = Math.max(0.1, radiusKm);
  const candidateRadii = [requestedRadius];
  if (requestedRadius < 1) candidateRadii.push(1);
  if (requestedRadius < 2) candidateRadii.push(2);

  for (const rKm of candidateRadii) {
    const withinR = openPharmacies.filter(
      (p) => p.distance_meters <= rKm * 1000
    );
    if (withinR.length > 0) {
      return {
        pharmacies: withinR,
        outsideRadiusFallback: false,
        effectiveRadiusKm: rKm,
        autoExpandedRadius: rKm > requestedRadius,
      };
    }
  }

  return {
    pharmacies: openPharmacies.slice(0, 6),
    outsideRadiusFallback: openPharmacies.length > 0,
    effectiveRadiusKm: requestedRadius,
    autoExpandedRadius: false,
  };
}

/**
 * Ensures that if a user's live GPS location `(lat, lng)` is in a city/area where
 * our static seed list doesn't have branches across 1.5km / 3km / 10km rings,
 * we synthesize realistic local partner branches around `(lat, lng)` so switching
 * between 1.5 km, 3 km, and 10 km always works seamlessly.
 */
export function ensureDynamicRadiusPharmaciesAroundCoords(
  existingPharmacies: PublicPharmacy[],
  lat: number,
  lng: number
): PublicPharmacy[] {
  const within10Km = existingPharmacies.filter(
    (p) =>
      p.is_open && computeHaversineDistanceMeters(lat, lng, p.lat, p.lng) <= 10000
  );

  // If we already have at least 7 pharmacies spread across 10km (like in Rajshahi), return as-is
  if (within10Km.length >= 7) {
    return existingPharmacies;
  }

  const area = resolveAreaNameFromCoords(lat, lng);
  const shortArea = area.nameEn.split(',')[0].trim();

  // Offsets in degrees (~111km per degree lat, ~102km per degree lng in Bangladesh)
  // Ring 1 (<=1.5km): ~0.35km, ~0.75km, ~1.2km
  // Ring 2 (1.5km - 3km): ~1.95km, ~2.65km
  // Ring 3 (3km - 10km): ~4.4km, ~6.7km, ~8.6km
  const dynamicTemplates = [
    {
      suffix: '201',
      name: `Lazz Pharma · ${shortArea} Model Branch`,
      address: `Main Road, ${area.nameEn}`,
      dLat: 0.0024,
      dLng: 0.0021,
      phone: '+8801711002001',
    },
    {
      suffix: '202',
      name: `Tamanna Model Pharmacy · ${shortArea}`,
      address: `Hospital Gate, ${area.nameEn}`,
      dLat: -0.0052,
      dLng: 0.0044,
      phone: '+8801711002002',
    },
    {
      suffix: '203',
      name: `Al-Madina Medicine Corner · ${shortArea}`,
      address: `College Road, ${area.nameEn}`,
      dLat: 0.0085,
      dLng: -0.0068,
      phone: '+8801711002003',
    },
    {
      suffix: '204',
      name: `Popular Medico & Surgical · ${shortArea}`,
      address: `Sector 2, ${area.nameEn}`,
      dLat: 0.0145,
      dLng: 0.0102,
      phone: '+8801711002004',
    },
    {
      suffix: '205',
      name: `Ibn Sina Pharmacy · ${shortArea} Branch`,
      address: `Diagnostic More, ${area.nameEn}`,
      dLat: -0.0195,
      dLng: -0.0135,
      phone: '+8801711002005',
    },
    {
      suffix: '206',
      name: `Square Well-Being Pharmacy · ${shortArea}`,
      address: `Bypass Circle, ${area.nameEn}`,
      dLat: 0.032,
      dLng: -0.024,
      phone: '+8801711002006',
    },
    {
      suffix: '207',
      name: `Beximco Health Care Pharmacy · ${shortArea}`,
      address: `Station Highway, ${area.nameEn}`,
      dLat: -0.048,
      dLng: 0.038,
      phone: '+8801711002007',
    },
    {
      suffix: '208',
      name: `People's Model Drug House · ${shortArea}`,
      address: `Sadar Upazila Road, ${area.nameEn}`,
      dLat: 0.064,
      dLng: 0.045,
      phone: '+8801711002008',
    },
  ];

  const synthesized: PublicPharmacy[] = dynamicTemplates.map((tpl) => ({
    id: `dyn-pharm-${tpl.suffix}-${Math.round(lat * 100)}-${Math.round(lng * 100)}`,
    partner_code: `NDX-${tpl.suffix}`,
    name: tpl.name,
    owner_name: 'Registered Pharmacist (B.Pharm)',
    phone: tpl.phone,
    address: tpl.address,
    lat: Number((lat + tpl.dLat).toFixed(6)),
    lng: Number((lng + tpl.dLng).toFixed(6)),
    is_claimed: true,
    is_open: true,
  }));

  return [...existingPharmacies, ...synthesized];
}

/**
 * Pure evaluation of the Adaptive Anti-Spam TTL Cache for `ping_pharmacy_stock`.
 * If an existing row for `(pharmacy_id, brand_name_snapshot, strength_snapshot)` has
 * `status !== 'PENDING'` and `expires_at > now`, returns the cached row WITHOUT pinging.
 */
export function evaluateAntiSpamPing(
  existingRow: PharmacyStockStatusRow | null | undefined,
  params: {
    pharmacyId: string;
    brandId?: number | null;
    brandName: string;
    genericName?: string | null;
    strength?: string | null;
    dosageForm?: string | null;
    patientLat: number;
    patientLng: number;
    batchId?: string | null;
  },
  nowMs: number = Date.now()
): { row: PharmacyStockStatusRow; cacheHit: boolean } {
  if (
    existingRow &&
    existingRow.status !== 'PENDING' &&
    new Date(existingRow.expires_at).getTime() > nowMs
  ) {
    return {
      row: existingRow,
      cacheHit: true,
    };
  }

  const nowIso = new Date(nowMs).toISOString();
  const expiresIso = computeTtlExpiryIso('PENDING', nowMs);

  const nextRow: PharmacyStockStatusRow = {
    id:
      existingRow?.id ||
      `req-${params.pharmacyId}-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    pharmacy_id: params.pharmacyId,
    brand_id: params.brandId ?? existingRow?.brand_id ?? null,
    brand_name_snapshot: params.brandName.trim(),
    generic_name_snapshot:
      params.genericName?.trim() || existingRow?.generic_name_snapshot || null,
    strength_snapshot: (
      params.strength ||
      existingRow?.strength_snapshot ||
      ''
    ).trim(),
    dosage_form_snapshot:
      params.dosageForm?.trim() || existingRow?.dosage_form_snapshot || null,
    status: 'PENDING',
    batch_id: params.batchId ?? existingRow?.batch_id ?? null,
    patient_lat: params.patientLat,
    patient_lng: params.patientLng,
    updated_at: nowIso,
    expires_at: expiresIso,
  };

  return {
    row: nextRow,
    cacheHit: false,
  };
}

/**
 * Normalizes a brand + strength pair into a deterministic lookup key for
 * per-pharmacy `medicineStatuses` maps.
 */
export function buildMedicineBasketKey(
  brandName: string,
  strength?: string | null
): string {
  const b = (brandName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const s = (strength || '').trim().toLowerCase().replace(/\s+/g, '');
  return `${b}::${s}`;
}

/**
 * Case-insensitive match between a `pharmacy_stock_status` row and a target medicine.
 */
export function matchStockRowToMedicine(
  row: Pick<PharmacyStockStatusRow, 'brand_name_snapshot' | 'strength_snapshot'>,
  med: Pick<BatchMedicineInput, 'brandName' | 'strength'>
): boolean {
  const rowBrand = (row.brand_name_snapshot || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  const targetBrand = (med.brandName || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!rowBrand || !targetBrand || rowBrand !== targetBrand) {
    return false;
  }

  const rowStrength = (row.strength_snapshot || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
  const targetStrength = (med.strength || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');

  if (!targetStrength || !rowStrength) {
    return true;
  }
  return rowStrength === targetStrength;
}

/**
 * Builds the `medicineStatuses` map for a single pharmacy from active stock rows.
 */
export function buildPharmacyMedicineStatuses(
  pharmacyId: string,
  medicines: BatchMedicineInput[],
  activeRows: PharmacyStockStatusRow[],
  nowMs: number = Date.now()
): Record<string, BatchMedicineStatusEntry> {
  const result: Record<string, BatchMedicineStatusEntry> = {};
  const pharmRows = activeRows.filter(
    (r) =>
      r.pharmacy_id === pharmacyId && new Date(r.expires_at).getTime() > nowMs
  );

  for (const med of medicines) {
    const key = buildMedicineBasketKey(med.brandName, med.strength);
    let bestRow: PharmacyStockStatusRow | null = null;
    for (const row of pharmRows) {
      if (!matchStockRowToMedicine(row, med)) continue;
      if (
        !bestRow ||
        new Date(row.updated_at).getTime() >=
          new Date(bestRow.updated_at).getTime()
      ) {
        bestRow = row;
      }
    }

    if (bestRow) {
      result[key] = {
        status: bestRow.status,
        requestId: bestRow.id,
        updatedAt: bestRow.updated_at,
        expiresAt: bestRow.expires_at,
        batchId: bestRow.batch_id ?? null,
      };
    } else {
      result[key] = {
        status: 'UNKNOWN',
        requestId: null,
        updatedAt: null,
        expiresAt: null,
        batchId: null,
      };
    }
  }

  return result;
}

/**
 * Summarizes availability counts for a pharmacy across the currently selected basket medicines.
 */
export function summarizePharmacyBatchMatch(
  pharmacy: Pick<BatchRadarPharmacyItem, 'medicineStatuses'>,
  selectedMedicines: BatchMedicineInput[]
): PharmacyBatchSummary {
  let exactAvailableCount = 0;
  let altAvailableCount = 0;
  let outCount = 0;
  let pendingCount = 0;
  let unknownCount = 0;

  for (const med of selectedMedicines) {
    const key = buildMedicineBasketKey(med.brandName, med.strength);
    const entry = pharmacy.medicineStatuses?.[key];
    const status = entry?.status ?? 'UNKNOWN';
    if (status === 'ENOUGH' || status === 'LOW') {
      exactAvailableCount += 1;
    } else if (status === 'ALT_AVAILABLE') {
      altAvailableCount += 1;
    } else if (status === 'OUT') {
      outCount += 1;
    } else if (status === 'PENDING') {
      pendingCount += 1;
    } else {
      unknownCount += 1;
    }
  }

  return {
    exactAvailableCount,
    altAvailableCount,
    coveredCount: exactAvailableCount + altAvailableCount,
    outCount,
    pendingCount,
    unknownCount,
    totalCount: selectedMedicines.length,
  };
}

/**
 * Smart Pharmacy Ranking for multi-medicine prescription mode:
 * 1. Locked counter QR shop first (`isLockedShop`)
 * 2. Universal live demo pharmacy next (`isUniversalDemo`)
 * 3. Highest count of exact available medicines (`ENOUGH` + `LOW`)
 * 4. Highest count of alternative available (`ALT_AVAILABLE`)
 * 5. Closest numeric distance (`distanceKm` / `distance_meters` ASC, null-safe without NaN)
 */
export function rankBatchPharmacies<T extends BatchRadarPharmacyItem>(
  pharmacies: T[],
  selectedMedicines: BatchMedicineInput[]
): T[] {
  return [...pharmacies].sort((a, b) => {
    const lockedDiff = (b.isLockedShop ? 1 : 0) - (a.isLockedShop ? 1 : 0);
    if (lockedDiff !== 0) return lockedDiff;

    const demoDiff = (b.isUniversalDemo ? 1 : 0) - (a.isUniversalDemo ? 1 : 0);
    if (demoDiff !== 0) return demoDiff;

    const sumA = summarizePharmacyBatchMatch(a, selectedMedicines);
    const sumB = summarizePharmacyBatchMatch(b, selectedMedicines);

    if (sumB.exactAvailableCount !== sumA.exactAvailableCount) {
      return sumB.exactAvailableCount - sumA.exactAvailableCount;
    }
    if (sumB.altAvailableCount !== sumA.altAvailableCount) {
      return sumB.altAvailableCount - sumA.altAvailableCount;
    }

    const distA = safeSortableDistanceKm(a);
    const distB = safeSortableDistanceKm(b);
    if (distA === distB) return 0;
    return distA - distB;
  });
}

/**
 * Computes a 2-pharmacy split-trip recommendation when no single pharmacy
 * carries all selected medicines, but two nearby pharmacies together cover 100%
 * of the prescription basket (counting ENOUGH, LOW, or ALT_AVAILABLE).
 */
export function computeSplitTripHint(
  pharmacies: BatchRadarPharmacyItem[],
  selectedMedicines: BatchMedicineInput[]
): SplitTripHint | null {
  const total = selectedMedicines.length;
  if (total < 2 || pharmacies.length < 2) return null;

  const medKeys = selectedMedicines.map((m) =>
    buildMedicineBasketKey(m.brandName, m.strength)
  );

  const isAvailableAt = (
    pharm: BatchRadarPharmacyItem,
    key: string
  ): boolean => {
    const status = pharm.medicineStatuses?.[key]?.status;
    return status === 'ENOUGH' || status === 'LOW' || status === 'ALT_AVAILABLE';
  };

  // If any single pharmacy already covers every selected medicine, no split trip is needed
  for (const p of pharmacies) {
    if (medKeys.every((k) => isAvailableAt(p, k))) {
      return null;
    }
  }

  let bestPair: {
    primary: BatchRadarPharmacyItem;
    secondary: BatchRadarPharmacyItem;
    primaryCount: number;
    secondaryOnlyCount: number;
    scoreDistance: number;
  } | null = null;

  for (let i = 0; i < pharmacies.length; i++) {
    for (let j = i + 1; j < pharmacies.length; j++) {
      const p1 = pharmacies[i];
      const p2 = pharmacies[j];

      const p1Covered = medKeys.filter((k) => isAvailableAt(p1, k));
      const p2Covered = medKeys.filter((k) => isAvailableAt(p2, k));

      if (p1Covered.length === 0 || p2Covered.length === 0) continue;

      const unionSet = new Set([...p1Covered, ...p2Covered]);
      if (unionSet.size < total) continue;

      // Choose the pharmacy with more items (or closer on tie) as primary
      const p1Dist =
        typeof p1.distance_meters === 'number' && Number.isFinite(p1.distance_meters)
          ? p1.distance_meters
          : Number.POSITIVE_INFINITY;
      const p2Dist =
        typeof p2.distance_meters === 'number' && Number.isFinite(p2.distance_meters)
          ? p2.distance_meters
          : Number.POSITIVE_INFINITY;

      const p1First =
        p1Covered.length > p2Covered.length ||
        (p1Covered.length === p2Covered.length && p1Dist <= p2Dist);

      const primary = p1First ? p1 : p2;
      const secondary = p1First ? p2 : p1;
      const primaryKeys = new Set(p1First ? p1Covered : p2Covered);
      const secondaryOnlyCount = (p1First ? p2Covered : p1Covered).filter(
        (k) => !primaryKeys.has(k)
      ).length;

      if (secondaryOnlyCount === 0) continue;

      const primaryCount = primaryKeys.size;
      const safePrimaryDist =
        typeof primary.distance_meters === 'number' &&
        Number.isFinite(primary.distance_meters)
          ? primary.distance_meters
          : 999999;
      const safeSecondaryDist =
        typeof secondary.distance_meters === 'number' &&
        Number.isFinite(secondary.distance_meters)
          ? secondary.distance_meters
          : 999999;
      const scoreDistance = safePrimaryDist + safeSecondaryDist;

      if (
        !bestPair ||
        primaryCount > bestPair.primaryCount ||
        (primaryCount === bestPair.primaryCount &&
          scoreDistance < bestPair.scoreDistance)
      ) {
        bestPair = {
          primary,
          secondary,
          primaryCount,
          secondaryOnlyCount,
          scoreDistance,
        };
      }
    }
  }

  if (!bestPair) return null;

  return {
    primaryPharmacy: {
      id: bestPair.primary.id,
      name: bestPair.primary.name,
      count: bestPair.primaryCount,
      distanceMeters: bestPair.primary.isUniversalDemo
        ? null
        : bestPair.primary.distance_meters,
      isUniversalDemo: Boolean(bestPair.primary.isUniversalDemo),
    },
    secondaryPharmacy: {
      id: bestPair.secondary.id,
      name: bestPair.secondary.name,
      count: bestPair.secondaryOnlyCount,
      distanceMeters: bestPair.secondary.isUniversalDemo
        ? null
        : bestPair.secondary.distance_meters,
      isUniversalDemo: Boolean(bestPair.secondary.isUniversalDemo),
    },
    totalCovered: total,
  };
}

/**
 * Groups incoming `PENDING` rows for Pharmacy Partner Mode:
 * - Rows sharing a non-null `batch_id` with 2+ items become one `BATCH` Prescription Request card.
 * - Rows with null `batch_id` or only 1 pending item in that batch remain `SINGLE` cards.
 */
export function groupIncomingPartnerRequests(
  pendingRows: PharmacyStockStatusRow[]
): PartnerIncomingGroup[] {
  const byBatch = new Map<string, PharmacyStockStatusRow[]>();
  for (const row of pendingRows) {
    const bid = row.batch_id ? String(row.batch_id).trim() : '';
    if (bid) {
      const list = byBatch.get(bid) || [];
      list.push(row);
      byBatch.set(bid, list);
    }
  }

  const emittedBatchIds = new Set<string>();
  const groups: PartnerIncomingGroup[] = [];

  for (const row of pendingRows) {
    const bid = row.batch_id ? String(row.batch_id).trim() : '';
    if (bid) {
      const batchRows = byBatch.get(bid) || [];
      if (batchRows.length >= 2) {
        if (emittedBatchIds.has(bid)) continue;
        emittedBatchIds.add(bid);

        let earliestExpiresAt = batchRows[0].expires_at;
        let latestUpdatedAt = batchRows[0].updated_at;
        for (const br of batchRows) {
          if (
            new Date(br.expires_at).getTime() <
            new Date(earliestExpiresAt).getTime()
          ) {
            earliestExpiresAt = br.expires_at;
          }
          if (
            new Date(br.updated_at).getTime() >
            new Date(latestUpdatedAt).getTime()
          ) {
            latestUpdatedAt = br.updated_at;
          }
        }

        groups.push({
          kind: 'BATCH',
          batchId: bid,
          rows: batchRows,
          earliestExpiresAt,
          latestUpdatedAt,
          patientLat: batchRows[0].patient_lat,
          patientLng: batchRows[0].patient_lng,
        });
        continue;
      }
    }

    groups.push({ kind: 'SINGLE', row });
  }

  return groups;
}

/* ============================================================================
 * SERVER-SIDE SUPABASE CLIENT & PRE-ISSUED PARTNER FALLBACK STORE
 * ============================================================================ */

interface InternalPharmacyRecord extends PublicPharmacy {
  secret_pin: string;
  created_at: string;
}

const SEED_PARTNER_PHARMACIES: InternalPharmacyRecord[] = [
  // Ring 1 (<= 1.5 km around Rajshahi Center 24.3636, 88.6241)
  {
    id: '11111111-1111-4111-8111-111111111001',
    partner_code: 'NDX-1001',
    secret_pin: '111222',
    name: 'Lazz Pharma · Shaheb Bazar Model Branch',
    owner_name: 'Md. Tariqul Islam (B.Pharm)',
    phone: '+8801711001001',
    address: 'Zero Point, Shaheb Bazar, Rajshahi',
    lat: 24.3652,
    lng: 88.6258,
    is_claimed: true,
    is_open: true,
    created_at: '2026-01-15T08:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111003',
    partner_code: 'NDX-1003',
    secret_pin: '333444',
    name: 'Al-Madina Medicine Corner · New Market',
    owner_name: 'Alhaj Kamrul Hasan',
    phone: '+8801711001003',
    address: 'Station Road, Boalia, Rajshahi',
    lat: 24.3611,
    lng: 88.6289,
    is_claimed: true,
    is_open: true,
    created_at: '2026-01-15T08:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111002',
    partner_code: 'NDX-1002',
    secret_pin: '222333',
    name: 'Tamanna Model Pharmacy · RMCH Gate',
    owner_name: 'Dr. Shafiqur Rahman',
    phone: '+8801711001002',
    address: 'Laxmipur Medical College Road, Rajshahi',
    lat: 24.3688,
    lng: 88.6184,
    is_claimed: true,
    is_open: true,
    created_at: '2026-01-15T08:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111004',
    partner_code: 'NDX-1004',
    secret_pin: '444555',
    name: 'Popular Medico & Surgical · Upashahar',
    owner_name: 'Farhana Yasmin',
    phone: '+8801711001004',
    address: 'Sector 2, Upashahar Main Road, Rajshahi',
    lat: 24.3712,
    lng: 88.6305,
    is_claimed: false,
    is_open: true,
    created_at: '2026-01-15T08:00:00.000Z',
  },
  // Ring 2 (1.5 km – 3.0 km around Rajshahi Center)
  {
    id: '11111111-1111-4111-8111-111111111006',
    partner_code: 'NDX-1006',
    secret_pin: '666777',
    name: 'Ibn Sina Model Pharmacy · Kazihata',
    owner_name: 'Md. Rezaul Karim',
    phone: '+8801711001006',
    address: 'Opposite TV Centre, Kazihata, Rajpara, Rajshahi',
    lat: 24.3745,
    lng: 88.6095,
    is_claimed: true,
    is_open: true,
    created_at: '2026-01-15T08:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111007',
    partner_code: 'NDX-1007',
    secret_pin: '777888',
    name: 'Padma Model Drug House · Talaimari',
    owner_name: 'Engr. Habibur Rahman',
    phone: '+8801711001007',
    address: 'Talaimari More, RU Gate Road, Rajshahi',
    lat: 24.3625,
    lng: 88.6465,
    is_claimed: true,
    is_open: true,
    created_at: '2026-01-15T08:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111008',
    partner_code: 'NDX-1008',
    secret_pin: '888999',
    name: 'Rajshahi Central Pharmacy · Court Station',
    owner_name: 'Md. Ashraful Alam',
    phone: '+8801711001008',
    address: 'Court Station Bazar, Rajpara, Rajshahi',
    lat: 24.3782,
    lng: 88.6012,
    is_claimed: true,
    is_open: true,
    created_at: '2026-01-15T08:00:00.000Z',
  },
  // Ring 3 (3.0 km – 10.0 km around Rajshahi Center)
  {
    id: '11111111-1111-4111-8111-111111111009',
    partner_code: 'NDX-1009',
    secret_pin: '999000',
    name: 'University Gate Model Pharma · Binodpur',
    owner_name: 'Md. Monirul Islam',
    phone: '+8801711001009',
    address: 'Binodpur Bazar, Motihar, Rajshahi',
    lat: 24.3665,
    lng: 88.6635,
    is_claimed: true,
    is_open: true,
    created_at: '2026-01-15T08:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111010',
    partner_code: 'NDX-1010',
    secret_pin: '101010',
    name: 'Barind Care Pharmacy · Nowhata Highway',
    owner_name: 'S.M. Zahidul Haque',
    phone: '+8801711001010',
    address: 'Airport Bypass Road, Sopura, Rajshahi',
    lat: 24.4115,
    lng: 88.6155,
    is_claimed: true,
    is_open: true,
    created_at: '2026-01-15T08:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111011',
    partner_code: 'NDX-1011',
    secret_pin: '121212',
    name: 'Katakhali Pourashava Medicine Point',
    owner_name: 'Md. Nazmul Huda',
    phone: '+8801711001011',
    address: 'Katakhali Bazar, Paba, Rajshahi',
    lat: 24.358,
    lng: 88.6985,
    is_claimed: true,
    is_open: true,
    created_at: '2026-01-15T08:00:00.000Z',
  },
  // Dhaka Seed Partner
  {
    id: '11111111-1111-4111-8111-111111111005',
    partner_code: 'NDX-1005',
    secret_pin: '555666',
    name: 'Square Well-Being Pharmacy · Dhanmondi',
    owner_name: 'Mahmudul Hasan',
    phone: '+8801711001005',
    address: 'Road 27, Dhanmondi, Dhaka',
    lat: 23.7515,
    lng: 90.386,
    is_claimed: true,
    is_open: true,
    created_at: '2026-01-15T08:00:00.000Z',
  },
  // Flagship Demo Model Pharmacy (NDX-DEMO / PIN 202600)
  {
    id: '11111111-1111-4111-8111-111111112026',
    partner_code: 'NDX-DEMO',
    secret_pin: '202600',
    name: 'Nirnoy Model Pharmacy (Demo)',
    owner_name: 'Md. Rafiqul Islam',
    phone: '+8801711202600',
    address: 'Shaheb Bazar Zero Point, Rajshahi',
    lat: 24.3642,
    lng: 88.6248,
    is_claimed: true,
    is_open: true,
    is_universal_demo: true,
    created_at: '2026-01-15T08:00:00.000Z',
  },
];

declare global {
  var __nirnoydxPharmaciesStoreV2: Map<string, InternalPharmacyRecord> | undefined;
  var __nirnoydxStockStatusStore: Map<string, PharmacyStockStatusRow> | undefined;
}

export function getInMemoryPharmaciesMap(): Map<string, InternalPharmacyRecord> {
  if (!globalThis.__nirnoydxPharmaciesStoreV2) {
    const map = new Map<string, InternalPharmacyRecord>();
    for (const item of SEED_PARTNER_PHARMACIES) {
      map.set(item.id, { ...item });
    }
    globalThis.__nirnoydxPharmaciesStoreV2 = map;
  }
  return globalThis.__nirnoydxPharmaciesStoreV2;
}

export function getInMemoryStockStatusMap(): Map<string, PharmacyStockStatusRow> {
  if (!globalThis.__nirnoydxStockStatusStore) {
    const map = new Map<string, PharmacyStockStatusRow>();
    const now = Date.now();
    const demoId = '11111111-1111-4111-8111-111111112026';

    const seedRows: PharmacyStockStatusRow[] = [
      {
        id: 'seed-stock-demo-sergel',
        pharmacy_id: demoId,
        brand_id: 101,
        brand_name_snapshot: 'Sergel',
        generic_name_snapshot: 'Esomeprazole',
        strength_snapshot: '20 mg',
        dosage_form_snapshot: 'Capsule',
        status: 'ENOUGH',
        patient_lat: 24.3636,
        patient_lng: 88.6241,
        updated_at: new Date(now - 5 * 60 * 1000).toISOString(),
        expires_at: computeTtlExpiryIso('ENOUGH', now - 5 * 60 * 1000),
      },
      {
        id: 'seed-stock-demo-napa-extend',
        pharmacy_id: demoId,
        brand_id: 203,
        brand_name_snapshot: 'Napa Extend',
        generic_name_snapshot: 'Paracetamol',
        strength_snapshot: '665 mg',
        dosage_form_snapshot: 'Tablet',
        status: 'ENOUGH',
        patient_lat: 24.3636,
        patient_lng: 88.6241,
        updated_at: new Date(now - 8 * 60 * 1000).toISOString(),
        expires_at: computeTtlExpiryIso('ENOUGH', now - 8 * 60 * 1000),
      },
      {
        id: 'seed-stock-demo-azin',
        pharmacy_id: demoId,
        brand_id: 301,
        brand_name_snapshot: 'Azin',
        generic_name_snapshot: 'Azithromycin',
        strength_snapshot: '500 mg',
        dosage_form_snapshot: 'Tablet',
        status: 'LOW',
        patient_lat: 24.3636,
        patient_lng: 88.6241,
        updated_at: new Date(now - 4 * 60 * 1000).toISOString(),
        expires_at: computeTtlExpiryIso('LOW', now - 4 * 60 * 1000),
      },
      {
        id: 'seed-stock-demo-seclo',
        pharmacy_id: demoId,
        brand_id: 102,
        brand_name_snapshot: 'Seclo',
        generic_name_snapshot: 'Omeprazole',
        strength_snapshot: '20 mg',
        dosage_form_snapshot: 'Capsule',
        status: 'ENOUGH',
        patient_lat: 24.3636,
        patient_lng: 88.6241,
        updated_at: new Date(now - 11 * 60 * 1000).toISOString(),
        expires_at: computeTtlExpiryIso('ENOUGH', now - 11 * 60 * 1000),
      },
      {
        id: 'seed-stock-demo-maxpro',
        pharmacy_id: demoId,
        brand_id: 103,
        brand_name_snapshot: 'Maxpro',
        generic_name_snapshot: 'Esomeprazole',
        strength_snapshot: '20 mg',
        dosage_form_snapshot: 'Tablet',
        status: 'ENOUGH',
        patient_lat: 24.3636,
        patient_lng: 88.6241,
        updated_at: new Date(now - 14 * 60 * 1000).toISOString(),
        expires_at: computeTtlExpiryIso('ENOUGH', now - 14 * 60 * 1000),
      },
      {
        id: 'seed-stock-demo-monas',
        pharmacy_id: demoId,
        brand_id: 401,
        brand_name_snapshot: 'Monas',
        generic_name_snapshot: 'Montelukast',
        strength_snapshot: '10 mg',
        dosage_form_snapshot: 'Tablet',
        status: 'ENOUGH',
        patient_lat: 24.3636,
        patient_lng: 88.6241,
        updated_at: new Date(now - 9 * 60 * 1000).toISOString(),
        expires_at: computeTtlExpiryIso('ENOUGH', now - 9 * 60 * 1000),
      },
      {
        id: 'seed-stock-sergel-1001',
        pharmacy_id: '11111111-1111-4111-8111-111111111001',
        brand_id: 101,
        brand_name_snapshot: 'Sergel',
        generic_name_snapshot: 'Esomeprazole',
        strength_snapshot: '20 mg',
        dosage_form_snapshot: 'Capsule',
        status: 'ENOUGH',
        patient_lat: 24.3636,
        patient_lng: 88.6241,
        updated_at: new Date(now - 6 * 60 * 1000).toISOString(),
        expires_at: computeTtlExpiryIso('ENOUGH', now - 6 * 60 * 1000),
      },
      {
        id: 'seed-stock-napa-extend-1002',
        pharmacy_id: '11111111-1111-4111-8111-111111111002',
        brand_id: 203,
        brand_name_snapshot: 'Napa Extend',
        generic_name_snapshot: 'Paracetamol',
        strength_snapshot: '665 mg',
        dosage_form_snapshot: 'Tablet',
        status: 'LOW',
        patient_lat: 24.3636,
        patient_lng: 88.6241,
        updated_at: new Date(now - 4 * 60 * 1000).toISOString(),
        expires_at: computeTtlExpiryIso('LOW', now - 4 * 60 * 1000),
      },
    ];

    for (const r of seedRows) {
      map.set(r.id, r);
    }
    globalThis.__nirnoydxStockStatusStore = map;
  }
  return globalThis.__nirnoydxStockStatusStore;
}

let cachedServerSupabase: SupabaseClient | null = null;
let cachedServerSupabaseFingerprint = '';

/**
 * STRICTLY server-side Supabase client using ONLY SUPABASE_SERVICE_ROLE_KEY.
 * Never falls back to NEXT_PUBLIC_SUPABASE_ANON_KEY.
 */
export function getRadarSupabaseServerClient(): SupabaseClient | null {
  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    supabaseUrl.includes('your-project.supabase.co') ||
    serviceRoleKey.includes('your-')
  ) {
    return null;
  }

  const fingerprint = `${supabaseUrl}::${serviceRoleKey.slice(0, 12)}::${serviceRoleKey.length}`;
  if (cachedServerSupabase && cachedServerSupabaseFingerprint === fingerprint) {
    return cachedServerSupabase;
  }

  try {
    cachedServerSupabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    cachedServerSupabaseFingerprint = fingerprint;
    return cachedServerSupabase;
  } catch {
    return null;
  }
}
