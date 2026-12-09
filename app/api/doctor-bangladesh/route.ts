import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type {
  ClinicDirectoryItem,
  DoctorChamberEntry,
  SpecialistDoctorItem,
  SpecialtyKey,
} from '@/types/clinical-case-sheet';
import {
  SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG,
  buildDoctorBangladeshFallbackUrls,
  buildDoctorBangladeshHospitalsUrls,
  buildDoctorBangladeshSpecialtyUrls,
  buildOverpassAmenityQuery,
  getCityHubMetadata,
  getParentSpecialtyFallbackKey,
  normalizeDoctorBangladeshCitySlug,
  normalizeSpecialtyKey,
  parseDoctorBangladeshHospitalsListHtml,
  parseDoctorBangladeshListingHtml,
  parseDoctorBangladeshProfileHtml,
  parseDoctorBangladeshSingleClinicHtml,
  parseOverpassResponseNodes,
  resolveLocationCoordinatesAndDistance,
  type OsmAmenityNode,
} from '@/lib/doctor-bangladesh-engine';
import {
  filterSpecialistsByKeyAndCity,
  parseLiveWebSpecialistsJson,
} from '@/lib/clinical-triage-engine';
import {
  SpecialistDoctorListZodSchema,
  generateWithFallback,
  getModelRotationQueue,
  safeParseGeminiJson,
} from '@/lib/ai-client';

export const dynamic = 'force-dynamic';

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const DOCTOR_BANGLADESH_TIMEOUT_MS = 6000;
const OVERPASS_TIMEOUT_MS = 4000;

const CLINICS_DIRECTORY_COLUMNS =
  'id, name, city_slug, clinic_url, address, contact_phone, lat, lng, doctors_roster, updated_at';

const SPECIALIST_DIRECTORY_COLUMNS =
  'id, doctor_name, bmdc_reg_no, qualifications, experience_years, specialty_summary, designation, institute, rating, review_count, profile_url, photo_url, chamber_name, chamber_address, visiting_hours, appointment_phone, chambers, source_url, city_slug, division, city, specialty_key, updated_at';

function getSupabaseServerClient() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false },
  });
}

async function fetchHtmlWithTimeout(
  url: string,
  timeoutMs = DOCTOR_BANGLADESH_TIMEOUT_MS
): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        Accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    // Verify it didn't redirect back to homepage `https://www.doctorbangladesh.com/`
    if (
      res.url &&
      res.url.replace(/\/+$/, '') === 'https://www.doctorbangladesh.com'
    ) {
      return null;
    }
    return await res.text();
  } catch {
    return null;
  }
}

async function fetchOverpassNodes(
  lat: number,
  lng: number,
  radiusMeters = 5000
): Promise<OsmAmenityNode[]> {
  try {
    const query = buildOverpassAmenityQuery(lat, lng, radiusMeters);
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'NirnoyDx-Medical-Platform/1.0',
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: AbortSignal.timeout(OVERPASS_TIMEOUT_MS),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return parseOverpassResponseNodes(json);
  } catch {
    return [];
  }
}

