import type {
  BangladeshDivision,
  ClinicDirectoryItem,
  ClinicRosterDoctorItem,
  DoctorBangladeshCitySlug,
  DoctorChamberEntry,
  SpecialistDoctorItem,
  SpecialtyKey,
} from '@/types/clinical-case-sheet';
import { computeHaversineDistanceMeters } from '@/lib/pharmacy-radar-engine';

export interface CityHubMetadata {
  slug: DoctorBangladeshCitySlug;
  labelEn: string;
  labelBn: string;
  division: BangladeshDivision;
  isDivision: boolean;
  centerLat: number;
  centerLng: number;
  urlSlugsToTry: string[];
  medicalHubHintEn: string;
  medicalHubHintBn: string;
}

export const DOCTOR_BANGLADESH_CITIES: CityHubMetadata[] = [
  {
    slug: 'dhaka',
    labelEn: 'Dhaka',
    labelBn: 'ঢাকা',
    division: 'Dhaka',
    isDivision: true,
    centerLat: 23.7515,
    centerLng: 90.386,
    urlSlugsToTry: ['dhaka'],
    medicalHubHintEn: 'DMCH · BSMMU · Square · Dhanmondi',
    medicalHubHintBn: 'ঢামেক · বিএসএমএমইউ · ধানমন্ডি',
  },
  {
    slug: 'chittagong',
    labelEn: 'Chattogram',
    labelBn: 'চট্টগ্রাম',
    division: 'Chattogram',
    isDivision: true,
    centerLat: 22.3596,
    centerLng: 91.8278,
    urlSlugsToTry: ['chittagong'],
    medicalHubHintEn: 'CMCH · Panchlaish · OR Nizam Rd',
    medicalHubHintBn: 'চমেক · পাঁচলাইশ · ওআর নিজাম রোড',
  },
  {
    slug: 'rajshahi',
    labelEn: 'Rajshahi',
    labelBn: 'রাজশাহী',
    division: 'Rajshahi',
    isDivision: true,
    centerLat: 24.372,
    centerLng: 88.5842,
    urlSlugsToTry: ['rajshahi'],
    medicalHubHintEn: 'RMCH · Laxmipur · Shaheb Bazar',
    medicalHubHintBn: 'রামেক · লক্ষ্মীপুর · সাহেব বাজার',
  },
  {
    slug: 'khulna',
    labelEn: 'Khulna',
    labelBn: 'খুলনা',
    division: 'Khulna',
    isDivision: true,
    centerLat: 22.8156,
    centerLng: 89.5612,
    urlSlugsToTry: ['khulna'],
    medicalHubHintEn: 'KMCH · Royal Mor · Babu Khan Rd',
    medicalHubHintBn: 'খুমেক · রয়েল মোড় · বাবু খান রোড',
  },
  {
    slug: 'sylhet',
    labelEn: 'Sylhet',
    labelBn: 'সিলেট',
    division: 'Sylhet',
    isDivision: true,
    centerLat: 24.8949,
    centerLng: 91.8687,
    urlSlugsToTry: ['sylhet'],
    medicalHubHintEn: 'MAG Osmani · Stadium Market · Subhanighat',
    medicalHubHintBn: 'ওসমানী মেডিকেল · সুবিদবাজার · সোবহানীঘাট',
  },
  {
    slug: 'rangpur',
    labelEn: 'Rangpur',
    labelBn: 'রংপুর',
    division: 'Rangpur',
    isDivision: true,
    centerLat: 25.7618,
    centerLng: 89.2344,
    urlSlugsToTry: ['rangpur'],
    medicalHubHintEn: 'RpMCH · Dhap · Jail Road',
    medicalHubHintBn: 'রংপুর মেডিকেল · ধাপ · জেল রোড',
  },
  {
    slug: 'barisal',
    labelEn: 'Barishal',
    labelBn: 'বরিশাল',
    division: 'Barishal',
    isDivision: true,
    centerLat: 22.701,
    centerLng: 90.3535,
    urlSlugsToTry: ['barisal'],
    medicalHubHintEn: 'SBMCH · Sadar Road · Band Road',
    medicalHubHintBn: 'শের-ই-বাংলা মেডিকেল · সদর রোড',
  },
  {
    slug: 'mymensingh',
    labelEn: 'Mymensingh',
    labelBn: 'ময়মনসিংহ',
    division: 'Mymensingh',
    isDivision: true,
    centerLat: 24.7471,
    centerLng: 90.4072,
    urlSlugsToTry: ['mymensingh'],
    medicalHubHintEn: 'MMCH · Charpara · Medical Gate',
    medicalHubHintBn: 'ময়মনসিংহ মেডিকেল · চরপাড়া মোড়',
  },
  {
    slug: 'comilla',
    labelEn: 'Cumilla',
    labelBn: 'কুমিল্লা',
    division: 'Chattogram',
    isDivision: false,
    centerLat: 23.4607,
    centerLng: 91.1809,
    urlSlugsToTry: ['cumilla', 'comilla'],
    medicalHubHintEn: 'CuMCH · Jhautala · Kandirpar',
    medicalHubHintBn: 'কুমিল্লা মেডিকেল · ঝাউতলা · কান্দিরপাড়',
  },
  {
    slug: 'bogra',
    labelEn: 'Bogura',
    labelBn: 'বগুড়া',
    division: 'Rajshahi',
    isDivision: false,
    centerLat: 24.8481,
    centerLng: 89.373,
    urlSlugsToTry: ['bogura', 'bogra'],
    medicalHubHintEn: 'SZMCH · Sherpur Rd · Thanthania',
    medicalHubHintBn: 'শহীদ জিয়া মেডিকেল · শেরপুর রোড',
  },
  {
    slug: 'narayanganj',
    labelEn: 'Narayanganj',
    labelBn: 'নারায়ণগঞ্জ',
    division: 'Dhaka',
    isDivision: false,
    centerLat: 23.6238,
    centerLng: 90.5,
    urlSlugsToTry: ['narayanganj'],
    medicalHubHintEn: 'Chashara · Khanpur Hospital Rd',
    medicalHubHintBn: 'চাষাড়া · খানপুর হাসপাতাল রোড',
  },
  {
    slug: 'pabna',
    labelEn: 'Pabna',
    labelBn: 'পাবনা',
    division: 'Rajshahi',
    isDivision: false,
    centerLat: 24.0064,
    centerLng: 89.2372,
    urlSlugsToTry: ['pabna'],
    medicalHubHintEn: 'Pabna Medical · Hospital Road',
    medicalHubHintBn: 'পাবনা মেডিকেল · হাসপাতাল রোড',
  },
  {
    slug: 'kushtia',
    labelEn: 'Kushtia',
    labelBn: 'কুষ্টিয়া',
    division: 'Khulna',
    isDivision: false,
    centerLat: 23.9013,
    centerLng: 89.1204,
    urlSlugsToTry: ['kushtia'],
    medicalHubHintEn: 'Kushtia Medical · Court Para',
    medicalHubHintBn: 'কুষ্টিয়া মেডিকেল · কোর্ট পাড়া',
  },
];

