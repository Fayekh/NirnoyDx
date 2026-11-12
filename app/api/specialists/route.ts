import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type {
  SpecialistDoctorItem,
  SpecialtyKey,
} from '@/types/clinical-case-sheet';
import { filterSpecialistsByKeyAndCity } from '@/lib/clinical-triage-engine';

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

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const specialtyKey = (
    searchParams.get('specialtyKey') || 'INTERNAL_MEDICINE'
  ).trim() as SpecialtyKey;
  const city = (searchParams.get('city') || 'Rajshahi').trim();

  const supabase = getSupabaseServerClient();

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('specialist_directory')
        .select('*')
        .ilike('city', `%${city}%`)
        .eq('specialty_key', specialtyKey)
        .limit(8);

      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped: SpecialistDoctorItem[] = data.map((row: any) => ({
          id: String(row.id),
          nameEn: String(row.name_en || row.name || row.doctor_name || ''),
          nameBn: String(row.name_bn || row.name || row.doctor_name || ''),
          qualifications: String(
            row.qualifications || row.degrees || 'MBBS, FCPS'
          ),
          specialtyKey: (row.specialty_key ||
            specialtyKey) as SpecialtyKey,
          specialtyTitleEn: String(
            row.specialty_title_en || 'Clinical Specialist'
          ),
          specialtyTitleBn: String(
            row.specialty_title_bn || 'বিশেষজ্ঞ চিকিৎসক'
          ),
          designationAndHospitalEn: String(
            row.designation_and_hospital_en ||
              row.institution ||
              'Consultant Specialist'
          ),
          designationAndHospitalBn: String(
            row.designation_and_hospital_bn ||
              row.institution ||
              'বিশেষজ্ঞ চিকিৎসক'
          ),
          chamberNameAndAddressEn: String(
            row.chamber_name_and_address_en ||
              row.chamber_address ||
              row.chamber ||
              ''
          ),
          chamberNameAndAddressBn: String(
            row.chamber_name_and_address_bn ||
              row.chamber_address ||
              row.chamber ||
              ''
          ),
          city: String(row.city || city),
          visitingHoursEn: String(
            row.visiting_hours_en ||
              row.visiting_hours ||
              '5:00 PM – 9:00 PM (Closed Friday)'
          ),
          visitingHoursBn: String(
            row.visiting_hours_bn ||
              row.visiting_hours ||
              'বিকাল ৫:০০ – রাত ৯:০০ (শুক্রবার বন্ধ)'
          ),
          serialPhone: String(
            row.serial_phone ||
              (Array.isArray(row.serial_phones) ? row.serial_phones[0] : '') ||
              row.phone ||
              ''
          ),
          consultationFeeBdt:
            typeof row.consultation_fee_bdt === 'number'
              ? row.consultation_fee_bdt
              : undefined,
        }));

        return NextResponse.json({
          specialtyKey,
          city,
          source: 'supabase',
          specialists: mapped,
        });
      }
    } catch {
      // Fall back to curated Bangladeshi verified directory
    }
  }

  const fallbackSpecialists = filterSpecialistsByKeyAndCity(specialtyKey, city);

  return NextResponse.json({
    specialtyKey,
    city,
    source: 'verified_bd_directory',
    specialists: fallbackSpecialists,
  });
}