function mapCachedDoctorRow(
  row: Record<string, any>,
  citySlug: string,
  specialtyKey: SpecialtyKey,
  osmNodes: OsmAmenityNode[],
  patientLat: number | null,
  patientLng: number | null
): SpecialistDoctorItem {
  const cityMeta = getCityHubMetadata(citySlug);
  const specMeta =
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG[specialtyKey] ||
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG.INTERNAL_MEDICINE;

  const doctorName = String(
    row.doctor_name || row.name_en || row.name || ''
  ).trim();
  const designation = String(
    row.designation || row.designation_and_hospital_en || 'Consultant Specialist'
  ).trim();
  const institute = String(
    row.institute || `${cityMeta.labelEn} Medical College & Hospital`
  ).trim();
  const chamberName = String(
    row.chamber_name || `Diagnostic & Consultation Center, ${cityMeta.labelEn}`
  ).trim();
  const chamberAddress = String(
    row.chamber_address || cityMeta.labelEn
  ).trim();
  const visitingHours = String(
    row.visiting_hours || '5:00 PM – 9:00 PM (Closed Friday)'
  ).trim();
  const appointmentPhone = String(
    row.appointment_phone || row.serial_phone || ''
  ).trim();

  let rawChambers: DoctorChamberEntry[] = [];
  if (Array.isArray(row.chambers) && row.chambers.length > 0) {
    rawChambers = row.chambers.map((c: any) => ({
      chamberName: String(c.chamberName || c.chamber_name || chamberName),
      address: String(c.address || c.chamber_address || chamberAddress),
      visitingHours: String(
        c.visitingHours || c.visiting_hours || visitingHours
      ),
      appointmentPhone: String(
        c.appointmentPhone || c.appointment_phone || appointmentPhone
      ),
      clinicUrl: c.clinicUrl ? String(c.clinicUrl) : undefined,
      lat: typeof c.lat === 'number' ? c.lat : undefined,
      lng: typeof c.lng === 'number' ? c.lng : undefined,
    }));
  } else {
    rawChambers = [
      {
        chamberName,
        address: chamberAddress,
        visitingHours,
        appointmentPhone,
      },
    ];
  }

  // Enrich each chamber with coordinates & distance from patient
  const enrichedChambers = rawChambers.map((ch) => {
    const loc = resolveLocationCoordinatesAndDistance(
      ch.chamberName,
      ch.address,
      cityMeta.slug,
      osmNodes,
      patientLat,
      patientLng
    );
    return {
      ...ch,
      lat: ch.lat ?? loc.lat,
      lng: ch.lng ?? loc.lng,
      distanceMeters: loc.distanceMeters,
    };
  });

  // Pick nearest chamber if patient GPS is available, otherwise primary chamber
  const primaryChamber = enrichedChambers[0] || {
    chamberName,
    address: chamberAddress,
    visitingHours,
    appointmentPhone,
  };

  let bestDistance = primaryChamber.distanceMeters;
  let bestLat = primaryChamber.lat;
  let bestLng = primaryChamber.lng;
  for (const ch of enrichedChambers) {
    if (
      typeof ch.distanceMeters === 'number' &&
      (bestDistance === undefined || ch.distanceMeters < bestDistance)
    ) {
      bestDistance = ch.distanceMeters;
      bestLat = ch.lat;
      bestLng = ch.lng;
    }
  }

  const combinedChamberEn =
    chamberAddress &&
    !chamberName.toLowerCase().includes(chamberAddress.toLowerCase())
      ? `${chamberName} — ${chamberAddress}`
      : chamberName;

  const combinedDesigEn =
    institute && !designation.toLowerCase().includes(institute.toLowerCase())
      ? `${designation} · ${institute}`
      : designation;

  return {
    id: String(row.id || `sb-${cityMeta.slug}-${doctorName}`),
    doctor_name: doctorName,
    nameEn: doctorName,
    nameBn: doctorName,
    bmdc_reg_no: row.bmdc_reg_no ? String(row.bmdc_reg_no) : undefined,
    qualifications: String(row.qualifications || 'MBBS, FCPS'),
    experience_years: row.experience_years
      ? String(row.experience_years)
      : undefined,
    specialty_summary: row.specialty_summary
      ? String(row.specialty_summary)
      : specMeta.titleEn,
    specialtyKey,
    specialty_key: specialtyKey,
    specialtyTitleEn: specMeta.titleEn,
    specialtyTitleBn: specMeta.titleBn,
    designation,
    institute,
    designationAndHospitalEn: combinedDesigEn,
    designationAndHospitalBn: combinedDesigEn,
    rating: typeof row.rating === 'number' ? row.rating : undefined,
    review_count:
      typeof row.review_count === 'number' ? row.review_count : undefined,
    profile_url: row.profile_url
      ? String(row.profile_url)
      : row.source_url
        ? String(row.source_url)
        : undefined,
    photo_url: row.photo_url ? String(row.photo_url) : undefined,
    chamber_name: chamberName,
    chamber_address: chamberAddress,
    chamberNameAndAddressEn: combinedChamberEn,
    chamberNameAndAddressBn: combinedChamberEn,
    city: cityMeta.labelEn,
    city_slug: cityMeta.slug,
    division: cityMeta.division,
    visiting_hours: visitingHours,
    visitingHoursEn: visitingHours,
    visitingHoursBn: visitingHours,
    appointment_phone: appointmentPhone,
    serialPhone: appointmentPhone,
    source_url: row.profile_url || row.source_url || undefined,
    chambers: enrichedChambers,
    lat: bestLat,
    lng: bestLng,
    distance_meters: bestDistance,
  };
}

