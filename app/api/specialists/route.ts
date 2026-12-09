import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  SpecialistDoctorListZodSchema,
  generateWithFallback,
  getModelRotationQueue,
  safeParseGeminiJson,
} from '@/lib/ai-client';
import type {
  SpecialistDoctorItem,
  SpecialtyKey,
} from '@/types/clinical-case-sheet';
import {
  filterSpecialistsByKeyAndCity,
  normalizeBangladeshDivision,
  parseLiveWebSpecialistsJson,
} from '@/lib/clinical-triage-engine';

export const dynamic = 'force-dynamic';

const SPECIALIST_DIRECTORY_COLUMNS =
  'id, doctor_name, qualifications, designation, institute, chamber_name, chamber_address, city, division, visiting_hours, appointment_phone, source_url, specialty_key, updated_at';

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

function mapSupabaseDoctorRow(
  row: Record<string, any>,
  fallbackDivision: string,
  fallbackSpecialtyKey: SpecialtyKey,
  fallbackSpecialtyTitleEn: string
): SpecialistDoctorItem {
  const doctorName = String(
    row.doctor_name || row.name_en || row.name || ''
  ).trim();
  const designation = String(
    row.designation ||
      row.designation_and_hospital_en ||
      'Consultant Specialist'
  ).trim();
  const institute = String(row.institute || row.institution || '').trim();
  const chamberName = String(
    row.chamber_name || row.chamber || 'Diagnostic & Consultation Center'
  ).trim();
  const chamberAddress = String(
    row.chamber_address ||
      row.chamber_name_and_address_en ||
      fallbackDivision
  ).trim();
  const visitingHours = String(
    row.visiting_hours ||
      row.visiting_hours_en ||
      '5:00 PM – 9:00 PM (Closed Friday)'
  ).trim();
  const appointmentPhone = String(
    row.appointment_phone ||
      row.serial_phone ||
      (Array.isArray(row.serial_phones) ? row.serial_phones[0] : '') ||
      row.phone ||
      ''
  ).trim();
  const division = normalizeBangladeshDivision(
    String(row.division || row.city || fallbackDivision)
  );

  const combinedDesignationHospitalEn =
    row.designation_and_hospital_en ||
    (institute ? `${designation} · ${institute}` : designation);
  const combinedDesignationHospitalBn =
    row.designation_and_hospital_bn || combinedDesignationHospitalEn;

  const combinedChamberEn =
    row.chamber_name_and_address_en ||
    (chamberAddress &&
    !chamberName.toLowerCase().includes(chamberAddress.toLowerCase())
      ? `${chamberName}, ${chamberAddress}`
      : chamberName);
  const combinedChamberBn =
    row.chamber_name_and_address_bn || combinedChamberEn;

  return {
    id: String(row.id || `sb-${division.toLowerCase()}-${doctorName}`),
    doctor_name: doctorName,
    nameEn: doctorName,
    nameBn: String(row.name_bn || doctorName),
    qualifications: String(
      row.qualifications || row.degrees || 'MBBS, FCPS'
    ).trim(),
    specialtyKey: (row.specialty_key || fallbackSpecialtyKey) as SpecialtyKey,
    specialty_key: (row.specialty_key || fallbackSpecialtyKey) as SpecialtyKey,
    specialtyTitleEn: String(
      row.specialty_title_en || fallbackSpecialtyTitleEn
    ),
    specialtyTitleBn: String(
      row.specialty_title_bn || fallbackSpecialtyTitleEn
    ),
    designation,
    institute,
    designationAndHospitalEn: String(combinedDesignationHospitalEn),
    designationAndHospitalBn: String(combinedDesignationHospitalBn),
    chamber_name: chamberName,
    chamber_address: chamberAddress,
    chamberNameAndAddressEn: String(combinedChamberEn),
    chamberNameAndAddressBn: String(combinedChamberBn),
    city: division,
    division,
    visiting_hours: visitingHours,
    visitingHoursEn: String(row.visiting_hours_en || visitingHours),
    visitingHoursBn: String(row.visiting_hours_bn || visitingHours),
    appointment_phone: appointmentPhone,
    serialPhone: appointmentPhone,
    source_url: row.source_url ? String(row.source_url) : undefined,
    consultationFeeBdt:
      typeof row.consultation_fee_bdt === 'number'
        ? row.consultation_fee_bdt
        : undefined,
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const specialtyKey = (
    searchParams.get('specialtyKey') || 'INTERNAL_MEDICINE'
  ).trim() as SpecialtyKey;
  const specialtyTitleEn = (
    searchParams.get('specialtyTitleEn') ||
    specialtyKey.replace(/_/g, ' ')
  ).trim();
  const rawDivision =
    searchParams.get('division') || searchParams.get('city') || 'Dhaka';
  const division = normalizeBangladeshDivision(rawDivision);
  const forceRefresh = searchParams.get('forceRefresh') === 'true';

  const supabase = getSupabaseServerClient();

  // Step 1 — Fast Supabase Cache Check (`public.specialist_directory`)
  let cachedDoctors: SpecialistDoctorItem[] = [];
  if (supabase && !forceRefresh) {
    try {
      const { data, error } = await supabase
        .from('specialist_directory')
        .select(SPECIALIST_DIRECTORY_COLUMNS)
        .eq('specialty_key', specialtyKey)
        .ilike('division', division)
        .order('updated_at', { ascending: false })
        .limit(8);

      let rows = !error && Array.isArray(data) ? data : [];

      // Legacy fallback if table uses `city` column instead of `division`
      if (rows.length < 3) {
        const { data: cityData, error: cityErr } = await supabase
          .from('specialist_directory')
          .select(SPECIALIST_DIRECTORY_COLUMNS)
          .eq('specialty_key', specialtyKey)
          .ilike('city', `%${division}%`)
          .limit(8);
        if (!cityErr && Array.isArray(cityData) && cityData.length > rows.length) {
          rows = cityData;
        }
      }

      cachedDoctors = rows.map((row: Record<string, any>) =>
        mapSupabaseDoctorRow(row, division, specialtyKey, specialtyTitleEn)
      );

      if (cachedDoctors.length >= 3) {
        return NextResponse.json({
          doctors: cachedDoctors,
          specialists: cachedDoctors,
          source: 'supabase_cache',
          modelUsed: getModelRotationQueue()[0],
          division,
          city: division,
          specialtyKey,
        });
      }
    } catch {
      // Proceed to Step 2
    }
  }

  // Step 2 — Live Web Discovery via Gemini Google Search Grounding (`tools: [{ googleSearch: {} }]`)
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    const searchPrompt = `Search Bangladeshi medical directories and hospital chamber lists (doctorbangladesh.com, bdspecialistdoctors.com, sasthyaseba.com, Popular Diagnostic Centre, Labaid, Ibn Sina, Square Hospital, Evercare, United Hospital, BSMMU, Dhaka Medical College, Rajshahi Medical College, Chittagong Medical College, Khulna Medical College, MAG Osmani Medical College Sylhet, Rangpur Medical College, Sher-e-Bangla Medical College Barishal, Mymensingh Medical College) for top Professors, Associate Professors, and Senior Consultants in ${specialtyTitleEn} (${specialtyKey}) practicing in ${division} Division, Bangladesh.

Return ONLY a raw JSON array (no markdown explanations, no prose) of 5 to 8 real, well-known Bangladeshi specialist doctors practicing in ${division} Division.
Each object in the JSON array MUST contain these exact keys:
[
  {
    "doctor_name": "Prof. Dr. ...",
    "qualifications": "MBBS, BCS (Health), FCPS (...), MD (...)",
    "designation": "Professor & Head, Dept. of ...",
    "institute": "${division} Medical College & Hospital",
    "chamber_name": "Popular Diagnostic Centre / Labaid / Ibn Sina ...",
    "chamber_address": "Full chamber address in ${division}",
    "visiting_hours": "4:00 PM – 9:00 PM (Closed Friday)",
    "appointment_phone": "+8801...",
    "source_url": "https://www.doctorbangladesh.com/..."
  }
]`;

    try {
      // SDK Compatibility Rule: Do NOT set responseMimeType or responseSchema when using googleSearch
      const { response, text: rawText, modelUsed } = await generateWithFallback({
        apiKey,
        contents: searchPrompt,
        thinkingLevel: 'low',
        timeoutMs: 25000,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const groundingUri =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks?.find(
          (c: any) => c?.web?.uri
        )?.web?.uri || 'https://www.doctorbangladesh.com';

      const parsedRaw = safeParseGeminiJson<unknown>(rawText, []);
      const zodChecked = SpecialistDoctorListZodSchema.safeParse(parsedRaw);
      const normalizedJsonText = zodChecked.success
        ? JSON.stringify(zodChecked.data)
        : rawText;

      const discoveredDoctors = parseLiveWebSpecialistsJson(
        normalizedJsonText,
        division,
        specialtyKey,
        specialtyTitleEn,
        groundingUri
      );

      if (discoveredDoctors.length > 0) {
        // Step 3 — Auto-Upsert Discovered Doctors into Supabase (`public.specialist_directory`)
        if (supabase) {
          try {
            const upsertRows = discoveredDoctors.map((doc) => ({
              doctor_name: doc.doctor_name || doc.nameEn,
              qualifications: doc.qualifications,
              designation: doc.designation,
              institute: doc.institute,
              chamber_name: doc.chamber_name,
              chamber_address: doc.chamber_address,
              visiting_hours: doc.visiting_hours || doc.visitingHoursEn,
              appointment_phone: doc.appointment_phone || doc.serialPhone,
              source_url: doc.source_url || groundingUri,
              division,
              city: division,
              specialty_key: specialtyKey,
              updated_at: new Date().toISOString(),
            }));

            await supabase.from('specialist_directory').upsert(upsertRows, {
              onConflict: 'doctor_name,division,specialty_key',
            });
          } catch {
            // Non-blocking cache upsert
          }
        }

        return NextResponse.json({
          doctors: discoveredDoctors,
          specialists: discoveredDoctors,
          source: 'live_web_search',
          modelUsed,
          division,
          city: division,
          specialtyKey,
        });
      }
    } catch {
      // Fall through to verified directory fallback
    }
  }

  // Fallback to any cached doctors + verified Bangladesh division directory
  const fallbackSpecialists = filterSpecialistsByKeyAndCity(
    specialtyKey,
    division
  );
  const combined =
    cachedDoctors.length > 0
      ? [
          ...cachedDoctors,
          ...fallbackSpecialists.filter(
            (f) => !cachedDoctors.some((c) => c.nameEn === f.nameEn)
          ),
        ]
      : fallbackSpecialists;

  return NextResponse.json({
    doctors: combined,
    specialists: combined,
    source: cachedDoctors.length > 0 ? 'supabase_cache' : 'verified_bd_directory',
    modelUsed: getModelRotationQueue()[0],
    division,
    city: division,
    specialtyKey,
  });
}
