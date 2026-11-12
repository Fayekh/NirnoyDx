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
  patient_lat: number | null;
  patient_lng: number | null;
  updated_at: string;
  expires_at: string;
}

export interface RadarPharmacyItem extends PublicPharmacy {
  distance_meters: number;
  stock_status: {
    id: string;
    status: PharmacyStockStatusType;
    updated_at: string;
    expires_at: string;
  } | null;
}

export const DEFAULT_PATIENT_COORDS = {
  lat: 24.3636,
  lng: 88.6241,
};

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
 */
export function formatDistanceLabel(
  meters: number,
  language: 'bn' | 'en' = 'en'
): string {
  const safeMeters = Math.max(0, Math.round(meters || 0));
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
  };
}

/**
 * Filters open pharmacies within `radiusKm` of `(lat, lng)`.
 * If zero open pharmacies are within `radiusKm`, returns the closest 5 open pharmacies
 * with `outsideRadiusFallback: true` so users can always test regardless of GPS location.
 */
export function filterNearbyPharmaciesWithFallback(
  pharmacies: PublicPharmacy[],
  lat: number,
  lng: number,
  radiusKm = 1.5
): {
  pharmacies: (PublicPharmacy & { distance_meters: number })[];
  outsideRadiusFallback: boolean;
} {
  const openPharmacies = pharmacies
    .filter((p) => p.is_open)
    .map((p) => ({
      ... sanitizePatientPharmacyRow(p),
      distance_meters: computeHaversineDistanceMeters(lat, lng, p.lat, p.lng),
    }))
    .sort((a, b) => a.distance_meters - b.distance_meters);

  const radiusMeters = Math.max(0.1, radiusKm) * 1000;
  const withinRadius = openPharmacies.filter(
    (p) => p.distance_meters <= radiusMeters
  );

  if (withinRadius.length > 0) {
    return {
      pharmacies: withinRadius,
      outsideRadiusFallback: false,
    };
  }

  return {
    pharmacies: openPharmacies.slice(0, 5),
    outsideRadiusFallback: openPharmacies.length > 0,
  };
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
    id: existingRow?.id || `req-${params.pharmacyId}-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    pharmacy_id: params.pharmacyId,
    brand_id: params.brandId ?? existingRow?.brand_id ?? null,
    brand_name_snapshot: params.brandName.trim(),
    generic_name_snapshot:
      params.genericName?.trim() || existingRow?.generic_name_snapshot || null,
    strength_snapshot: (params.strength || existingRow?.strength_snapshot || '').trim(),
    dosage_form_snapshot:
      params.dosageForm?.trim() || existingRow?.dosage_form_snapshot || null,
    status: 'PENDING',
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

/* ============================================================================
 * SERVER-SIDE SUPABASE CLIENT & PRE-ISSUED PARTNER FALLBACK STORE
 * ============================================================================ */

interface InternalPharmacyRecord extends PublicPharmacy {
  secret_pin: string;
  created_at: string;
}

const SEED_PARTNER_PHARMACIES: InternalPharmacyRecord[] = [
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
];

declare global {
  var __nirnoydxPharmaciesStore: Map<string, InternalPharmacyRecord> | undefined;
  var __nirnoydxStockStatusStore: Map<string, PharmacyStockStatusRow> | undefined;
}

export function getInMemoryPharmaciesMap(): Map<string, InternalPharmacyRecord> {
  if (!globalThis.__nirnoydxPharmaciesStore) {
    const map = new Map<string, InternalPharmacyRecord>();
    for (const item of SEED_PARTNER_PHARMACIES) {
      map.set(item.id, { ...item });
    }
    globalThis.__nirnoydxPharmaciesStore = map;
  }
  return globalThis.__nirnoydxPharmaciesStore;
}

export function getInMemoryStockStatusMap(): Map<string, PharmacyStockStatusRow> {
  if (!globalThis.__nirnoydxStockStatusStore) {
    const map = new Map<string, PharmacyStockStatusRow>();
    const now = Date.now();
    // Seed 2 realistic verified stock entries so Instant Cache Display works out-of-the-box for common medicines
    const sergelRow: PharmacyStockStatusRow = {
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
    };
    const napaExtendRow: PharmacyStockStatusRow = {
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
    };
    map.set(sergelRow.id, sergelRow);
    map.set(napaExtendRow.id, napaExtendRow);
    globalThis.__nirnoydxStockStatusStore = map;
  }
  return globalThis.__nirnoydxStockStatusStore;
}

let cachedServerSupabase: SupabaseClient | null = null;

export function getRadarSupabaseServerClient(): SupabaseClient | null {
  if (cachedServerSupabase) return cachedServerSupabase;
  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';

  if (
    !supabaseUrl ||
    !supabaseKey ||
    supabaseUrl.includes('your-project.supabase.co') ||
    supabaseKey.includes('your-')
  ) {
    return null;
  }

  try {
    cachedServerSupabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return cachedServerSupabase;
  } catch {
    return null;
  }
}
