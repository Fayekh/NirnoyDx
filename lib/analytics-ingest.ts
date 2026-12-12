import { after, type NextRequest } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  getCityHubMetadata,
  normalizeDoctorBangladeshCitySlug,
  resolveNearestDoctorBangladeshCity,
} from '@/lib/doctor-bangladesh-engine';

export type AdultAgeBand = '18-29' | '30-44' | '45-59' | '60+' | 'Unknown';

export type CanonicalDivision =
  | 'Dhaka'
  | 'Chattogram'
  | 'Rajshahi'
  | 'Khulna'
  | 'Sylhet'
  | 'Rangpur'
  | 'Barishal'
  | 'Mymensingh';

export interface RxAnalyticsInput {
  division?: string | null;
  areaName?: string | null;
  age?: number | null;
  sex?: string | null;
  genericName?: string | null;
  prescribedBrand?: string | null;
  dispensedBrand?: string | null;
  hadSafetyFlag?: boolean;
  safetyFlagType?: string | null;
}

export type SuspectedConditionGroup =
  | 'Viral Fever / Infection'
  | 'Gastric / Acid Reflux'
  | 'Respiratory / Asthma'
  | 'Skin Allergy / Infection'
  | 'Heart / BP Related'
  | 'Urinary / Kidney'
  | 'Other';

export type SymptomPeakTime =
  | 'Morning'
  | 'Afternoon'
  | 'Evening'
  | 'Night'
  | 'Continuous'
  | 'Unspecified';

export type OnsetBucket = '<24h' | '1-3d' | '4-7d' | '>7d' | 'Unknown';

export interface SymptomAnalyticsInput {
  homeDivision?: string | null;
  searchedDivision?: string | null;
  areaName?: string | null;
  age?: number | null;
  sex?: string | null;
  symptomCategory?: string | null;
  triageUrgency?: string | null;
  recommendedSpecialty?: string | null;
  hadOtcSelfMed?: boolean;
  otcClass?: string | null;
  suspectedConditionGroup?: string | null;
  symptomPeakTime?: string | null;
  onsetBucket?: string | null;
}

export interface StockAnalyticsInput {
  division?: string | null;
  areaName?: string | null;
  brandName?: string | null;
  genericName?: string | null;
  strength?: string | null;
  stockStatus?: string | null;
}

let cachedServiceRoleClient: SupabaseClient | null = null;
let cachedServiceRoleKeyFingerprint = '';

/**
 * STRICTLY server-side Supabase admin client using ONLY SUPABASE_SERVICE_ROLE_KEY.
 * NEVER falls back to NEXT_PUBLIC_SUPABASE_ANON_KEY.
 */
export function getAnalyticsSupabaseAdmin(): SupabaseClient | null {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (
    !url ||
    !serviceRoleKey ||
    url.includes('your-project.supabase.co') ||
    serviceRoleKey === 'your-service-role-key'
  ) {
    return null;
  }

  const fingerprint = `${url}::${serviceRoleKey.slice(0, 12)}::${serviceRoleKey.length}`;
  if (
    cachedServiceRoleClient &&
    cachedServiceRoleKeyFingerprint === fingerprint
  ) {
    return cachedServiceRoleClient;
  }

  cachedServiceRoleClient = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  cachedServiceRoleKeyFingerprint = fingerprint;
  return cachedServiceRoleClient;
}

/**
 * Strict under-18 protection: returns null for any age < 18 so callers skip
 * analytics ingestion completely. Maps adult ages into coarse demographic bands.
 */
export function toAdultAgeBand(age?: number | null): AdultAgeBand | null {
  if (typeof age === 'number' && Number.isFinite(age)) {
    if (age < 18) return null;
    if (age <= 29) return '18-29';
    if (age <= 44) return '30-44';
    if (age <= 59) return '45-59';
    return '60+';
  }
  return 'Unknown';
}

export function normalizeAnalyticsSex(sex?: string | null): string {
  const raw = String(sex || '').trim().toLowerCase();
  if (raw === 'female' || raw === 'f' || raw === 'woman') return 'Female';
  if (raw === 'male' || raw === 'm' || raw === 'man') return 'Male';
  if (raw === 'other' || raw === 'non-binary') return 'Other';
  return 'Unknown';
}

export function normalizeAnalyticsDivision(
  input?: string | null
): CanonicalDivision {
  if (!input || !String(input).trim()) {
    return 'Dhaka';
  }
  const slug = normalizeDoctorBangladeshCitySlug(String(input));
  const hub = getCityHubMetadata(slug);
  return (hub?.division || 'Dhaka') as CanonicalDivision;
}

