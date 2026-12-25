import type { PatientProfile } from '@/types/medical';

export const SAMPLE_PROFILE_ID = 'sample-profile-rahim-uddin';

/**
 * Returns a realistic one-tap longitudinal sample profile for demos and evaluation.
 * Stored locally alongside (never overwriting) real family profiles.
 */
export function createSampleLongitudinalProfile(): PatientProfile {
  const labNote = 'Serum Creatinine: 1.7 mg/dL (elevated)';
  return {
    id: SAMPLE_PROFILE_ID,
    name: 'Rahim Uddin (Sample Profile)',
    relation: 'Sample',
    age: 54,
    gender: 'Male',
    sex: 'Male',
    preferredDivision: 'Rajshahi',
    preferredCitySlug: 'rajshahi',
    chronicConditions: ['Hypertension (HTN)', 'Peptic Ulcer'],
    conditions: ['Hypertension (HTN)', 'Peptic Ulcer'],
    conditionsConfirmedNone: false,
    allergies: ['Penicillin (skin rash)'],
    allergiesConfirmedNone: false,
    regularMedications: ['Amlodipine 5 mg (1 tab daily)'],
    regularMedsConfirmedNone: false,
    baselineLabNotes: labNote,
    healthNotes: labNote,
    isPregnantOrBreastfeeding: false,
    isPregnantOrLactating: false,
    pregnancyOrLactation: false,
    isProfileConfigured: true,
    isSampleProfile: true,
  };
}

/**
 * Checks whether a given profile object is the built-in sample longitudinal profile.
 */
export function isSampleLongitudinalProfile(
  profile?: { id?: string; isSampleProfile?: boolean; name?: string } | null
): boolean {
  if (!profile) return false;
  return Boolean(
    profile.isSampleProfile ||
      profile.id === SAMPLE_PROFILE_ID ||
      (typeof profile.name === 'string' && profile.name.includes('(Sample Profile)'))
  );
}

/**
 * Formats plain-language, patient-friendly attribution copy showing which
 * saved profile facts informed a personalized warning or recommendation.
 */
export function formatProfileAttributionText(
  facts: string[] | undefined | null,
  language: 'bn' | 'en'
): string {
  const cleaned = Array.from(
    new Set(
      (facts || [])
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter((item) => item.length > 0)
    )
  ).slice(0, 4);

  if (cleaned.length === 0) return '';

  const joined = cleaned.join(' · ');
  return language === 'bn'
    ? `আপনার সংরক্ষিত প্রোফাইল থেকে যাচাইকৃত: ${joined}`
    : `Checked using your saved profile: ${joined}`;
}