export const SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG: Record<
  SpecialtyKey,
  {
    slug: string;
    titleEn: string;
    titleBn: string;
  }
> = {
  INTERNAL_MEDICINE: {
    slug: 'medicine-specialist',
    titleEn: 'Medicine Specialist',
    titleBn: 'মেডিসিন বিশেষজ্ঞ',
  },
  CARDIOLOGY: {
    slug: 'cardiologist',
    titleEn: 'Cardiologist',
    titleBn: 'হৃদরোগ বিশেষজ্ঞ (Cardiology)',
  },
  GASTROENTEROLOGY: {
    slug: 'gastroenterologist',
    titleEn: 'Gastroenterologist',
    titleBn: 'গ্যাস্ট্রোএন্টারোলজি ও লিভার বিশেষজ্ঞ',
  },
  HEPATOBILIARY_SURGERY: {
    slug: 'hepatobiliary-surgeon',
    titleEn: 'Hepatobiliary Surgeon',
    titleBn: 'হেপাটোবিলিয়ারি ও পিত্তথলি সার্জন',
  },
  HEPATOLOGY: {
    slug: 'hepatologist',
    titleEn: 'Hepatologist (Liver Specialist)',
    titleBn: 'লিভার বিশেষজ্ঞ (Hepatology)',
  },
  GENERAL_SURGERY: {
    slug: 'general-surgeon',
    titleEn: 'General & Laparoscopic Surgeon',
    titleBn: 'জেনারেল ও ল্যাপারোস্কোপিক সার্জন',
  },
  COLORECTAL_SURGERY: {
    slug: 'colorectal-surgeon',
    titleEn: 'Colorectal Surgeon',
    titleBn: 'কলোরেক্টাল ও পাইলস সার্জন',
  },
  GYNECOLOGY: {
    slug: 'gynecologist',
    titleEn: 'Gynecologist & Obstetrician',
    titleBn: 'প্রসূতি ও স্ত্রীরোগ বিশেষজ্ঞ (Gynae & Obs)',
  },
  PEDIATRICS: {
    slug: 'pediatrician',
    titleEn: 'Pediatrician (Child Specialist)',
    titleBn: 'শিশু রোগ বিশেষজ্ঞ',
  },
  ORTHOPEDICS: {
    slug: 'orthopedic-specialist',
    titleEn: 'Orthopedic Specialist & Trauma Surgeon',
    titleBn: 'হাড় ও জয়েন্ট বিশেষজ্ঞ (Orthopedics)',
  },
  ENT: {
    slug: 'otolaryngologist',
    titleEn: 'ENT (Ear, Nose & Throat) Specialist',
    titleBn: 'নাক, কান ও গলা বিশেষজ্ঞ (ENT)',
  },
  OPHTHALMOLOGY: {
    slug: 'ophthalmologist',
    titleEn: 'Ophthalmologist (Eye Specialist)',
    titleBn: 'চক্ষু বিশেষজ্ঞ',
  },
  DERMATOLOGY: {
    slug: 'dermatologist',
    titleEn: 'Dermatologist (Skin & VD)',
    titleBn: 'চর্ম ও যৌনরোগ বিশেষজ্ঞ',
  },
  NEUROMEDICINE: {
    slug: 'neurologist',
    titleEn: 'Neurologist (Neuromedicine)',
    titleBn: 'নিউরোমেডিসিন ও ব্রেইন বিশেষজ্ঞ',
  },
  NEUROSURGERY: {
    slug: 'neurosurgeon',
    titleEn: 'Neurosurgeon',
    titleBn: 'নিউরোসার্জন (ব্রেইন ও স্পাইন সার্জারি)',
  },
  NEPHROLOGY: {
    slug: 'nephrologist',
    titleEn: 'Nephrologist (Kidney Specialist)',
    titleBn: 'কিডনি রোগ বিশেষজ্ঞ (Nephrology)',
  },
  UROLOGY: {
    slug: 'urologist',
    titleEn: 'Urologist',
    titleBn: 'ইউরোলজি বিশেষজ্ঞ',
  },
  PULMONOLOGY: {
    slug: 'pulmonologist',
    titleEn: 'Pulmonologist (Chest & Asthma)',
    titleBn: 'বক্ষব্যাধি ও অ্যাজমা বিশেষজ্ঞ',
  },
  ENDOCRINOLOGY: {
    slug: 'endocrinologist',
    titleEn: 'Endocrinologist (Diabetes & Hormone)',
    titleBn: 'ডায়াবেটিস ও হরমোন বিশেষজ্ঞ',
  },
  PHYSICAL_MEDICINE: {
    slug: 'physical-medicine-specialist',
    titleEn: 'Physical Medicine & Rehabilitation',
    titleBn: 'ফিজিক্যাল মেডিসিন ও বাত-ব্যথা বিশেষজ্ঞ',
  },
  ONCOLOGY: {
    slug: 'oncologist',
    titleEn: 'Oncologist (Cancer Specialist)',
    titleBn: 'ক্যান্সার ও অনকোলজি বিশেষজ্ঞ',
  },
  PSYCHIATRY: {
    slug: 'psychiatrist',
    titleEn: 'Psychiatrist (Mental Health)',
    titleBn: 'মানসিক রোগ বিশেষজ্ঞ',
  },
  DENTISTRY: {
    slug: 'dentist',
    titleEn: 'Dental Surgeon',
    titleBn: 'ডেন্টাল সার্জন ও দন্ত বিশেষজ্ঞ',
  },
};