/**
 * Sanitizes coarse area/thana label (never accepts phone numbers, house numbers, or raw GPS).
 */
export function sanitizeCoarseAreaName(
  rawAddressOrArea?: string | null,
  fallbackDivision?: string
): string {
  const cleaned = String(rawAddressOrArea || '')
    .replace(/\+?\d[\d\s-]{6,}/g, '') // strip phone-like sequences
    .replace(/house\s*#?\s*\d+[\w-]*/gi, '')
    .replace(/road\s*#?\s*\d+[\w-]*/gi, '')
    .replace(/holding\s*#?\s*\d+[\w-]*/gi, '')
    .trim();

  if (!cleaned) {
    return fallbackDivision || 'Urban Center';
  }

  // Extract a clean neighborhood/area token from comma-separated address
  const parts = cleaned
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length >= 2 && !/^\d+$/.test(p));

  const candidate =
    parts.find(
      (p) =>
        !/bangladesh/i.test(p) &&
        !/^(dhaka|chattogram|chittagong|rajshahi|khulna|sylhet|rangpur|barishal|barisal|mymensingh)$/i.test(
          p
        )
    ) ||
    parts[0] ||
    fallbackDivision ||
    'Urban Center';

  return candidate.slice(0, 48).trim() || 'Urban Center';
}

/**
 * Resolves a pharmacy's coarse division + area strictly from pharmacy metadata
 * (never from patient GPS).
 */
export function resolvePharmacyCoarseLocation(pharmacy?: {
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
}): { division: CanonicalDivision; areaName: string } {
  const address = String(pharmacy?.address || '').trim();
  const hasKnownDivisionKeyword =
    /(dhaka|chattogram|chittagong|rajshahi|khulna|sylhet|rangpur|barishal|barisal|mymensingh|comilla|cumilla|bogra|bogura|narayanganj|gazipur|cox|jessore|jashore|dinajpur|kushtia|tangail|noakhali|feni|pabna)/i.test(
      address
    );

  let division: CanonicalDivision = 'Dhaka';
  if (hasKnownDivisionKeyword) {
    division = normalizeAnalyticsDivision(address);
  } else if (
    typeof pharmacy?.lat === 'number' &&
    typeof pharmacy?.lng === 'number' &&
    Number.isFinite(pharmacy.lat) &&
    Number.isFinite(pharmacy.lng)
  ) {
    const nearest = resolveNearestDoctorBangladeshCity(
      pharmacy.lat,
      pharmacy.lng
    );
    division = normalizeAnalyticsDivision(nearest.division);
  }

  const areaName = sanitizeCoarseAreaName(address, division);
  return { division, areaName };
}

/**
 * Checks optional analytics consent flag in body or header.
 * Defaults to true when omitted; returns false if explicitly opted out.
 */
export function isAnalyticsConsentAllowed(
  req?: NextRequest | { headers?: { get(name: string): string | null } },
  body?: Record<string, unknown> | null
): boolean {
  if (body && typeof body === 'object') {
    const consent = body.analyticsConsent;
    if (consent === false || consent === 'false' || consent === 0) {
      return false;
    }
  }

  const headerVal = req?.headers?.get('x-analytics-consent');
  if (headerVal !== null && headerVal !== undefined) {
    const normalized = headerVal.trim().toLowerCase();
    if (
      normalized === 'false' ||
      normalized === '0' ||
      normalized === 'no' ||
      normalized === 'off'
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Maps free-text chief complaints / specialty into standardized syndromic buckets.
 */
export function classifySymptomCategory(
  complaintsText: string,
  specialty?: string | null
): string {
  const haystack = `${complaintsText} ${specialty || ''}`.toLowerCase();

  if (
    /(fever|dengue|typhoid|chills|infection|জ্বর|ডেঙ্গু|টাইফয়েড|সংক্রমণ|malaria)/i.test(
      haystack
    )
  ) {
    return 'Fever/Infection';
  }
  if (
    /(cough|asthma|breath|wheez|chest|sore throat|cold|pneumonia|কাশি|শ্বাসকষ্ট|সর্দি|গলা ব্যথা|pulmonolog|ent)/i.test(
      haystack
    )
  ) {
    return 'Respiratory';
  }
  if (
    /(stomach|abdom|gastric|acidity|diarrh|vomit|nausea|constipat|পেট|গ্যাস্ট্রিক|বমি|ডায়রিয়া|বদহজম|gastro)/i.test(
      haystack
    )
  ) {
    return 'GI/Abdominal';
  }
  if (
    /(rash|itch|skin|eczema|fungal|allergy|urticaria|চুলকানি|র‍্যাশ|ত্বক|চর্ম|dermatolog)/i.test(
      haystack
    )
  ) {
    return 'Dermatology';
  }
  if (
    /(pressure|hypertension|heart|palpitation|chest pain|cardio|উচ্চ রক্তচাপ|বুক ধড়ফড়|বুক ব্যথা)/i.test(
      haystack
    )
  ) {
    return 'Cardiometabolic';
  }
  if (
    /(headache|migraine|dizz|vertigo|seizure|neuro|মাথা ব্যথা|মাথা ঘোরা)/i.test(
      haystack
    )
  ) {
    return 'Neurological';
  }
  return 'General Medicine';
}

export function normalizeTriageUrgency(
  raw?: string | null
): 'GREEN' | 'AMBER' | 'RED' {
  const upper = String(raw || '').trim().toUpperCase();
  if (
    upper === 'RED' ||
    upper === 'EMERGENCY' ||
    upper === 'URGENT_ER' ||
    upper === 'HIGH'
  ) {
    return 'RED';
  }
  if (upper === 'AMBER' || upper === 'YELLOW' || upper === 'SOON') {
    return 'AMBER';
  }
  return 'GREEN';
}

export function normalizeSuspectedConditionGroup(
  raw?: string | null,
  fallbackText?: string
): SuspectedConditionGroup {
  const candidate = `${raw || ''} ${fallbackText || ''}`.toLowerCase();
  if (
    /(viral|fever|dengue|typhoid|infection|malaria|জ্বর|ডেঙ্গু|টাইফয়েড)/i.test(
      candidate
    )
  ) {
    return 'Viral Fever / Infection';
  }
  if (
    /(gastric|acid|reflux|gerd|ulcer|abdom|stomach|diarrh|vomit|গ্যাস্ট্রিক|পেট|বমি|ডায়রিয়া)/i.test(
      candidate
    )
  ) {
    return 'Gastric / Acid Reflux';
  }
  if (
    /(respir|asthma|cough|wheez|bronch|pneumon|cold|breath|কাশি|শ্বাসকষ্ট|সর্দি)/i.test(
      candidate
    )
  ) {
    return 'Respiratory / Asthma';
  }
  if (
    /(skin|rash|itch|allerg|eczema|fungal|dermat|চুলকানি|র‍্যাশ|ত্বক)/i.test(
      candidate
    )
  ) {
    return 'Skin Allergy / Infection';
  }
  if (
    /(heart|bp|hypertens|blood pressure|cardio|chest pain|palpitation|উচ্চ রক্তচাপ|বুক ব্যথা)/i.test(
      candidate
    )
  ) {
    return 'Heart / BP Related';
  }
  if (
    /(urinar|kidney|uti|renal|flank|burning urine|প্রস্রাব|কিডনি)/i.test(
      candidate
    )
  ) {
    return 'Urinary / Kidney';
  }
  return 'Other';
}

/**
 * Normalizes or infers symptom peak timing STRICTLY from patient-stated text/HPI.
 * NEVER uses system clock time; defaults to 'Unspecified' when not stated.
 */
export function normalizeSymptomPeakTime(
  raw?: string | null,
  patientText?: string
): SymptomPeakTime {
  const direct = String(raw || '').trim().toLowerCase();
  if (direct === 'morning') return 'Morning';
  if (direct === 'afternoon') return 'Afternoon';
  if (direct === 'evening') return 'Evening';
  if (direct === 'night' || direct === 'nocturnal') return 'Night';
  if (direct === 'continuous' || direct === 'constant' || direct === 'all day') {
    return 'Continuous';
  }
  if (direct === 'unspecified' || direct === 'unknown') {
    // Allow fallback text scan only if patient explicitly mentioned timing
  }

  const text = String(patientText || '').toLowerCase();
  if (!text) return 'Unspecified';

  if (
    /(nonstop|non-stop|continuous|constant|all day|all the time|persistent|সবসময়|সারাক্ষণ|একটানা)/i.test(
      text
    )
  ) {
    return 'Continuous';
  }
  if (
    /(at night|nighttime|night time|nocturnal|midnight|while sleeping|রাত|রাতে|ঘুমানোর সময়)/i.test(
      text
    )
  ) {
    return 'Night';
  }
  if (/(evening|dusk|sunset|বিকাল|সন্ধ্যা|সন্ধ্যার পর)/i.test(text)) {
    return 'Evening';
  }
  if (/(morning|waking up|early morning|সকাল|সকালে|ঘুম থেকে উঠে)/i.test(text)) {
    return 'Morning';
  }
  if (/(afternoon|midday|noon|দুপুর|দুপুরে)/i.test(text)) {
    return 'Afternoon';
  }
  return 'Unspecified';
}

/**
 * Normalizes or infers symptom duration bucket strictly from patient-stated duration text.
 */
export function normalizeOnsetBucket(
  raw?: string | null,
  durationText?: string
): OnsetBucket {
  const direct = String(raw || '').trim();
  if (
    direct === '<24h' ||
    direct === '1-3d' ||
    direct === '4-7d' ||
    direct === '>7d' ||
    direct === 'Unknown'
  ) {
    return direct;
  }

  const text = `${raw || ''} ${durationText || ''}`.toLowerCase();
  if (!text.trim() || /not specified|assumed/i.test(text)) {
    return 'Unknown';
  }

  if (
    /(today|tonight|few hours|hour|hours|hr|hrs|<24|আজ|কয়েক ঘন্টা|ঘণ্টা)/i.test(
      text
    )
  ) {
    return '<24h';
  }

  const weekMatch = text.match(/(\d+)\s*(week|weeks|wk|সপ্তাহ|month|months|মাস)/i);
  if (weekMatch) {
    const val = Number.parseInt(weekMatch[1], 10);
    if (Number.isFinite(val) && val >= 1) {
      return /month|মাস/i.test(weekMatch[2]) || val > 1 ? '>7d' : '4-7d';
    }
  }
  if (/(weeks|months|chronic|long time|অনেক দিন|কয়েক সপ্তাহ|মাস ধরে)/i.test(text)) {
    return '>7d';
  }

  const dayMatch = text.match(/(\d+)\s*(day|days|d\b|দিন)/i);
  if (dayMatch) {
    const days = Number.parseInt(dayMatch[1], 10);
    if (Number.isFinite(days)) {
      if (days < 1) return '<24h';
      if (days <= 3) return '1-3d';
      if (days <= 7) return '4-7d';
      return '>7d';
    }
  }

  if (/(yesterday|গতকাল|২ দিন|৩ দিন|দুই দিন|তিন দিন)/i.test(text)) {
    return '1-3d';
  }
  if (/(৪ দিন|৫ দিন|৬ দিন|৭ দিন|এক সপ্তাহ)/i.test(text)) {
    return '4-7d';
  }

  return 'Unknown';
}

function cleanShortText(value: string | null | undefined, maxLen = 80): string {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Pure RPC payload builder for Rx analytics (returns null if under-18 or missing medicine).
 */
export function buildRxAnalyticsRpcParams(input: RxAnalyticsInput): Record<
  string,
  string | boolean | null
> | null {
  const ageBand = toAdultAgeBand(input.age);
  if (ageBand === null) {
    return null; // Strict under-18 skip
  }

  const genericName = cleanShortText(input.genericName, 100);
  const prescribedBrand = cleanShortText(input.prescribedBrand, 80);
  const dispensedBrand = cleanShortText(input.dispensedBrand, 80);

  if (!genericName && !prescribedBrand && !dispensedBrand) {
    return null;
  }

  const division = normalizeAnalyticsDivision(input.division);
  const areaName = sanitizeCoarseAreaName(input.areaName, division);

  const pNorm = prescribedBrand.toLowerCase();
  const dNorm = dispensedBrand.toLowerCase();
  const wasSubstituted = Boolean(pNorm && dNorm && pNorm !== dNorm);

  return {
    p_division: division,
    p_area_name: areaName,
    p_age_band: ageBand,
    p_sex: normalizeAnalyticsSex(input.sex),
    p_generic_name: genericName || 'Unknown Generic',
    p_prescribed_brand: prescribedBrand || dispensedBrand || 'Unknown Brand',
    p_dispensed_brand: dispensedBrand || prescribedBrand || 'Unknown Brand',
    p_was_substituted: wasSubstituted,
    p_had_safety_flag: Boolean(input.hadSafetyFlag),
    p_safety_flag_type: input.hadSafetyFlag
      ? cleanShortText(input.safetyFlagType || 'SAFETY_ALERT', 60)
      : null,
  };
}

/**
 * Pure RPC payload builder for Symptom analytics (returns null if under-18).
 */
export function buildSymptomAnalyticsRpcParams(
  input: SymptomAnalyticsInput
): Record<string, string | boolean | null> | null {
  const ageBand = toAdultAgeBand(input.age);
  if (ageBand === null) {
    return null; // Strict under-18 skip
  }

  const homeDivision = normalizeAnalyticsDivision(input.homeDivision);
  const searchedDivision = normalizeAnalyticsDivision(
    input.searchedDivision || homeDivision
  );
  const areaName = sanitizeCoarseAreaName(input.areaName, homeDivision);

  return {
    p_home_division: homeDivision,
    p_searched_division: searchedDivision,
    p_area_name: areaName,
    p_age_band: ageBand,
    p_sex: normalizeAnalyticsSex(input.sex),
    p_symptom_category:
      cleanShortText(input.symptomCategory, 60) || 'General Medicine',
    p_triage_urgency: normalizeTriageUrgency(input.triageUrgency),
    p_recommended_specialty:
      cleanShortText(input.recommendedSpecialty, 80) || 'Medicine',
    p_had_otc_self_med: Boolean(input.hadOtcSelfMed),
    p_otc_class: input.hadOtcSelfMed
      ? cleanShortText(input.otcClass || 'OTC_SELF_MED', 60)
      : null,
    p_suspected_condition_group: normalizeSuspectedConditionGroup(
      input.suspectedConditionGroup,
      input.symptomCategory || undefined
    ),
    p_symptom_peak_time: normalizeSymptomPeakTime(input.symptomPeakTime),
    p_onset_bucket: normalizeOnsetBucket(input.onsetBucket),
  };
}

/**
 * Pure RPC payload builder for Pharmacy Stock analytics.
 */
export function buildStockAnalyticsRpcParams(
  input: StockAnalyticsInput
): Record<string, string | null> | null {
  const brandName = cleanShortText(input.brandName, 80);
  const stockStatus = cleanShortText(input.stockStatus, 24).toUpperCase();
  if (!brandName || !stockStatus) {
    return null;
  }

  const division = normalizeAnalyticsDivision(input.division);
  const areaName = sanitizeCoarseAreaName(input.areaName, division);

  return {
    p_division: division,
    p_area_name: areaName,
    p_brand_name: brandName,
    p_generic_name: cleanShortText(input.genericName, 100) || 'Unknown Generic',
    p_strength: cleanShortText(input.strength, 40) || '',
    p_stock_status: stockStatus,
  };
}

/**
 * Schedules a non-blocking server background write via Next.js `after()` when inside
 * a request context, silently swallowing any error so patient flows never fail or slow down.
 */
export function safeScheduleAfter(task: () => Promise<void>): void {
  const safeRunner = async () => {
    try {
      await task();
    } catch {
      // Strictly non-blocking: never throw analytics errors into patient flows
    }
  };

  try {
    after(safeRunner);
  } catch {
    // Fallback when invoked outside a Next.js request lifecycle (e.g. unit tests)
    void safeRunner();
  }
}

export function trackRxEvent(input: RxAnalyticsInput): boolean {
  const params = buildRxAnalyticsRpcParams(input);
  if (!params) return false;

  const supabaseAdmin = getAnalyticsSupabaseAdmin();
  if (!supabaseAdmin) return false;

  safeScheduleAfter(async () => {
    await supabaseAdmin.rpc('ingest_rx_analytics', params);
  });
  return true;
}

export function trackSymptomEvent(input: SymptomAnalyticsInput): boolean {
  const params = buildSymptomAnalyticsRpcParams(input);
  if (!params) return false;

  const supabaseAdmin = getAnalyticsSupabaseAdmin();
  if (!supabaseAdmin) return false;

  safeScheduleAfter(async () => {
    await supabaseAdmin.rpc('ingest_symptom_analytics', params);
  });
  return true;
}

export function trackStockEvent(input: StockAnalyticsInput): boolean {
  const params = buildStockAnalyticsRpcParams(input);
  if (!params) return false;

  const supabaseAdmin = getAnalyticsSupabaseAdmin();
  if (!supabaseAdmin) return false;

  safeScheduleAfter(async () => {
    await supabaseAdmin.rpc('ingest_stock_analytics', params);
  });
  return true;
}