export async function GET(req: NextRequest) {
  try {
    return await handleDoctorBangladeshGet(req);
  } catch {
    const { searchParams } = new URL(req.url);
    const mode = (searchParams.get('mode') || 'doctors').trim().toLowerCase();
    const rawCity =
      searchParams.get('citySlug') ||
      searchParams.get('division') ||
      searchParams.get('city') ||
      'dhaka';
    const citySlug = normalizeDoctorBangladeshCitySlug(rawCity);
    const cityMeta = getCityHubMetadata(citySlug);
    if (mode === 'clinics') {
      return NextResponse.json({
        clinics: [],
        citySlug,
        cityLabelEn: cityMeta.labelEn,
        source: 'fallback_empty',
      });
    }
    const specialtyKey = normalizeSpecialtyKey(
      searchParams.get('specialtyKey')
    );
    const fallbackDoctors = filterSpecialistsByKeyAndCity(
      specialtyKey,
      cityMeta.division
    );
    return NextResponse.json({
      doctors: fallbackDoctors,
      specialists: fallbackDoctors,
      citySlug,
      cityLabelEn: cityMeta.labelEn,
      division: cityMeta.division,
      specialtyKey,
      source: 'verified_bd_directory',
    });
  }
}

async function handleDoctorBangladeshGet(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = (searchParams.get('mode') || 'doctors').trim().toLowerCase();
  const rawCity =
    searchParams.get('citySlug') ||
    searchParams.get('division') ||
    searchParams.get('city') ||
    'rajshahi';
  const citySlug = normalizeDoctorBangladeshCitySlug(rawCity);
  const cityMeta = getCityHubMetadata(citySlug);
  const forceRefresh = searchParams.get('forceRefresh') === 'true';

  const rawLat = searchParams.get('lat');
  const rawLng = searchParams.get('lng');
  const patientLat =
    rawLat && !Number.isNaN(Number(rawLat)) ? Number(rawLat) : null;
  const patientLng =
    rawLng && !Number.isNaN(Number(rawLng)) ? Number(rawLng) : null;

  const supabase = getSupabaseServerClient();

  // =========================================================================
  // MODE B: NEARBY CLINICS & HOSPITAL DIRECTORY (`mode=clinics`)
  // =========================================================================
  if (mode === 'clinics') {
    const clinicUrlParam = (searchParams.get('clinicUrl') || '').trim();

    // Sub-mode B1: Single Clinic Deep-Dive (`clinicUrl` passed)
    if (
      clinicUrlParam &&
      clinicUrlParam.startsWith('https://www.doctorbangladesh.com/')
    ) {
      let cachedClinicRow: Record<string, any> | null = null;
      if (supabase) {
        try {
          const { data: existingClinic } = await supabase
            .from('clinics_directory')
            .select(CLINICS_DIRECTORY_COLUMNS)
            .eq('clinic_url', clinicUrlParam)
            .maybeSingle();

          cachedClinicRow = existingClinic || null;
          if (
            !forceRefresh &&
            existingClinic &&
            Array.isArray(existingClinic.doctors_roster) &&
            existingClinic.doctors_roster.length > 0
          ) {
            return NextResponse.json({
              clinic: existingClinic,
              source: 'supabase_cache',
            });
          }
        } catch {
          // Proceed to live fetch
        }
      }

      const clinicHtml = await fetchHtmlWithTimeout(
        clinicUrlParam,
        DOCTOR_BANGLADESH_TIMEOUT_MS
      );
      if (clinicHtml) {
        const parsed = parseDoctorBangladeshSingleClinicHtml(
          clinicHtml,
          clinicUrlParam,
          citySlug
        );
        const loc = resolveLocationCoordinatesAndDistance(
          parsed.name,
          parsed.address,
          citySlug,
          [],
          patientLat,
          patientLng
        );

        const clinicDetail: ClinicDirectoryItem = {
          id: `clinic-detail-${citySlug}`,
          name: parsed.name,
          city_slug: citySlug,
          city_label_en: cityMeta.labelEn,
          city_label_bn: cityMeta.labelBn,
          clinic_url: clinicUrlParam,
          address: parsed.address,
          contact_phone: parsed.contact_phone,
          lat: loc.lat,
          lng: loc.lng,
          distance_meters: loc.distanceMeters,
          doctors_roster: parsed.doctors_roster,
        };

        if (supabase) {
          try {
            await supabase.from('clinics_directory').upsert(
              {
                name: clinicDetail.name,
                city_slug: citySlug,
                clinic_url: clinicUrlParam,
                address: clinicDetail.address,
                contact_phone: clinicDetail.contact_phone,
                lat: clinicDetail.lat,
                lng: clinicDetail.lng,
                doctors_roster: clinicDetail.doctors_roster,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'clinic_url' }
            );
          } catch {
            // Non-blocking cache write
          }
        }

        return NextResponse.json({
          clinic: clinicDetail,
          source: 'doctorbangladesh_live',
        });
      }

      if (cachedClinicRow) {
        return NextResponse.json({
          clinic: cachedClinicRow,
          source: 'supabase_cache_fallback',
        });
      }

      return NextResponse.json({
        clinic: null,
        source: 'fallback_unavailable',
      });
    }

    // Sub-mode B2: City Hospital & Diagnostic Center List (`/hospitals-${citySlug}/`)
    const searchCenterLat = patientLat ?? cityMeta.centerLat;
    const searchCenterLng = patientLng ?? cityMeta.centerLng;

    // 1. Check Supabase cache (`public.clinics_directory`)
    let cachedCityClinicItems: ClinicDirectoryItem[] = [];
    if (supabase) {
      try {
        const { data: cachedClinics, error } = await supabase
          .from('clinics_directory')
          .select(CLINICS_DIRECTORY_COLUMNS)
          .eq('city_slug', citySlug)
          .limit(30);

        if (!error && Array.isArray(cachedClinics) && cachedClinics.length > 0) {
          const enriched = cachedClinics
            .map((row: any, idx: number) => {
              const loc = resolveLocationCoordinatesAndDistance(
                String(row.name || ''),
                String(row.address || cityMeta.labelEn),
                citySlug,
                [],
                searchCenterLat,
                searchCenterLng
              );
              return {
                id: String(row.id || `clinic-${citySlug}-${idx + 1}`),
                name: String(row.name || ''),
                city_slug: citySlug,
                city_label_en: cityMeta.labelEn,
                city_label_bn: cityMeta.labelBn,
                clinic_url: String(row.clinic_url || ''),
                address: String(row.address || cityMeta.labelEn),
                contact_phone: String(row.contact_phone || ''),
                lat: typeof row.lat === 'number' ? row.lat : loc.lat,
                lng: typeof row.lng === 'number' ? row.lng : loc.lng,
                distance_meters: loc.distanceMeters,
                doctors_roster: Array.isArray(row.doctors_roster)
                  ? row.doctors_roster
                  : undefined,
              } satisfies ClinicDirectoryItem;
            })
            .sort(
              (a, b) =>
                (a.distance_meters ?? 999999) - (b.distance_meters ?? 999999)
            );

          cachedCityClinicItems = enriched;
          if (!forceRefresh && enriched.length >= 4) {
            return NextResponse.json({
              clinics: enriched,
              citySlug,
              cityLabelEn: cityMeta.labelEn,
              source: 'supabase_cache',
            });
          }
        }
      } catch {
        // Proceed to live fetch
      }
    }

    // 2. Fetch `https://www.doctorbangladesh.com/hospitals-${citySlug}/` (6s timeout) and Overpass OSM (4s timeout) in parallel
    const hospitalUrls = buildDoctorBangladeshHospitalsUrls(citySlug);
    const [osmNodes, ...htmlCandidates] = await Promise.all([
      fetchOverpassNodes(searchCenterLat, searchCenterLng, 5000),
      ...hospitalUrls.map((u) =>
        fetchHtmlWithTimeout(u, DOCTOR_BANGLADESH_TIMEOUT_MS)
      ),
    ]);

    const listingHtml = htmlCandidates.find((h) => Boolean(h)) || '';
    let clinics = parseDoctorBangladeshHospitalsListHtml(listingHtml, citySlug);

    // 3. Parallel deep-fetch of top 5 clinics on the list to populate exact Address & Contact Hotline
    if (clinics.length > 0) {
      const topClinicsToEnrich = clinics.slice(0, 5);
      const detailResults = await Promise.allSettled(
        topClinicsToEnrich.map((c) =>
          fetchHtmlWithTimeout(c.clinic_url, DOCTOR_BANGLADESH_TIMEOUT_MS)
        )
      );

      for (let i = 0; i < topClinicsToEnrich.length; i++) {
        const res = detailResults[i];
        if (res.status === 'fulfilled' && res.value) {
          const parsedDetail = parseDoctorBangladeshSingleClinicHtml(
            res.value,
            topClinicsToEnrich[i].clinic_url,
            citySlug
          );
          clinics[i] = {
            ...clinics[i],
            name: parsedDetail.name || clinics[i].name,
            address: parsedDetail.address || clinics[i].address,
            contact_phone: parsedDetail.contact_phone || clinics[i].contact_phone,
            doctors_roster:
              parsedDetail.doctors_roster.length > 0
                ? parsedDetail.doctors_roster
                : undefined,
          };
        }
      }
    }

    // 4. Match clinics against OpenStreetMap Overpass coordinates & calculate distance_meters
    clinics = clinics
      .map((clinic) => {
        const loc = resolveLocationCoordinatesAndDistance(
          clinic.name,
          clinic.address,
          citySlug,
          osmNodes,
          searchCenterLat,
          searchCenterLng
        );
        return {
          ...clinic,
          lat: loc.lat,
          lng: loc.lng,
          distance_meters: loc.distanceMeters,
          osm_matched: loc.osmMatched,
        };
      })
      .sort(
        (a, b) =>
          (a.distance_meters ?? 999999) - (b.distance_meters ?? 999999)
      );

    // 5. Upsert into `public.clinics_directory`
    if (supabase && clinics.length > 0) {
      try {
        const upsertClinicRows = clinics.map((c) => ({
          name: c.name,
          city_slug: citySlug,
          clinic_url: c.clinic_url,
          address: c.address,
          contact_phone: c.contact_phone,
          lat: c.lat,
          lng: c.lng,
          doctors_roster: c.doctors_roster || [],
          updated_at: new Date().toISOString(),
        }));
        await supabase
          .from('clinics_directory')
          .upsert(upsertClinicRows, { onConflict: 'clinic_url' });
      } catch {
        // Non-blocking cache write
      }
    }

    if (clinics.length === 0 && cachedCityClinicItems.length > 0) {
      return NextResponse.json({
        clinics: cachedCityClinicItems,
        citySlug,
        cityLabelEn: cityMeta.labelEn,
        source: 'supabase_cache_fallback',
      });
    }

    return NextResponse.json({
      clinics,
      citySlug,
      cityLabelEn: cityMeta.labelEn,
      source: clinics.length > 0 ? 'doctorbangladesh_live' : 'osm_fallback',
    });
  }

  // =========================================================================
  // MODE A: FETCH SPECIALIST DOCTORS (`mode=doctors`)
  // =========================================================================
  const specialtyKey = normalizeSpecialtyKey(searchParams.get('specialtyKey'));
  const specMeta = SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG[specialtyKey];
  const refLat = patientLat ?? cityMeta.centerLat;
  const refLng = patientLng ?? cityMeta.centerLng;

  // Step 1: Check Supabase Cache (`public.specialist_directory`)
  let cachedFallbackRows: Record<string, any>[] = [];
  if (supabase) {
    try {
      const { data: cachedRows, error } = await supabase
        .from('specialist_directory')
        .select(SPECIALIST_DIRECTORY_COLUMNS)
        .eq('specialty_key', specialtyKey)
        .eq('city_slug', citySlug)
        .limit(12);

      let rows = !error && Array.isArray(cachedRows) ? cachedRows : [];
      if (rows.length < 4) {
        const { data: divRows, error: divErr } = await supabase
          .from('specialist_directory')
          .select(SPECIALIST_DIRECTORY_COLUMNS)
          .eq('specialty_key', specialtyKey)
          .ilike('city', `%${cityMeta.labelEn}%`)
          .limit(12);
        if (!divErr && Array.isArray(divRows) && divRows.length > rows.length) {
          rows = divRows;
        }
      }

      cachedFallbackRows = rows;

      if (!forceRefresh && rows.length >= 4) {
        const mapped = rows.map((r: Record<string, any>) =>
          mapCachedDoctorRow(r, citySlug, specialtyKey, [], refLat, refLng)
        );
        return NextResponse.json({
          doctors: mapped,
          specialists: mapped,
          citySlug,
          cityLabelEn: cityMeta.labelEn,
          division: cityMeta.division,
          specialtyKey,
          modelUsed: getModelRotationQueue()[0],
          source: 'supabase_cache',
        });
      }
    } catch {
      // Proceed to Step 2
    }
  }

  // Step 2: Direct Server-Side Fetch of `https://www.doctorbangladesh.com/${specialtySlug}-${citySlug}/`
  const candidateUrls = buildDoctorBangladeshSpecialtyUrls(
    specialtyKey,
    citySlug
  );
  let listingHtml: string | null = null;
  let resolvedListingUrl = candidateUrls[0];

  for (const url of candidateUrls) {
    const html = await fetchHtmlWithTimeout(url, DOCTOR_BANGLADESH_TIMEOUT_MS);
    if (html && html.includes('class="doctor"')) {
      listingHtml = html;
      resolvedListingUrl = url;
      break;
    }
  }

  let parsedDoctors = listingHtml
    ? parseDoctorBangladeshListingHtml(listingHtml, citySlug, specialtyKey, 10)
    : [];

  // Step 2B: Multi-Step Fallback for Missing Specialty/City Pages (404 or zero doctors in smaller districts)
  // Automatically fall back to parent specialty (`medicine-specialist-{citySlug}` or `general-surgeon-{citySlug}`)
  // plus the requested specialty in `dhaka` (`{specialtySlug}-dhaka`).
  if (parsedDoctors.length === 0) {
    const parentSpecialtyKey = getParentSpecialtyFallbackKey(specialtyKey);
    const fallbackChain = buildDoctorBangladeshFallbackUrls(
      specialtyKey,
      citySlug
    );

    const [parentHtmlResults, dhakaHtml] = await Promise.all([
      Promise.all(
        fallbackChain.parentCityUrls.map((u) =>
          fetchHtmlWithTimeout(u, DOCTOR_BANGLADESH_TIMEOUT_MS)
        )
      ),
      citySlug !== 'dhaka'
        ? fetchHtmlWithTimeout(
            fallbackChain.dhakaSpecialtyUrl,
            DOCTOR_BANGLADESH_TIMEOUT_MS
          )
        : Promise.resolve(null),
    ]);

    const parentHtml = parentHtmlResults.find(
      (h) => h && h.includes('class="doctor"')
    );
    const parentCityDoctors = parentHtml
      ? parseDoctorBangladeshListingHtml(
          parentHtml,
          citySlug,
          parentSpecialtyKey,
          6
        )
      : [];

    const dhakaSpecialtyDoctors =
      dhakaHtml && dhakaHtml.includes('class="doctor"')
        ? parseDoctorBangladeshListingHtml(
            dhakaHtml,
            'dhaka',
            specialtyKey,
            6
          )
        : [];

    const mergedFallbackDoctors: SpecialistDoctorItem[] = [];
    const seenDocNames = new Set<string>();
    for (const d of [...parentCityDoctors, ...dhakaSpecialtyDoctors]) {
      const key = (d.doctor_name || d.nameEn).toLowerCase();
      if (!seenDocNames.has(key)) {
        seenDocNames.add(key);
        mergedFallbackDoctors.push(d);
      }
    }

    if (mergedFallbackDoctors.length > 0) {
      parsedDoctors = mergedFallbackDoctors.slice(0, 10);
      resolvedListingUrl =
        parentCityDoctors.length > 0
          ? fallbackChain.parentCityUrls[0]
          : fallbackChain.dhakaSpecialtyUrl;
    } else if (cachedFallbackRows.length > 0) {
      // Fall back to any cached Supabase records if the external site is slow or unreachable
      const mappedCached = cachedFallbackRows.map((r: Record<string, any>) =>
        mapCachedDoctorRow(r, citySlug, specialtyKey, [], refLat, refLng)
      );
      return NextResponse.json({
        doctors: mappedCached,
        specialists: mappedCached,
        citySlug,
        cityLabelEn: cityMeta.labelEn,
        division: cityMeta.division,
        specialtyKey,
        modelUsed: getModelRotationQueue()[0],
        source: 'supabase_cache_fallback',
      });
    }
  }

  // Step 3: Parallel Deep-Fetch of Top 6 Doctor Profile Pages for Exact Chamber & Serial Numbers
  if (parsedDoctors.length > 0) {
    const topForDeepFetch = parsedDoctors.slice(0, 6);
    const [osmNodes, ...profileResults] = await Promise.all([
      patientLat !== null && patientLng !== null
        ? fetchOverpassNodes(refLat, refLng, 5000)
        : Promise.resolve([] as OsmAmenityNode[]),
      ...topForDeepFetch.map((doc) =>
        doc.profile_url
          ? fetchHtmlWithTimeout(doc.profile_url, DOCTOR_BANGLADESH_TIMEOUT_MS)
          : Promise.resolve(null)
      ),
    ]);

    for (let i = 0; i < parsedDoctors.length; i++) {
      const doc = parsedDoctors[i];
      const profRes = i < profileResults.length ? profileResults[i] : null;

      if (profRes) {
        const profileParsed = parseDoctorBangladeshProfileHtml(profRes);
        if (profileParsed.bmdcRegNo && !doc.bmdc_reg_no) {
          doc.bmdc_reg_no = profileParsed.bmdcRegNo;
        }
        if (profileParsed.experienceYears && !doc.experience_years) {
          doc.experience_years = profileParsed.experienceYears;
        }
        if (profileParsed.rating !== undefined && doc.rating === undefined) {
          doc.rating = profileParsed.rating;
        }
        if (
          profileParsed.reviewCount !== undefined &&
          doc.review_count === undefined
        ) {
          doc.review_count = profileParsed.reviewCount;
        }

        if (profileParsed.chambers.length > 0) {
          const enrichedChambers = profileParsed.chambers.map((ch) => {
            const loc = resolveLocationCoordinatesAndDistance(
              ch.chamberName,
              ch.address,
              citySlug,
              osmNodes,
              refLat,
              refLng
            );
            return {
              ...ch,
              lat: loc.lat,
              lng: loc.lng,
              distanceMeters: loc.distanceMeters,
            };
          });

          const primary = enrichedChambers[0];
          doc.chamber_name = primary.chamberName;
          doc.chamber_address = primary.address;
          doc.chamberNameAndAddressEn =
            primary.address &&
            !primary.chamberName
              .toLowerCase()
              .includes(primary.address.toLowerCase())
              ? `${primary.chamberName} — ${primary.address}`
              : primary.chamberName;
          doc.chamberNameAndAddressBn = doc.chamberNameAndAddressEn;
          doc.visiting_hours = primary.visitingHours;
          doc.visitingHoursEn = primary.visitingHours;
          doc.visitingHoursBn = primary.visitingHours;
          doc.appointment_phone = primary.appointmentPhone;
          doc.serialPhone = primary.appointmentPhone;
          doc.chambers = enrichedChambers;

          let nearestDist = primary.distanceMeters;
          let nearestLat = primary.lat;
          let nearestLng = primary.lng;
          for (const ch of enrichedChambers) {
            if (
              typeof ch.distanceMeters === 'number' &&
              (nearestDist === undefined || ch.distanceMeters < nearestDist)
            ) {
              nearestDist = ch.distanceMeters;
              nearestLat = ch.lat;
              nearestLng = ch.lng;
            }
          }
          doc.lat = nearestLat;
          doc.lng = nearestLng;
          doc.distance_meters = nearestDist;
        }
      }

      // Ensure coordinates and distance exist even for doctors 7-10 where profile wasn't deep-fetched
      if (doc.distance_meters === undefined) {
        const loc = resolveLocationCoordinatesAndDistance(
          doc.chamber_name || doc.institute || cityMeta.labelEn,
          doc.chamber_address || cityMeta.labelEn,
          citySlug,
          osmNodes,
          refLat,
          refLng
        );
        doc.lat = loc.lat;
        doc.lng = loc.lng;
        doc.distance_meters = loc.distanceMeters;
      }
    }

    // Step 4: Upsert Enriched Doctors into `public.specialist_directory`
    if (supabase) {
      try {
        const fullRows = parsedDoctors.map((doc) => ({
          doctor_name: doc.doctor_name || doc.nameEn,
          bmdc_reg_no: doc.bmdc_reg_no || null,
          qualifications: doc.qualifications,
          experience_years: doc.experience_years || null,
          specialty_summary: doc.specialty_summary || specMeta.titleEn,
          designation: doc.designation,
          institute: doc.institute,
          rating: doc.rating ?? null,
          review_count: doc.review_count ?? null,
          profile_url: doc.profile_url || resolvedListingUrl,
          photo_url: doc.photo_url || null,
          chamber_name: doc.chamber_name,
          chamber_address: doc.chamber_address,
          visiting_hours: doc.visiting_hours || doc.visitingHoursEn,
          appointment_phone: doc.appointment_phone || doc.serialPhone,
          chambers: doc.chambers || [],
          source_url: doc.profile_url || resolvedListingUrl,
          city_slug: citySlug,
          division: cityMeta.division,
          city: cityMeta.labelEn,
          specialty_key: specialtyKey,
          updated_at: new Date().toISOString(),
        }));

        const { error: upsertErr } = await supabase
          .from('specialist_directory')
          .upsert(fullRows, {
            onConflict: 'doctor_name,division,specialty_key',
          });

        if (upsertErr) {
          // Fallback upsert with core columns if extended columns are not yet migrated
          const coreRows = parsedDoctors.map((doc) => ({
            doctor_name: doc.doctor_name || doc.nameEn,
            qualifications: doc.qualifications,
            designation: doc.designation,
            institute: doc.institute,
            chamber_name: doc.chamber_name,
            chamber_address: doc.chamber_address,
            visiting_hours: doc.visiting_hours || doc.visitingHoursEn,
            appointment_phone: doc.appointment_phone || doc.serialPhone,
            source_url: doc.profile_url || resolvedListingUrl,
            division: cityMeta.division,
            city: cityMeta.labelEn,
            specialty_key: specialtyKey,
            updated_at: new Date().toISOString(),
          }));
          await supabase.from('specialist_directory').upsert(coreRows, {
            onConflict: 'doctor_name,division,specialty_key',
          });
        }
      } catch {
        // Non-blocking cache write
      }
    }

    return NextResponse.json({
      doctors: parsedDoctors,
      specialists: parsedDoctors,
      citySlug,
      cityLabelEn: cityMeta.labelEn,
      division: cityMeta.division,
      specialtyKey,
      sourceUrl: resolvedListingUrl,
      modelUsed: getModelRotationQueue()[0],
      source: 'doctorbangladesh_live',
    });
  }

  // Step 3B: Optional Gemini 4 Hydrogen Live Search Fallback when HTML listing was unreachable
  const apiKey = process.env.GEMINI_API_KEY;
  let modelUsedForFallback = getModelRotationQueue()[0];
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    try {
      const searchPrompt = `Return a raw JSON array (no markdown) of 5 real specialist doctors in ${specMeta.titleEn} practicing in ${cityMeta.labelEn}, Bangladesh with keys: doctor_name, qualifications, designation, institute, chamber_name, chamber_address, visiting_hours, appointment_phone, source_url.`;
      const { response, text: rawText, modelUsed } = await generateWithFallback({
        apiKey,
        contents: searchPrompt,
        thinkingLevel: 'low',
        timeoutMs: 25000,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });
      modelUsedForFallback = modelUsed;
      const groundingUri =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks?.find(
          (c: any) => c?.web?.uri
        )?.web?.uri || resolvedListingUrl;

      const parsedRaw = safeParseGeminiJson<unknown>(rawText, []);
      const zodChecked = SpecialistDoctorListZodSchema.safeParse(parsedRaw);
      const normalizedJsonText = zodChecked.success
        ? JSON.stringify(zodChecked.data)
        : rawText;

      const aiDoctors = parseLiveWebSpecialistsJson(
        normalizedJsonText,
        cityMeta.division,
        specialtyKey,
        specMeta.titleEn,
        groundingUri
      );
      if (aiDoctors.length > 0) {
        return NextResponse.json({
          doctors: aiDoctors,
          specialists: aiDoctors,
          citySlug,
          cityLabelEn: cityMeta.labelEn,
          division: cityMeta.division,
          specialtyKey,
          sourceUrl: groundingUri,
          modelUsed,
          source: 'gemini_live_search',
        });
      }
    } catch {
      // Fall through to verified Bangladesh specialist directory
    }
  }

  // Fallback to verified Bangladesh specialist directory with distance enrichment
  const fallbackDoctors = filterSpecialistsByKeyAndCity(
    specialtyKey,
    cityMeta.division
  ).map((doc) => {
    const loc = resolveLocationCoordinatesAndDistance(
      doc.chamber_name || doc.chamberNameAndAddressEn,
      doc.chamber_address || cityMeta.labelEn,
      citySlug,
      [],
      refLat,
      refLng
    );
    return {
      ...doc,
      city: cityMeta.labelEn,
      city_slug: citySlug,
      lat: loc.lat,
      lng: loc.lng,
      distance_meters: loc.distanceMeters,
      profile_url:
        doc.profile_url ||
        doc.source_url ||
        `https://www.doctorbangladesh.com/${specMeta.slug}-${cityMeta.urlSlugsToTry[0]}/`,
      chambers: [
        {
          chamberName: doc.chamber_name || doc.chamberNameAndAddressEn,
          address: doc.chamber_address || cityMeta.labelEn,
          visitingHours: doc.visitingHoursEn,
          appointmentPhone: doc.serialPhone,
          lat: loc.lat,
          lng: loc.lng,
          distanceMeters: loc.distanceMeters,
        },
      ],
    };
  });

  return NextResponse.json({
    doctors: fallbackDoctors,
    specialists: fallbackDoctors,
    citySlug,
    cityLabelEn: cityMeta.labelEn,
    division: cityMeta.division,
    specialtyKey,
    sourceUrl: resolvedListingUrl,
    modelUsed: modelUsedForFallback,
    source: 'verified_bd_directory',
  });
}