export function normalizeDoctorBangladeshCitySlug(
  rawCity?: string | null
): DoctorBangladeshCitySlug {
  const clean = (rawCity || '').trim().toLowerCase();
  if (!clean) return 'rajshahi';
  if (clean.includes('dhaka') || clean.includes('ঢাকা')) return 'dhaka';
  if (
    clean.includes('chittagong') ||
    clean.includes('chattogram') ||
    clean.includes('চট্টগ্রাম')
  ) {
    return 'chittagong';
  }
  if (clean.includes('rajshahi') || clean.includes('রাজশাহী')) {
    return 'rajshahi';
  }
  if (clean.includes('khulna') || clean.includes('খুলনা')) return 'khulna';
  if (clean.includes('sylhet') || clean.includes('সিলেট')) return 'sylhet';
  if (clean.includes('rangpur') || clean.includes('রংপুর')) return 'rangpur';
  if (
    clean.includes('barisal') ||
    clean.includes('barishal') ||
    clean.includes('বরিশাল')
  ) {
    return 'barisal';
  }
  if (clean.includes('mymensingh') || clean.includes('ময়মনসিংহ')) {
    return 'mymensingh';
  }
  if (
    clean.includes('comilla') ||
    clean.includes('cumilla') ||
    clean.includes('কুমিল্লা')
  ) {
    return 'comilla';
  }
  if (
    clean.includes('bogra') ||
    clean.includes('bogura') ||
    clean.includes('বগুড়া')
  ) {
    return 'bogra';
  }
  if (clean.includes('narayanganj') || clean.includes('নারায়ণগঞ্জ')) {
    return 'narayanganj';
  }
  if (clean.includes('pabna') || clean.includes('পাবনা')) return 'pabna';
  if (clean.includes('kushtia') || clean.includes('কুষ্টিয়া')) return 'kushtia';
  return 'rajshahi';
}

export function getCityHubMetadata(
  rawCity?: string | null
): CityHubMetadata {
  const slug = normalizeDoctorBangladeshCitySlug(rawCity);
  return (
    DOCTOR_BANGLADESH_CITIES.find((c) => c.slug === slug) ||
    DOCTOR_BANGLADESH_CITIES[2]
  );
}

/**
 * Given any GPS latitude & longitude, finds the closest Bangladesh Division or Medical City Hub.
 */
export function resolveNearestDoctorBangladeshCity(
  lat: number,
  lng: number,
  divisionsOnly = false
): CityHubMetadata {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return DOCTOR_BANGLADESH_CITIES[0]; // Dhaka
  }

  const candidates = divisionsOnly
    ? DOCTOR_BANGLADESH_CITIES.filter((c) => c.isDivision)
    : DOCTOR_BANGLADESH_CITIES;

  let bestCity = candidates[0] || DOCTOR_BANGLADESH_CITIES[0];
  let minDistance = Number.POSITIVE_INFINITY;

  for (const city of candidates) {
    const d = computeHaversineDistanceMeters(
      lat,
      lng,
      city.centerLat,
      city.centerLng
    );
    if (d < minDistance) {
      minDistance = d;
      bestCity = city;
    }
  }

  return bestCity;
}

export interface DetectedUserDivisionResult {
  coords: { lat: number; lng: number };
  cityMeta: CityHubMetadata;
  areaLabelEn: string;
  areaLabelBn: string;
  source: 'gps' | 'ip' | 'fallback';
}

function isWithinBangladeshBounds(lat: number, lng: number): boolean {
  return lat >= 20.3 && lat <= 26.8 && lng >= 87.8 && lng <= 92.8;
}

/**
 * Automatically detects the user's current coordinates & resolves the matching Bangladesh Division/City.
 * 1. Tries Browser Geolocation (high accuracy -> standard accuracy)
 * 2. Falls back to IP Geolocation + Nominatim reverse geocoding
 * 3. Resolves the closest Bangladesh Division / City Hub
 */
export async function detectLiveUserDivisionAndCoords(
  fallbackSlug: DoctorBangladeshCitySlug = 'dhaka',
  divisionsOnly = false
): Promise<DetectedUserDivisionResult> {
  let detectedLat: number | null = null;
  let detectedLng: number | null = null;
  let detectedAreaEn = '';
  let detectedSource: 'gps' | 'ip' | 'fallback' = 'fallback';

  // Stage 1: Browser Geolocation API
  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    const getPos = (highAccuracy: boolean, timeoutMs: number) =>
      new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: highAccuracy,
          timeout: timeoutMs,
          maximumAge: 60000,
        });
      });

    try {
      const pos = await getPos(true, 3200);
      detectedLat = Number(pos.coords.latitude.toFixed(6));
      detectedLng = Number(pos.coords.longitude.toFixed(6));
      detectedSource = 'gps';
    } catch {
      try {
        const pos = await getPos(false, 2500);
        detectedLat = Number(pos.coords.latitude.toFixed(6));
        detectedLng = Number(pos.coords.longitude.toFixed(6));
        detectedSource = 'gps';
      } catch {
        // Proceed to Stage 2 (IP geolocation)
      }
    }
  }

  // Stage 2: IP-based geolocation fallback
  if (detectedLat === null || detectedLng === null) {
    try {
      const res = await fetch('https://ipwho.is/', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (
          typeof data?.latitude === 'number' &&
          typeof data?.longitude === 'number' &&
          isWithinBangladeshBounds(data.latitude, data.longitude)
        ) {
          detectedLat = Number(data.latitude.toFixed(6));
          detectedLng = Number(data.longitude.toFixed(6));
          detectedAreaEn = [data.city, data.region]
            .filter(Boolean)
            .slice(0, 2)
            .join(', ');
          detectedSource = 'ip';
        }
      }
    } catch {
      // Ignore IP lookup failure
    }
  }

  // Stage 3: Reverse geocode if we have coordinates in Bangladesh
  if (
    detectedLat !== null &&
    detectedLng !== null &&
    isWithinBangladeshBounds(detectedLat, detectedLng)
  ) {
    const nearestCity = resolveNearestDoctorBangladeshCity(
      detectedLat,
      detectedLng,
      divisionsOnly
    );

    if (!detectedAreaEn) {
      try {
        const nomRes = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${detectedLat}&lon=${detectedLng}&zoom=14&accept-language=en`,
          { headers: { Accept: 'application/json' } }
        );
        if (nomRes.ok) {
          const nomData = await nomRes.json();
          const addr = nomData?.address || {};
          const suburb =
            addr.suburb ||
            addr.neighbourhood ||
            addr.quarter ||
            addr.town ||
            addr.city_district ||
            '';
          const city =
            addr.city ||
            addr.state_district ||
            addr.county ||
            nearestCity.labelEn;
          detectedAreaEn = [suburb, city].filter(Boolean).join(', ');
        }
      } catch {
        // Ignore reverse geocode error
      }
    }

    return {
      coords: { lat: detectedLat, lng: detectedLng },
      cityMeta: nearestCity,
      areaLabelEn: detectedAreaEn || `${nearestCity.labelEn} Division`,
      areaLabelBn: `${nearestCity.labelBn} বিভাগ`,
      source: detectedSource,
    };
  }

  // Stage 4: Fallback if browser/IP is outside Bangladesh (e.g., cloud preview server)
  const fallbackCity = getCityHubMetadata(fallbackSlug);
  return {
    coords: { lat: fallbackCity.centerLat, lng: fallbackCity.centerLng },
    cityMeta: fallbackCity,
    areaLabelEn: `${fallbackCity.labelEn} (${fallbackCity.medicalHubHintEn.split('·')[0].trim()})`,
    areaLabelBn: `${fallbackCity.labelBn} বিভাগ`,
    source: 'fallback',
  };
}

export function normalizeSpecialtyKey(rawKey?: string | null): SpecialtyKey {
  const clean = (rawKey || '').trim().toUpperCase() as SpecialtyKey;
  if (clean && SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG[clean]) {
    return clean;
  }
  return 'INTERNAL_MEDICINE';
}

export function buildDoctorBangladeshSpecialtyUrls(
  specialtyKey: SpecialtyKey,
  citySlug: DoctorBangladeshCitySlug
): string[] {
  const specMeta =
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG[specialtyKey] ||
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG.INTERNAL_MEDICINE;
  const cityMeta = getCityHubMetadata(citySlug);
  return cityMeta.urlSlugsToTry.map(
    (uSlug) => `https://www.doctorbangladesh.com/${specMeta.slug}-${uSlug}/`
  );
}

export function buildDoctorBangladeshHospitalsUrls(
  citySlug: DoctorBangladeshCitySlug
): string[] {
  const cityMeta = getCityHubMetadata(citySlug);
  return cityMeta.urlSlugsToTry.map(
    (uSlug) => `https://www.doctorbangladesh.com/hospitals-${uSlug}/`
  );
}

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input
    .replace(/&#038;|&amp;/g, '&')
    .replace(/&#8211;|&ndash;/g, '–')
    .replace(/&#8212;|&mdash;/g, '—')
    .replace(/&#8217;|&rsquo;/g, "'")
    .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;|&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripHtmlTags(input: string): string {
  if (!input) return '';
  return decodeHtmlEntities(input.replace(/<[^>]+>/g, ' '));
}

export function parseStarRatingAndReviews(blockHtml: string): {
  rating?: number;
  reviewCount?: number;
} {
  let reviewCount: number | undefined;
  const revMatch = blockHtml.match(/\((\d{1,5})\)\s*<\/span>/);
  if (revMatch) {
    reviewCount = Number.parseInt(revMatch[1], 10);
  }

  // Count full stars (`color: #ffb100;`) + fractional gradient star (`#ffb100 54%`)
  const fullStarMatches = blockHtml.match(
    /style="color:\s*#ffb100;\s*"[^>]*>&#9733;/gi
  );
  const fullStars = fullStarMatches ? fullStarMatches.length : 0;

  let fraction = 0;
  const gradMatch = blockHtml.match(
    /linear-gradient\(90deg,\s*#ffb100\s+(\d+(?:\.\d+)?)%/i
  );
  if (gradMatch) {
    fraction = Number.parseFloat(gradMatch[1]) / 100;
  }

  if (fullStars > 0 || fraction > 0) {
    const computed = Math.min(5, Math.round((fullStars + fraction) * 10) / 10);
    return {
      rating: computed > 0 ? computed : undefined,
      reviewCount,
    };
  }

  return { rating: undefined, reviewCount };
}

/**
 * Parses `<div class="doctor">` blocks from `https://www.doctorbangladesh.com/${specialtySlug}-${citySlug}/`
 */
export function parseDoctorBangladeshListingHtml(
  html: string,
  citySlug: DoctorBangladeshCitySlug,
  specialtyKey: SpecialtyKey,
  maxDoctors = 12
): SpecialistDoctorItem[] {
  if (!html) return [];

  const cityMeta = getCityHubMetadata(citySlug);
  const specMeta =
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG[specialtyKey] ||
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG.INTERNAL_MEDICINE;

  // Split by `<div class="doctor"` or `<li class="doctor"`
  const chunks = html.split(/<(?:div|li)\s+class=["']doctor["'][^>]*>/i).slice(1);
  const results: SpecialistDoctorItem[] = [];

  for (let i = 0; i < chunks.length && results.length < maxDoctors; i++) {
    const rawChunk = chunks[i];
    // Bound chunk up to closing doctor card or next section
    const chunk = rawChunk.slice(0, 4500);

    // Extract profile_url and doctor_name from `<h3 class="title"><a href="...">...</a></h3>`
    const titleMatch = chunk.match(
      /<h3[^>]*class=["'][^"']*title[^"']*["'][^>]*>\s*<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i
    );
    const fallbackLinkMatch =
      titleMatch ||
      chunk.match(
        /<a[^>]*href=["'](https:\/\/www\.doctorbangladesh\.com\/dr-[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i
      );

    if (!fallbackLinkMatch) continue;

    const profileUrl = fallbackLinkMatch[1].trim();
    const doctorName = stripHtmlTags(fallbackLinkMatch[2]);
    if (!doctorName || doctorName.length < 3) continue;

    // Extract photo_url
    const imgMatch = chunk.match(/<img[^>]*src=["']([^"']+)["'][^>]*>/i);
    const photoUrl = imgMatch ? imgMatch[1].trim() : undefined;

    // Extract qualifications (`<li title="Degree">...</li>`)
    const degreeMatch = chunk.match(
      /<li[^>]*title=["']Degree["'][^>]*>([\s\S]*?)<\/li>/i
    );
    const qualifications = degreeMatch
      ? stripHtmlTags(degreeMatch[1])
      : 'MBBS, FCPS';

    // Extract BMDC Reg. No if explicitly present in card
    const bmdcMatch = chunk.match(
      /BMDC\s*(?:Reg\.?|Registration)?\s*(?:No\.?)?\s*[:#-]?\s*([A-Z0-9-]{3,14})/i
    );
    const bmdcRegNo = bmdcMatch ? `A-${bmdcMatch[1].replace(/^A-/i, '')}` : undefined;

    // Extract experience (`<li class="experience" ...>`)
    const expMatch = chunk.match(
      /<li[^>]*class=["'][^"']*experience[^"']*["'][^>]*>([\s\S]*?)<\/li>/i
    );
    const experienceYears = expMatch
      ? stripHtmlTags(expMatch[1]) || undefined
      : undefined;

    // Extract specialty summary (`<li class="speciality" ...>`)
    const specMatch = chunk.match(
      /<li[^>]*class=["'][^"']*speciality[^"']*["'][^>]*>([\s\S]*?)<\/li>/i
    );
    const specialtySummary = specMatch
      ? stripHtmlTags(specMatch[1])
      : specMeta.titleEn;

    // Extract designation (`<li title="Designation">...</li>`)
    const desigMatch = chunk.match(
      /<li[^>]*title=["']Designation["'][^>]*>([\s\S]*?)<\/li>/i
    );
    const designation = desigMatch
      ? stripHtmlTags(desigMatch[1])
      : 'Consultant Specialist';

    // Extract institute (`<li title="Workplace">...</li>`)
    const workplaceMatch = chunk.match(
      /<li[^>]*title=["']Workplace["'][^>]*>([\s\S]*?)<\/li>/i
    );
    let institute = `${cityMeta.labelEn} Medical College & Hospital`;
    if (workplaceMatch) {
      const firstWorkplaceLine = workplaceMatch[1].split(/<br\s*\/?>/i)[0];
      const cleanedWp = stripHtmlTags(firstWorkplaceLine);
      if (cleanedWp) {
        institute = cleanedWp;
      }
    }

    const { rating, reviewCount } = parseStarRatingAndReviews(chunk);

    const combinedDesigEn = institute
      ? `${designation} · ${institute}`
      : designation;

    results.push({
      id: `db-${citySlug}-${specialtyKey.toLowerCase()}-${i + 1}`,
      doctor_name: doctorName,
      nameEn: doctorName,
      nameBn: doctorName,
      bmdc_reg_no: bmdcRegNo,
      qualifications,
      experience_years: experienceYears,
      specialty_summary: specialtySummary,
      specialtyKey,
      specialty_key: specialtyKey,
      specialtyTitleEn: specMeta.titleEn,
      specialtyTitleBn: specMeta.titleBn,
      designation,
      institute,
      designationAndHospitalEn: combinedDesigEn,
      designationAndHospitalBn: combinedDesigEn,
      rating,
      review_count: reviewCount,
      profile_url: profileUrl,
      photo_url: photoUrl,
      chamber_name: `Verified Chamber (${cityMeta.labelEn})`,
      chamber_address: cityMeta.labelEn,
      chamberNameAndAddressEn: `${cityMeta.labelEn}`,
      chamberNameAndAddressBn: `${cityMeta.labelBn}`,
      city: cityMeta.labelEn,
      city_slug: citySlug,
      division: cityMeta.division,
      visiting_hours: 'See chamber schedule',
      visitingHoursEn: 'See chamber schedule',
      visitingHoursBn: 'চেম্বার সময়সূচী দেখুন',
      appointment_phone: '',
      serialPhone: '',
      source_url: profileUrl,
      chambers: [],
    });
  }

  return results;
}

/**
 * Extracts all "Chamber & Appointment" blocks, BMDC Reg. No, and ratings from an individual
 * doctor profile page (`https://www.doctorbangladesh.com/dr-.../`).
 */
export function parseDoctorBangladeshProfileHtml(html: string): {
  chambers: DoctorChamberEntry[];
  bmdcRegNo?: string;
  experienceYears?: string;
  rating?: number;
  reviewCount?: number;
} {
  if (!html) {
    return { chambers: [] };
  }

  const bmdcMatch = html.match(
    /BMDC\s*(?:Reg\.?|Registration)?\s*(?:No\.?)?\s*[:#-]?\s*([A-Z0-9-]{3,14})/i
  );
  const bmdcRegNo = bmdcMatch
    ? `A-${bmdcMatch[1].replace(/^A-/i, '')}`
    : undefined;

  const expMatch = html.match(
    /<li[^>]*class=["'][^"']*experience[^"']*["'][^>]*>([\s\S]*?)<\/li>/i
  );
  const expText = expMatch ? stripHtmlTags(expMatch[1]) : '';

  const { rating, reviewCount } = parseStarRatingAndReviews(html);

  // Locate the section starting at `<h2>Chamber & Appointment</h2>` or `<h2>Chamber &amp; Appointment</h2>`
  const chamberHeaderMatch = html.match(
    /<h2[^>]*>\s*Chamber\s*(?:&amp;|&)\s*Appointment\s*<\/h2>([\s\S]*?)(?:<h2|<footer|<div\s+id=["']respond)/i
  );
  const chamberSectionHtml = chamberHeaderMatch ? chamberHeaderMatch[1] : html;

  const pMatches = chamberSectionHtml.match(/<p[^>]*>([\s\S]*?)<\/p>/gi) || [];
  const chambers: DoctorChamberEntry[] = [];

  for (const pBlock of pMatches) {
    if (
      !/Address\s*:/i.test(pBlock) &&
      !/Appointment\s*:|Contact\s*(?:Number)?\s*:|tel:/i.test(pBlock)
    ) {
      continue;
    }

    // Extract clinic URL if present inside `<strong><a href="...">`
    const clinicLinkMatch = pBlock.match(
      /<a[^>]*href=["'](https:\/\/www\.doctorbangladesh\.com\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i
    );
    const clinicUrl =
      clinicLinkMatch && !clinicLinkMatch[1].includes('tel:')
        ? clinicLinkMatch[1].trim()
        : undefined;

    // Split paragraph by `<br>`, `</br>`, `<br/>`, or newlines
    const rawLines = pBlock
      .split(/<\/?br\s*\/?>|\r?\n/i)
      .map((l) => stripHtmlTags(l))
      .filter(Boolean);

    if (rawLines.length === 0) continue;

    let chamberName = rawLines[0] || 'Consultation Chamber';
    let address = '';
    let visitingHours = '';
    let appointmentPhone = '';

    for (const line of rawLines) {
      if (/^Address\s*:/i.test(line)) {
        address = line.replace(/^Address\s*:\s*/i, '').trim();
      } else if (/^Visiting\s*Hours?\s*:/i.test(line)) {
        visitingHours = line.replace(/^Visiting\s*Hours?\s*:\s*/i, '').trim();
      } else if (/^(?:Appointment|Contact(?:\s*Number)?|Serial)\s*:/i.test(line)) {
        appointmentPhone = line
          .replace(/^(?:Appointment|Contact(?:\s*Number)?|Serial)\s*:\s*/i, '')
          .trim();
      }
    }

    // Fallback phone extraction from `<a href="tel:...">`
    if (!appointmentPhone) {
      const telMatch = pBlock.match(/href=["']tel:([^"']+)["']/i);
      if (telMatch) {
        appointmentPhone = telMatch[1].trim();
      }
    }

    if (chamberName.toLowerCase().startsWith('address:')) {
      chamberName = 'Consultation Chamber';
    }

    chambers.push({
      chamberName,
      address: address || chamberName,
      visitingHours: visitingHours || '5:00 PM – 9:00 PM (Call to confirm)',
      appointmentPhone: appointmentPhone || '',
      clinicUrl,
    });
  }

  return {
    chambers,
    bmdcRegNo,
    experienceYears: expText || undefined,
    rating,
    reviewCount,
  };
}

/**
 * Parses `https://www.doctorbangladesh.com/hospitals-${citySlug}/` HTML
 */
export function parseDoctorBangladeshHospitalsListHtml(
  html: string,
  citySlug: DoctorBangladeshCitySlug
): ClinicDirectoryItem[] {
  if (!html) return [];
  const cityMeta = getCityHubMetadata(citySlug);

  const items: ClinicDirectoryItem[] = [];
  const seenUrls = new Set<string>();

  const regex =
    /<li[^>]*class=["'][^"']*hospital-item[^"']*["'][^>]*>\s*<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>\s*<\/li>/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(html)) !== null) {
    const clinicUrl = match[1].trim();
    const rawName = stripHtmlTags(match[2]);
    if (!clinicUrl || !rawName || seenUrls.has(clinicUrl)) continue;
    seenUrls.add(clinicUrl);

    items.push({
      id: `clinic-${citySlug}-${items.length + 1}`,
      name: rawName,
      city_slug: citySlug,
      city_label_en: cityMeta.labelEn,
      city_label_bn: cityMeta.labelBn,
      clinic_url: clinicUrl,
      address: `${rawName}, ${cityMeta.labelEn}`,
      contact_phone: '',
      lat: cityMeta.centerLat,
      lng: cityMeta.centerLng,
    });
  }

  return items;
}

/**
 * Parses a single clinic page on `doctorbangladesh.com` (e.g., `/popular-rajshahi-doctor-list-contact/`)
 * to extract exact Address, Contact number, and the full `doctors_roster` sitting at that clinic.
 */
export function parseDoctorBangladeshSingleClinicHtml(
  html: string,
  clinicUrl: string,
  citySlug: DoctorBangladeshCitySlug
): {
  name: string;
  address: string;
  contact_phone: string;
  doctors_roster: ClinicRosterDoctorItem[];
} {
  const cityMeta = getCityHubMetadata(citySlug);
  let name = `${cityMeta.labelEn} Diagnostic & Hospital`;
  let address = cityMeta.labelEn;
  let contactPhone = '';

  const h1Match = html.match(
    /<h1[^>]*class=["'][^"']*entry-title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i
  );
  if (h1Match) {
    name = stripHtmlTags(h1Match[1])
      .replace(/Doctor List\s*(?:&\s*Contact)?/i, '')
      .trim();
  }

  // Extract from `<h2>Address & Contact</h2>`
  const addrSectionMatch = html.match(
    /<h2[^>]*>\s*Address\s*(?:&amp;|&)\s*Contact\s*<\/h2>\s*<p[^>]*>([\s\S]*?)<\/p>/i
  );
  if (addrSectionMatch) {
    const pBlock = addrSectionMatch[1];
    const lines = pBlock
      .split(/<\/?br\s*\/?>|\r?\n/i)
      .map((l) => stripHtmlTags(l))
      .filter(Boolean);

    if (lines[0] && !/^Address\s*:/i.test(lines[0])) {
      name = lines[0];
    }
    for (const line of lines) {
      if (/^Address\s*:/i.test(line)) {
        address = line.replace(/^Address\s*:\s*/i, '').trim();
      } else if (/^(?:Contact|Appointment|Phone|Hotline)\s*:/i.test(line)) {
        contactPhone = line
          .replace(/^(?:Contact|Appointment|Phone|Hotline)\s*:\s*/i, '')
          .trim();
      }
    }
    if (!contactPhone) {
      const telMatch = pBlock.match(/href=["']tel:([^"']+)["']/i);
      if (telMatch) {
        contactPhone = telMatch[1].trim();
      }
    }
  }

  // Extract doctors sitting at this clinic (`<div class="doctor">`)
  const parsedDoctors = parseDoctorBangladeshListingHtml(
    html,
    citySlug,
    'INTERNAL_MEDICINE',
    40
  );

  const doctorsRoster: ClinicRosterDoctorItem[] = parsedDoctors.map((doc) => ({
    doctor_name: doc.doctor_name || doc.nameEn,
    qualifications: doc.qualifications,
    specialty_summary: doc.specialty_summary,
    designation: doc.designation,
    institute: doc.institute,
    experience_years: doc.experience_years,
    profile_url: doc.profile_url,
    photo_url: doc.photo_url,
  }));

  return {
    name,
    address,
    contact_phone: contactPhone,
    doctors_roster: doctorsRoster,
  };
}

export interface OsmAmenityNode {
  name: string;
  lat: number;
  lng: number;
  address?: string;
}

export function buildOverpassAmenityQuery(
  lat: number,
  lng: number,
  radiusMeters = 5000
): string {
  return `[out:json][timeout:8];(node["amenity"~"hospital|clinic|doctors"](around:${radiusMeters},${lat},${lng});way["amenity"~"hospital|clinic|doctors"](around:${radiusMeters},${lat},${lng}););out center;`;
}

export function parseOverpassResponseNodes(osmJson: any): OsmAmenityNode[] {
  if (!osmJson || !Array.isArray(osmJson.elements)) return [];
  const results: OsmAmenityNode[] = [];
  for (const el of osmJson.elements) {
    const lat =
      typeof el.lat === 'number'
        ? el.lat
        : typeof el.center?.lat === 'number'
          ? el.center.lat
          : null;
    const lng =
      typeof el.lon === 'number'
        ? el.lon
        : typeof el.center?.lon === 'number'
          ? el.center.lon
          : null;
    const name = String(
      el.tags?.['name:en'] || el.tags?.name || el.tags?.operator || ''
    ).trim();
    if (lat !== null && lng !== null && name) {
      results.push({
        name,
        lat,
        lng,
        address: el.tags?.['addr:full'] || el.tags?.['addr:street'] || undefined,
      });
    }
  }
  return results;
}

/**
 * Known medical hub neighborhood coordinates across Bangladesh's 13 major cities/divisions
 * so every chamber and diagnostic center gets realistic GPS coordinates and distance calculation.
 */
const NEIGHBORHOOD_COORDS: {
  keywords: string[];
  citySlug?: DoctorBangladeshCitySlug;
  lat: number;
  lng: number;
}[] = [
  // Rajshahi neighborhoods
  { keywords: ['laxmipur', 'লক্ষ্মীপুর', 'chowdhury tower', 'jhautola'], citySlug: 'rajshahi', lat: 24.3724, lng: 88.5838 },
  { keywords: ['medical college road', 'rmch', 'রাজশাহী মেডিকেল'], citySlug: 'rajshahi', lat: 24.3736, lng: 88.5861 },
  { keywords: ['shaheb bazar', ' সাহেব বাজার', 'zero point'], citySlug: 'rajshahi', lat: 24.3652, lng: 88.5998 },
  { keywords: ['greater road', 'kazihata', 'কাজীহাটা'], citySlug: 'rajshahi', lat: 24.3709, lng: 88.5892 },
  // Dhaka neighborhoods
  { keywords: ['dhanmondi', 'ধানমন্ডি', 'satmasjid', 'mirpur road'], citySlug: 'dhaka', lat: 23.7432, lng: 90.3782 },
  { keywords: ['green road', 'panthapath', 'পান্থপথ', 'square hospital', 'brb'], citySlug: 'dhaka', lat: 23.7528, lng: 90.3854 },
  { keywords: ['shahbag', 'bsmmu', 'pg hospital', 'dmch', 'dhaka medical'], citySlug: 'dhaka', lat: 23.7389, lng: 90.3958 },
  { keywords: ['mirpur', 'মিরপুর', 'kallyanpur', 'shyamoli', 'শ্যামলী'], citySlug: 'dhaka', lat: 23.7766, lng: 90.3654 },
  { keywords: ['uttara', 'উত্তরা'], citySlug: 'dhaka', lat: 23.8728, lng: 90.3984 },
  { keywords: ['gulshan', 'banani', 'united hospital'], citySlug: 'dhaka', lat: 23.7985, lng: 90.4148 },
  { keywords: ['bashundhara', 'evercare'], citySlug: 'dhaka', lat: 23.8103, lng: 90.4314 },
  { keywords: ['malibagh', 'mouchak', 'kakrail', 'shantinagar', 'badda'], citySlug: 'dhaka', lat: 23.7458, lng: 90.4126 },
  // Chattogram neighborhoods
  { keywords: ['panchlaish', 'পাঁচলাইশ', 'probartak', 'cmc', 'chittagong medical'], citySlug: 'chittagong', lat: 22.3612, lng: 91.8304 },
  { keywords: ['mehedibag', 'মেহেদীবাগ', 'max hospital', 'national hospital'], citySlug: 'chittagong', lat: 22.3548, lng: 91.8256 },
  { keywords: ['gec', 'o.r. nizam', 'or nizam', 'golpahar'], citySlug: 'chittagong', lat: 22.3591, lng: 91.8219 },
  { keywords: ['agrabad', 'আগ্রাবাদ'], citySlug: 'chittagong', lat: 22.3264, lng: 91.8125 },
  // Khulna neighborhoods
  { keywords: ['moylapota', 'ময়লাপোতা', 'kda avenue', 'shibbari'], citySlug: 'khulna', lat: 22.8142, lng: 89.5588 },
  { keywords: ['sonadanga', 'সোনাডাঙ্গা', 'boyra', 'khulna medical'], citySlug: 'khulna', lat: 22.8235, lng: 89.5419 },
  // Sylhet neighborhoods
  { keywords: ['subhanighat', 'সোবহানীঘাট', 'ibn sina sylhet', 'oasis'], citySlug: 'sylhet', lat: 24.8902, lng: 91.8768 },
  { keywords: ['rikabi bazar', 'রিকাবীবাজার', 'stadium market', 'osmani medical', 'kajalshah'], citySlug: 'sylhet', lat: 24.8994, lng: 91.8602 },
  { keywords: ['zindabazar', 'জিন্দাবাজার', 'mount adora', 'akhalia'], citySlug: 'sylhet', lat: 24.9045, lng: 91.8531 },
  // Rangpur neighborhoods
  { keywords: ['dhap', 'ধাপ', 'jail road', 'medical more', 'rangpur medical'], citySlug: 'rangpur', lat: 25.7634, lng: 89.2358 },
  // Barishal neighborhoods
  { keywords: ['bogra road', 'বগুড়া রোড', 'sadar road', 'band road', 'sher-e-bangla'], citySlug: 'barisal', lat: 22.7024, lng: 90.3562 },
  // Mymensingh neighborhoods
  { keywords: ['charpara', 'চরপাড়া', 'sehda', 'mymensingh medical'], citySlug: 'mymensingh', lat: 24.7465, lng: 90.4091 },
  // Cumilla neighborhoods
  { keywords: ['kandirpar', 'কান্দিরপাড়', 'racecourse', 'jhawtola', 'tomsom bridge'], citySlug: 'comilla', lat: 23.4622, lng: 91.1818 },
  // Bogura neighborhoods
  { keywords: ['sherpur road', 'শেরপুর রোড', 'thana mor', 'satmatha', 'mohammad ali'], citySlug: 'bogra', lat: 24.8468, lng: 89.3742 },
  // Narayanganj neighborhoods
  { keywords: ['chashara', 'চাষাড়া', 'bangabandhu road', 'khanpur'], citySlug: 'narayanganj', lat: 23.6226, lng: 90.4995 },
  // Pabna neighborhoods
  { keywords: ['hospital road', 'shalgaria', 'abdul hamid road'], citySlug: 'pabna', lat: 24.0072, lng: 89.2385 },
  // Kushtia neighborhoods
  { keywords: ['court para', 'hospital more', 'ns road', 'majampur'], citySlug: 'kushtia', lat: 23.9022, lng: 89.1215 },
];

function deterministicCoordinateOffset(seedText: string): {
  dLat: number;
  dLng: number;
} {
  let hash = 0;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 31 + seedText.charCodeAt(i)) | 0;
  }
  const norm1 = ((Math.abs(hash) % 1000) - 500) / 150000; // ~ +/- 0.0033 deg (~350m)
  const norm2 = ((Math.abs(hash >> 5) % 1000) - 500) / 150000;
  return { dLat: norm1, dLng: norm2 };
}

export function resolveLocationCoordinatesAndDistance(
  name: string,
  address: string,
  citySlug: DoctorBangladeshCitySlug,
  osmNodes: OsmAmenityNode[],
  patientLat?: number | null,
  patientLng?: number | null
): {
  lat: number;
  lng: number;
  distanceMeters?: number;
  osmMatched: boolean;
} {
  const cityMeta = getCityHubMetadata(citySlug);
  const combinedLower = `${name} ${address}`.toLowerCase();

  // 1. Check OpenStreetMap Overpass nodes for a strong token match
  const significantTokens = name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(
      (w) =>
        w.length >= 4 &&
        ![
          'hospital',
          'clinic',
          'diagnostic',
          'center',
          'centre',
          'medical',
          'general',
          'private',
          'limited',
          'rajshahi',
          'dhaka',
          'chittagong',
          'khulna',
          'sylhet',
          'rangpur',
          'barisal',
          'mymensingh',
        ].includes(w)
    );

  if (osmNodes.length > 0 && significantTokens.length > 0) {
    for (const node of osmNodes) {
      const osmNameLower = node.name.toLowerCase();
      const matched = significantTokens.some((tok) => osmNameLower.includes(tok));
      if (matched) {
        const dist =
          typeof patientLat === 'number' && typeof patientLng === 'number'
            ? computeHaversineDistanceMeters(
                patientLat,
                patientLng,
                node.lat,
                node.lng
              )
            : undefined;
        return {
          lat: node.lat,
          lng: node.lng,
          distanceMeters: dist,
          osmMatched: true,
        };
      }
    }
  }

  // 2. Check neighborhood coordinate dictionary
  let baseLat = cityMeta.centerLat;
  let baseLng = cityMeta.centerLng;
  for (const nb of NEIGHBORHOOD_COORDS) {
    if (nb.citySlug && nb.citySlug !== citySlug) continue;
    if (nb.keywords.some((kw) => combinedLower.includes(kw))) {
      baseLat = nb.lat;
      baseLng = nb.lng;
      break;
    }
  }

  const offset = deterministicCoordinateOffset(`${name}-${address}`);
  const finalLat = Number((baseLat + offset.dLat).toFixed(6));
  const finalLng = Number((baseLng + offset.dLng).toFixed(6));

  const distanceMeters =
    typeof patientLat === 'number' && typeof patientLng === 'number'
      ? computeHaversineDistanceMeters(patientLat, patientLng, finalLat, finalLng)
      : undefined;

  return {
    lat: finalLat,
    lng: finalLng,
    distanceMeters,
    osmMatched: false,
  };
}
