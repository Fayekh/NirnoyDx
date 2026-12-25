import type {
  BangladeshDivision,
  ChiefComplaintEntry,
  ClinicalCaseSheet,
  ClinicalTriageRequestPayload,
  ClinicalTriageResponsePayload,
  DifferentialDiagnosisItem,
  DoctorBangladeshCitySlug,
  ExtractedEntityBadge,
  ExtractedLabReportValue,
  HPIStructured,
  MaritalStatusOption,
  MedicineReactionAlert,
  MemberBackgroundVault,
  MemberProfile,
  ProfileAutoUpdatePayload,
  SilentVideoCheckType,
  SpecialistDoctorItem,
  SpecialtyKey,
  TapChipQuestion,
  TriageAnswerSubmission,
  TriageOutputStructured,
  VisualClinicalFinding,
} from '@/types/clinical-case-sheet';
import type {
  ClinicalAuditResponse,
  PatientProfile,
} from '@/types/medical';
import { normalizeDoctorBangladeshCitySlug } from '@/lib/doctor-bangladesh-engine';
import { buildContextualCheckupDoctorQuestions } from '@/lib/verification-guard';

export const BANGLADESH_DIVISIONS: BangladeshDivision[] = [
  'Dhaka',
  'Chattogram',
  'Rajshahi',
  'Khulna',
  'Sylhet',
  'Rangpur',
  'Barishal',
  'Mymensingh',
];

export function normalizeBangladeshDivision(
  rawDivision?: string | null
): BangladeshDivision {
  const clean = (rawDivision || '').trim().toLowerCase();
  if (clean.includes('dhaka') || clean.includes('ঢাকা')) return 'Dhaka';
  if (
    clean.includes('chattogram') ||
    clean.includes('chittagong') ||
    clean.includes('চট্টগ্রাম')
  ) {
    return 'Chattogram';
  }
  if (clean.includes('rajshahi') || clean.includes('রাজশাহী')) {
    return 'Rajshahi';
  }
  if (clean.includes('khulna') || clean.includes('খুলনা')) return 'Khulna';
  if (clean.includes('sylhet') || clean.includes('সিলেট')) return 'Sylhet';
  if (clean.includes('rangpur') || clean.includes('রংপুর')) return 'Rangpur';
  if (
    clean.includes('barishal') ||
    clean.includes('barisal') ||
    clean.includes('বরিশাল')
  ) {
    return 'Barishal';
  }
  if (clean.includes('mymensingh') || clean.includes('ময়মনসিংহ')) {
    return 'Mymensingh';
  }
  return 'Rajshahi';
}

export const CORE_COMORBIDITY_CHIPS: {
  value: string;
  labelEn: string;
  labelBn: string;
}[] = [
  {
    value: 'Gastric/PUD',
    labelEn: 'Gastric/PUD',
    labelBn: 'গ্যাস্ট্রিক / আলসার (PUD)',
  },
  {
    value: 'Hypertension (HTN)',
    labelEn: 'Hypertension (HTN)',
    labelBn: 'উচ্চ রক্তচাপ (HTN)',
  },
  {
    value: 'Type-2 Diabetes (DM)',
    labelEn: 'Type-2 Diabetes (DM)',
    labelBn: 'ডায়াবেটিস (DM)',
  },
  {
    value: 'Asthma/COPD',
    labelEn: 'Asthma/COPD',
    labelBn: 'অ্যাজমা / শ্বাসকষ্ট (COPD)',
  },
  {
    value: 'Kidney Disease (CKD)',
    labelEn: 'Kidney Disease (CKD)',
    labelBn: 'কিডনি রোগ (CKD)',
  },
  {
    value: 'Ischemic Heart Disease (IHD)',
    labelEn: 'Ischemic Heart Disease (IHD)',
    labelBn: 'হৃদরোগ (IHD)',
  },
  {
    value: 'Tuberculosis (TB)',
    labelEn: 'Tuberculosis (TB)',
    labelBn: 'যক্ষ্মা (TB)',
  },
  {
    value: 'Liver Disease',
    labelEn: 'Liver Disease',
    labelBn: 'লিভার রোগ',
  },
];

export const CORE_ALLERGY_CHIPS: {
  value: string;
  labelEn: string;
  labelBn: string;
}[] = [
  { value: 'Penicillin', labelEn: 'Penicillin', labelBn: 'পেনিসিলিন' },
  { value: 'Sulfa', labelEn: 'Sulfa', labelBn: 'সালফা ড্রাগ' },
  {
    value: 'Aspirin/NSAIDs',
    labelEn: 'Aspirin/NSAIDs',
    labelBn: 'ব্যথার ঔষধ (Aspirin/NSAIDs)',
  },
];

export const COMMON_REGULAR_MEDICATIONS: string[] = [
  'Bizoran 5/20',
  'Comet 500',
  'Sergel 20',
  'Monas 10',
  'Bislol 2.5',
  'Amaryl 2',
  'Maxpro 20',
];

export function createDefaultBackgroundVault(
  city = 'Rajshahi'
): MemberBackgroundVault {
  return {
    occupation: '',
    maritalStatus: '',
    address: '',
    city: city || 'Rajshahi',
    pastSurgicalHistory: [],
    personalHabits: [],
    familyHistory: [],
    socioeconomicWater: {
      waterSupply: '',
      housing: '',
      economicStatus: '',
    },
    immunizationNotes: '',
    femaleHistory: {
      lmpDate: '',
      cycleRegularity: '',
      flowDurationDays: '',
      ageOfMenarche: '',
      ageOfLastChild: '',
    },
    topicalInhalerDropsMeds: [],
    medicationAdherence: '',
    allergyReactionDetails: '',
    workExposure: '',
    homeSupportAndStairs: '',
  };
}

export function createEmptyHpiStructured(): HPIStructured {
  return {
    painAnalysis: null,
    fever: { present: null },
    vomiting: { present: null },
    constitutionalRedFlags: { weightLoss: null, anorexia: null },
    visceralHabits: {},
    episodeSelfMedication: [],
    otcHerbalHomeopathicRemedies: [],
    pertinentPositives: [],
    pertinentNegatives: [],
    clarifiedSymptoms: [],
    targetedSystemChecks: {},
  };
}

function normalizeCanonicalConditionTag(tag: string): string {
  const t = tag.trim();
  const lower = t.toLowerCase();
  if (lower === 'gastric' || lower === 'gastric/ulcer' || lower === 'pud') {
    return 'Gastric/PUD';
  }
  if (lower === 'hypertension' || lower === 'high bp' || lower === 'htn') {
    return 'Hypertension (HTN)';
  }
  if (
    lower === 'diabetes' ||
    lower === 'type-2 diabetes' ||
    lower === 'dm'
  ) {
    return 'Type-2 Diabetes (DM)';
  }
  if (lower === 'asthma' || lower === 'copd') {
    return 'Asthma/COPD';
  }
  if (
    lower === 'ckd stage 2' ||
    lower === 'kidney issue' ||
    lower === 'kidney care' ||
    lower === 'ckd'
  ) {
    return 'Kidney Disease (CKD)';
  }
  if (lower === 'heart disease' || lower === 'ihd') {
    return 'Ischemic Heart Disease (IHD)';
  }
  if (lower === 'tb' || lower === 'tuberculosis') {
    return 'Tuberculosis (TB)';
  }
  return t;
}

/**
 * Normalizes any legacy `PatientProfile` or partial `MemberProfile` into a complete Tier 1 `MemberProfile`
 * while keeping legacy fields (`gender`, `chronicConditions`, `healthNotes`, `pregnancyOrLactation`) synced.
 */
export function normalizeToMemberProfile(
  raw?: Partial<PatientProfile> & Partial<MemberProfile>
): MemberProfile {
  const sex: 'Male' | 'Female' | 'Other' =
    raw?.sex === 'Male' || raw?.sex === 'Female' || raw?.sex === 'Other'
      ? raw.sex
      : raw?.gender === 'Male' ||
          raw?.gender === 'Female' ||
          raw?.gender === 'Other'
        ? raw.gender
        : 'Female';

  const isPregnant =
    sex === 'Female'
      ? Boolean(
          raw?.isPregnantOrBreastfeeding ??
            raw?.pregnancyOrLactation ??
            raw?.isPregnantOrLactating ??
            false
        )
      : false;

  const rawConditions = Array.isArray(raw?.conditions)
    ? raw.conditions
    : Array.isArray(raw?.chronicConditions)
      ? raw.chronicConditions
      : [];
  const dedupedConditions = Array.from(
    new Set(rawConditions.map(normalizeCanonicalConditionTag).filter(Boolean))
  );

  const dedupedAllergies = Array.from(
    new Set((raw?.allergies || []).map((a) => a.trim()).filter(Boolean))
  );

  const dedupedRegularMeds = Array.from(
    new Set(
      (raw?.regularMedications || []).map((m) => m.trim()).filter(Boolean)
    )
  );

  const baselineLabNotes = (
    raw?.baselineLabNotes ??
    raw?.healthNotes ??
    ''
  ).trim();

  const resolvedDivision = normalizeBangladeshDivision(
    raw?.preferredDivision || raw?.backgroundVault?.city || 'Rajshahi'
  );
  const resolvedCitySlug: DoctorBangladeshCitySlug =
    raw?.preferredCitySlug
      ? normalizeDoctorBangladeshCitySlug(raw.preferredCitySlug)
      : normalizeDoctorBangladeshCitySlug(
          raw?.backgroundVault?.city || resolvedDivision
        );

  const defaultVault = createDefaultBackgroundVault(resolvedDivision);
  const incomingVault = raw?.backgroundVault;

  const mergedVault: MemberBackgroundVault = {
    occupation: incomingVault?.occupation?.trim() || defaultVault.occupation,
    maritalStatus:
      incomingVault?.maritalStatus !== undefined
        ? incomingVault.maritalStatus
        : defaultVault.maritalStatus,
    address: incomingVault?.address?.trim() || defaultVault.address,
    city: resolvedDivision,
    pastSurgicalHistory: Array.from(
      new Set(
        (incomingVault?.pastSurgicalHistory || [])
          .map((s) => s.trim())
          .filter(Boolean)
      )
    ),
    personalHabits: Array.from(
      new Set(
        (incomingVault?.personalHabits || [])
          .map((s) => s.trim())
          .filter(Boolean)
      )
    ),
    familyHistory: Array.from(
      new Set(
        (incomingVault?.familyHistory || [])
          .map((s) => s.trim())
          .filter(Boolean)
      )
    ),
    socioeconomicWater: {
      waterSupply: incomingVault?.socioeconomicWater?.waterSupply || '',
      housing: incomingVault?.socioeconomicWater?.housing || '',
      economicStatus: incomingVault?.socioeconomicWater?.economicStatus || '',
    },
    immunizationNotes: incomingVault?.immunizationNotes?.trim() || '',
    femaleHistory: {
      lmpDate: incomingVault?.femaleHistory?.lmpDate || '',
      cycleRegularity: incomingVault?.femaleHistory?.cycleRegularity || '',
      flowDurationDays: incomingVault?.femaleHistory?.flowDurationDays || '',
      ageOfMenarche: incomingVault?.femaleHistory?.ageOfMenarche || '',
      ageOfLastChild: incomingVault?.femaleHistory?.ageOfLastChild || '',
    },
    topicalInhalerDropsMeds: Array.from(
      new Set(
        (incomingVault?.topicalInhalerDropsMeds || [])
          .map((s) => s.trim())
          .filter(Boolean)
      )
    ),
    medicationAdherence: incomingVault?.medicationAdherence?.trim() || '',
    allergyReactionDetails: incomingVault?.allergyReactionDetails?.trim() || '',
    workExposure: incomingVault?.workExposure?.trim() || '',
    homeSupportAndStairs: incomingVault?.homeSupportAndStairs?.trim() || '',
  };

  return {
    id: raw?.id || 'general_patient',
    name: (raw?.name || 'Ayesha').trim(),
    relation: raw?.relation || 'Self',
    age: typeof raw?.age === 'number' && raw.age >= 0 ? raw.age : 31,
    sex,
    gender: sex,
    bloodGroup: raw?.bloodGroup || '',
    weightKg:
      typeof raw?.weightKg === 'number' && raw.weightKg > 0
        ? raw.weightKg
        : undefined,
    heightCm:
      typeof raw?.heightCm === 'number' && raw.heightCm > 0
        ? raw.heightCm
        : undefined,
    isPregnantOrBreastfeeding: isPregnant,
    pregnancyOrLactation: isPregnant,
    isPregnantOrLactating: isPregnant,
    preferredDivision: resolvedDivision,
    preferredCitySlug: resolvedCitySlug,
    conditions: dedupedConditions,
    chronicConditions: dedupedConditions,
    conditionsConfirmedNone: Boolean(
      raw?.conditionsConfirmedNone && dedupedConditions.length === 0
    ),
    allergies: dedupedAllergies,
    allergiesConfirmedNone: Boolean(
      raw?.allergiesConfirmedNone && dedupedAllergies.length === 0
    ),
    regularMedications: dedupedRegularMeds,
    regularMedsConfirmedNone: Boolean(
      raw?.regularMedsConfirmedNone && dedupedRegularMeds.length === 0
    ),
    surgeriesConfirmedNone: Boolean(
      raw?.surgeriesConfirmedNone &&
        mergedVault.pastSurgicalHistory.length === 0
    ),
    isProfileConfigured: Boolean(raw?.isProfileConfigured),
    baselineLabNotes,
    healthNotes: baselineLabNotes,
    isSampleProfile: Boolean(raw?.isSampleProfile),
    backgroundVault: mergedVault,
  };
}

/**
 * Merges newly discovered permanent patient facts (`targetTier: 'PROFILE'`) into the MemberProfile
 * and returns a list of human-readable labels describing what was auto-saved.
 */
export function mergeProfileAutoUpdates(
  profile: MemberProfile,
  updates?: ProfileAutoUpdatePayload | null
): {
  updatedProfile: MemberProfile;
  updatedFieldsLabels: string[];
} {
  const current = normalizeToMemberProfile(profile);
  if (!updates) {
    return { updatedProfile: current, updatedFieldsLabels: [] };
  }

  const labels: string[] = [];
  const nextConditions = [...current.conditions];
  let nextConditionsConfirmedNone = Boolean(current.conditionsConfirmedNone);
  if (updates.conditionsConfirmedNone) {
    nextConditionsConfirmedNone = true;
    labels.push('Chronic Conditions: Confirmed None');
  }
  if (Array.isArray(updates.conditionsToAdd)) {
    for (const rawC of updates.conditionsToAdd) {
      if (!rawC || rawC === 'None') {
        if (rawC === 'None' && nextConditions.length === 0) {
          nextConditionsConfirmedNone = true;
          labels.push('Chronic Conditions: Confirmed None');
        }
        continue;
      }
      const canon = normalizeCanonicalConditionTag(rawC);
      if (canon && !nextConditions.includes(canon)) {
        nextConditions.push(canon);
        nextConditionsConfirmedNone = false;
        labels.push(`Condition: ${canon}`);
      }
    }
  }

  const nextAllergies = [...current.allergies];
  let nextAllergiesConfirmedNone = Boolean(current.allergiesConfirmedNone);
  if (updates.allergiesConfirmedNone) {
    nextAllergiesConfirmedNone = true;
    labels.push('Drug Allergies: Confirmed NKDA');
  }
  if (Array.isArray(updates.allergiesToAdd)) {
    for (const rawA of updates.allergiesToAdd) {
      if (!rawA || rawA === 'None' || /nkda|no allergy/i.test(rawA)) {
        if (nextAllergies.length === 0) {
          nextAllergiesConfirmedNone = true;
          labels.push('Drug Allergies: Confirmed NKDA');
        }
        continue;
      }
      if (!nextAllergies.includes(rawA.trim())) {
        nextAllergies.push(rawA.trim());
        nextAllergiesConfirmedNone = false;
        labels.push(`Allergy: ${rawA.trim()}`);
      }
    }
  }

  const nextRegularMeds = [...current.regularMedications];
  let nextRegularMedsConfirmedNone = Boolean(current.regularMedsConfirmedNone);
  if (updates.regularMedsConfirmedNone) {
    nextRegularMedsConfirmedNone = true;
  }
  if (Array.isArray(updates.regularMedicationsToAdd)) {
    for (const rawM of updates.regularMedicationsToAdd) {
      if (!rawM || rawM === 'None') continue;
      if (!nextRegularMeds.includes(rawM.trim())) {
        nextRegularMeds.push(rawM.trim());
        nextRegularMedsConfirmedNone = false;
        labels.push(`Regular Med: ${rawM.trim()}`);
      }
    }
  }

  let nextLabNotes = current.baselineLabNotes;
  if (
    updates.baselineLabNotesToAppend &&
    updates.baselineLabNotesToAppend.trim() &&
    !nextLabNotes.includes(updates.baselineLabNotesToAppend.trim())
  ) {
    nextLabNotes = nextLabNotes
      ? `${nextLabNotes}; ${updates.baselineLabNotesToAppend.trim()}`
      : updates.baselineLabNotesToAppend.trim();
    labels.push(`Lab Note: ${updates.baselineLabNotesToAppend.trim()}`);
  }

  let nextPregnant = current.isPregnantOrBreastfeeding;
  if (
    current.sex === 'Female' &&
    typeof updates.isPregnantOrBreastfeeding === 'boolean' &&
    updates.isPregnantOrBreastfeeding !== current.isPregnantOrBreastfeeding
  ) {
    nextPregnant = updates.isPregnantOrBreastfeeding;
    labels.push(
      nextPregnant ? 'Pregnant / Breastfeeding: Yes' : 'Pregnant: No'
    );
  }

  const nextVault: MemberBackgroundVault = {
    ...current.backgroundVault,
    socioeconomicWater: { ...current.backgroundVault.socioeconomicWater },
    femaleHistory: { ...current.backgroundVault.femaleHistory },
    pastSurgicalHistory: [...current.backgroundVault.pastSurgicalHistory],
    personalHabits: [...current.backgroundVault.personalHabits],
    familyHistory: [...current.backgroundVault.familyHistory],
    topicalInhalerDropsMeds: [
      ...(current.backgroundVault.topicalInhalerDropsMeds || []),
    ],
  };

  if (Array.isArray(updates.topicalInhalerDropsMedsToAdd)) {
    for (const item of updates.topicalInhalerDropsMedsToAdd) {
      if (!item || item === 'None') continue;
      if (!nextVault.topicalInhalerDropsMeds?.includes(item.trim())) {
        nextVault.topicalInhalerDropsMeds = [
          ...(nextVault.topicalInhalerDropsMeds || []),
          item.trim(),
        ];
        nextRegularMedsConfirmedNone = false;
        labels.push(`Inhaler/Drops/Cream: ${item.trim()}`);
      }
    }
  }

  if (
    updates.medicationAdherence &&
    updates.medicationAdherence.trim() &&
    updates.medicationAdherence.trim() !== nextVault.medicationAdherence
  ) {
    nextVault.medicationAdherence = updates.medicationAdherence.trim();
    labels.push(`Adherence: ${nextVault.medicationAdherence}`);
  }

  if (
    updates.allergyReactionDetails &&
    updates.allergyReactionDetails.trim() &&
    updates.allergyReactionDetails.trim() !== nextVault.allergyReactionDetails
  ) {
    nextVault.allergyReactionDetails = updates.allergyReactionDetails.trim();
    labels.push(`Allergy Reaction: ${nextVault.allergyReactionDetails}`);
  }

  if (
    updates.workExposure &&
    updates.workExposure.trim() &&
    updates.workExposure.trim() !== nextVault.workExposure
  ) {
    nextVault.workExposure = updates.workExposure.trim();
    labels.push(`Work Exposure: ${nextVault.workExposure}`);
  }

  if (
    updates.homeSupportAndStairs &&
    updates.homeSupportAndStairs.trim() &&
    updates.homeSupportAndStairs.trim() !== nextVault.homeSupportAndStairs
  ) {
    nextVault.homeSupportAndStairs = updates.homeSupportAndStairs.trim();
    labels.push(`Home Support: ${nextVault.homeSupportAndStairs}`);
  }

  if (
    updates.occupation &&
    updates.occupation.trim() &&
    updates.occupation.trim() !== nextVault.occupation
  ) {
    nextVault.occupation = updates.occupation.trim();
    labels.push(`Occupation: ${nextVault.occupation}`);
  }

  if (
    updates.maritalStatus &&
    updates.maritalStatus !== nextVault.maritalStatus
  ) {
    nextVault.maritalStatus = updates.maritalStatus as MaritalStatusOption;
    labels.push(`Marital Status: ${nextVault.maritalStatus}`);
  }

  if (
    updates.address &&
    updates.address.trim() &&
    updates.address.trim() !== nextVault.address
  ) {
    nextVault.address = updates.address.trim();
    labels.push(`Address: ${nextVault.address}`);
  }

  const incomingDivision = updates.preferredDivision || updates.city;
  if (
    incomingDivision &&
    incomingDivision.trim() &&
    incomingDivision.trim() !== nextVault.city
  ) {
    nextVault.city = normalizeBangladeshDivision(incomingDivision);
    labels.push(`Division: ${nextVault.city}`);
  }
  const nextCitySlug = updates.preferredCitySlug
    ? normalizeDoctorBangladeshCitySlug(updates.preferredCitySlug)
    : incomingDivision
      ? normalizeDoctorBangladeshCitySlug(incomingDivision)
      : current.preferredCitySlug;

  let nextSurgeriesConfirmedNone = Boolean(current.surgeriesConfirmedNone);
  if (updates.surgeriesConfirmedNone) {
    nextSurgeriesConfirmedNone = true;
    labels.push('Past Surgery: Confirmed None');
  }
  if (Array.isArray(updates.pastSurgicalHistoryToAdd)) {
    for (const s of updates.pastSurgicalHistoryToAdd) {
      if (!s || s === 'None') {
        if (s === 'None' && nextVault.pastSurgicalHistory.length === 0) {
          nextSurgeriesConfirmedNone = true;
          labels.push('Past Surgery: Confirmed None');
        }
        continue;
      }
      if (!nextVault.pastSurgicalHistory.includes(s)) {
        nextVault.pastSurgicalHistory.push(s);
        nextSurgeriesConfirmedNone = false;
        labels.push(`Past Surgery: ${s}`);
      }
    }
  }

  if (Array.isArray(updates.personalHabitsToAdd)) {
    for (const h of updates.personalHabitsToAdd) {
      if (!h) continue;
      if (!nextVault.personalHabits.includes(h)) {
        nextVault.personalHabits.push(h);
        labels.push(`Personal Habit: ${h}`);
      }
    }
  }

  if (Array.isArray(updates.familyHistoryToAdd)) {
    for (const f of updates.familyHistoryToAdd) {
      if (!f) continue;
      if (!nextVault.familyHistory.includes(f)) {
        nextVault.familyHistory.push(f);
        labels.push(`Family History: ${f}`);
      }
    }
  }

  if (
    updates.waterSupply &&
    updates.waterSupply !== nextVault.socioeconomicWater.waterSupply
  ) {
    nextVault.socioeconomicWater.waterSupply = updates.waterSupply;
    labels.push(`Water Source: ${updates.waterSupply}`);
  }

  if (
    updates.immunizationNotes &&
    updates.immunizationNotes !== nextVault.immunizationNotes
  ) {
    nextVault.immunizationNotes = updates.immunizationNotes;
    labels.push(`Immunization: ${updates.immunizationNotes}`);
  }

  if (current.sex === 'Female') {
    if (
      updates.lmpDate &&
      updates.lmpDate !== nextVault.femaleHistory.lmpDate
    ) {
      nextVault.femaleHistory.lmpDate = updates.lmpDate;
      labels.push(`L.M.P: ${updates.lmpDate}`);
    }
    if (
      updates.cycleRegularity &&
      updates.cycleRegularity !== nextVault.femaleHistory.cycleRegularity
    ) {
      nextVault.femaleHistory.cycleRegularity = updates.cycleRegularity;
      labels.push(`Cycle: ${updates.cycleRegularity}`);
    }
    if (
      updates.flowDurationDays &&
      updates.flowDurationDays !== nextVault.femaleHistory.flowDurationDays
    ) {
      nextVault.femaleHistory.flowDurationDays = updates.flowDurationDays;
      labels.push(`Flow: ${updates.flowDurationDays}`);
    }
    if (
      updates.ageOfLastChild &&
      updates.ageOfLastChild !== nextVault.femaleHistory.ageOfLastChild
    ) {
      nextVault.femaleHistory.ageOfLastChild = updates.ageOfLastChild;
      labels.push(`Last Child Age: ${updates.ageOfLastChild}`);
    }
  }

  const updatedProfile = normalizeToMemberProfile({
    ...current,
    bloodGroup: updates.bloodGroup || current.bloodGroup,
    weightKg: updates.weightKg ?? current.weightKg,
    heightCm: updates.heightCm ?? current.heightCm,
    preferredDivision: normalizeBangladeshDivision(nextVault.city),
    preferredCitySlug: nextCitySlug,
    isPregnantOrBreastfeeding: nextPregnant,
    conditions: nextConditions,
    conditionsConfirmedNone: nextConditionsConfirmedNone,
    allergies: nextAllergies,
    allergiesConfirmedNone: nextAllergiesConfirmedNone,
    regularMedications: nextRegularMeds,
    regularMedsConfirmedNone: nextRegularMedsConfirmedNone,
    surgeriesConfirmedNone: nextSurgeriesConfirmedNone,
    baselineLabNotes: nextLabNotes,
    backgroundVault: nextVault,
  });

  return { updatedProfile, updatedFieldsLabels: labels };
}

/**
 * Generates a deterministic or random Share Code formatted like `'CS-8492A'`
 */
export function generateShareCode(seedText?: string): string {
  if (seedText) {
    let hash = 0;
    for (let i = 0; i < seedText.length; i++) {
      hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
    }
    const digits = String(1000 + (hash % 9000));
    const letter = String.fromCharCode(65 + (hash % 26));
    return `CS-${digits}${letter}`;
  }
  const ts = Date.now();
  const digits = String(1000 + (ts % 9000));
  const letter = String.fromCharCode(65 + ((ts >> 4) % 26));
  return `CS-${digits}${letter}`;
}

/**
 * Round 0 Silent Entity Extraction:
 * Parses Bangla, Banglish, and English symptom statements into structured HPI slots,
 * Chief Complaints, and ExtractedEntityBadges so the user is NEVER asked a question
 * they already answered in their initial statement, and NEVER fabricates unstated facts.
 */
export function extractSilentEntitiesRound0(
  statement: string,
  profile: MemberProfile
): {
  chiefComplaints: ChiefComplaintEntry[];
  hpiStructured: HPIStructured;
  extractedBadges: ExtractedEntityBadge[];
  answeredFields: string[];
  profileAutoUpdates: ProfileAutoUpdatePayload;
} {
  const text = (statement || '').trim();
  const lower = text.toLowerCase();
  const hpi = createEmptyHpiStructured();
  const badges: ExtractedEntityBadge[] = [];
  const answeredFields = new Set<string>();
  const profileUpdates: ProfileAutoUpdatePayload = {};

  // 0. Informant detection from statement (if user explicitly states who the check-up is for)
  if (
    /\b(my mother|my father|my mom|my dad|elderly parent|আমার মা|আমার মায়ের|আমার বাবা|আমার বাবার|আম্মুর|আব্বুর)\b/i.test(
      text
    )
  ) {
    hpi.informant = 'Family member / Carer (for elderly parent)';
    answeredFields.add('hpi.informant');
  } else if (
    /\b(my child|my son|my daughter|my baby|আমার বাচ্চা|আমার বাচ্চার|আমার ছেলে|আমার মেয়ে)\b/i.test(
      text
    )
  ) {
    hpi.informant = 'Parent / Carer (for child)';
    answeredFields.add('hpi.informant');
  } else if (
    /\b(my wife|my husband|my brother|my sister|family member|আমার স্ত্রী|আমার স্বামী|আমার ভাই|আমার বোন)\b/i.test(
      text
    )
  ) {
    hpi.informant = 'Family member / Carer';
    answeredFields.add('hpi.informant');
  } else if (
    /\b(i have|i am|i feel|my stomach|my chest|my head|আমার পেটে|আমার বুকে|আমার মাথা)\b/i.test(
      text
    )
  ) {
    hpi.informant = 'Self (Patient)';
    answeredFields.add('hpi.informant');
  }

  // 1. Duration extraction (Bangla, Banglish & English numbers + units)
  // Do NOT silently invent "1 day" if the patient did not mention a duration.
  let extractedDuration = 'Not specified (assumed recent onset)';
  let durationAssumed = true;
  const durationMatch =
    text.match(
      /(\d+(?:\.\d+)?|[০-৯]+)\s*(hour|hours|hr|hrs|ghonta|ঘণ্টা|ঘন্টা|দিন|din|day|days|week|weeks|shoptaho|সপ্তাহ|মাস|mash|month|months|minute|minutes|মিনিট)/i
    ) ||
    (lower.includes('since morning') || lower.includes('সকাল থেকে') || lower.includes('shokal theke')
      ? ['since morning', '6', 'hours']
      : lower.includes('today') || lower.includes('আজকে') || lower.includes('আজ থেকে') || lower.includes('ajke')
        ? ['today', '1', 'day']
        : null);

  if (durationMatch) {
    const rawNum = durationMatch[1]
      .replace(/০/g, '0')
      .replace(/১/g, '1')
      .replace(/২/g, '2')
      .replace(/৩/g, '3')
      .replace(/৪/g, '4')
      .replace(/৫/g, '5')
      .replace(/৬/g, '6')
      .replace(/৭/g, '7')
      .replace(/৮/g, '8')
      .replace(/৯/g, '9');
    const rawUnit = durationMatch[2].toLowerCase();
    const unitEn =
      rawUnit.includes('ঘণ্টা') ||
      rawUnit.includes('ঘন্টা') ||
      rawUnit.includes('ghonta') ||
      rawUnit.startsWith('hr') ||
      rawUnit.startsWith('hour')
        ? Number(rawNum) === 1
          ? 'hour'
          : 'hours'
        : rawUnit.includes('দিন') || rawUnit.includes('din') || rawUnit.startsWith('day')
          ? Number(rawNum) === 1
            ? 'day'
            : 'days'
          : rawUnit.includes('সপ্তাহ') || rawUnit.includes('shoptaho') || rawUnit.startsWith('week')
            ? Number(rawNum) === 1
              ? 'week'
              : 'weeks'
            : rawUnit.includes('মিনিট') || rawUnit.startsWith('min')
              ? 'minutes'
              : 'months';
    extractedDuration = `${rawNum} ${unitEn}`;
    durationAssumed = false;
    answeredFields.add('symptom.duration');
    badges.push({
      labelEn: 'Duration',
      labelBn: 'সময়কাল',
      value: extractedDuration,
      tier: 'HPI',
    });
  }

  // 2. Pain detection & SOCRATES extraction
  const hasPain =
    /pain|ache|burning|cramp|heaviness|tightness|ব্যথা|জ্বালাপোড়া|চাপ|কামড়ানো|বেদনা/i.test(
      text
    );

  if (hasPain) {
    hpi.painAnalysis = {
      present: true,
    };

    // Site detection
    if (
      /right upper|upper right|right hypochondrium|পেটের ডান দিকে|ডান পাশে উপরের পেটে|ডান পেটে/i.test(
        text
      )
    ) {
      hpi.painAnalysis.site = 'Right hypochondrium (Upper right abdomen)';
      answeredFields.add('pain.site');
      badges.push({
        labelEn: 'Pain Site',
        labelBn: 'ব্যথার স্থান',
        value: 'Right Hypochondrium',
        tier: 'HPI',
      });
    } else if (
      /epigastric|upper stomach|upper abdomen|বুক ও পেটের মাঝখানে|পেটের উপরিভাগে/i.test(
        text
      )
    ) {
      hpi.painAnalysis.site = 'Epigastric region (Upper central abdomen)';
      answeredFields.add('pain.site');
      badges.push({
        labelEn: 'Pain Site',
        labelBn: 'ব্যথার স্থান',
        value: 'Epigastric',
        tier: 'HPI',
      });
    } else if (/chest|বুক|বুকে/i.test(text)) {
      hpi.painAnalysis.site = 'Central / Retrosternal chest';
      answeredFields.add('pain.site');
      badges.push({
        labelEn: 'Pain Site',
        labelBn: 'ব্যথার স্থান',
        value: 'Central Chest',
        tier: 'HPI',
      });
    } else if (/lower abdomen|pelvic|তলপেট|তলপেটে/i.test(text)) {
      hpi.painAnalysis.site = 'Lower abdomen / Suprapubic';
      answeredFields.add('pain.site');
      badges.push({
        labelEn: 'Pain Site',
        labelBn: 'ব্যথার স্থান',
        value: 'Lower Abdomen',
        tier: 'HPI',
      });
    } else if (/stomach|abdomen|পেট|পেটে/i.test(text)) {
      hpi.painAnalysis.site = undefined;
    }

    // Severity detection
    if (
      /severe|unbearable|acute|crushing|প্রচন্ড|প্রচণ্ড|তীব্র|অসহ্য/i.test(text)
    ) {
      hpi.painAnalysis.severity = 'Severe (8/10)';
      hpi.painAnalysis.onset = 'Sudden acute onset';
      answeredFields.add('pain.severity');
      answeredFields.add('pain.onset');
      badges.push({
        labelEn: 'Severity',
        labelBn: 'তীব্রতা',
        value: 'Severe (7-10)',
        tier: 'HPI',
      });
    } else if (/mild|হালকা|মৃদু/i.test(text)) {
      hpi.painAnalysis.severity = 'Mild (3/10)';
      answeredFields.add('pain.severity');
    }

    // Character detection
    if (/colicky|cramping|কামড়ানো|থেমে থেমে/i.test(text)) {
      hpi.painAnalysis.character = 'Colicky / Cramping';
      answeredFields.add('pain.character');
    } else if (/burning|জ্বালাপোড়া/i.test(text)) {
      hpi.painAnalysis.character = 'Burning';
      answeredFields.add('pain.character');
    } else if (/crushing|tightness|চাপ/i.test(text)) {
      hpi.painAnalysis.character = 'Crushing / Heavy pressure';
      answeredFields.add('pain.character');
    }

    // Radiation detection
    if (/left arm|jaw|বাম হাতে|চোয়ালে/i.test(text)) {
      hpi.painAnalysis.radiation = 'Radiating to left arm and jaw';
      answeredFields.add('pain.radiation');
      badges.push({
        labelEn: 'Radiation',
        labelBn: 'ছড়িয়ে পড়া',
        value: 'Left Arm / Jaw',
        tier: 'HPI',
      });
    } else if (/back|right shoulder|পিঠে|ডান কাঁধে/i.test(text)) {
      hpi.painAnalysis.radiation = 'Radiating to back and right shoulder';
      answeredFields.add('pain.radiation');
      badges.push({
        labelEn: 'Radiation',
        labelBn: 'ছড়িয়ে পড়া',
        value: 'Back / Right Shoulder',
        tier: 'HPI',
      });
    }

    // Aggravating/Relieving
    if (/fatty|oily|rich food|তেল|চর্বি|পোলাও|মাংস/i.test(text)) {
      hpi.painAnalysis.aggravatingFactors = 'Aggravated by fatty/heavy meal';
      answeredFields.add('pain.aggravating');
      badges.push({
        labelEn: 'Trigger',
        labelBn: 'উদ্দীপক',
        value: 'Fatty Meal',
        tier: 'HPI',
      });
    } else if (/empty stomach|খালি পেটে/i.test(text)) {
      hpi.painAnalysis.aggravatingFactors = 'Worse on empty stomach';
      answeredFields.add('pain.aggravating');
    }
  }

  // 3. Vomiting extraction
  if (/vomit|vomited|vomiting|nausea|bomi|বমি/i.test(text)) {
    if (/no vomit|bomi nai|বমি নেই|বমি হয়নি/i.test(text)) {
      hpi.vomiting = { present: false };
      hpi.pertinentNegatives.push('no vomiting');
      answeredFields.add('vomiting');
      answeredFields.add('vomiting.details');
    } else {
      hpi.vomiting.present = true;
      if (/green|greenish|bilious|bile|সবুজ|পিত্ত/i.test(text)) {
        hpi.vomiting.contentAndColor = 'Bilious / Greenish-yellow fluid';
        if (/projectile|প্রজেক্টাইল|ছিটকে/i.test(text)) {
          hpi.vomiting.projectile = /non-projectile/i.test(text)
            ? 'Non-projectile'
            : 'Projectile';
        }
        answeredFields.add('vomiting.details');
        badges.push({
          labelEn: 'Vomiting',
          labelBn: 'বমির ধরন',
          value: 'Bilious (Greenish)',
          tier: 'HPI',
        });
      } else if (/blood|coffee|রক্ত|কালচে/i.test(text)) {
        hpi.vomiting.contentAndColor =
          'Blood-stained / Coffee-ground (Hematemesis)';
        answeredFields.add('vomiting.details');
        badges.push({
          labelEn: 'Vomiting',
          labelBn: 'বমির ধরন',
          value: 'Hematemesis (Blood)',
          tier: 'HPI',
        });
      }
    }
  }

  // 4. Fever extraction
  if (/no fever|afebrile|jor nai|জ্বর নেই/i.test(text)) {
    hpi.fever = { present: false };
    hpi.pertinentNegatives.push('no fever or chills');
    answeredFields.add('fever');
  } else if (/fever|temperature|jor|jwor|kapuni|জ্বর|কাঁপুনি/i.test(text)) {
    const hasChills = /chill|rigor|kapuni|কাঁপুনি/i.test(text);
    hpi.fever = {
      present: true,
      tempDetails: hasChills ? 'High-grade with chills/rigors' : 'Present',
      chillsOrRigors: hasChills,
    };
    answeredFields.add('fever');
    badges.push({
      labelEn: 'Fever',
      labelBn: 'জ্বর',
      value: hasChills ? 'Fever with chills' : 'Present',
      tier: 'HPI',
    });
  }

  // 5. Self-medication & OTC/Herbal/Homeopathic extraction
  const detectedSelfMeds: string[] = [];
  if (/napa|paracetamol|ace|নাপা|প্যারাসিটামল/i.test(text)) {
    detectedSelfMeds.push('Napa / Paracetamol 500mg');
  }
  if (
    /sergel|maxpro|seclo|omeprazole|esomeprazole|সারজেল|সেকলো|ম্যাক্সপ্রো/i.test(
      text
    )
  ) {
    detectedSelfMeds.push('Sergel / PPI 20mg');
  }
  if (/torad|rolac|ketorolac|nsaid|টোরাদ|রোলাক/i.test(text)) {
    detectedSelfMeds.push('Torad / Ketorolac 10mg');
  }
  if (/herbal|homeopath|vitamin|tulsi|আয়ুর্বেদিক|হোমিওপ্যাথি|তুলসী|ভিটামিন/i.test(text)) {
    const remedyLabel = 'Herbal / Homeopathic / Vitamin remedy';
    detectedSelfMeds.push(remedyLabel);
    hpi.otcHerbalHomeopathicRemedies = [remedyLabel];
  }
  if (detectedSelfMeds.length > 0) {
    hpi.episodeSelfMedication = detectedSelfMeds;
    answeredFields.add('episodeSelfMedication');
    badges.push({
      labelEn: 'Taken Meds',
      labelBn: 'গৃহীত ঔষধ',
      value: detectedSelfMeds.join(', '),
      tier: 'HPI',
    });
  }

  // 6. Visceral habits extraction
  if (/diarrhea|loose motion|watery stool|পাতলা পায়খানা|ডায়রিয়া/i.test(text)) {
    hpi.visceralHabits.bowelHabit = 'Acute watery diarrhea';
    answeredFields.add('visceral.bowel');
    answeredFields.add('visceral.habits');
    badges.push({
      labelEn: 'Bowel',
      labelBn: 'পায়খানা',
      value: 'Watery Diarrhea',
      tier: 'HPI',
    });
  } else if (/black stool|tarry stool|melena|কালো পায়খানা/i.test(text)) {
    hpi.visceralHabits.bowelHabit = 'Black tarry stool (Melena)';
    answeredFields.add('visceral.bowel');
    answeredFields.add('visceral.habits');
  }
  if (/burning urination|dysuria|প্রস্রাবে জ্বালাপোড়া/i.test(text)) {
    hpi.visceralHabits.bladderHabit = 'Burning micturition (Dysuria)';
    answeredFields.add('visceral.bladder');
    answeredFields.add('visceral.habits');
    badges.push({
      labelEn: 'Bladder',
      labelBn: 'প্রস্রাব',
      value: 'Dysuria (Burning)',
      tier: 'HPI',
    });
  }

  // Build Chief Complaints array with automatic clinical rephrasing
  const chiefComplaints = rephraseAndEnsureChiefComplaints({
    statement: text,
    chiefComplaints: [],
    hpi,
    defaultDuration: extractedDuration,
    defaultDurationAssumed: durationAssumed,
  });

  // Add active profile context badges so user sees their profile was calibrated
  if (profile.conditions.length > 0) {
    badges.push({
      labelEn: 'Known History',
      labelBn: 'পূর্বের রোগ',
      value: profile.conditions.slice(0, 2).join(', '),
      tier: 'PROFILE',
    });
  }

  return {
    chiefComplaints,
    hpiStructured: hpi,
    extractedBadges: badges,
    answeredFields: Array.from(answeredFields),
    profileAutoUpdates: profileUpdates,
  };
}

/**
 * Cleans and rephrases a raw or cluttered patient symptom phrase into a clear,
 * patient-friendly clinical symptom item in the exact order mentioned.
 */
export function rephraseClutteredSymptomText(rawText: string): string[] {
  const text = (rawText || '').trim();
  if (!text) return [];

  const matchedWithPos: Array<{ label: string; pos: number }> = [];
  const addMatch = (label: string, regex: RegExp) => {
    const clean = label.trim();
    if (!clean) return;
    if (matchedWithPos.some((m) => m.label.toLowerCase() === clean.toLowerCase())) {
      return;
    }
    const m = regex.exec(text);
    const pos = m ? m.index : 9999;
    matchedWithPos.push({ label: clean, pos });
  };

  const rhcRegex =
    /right upper|upper right|right hypochondrium|পেটের ডান দিকে|ডান পাশে উপরের পেটে|ডান পেটে/i;
  const epigastricRegex =
    /epigastric|upper stomach|upper abdomen|stomach burn|burning.*stomach|heartburn|acidity|indigestion|গ্যাস্ট্রিক|পেট জ্বালাপোড়া|পেটের উপরিভাগে|বুক জ্বালাপোড়া|এসিডিটি|বদহজম|অম্বল/i;
  const lowerAbdRegex = /lower abdomen|lower belly|pelvic|তলপেট|তলপেটে/i;
  const abdPainRegex =
    /stomach pain|abdominal pain|belly pain|stomach ache|pet betha|pete betha|পেট ব্যথা|পেটে ব্যথা|পেটে কামড়ানো/i;

  if (rhcRegex.test(text)) {
    addMatch(
      /severe|প্রচন্ড|প্রচণ্ড|তীব্র/i.test(text)
        ? 'Severe pain in right hypochondrium (upper right abdomen)'
        : 'Pain in right hypochondrium (upper right abdomen)',
      rhcRegex
    );
  } else if (epigastricRegex.test(text)) {
    addMatch('Burning pain and gas in upper stomach', epigastricRegex);
  } else if (lowerAbdRegex.test(text)) {
    addMatch(
      /severe|প্রচন্ড|প্রচণ্ড|তীব্র/i.test(text)
        ? 'Severe pain in lower abdomen / suprapubic'
        : 'Pain in lower abdomen / suprapubic',
      lowerAbdRegex
    );
  } else if (abdPainRegex.test(text)) {
    addMatch('Abdominal pain and discomfort', abdPainRegex);
  }

  const chestRegex =
    /chest pain|chest tight|tightness in chest|central chest|buk betha|buke betha|buke chap|বুকে ব্যথা|বুক চাপ|বুকের মাঝখানে চাপ/i;
  if (chestRegex.test(text)) {
    addMatch('Central chest tightness and discomfort', chestRegex);
  }

  const breathRegex =
    /shortness of breath|breathing difficulty|hard to breathe|difficulty breathing|breathless|wheez|shashkoshto|শ্বাসকষ্ট|শ্বাস নিতে কষ্ট|দম নিতে কষ্ট|হাঁপানি/i;
  if (breathRegex.test(text)) {
    addMatch('Shortness of breath / breathing difficulty', breathRegex);
  }

  const vomitRegex = /vomit|vomited|vomiting|nausea|bomi|বমি/i;
  if (!/no vomit|বমি নেই|বমি হয়নি/i.test(text) && vomitRegex.test(text)) {
    if (/blood|coffee|রক্ত|কালচে/i.test(text)) {
      addMatch('Vomiting (blood-stained / coffee-ground (hematemesis))', vomitRegex);
    } else if (/green|greenish|bilious|bile|সবুজ|পিত্ত/i.test(text)) {
      addMatch('Vomiting (bilious / greenish-yellow fluid)', vomitRegex);
    } else {
      addMatch('Nausea and vomiting', vomitRegex);
    }
  }

  const feverRegex = /fever|temperature|chills|rigor|jor|jwor|জ্বর|কাঁপুনি/i;
  if (!/no fever|afebrile|জ্বর নেই/i.test(text) && feverRegex.test(text)) {
    addMatch(
      /chill|rigor|কাঁপুনি/i.test(text)
        ? 'High-grade fever with chills and rigors'
        : 'Fever',
      feverRegex
    );
  }

  const diarrheaRegex =
    /diarrhea|loose motion|watery stool|patla paykhana|পাতলা পায়খানা|ডায়রিয়া/i;
  const melenaRegex = /black stool|tarry stool|melena|কালো পায়খানা/i;
  const constipationRegex = /constipation|hard stool|kosha|কষা|কোষ্ঠকাঠিন্য/i;
  if (diarrheaRegex.test(text)) {
    addMatch('Acute watery diarrhea', diarrheaRegex);
  } else if (melenaRegex.test(text)) {
    addMatch('Black tarry stool (Melena)', melenaRegex);
  } else if (constipationRegex.test(text)) {
    addMatch('Constipation', constipationRegex);
  }

  const dysuriaRegex =
    /burning urination|dysuria|urine burn|pain passing urine|প্রস্রাবে জ্বালাপোড়া/i;
  if (dysuriaRegex.test(text)) {
    addMatch('Burning micturition (Dysuria)', dysuriaRegex);
  }

  const headacheRegex =
    /headache|head pain|migraine|matha betha|মাথাব্যথা|মাথা ব্যথা/i;
  if (headacheRegex.test(text)) {
    addMatch('Headache', headacheRegex);
  }

  const dizzyRegex = /dizz|vertigo|lightheaded|matha ghora|মাথা ঘোরা|মাথা চক্কর/i;
  if (dizzyRegex.test(text)) {
    addMatch('Dizziness', dizzyRegex);
  }

  const fitsRegex = /\bfits?\b|blackout|faint|seizure|খিঁচুনি|অজ্ঞান|চোখে অন্ধকার/i;
  if (fitsRegex.test(text)) {
    addMatch('Fits / blackout episode', fitsRegex);
  }

  const coughRegex =
    /cough|cold|runny nose|sore throat|kashi|shordi|gola betha|কাশি|সর্দি|গলা ব্যথা/i;
  if (coughRegex.test(text)) {
    addMatch('Cough and cold', coughRegex);
  }

  const rashRegex =
    /skin rash|rash|itch|hives|urticaria|red spots|blister|allergy|allergic|চুলকানি|র‍্যাশ|ফোসকা|চাকা চাকা|এলার্জি|অ্যালার্জি/i;
  if (rashRegex.test(text)) {
    addMatch('Skin rash and itching', rashRegex);
  }

  const jointRegex =
    /joint pain|knee pain|back pain|neck pain|joint swell|গিরা ব্যথা|কোমর ব্যথা|হাঁটু ব্যথা/i;
  if (jointRegex.test(text)) {
    addMatch('Joint or back pain', jointRegex);
  }

  const lipSwellRegex =
    /lip swell|swollen lip|eyelid swell|swollen eyelid|face swell|ঠোঁট ফুলে|চোখের পাতা ফুলে|চোখ ফুলে|মুখ ফুলে/i;
  if (lipSwellRegex.test(text)) {
    addMatch('Lip, eyelid, or facial swelling', lipSwellRegex);
  }

  const facialWeakRegex =
    /face droop|facial droop|facial weakness|one side weak|slurred speech|মুখ বেঁকে|এক পাশ অবশ|কথা জড়িয়ে/i;
  if (facialWeakRegex.test(text)) {
    addMatch('Sudden facial weakness or numbness', facialWeakRegex);
  }

  const tremorRegex =
    /hand shak|tremor|shaking hand|হাত কাঁপা|হাত কাঁপছে|হাতের কাঁপুনি/i;
  if (tremorRegex.test(text)) {
    addMatch('Hand shaking (Tremor)', tremorRegex);
  }

  const weakRegex =
    /weakness|feeling weak|fatigue|body ache|body pain|durbol|shorir betha|দুর্বলতা|শরীর ব্যথা|ক্লান্তি/i;
  if (weakRegex.test(text)) {
    addMatch('General weakness and body ache', weakRegex);
  }

  if (matchedWithPos.length > 0) {
    return matchedWithPos
      .sort((a, b) => a.pos - b.pos)
      .map((item) => item.label);
  }

  // Fallback for custom free-text complaints: strip conversational filler and capitalize cleanly
  const cleanedClauses = text
    .split(/(?:[.;,\n]+|\band\b|\balso\b|এবং|আর)/i)
    .map((part) =>
      part
        .replace(
          /^(\s*(i have been having|i am having|i have|i've had|i feel|feeling|suffering from|my|amar|problem is|symptoms?:?)\s+)+/i,
          ''
        )
        .replace(
          /\s+(for|since)\s+(\d+|[০-৯]+|morning|today|yesterday|last night).*$/i,
          ''
        )
        .trim()
    )
    .filter((part) => part.length >= 2);

  const targetList = cleanedClauses.length > 0 ? cleanedClauses : [text];
  const fallbackOut: string[] = [];
  for (const item of targetList.slice(0, 3)) {
    const formatted =
      item.charAt(0).toUpperCase() +
      (item.length > 90 ? `${item.slice(1, 87)}...` : item.slice(1));
    if (
      formatted &&
      !fallbackOut.some((f) => f.toLowerCase() === formatted.toLowerCase())
    ) {
      fallbackOut.push(formatted);
    }
  }

  return fallbackOut;
}

/**
 * Ensures `chiefComplaints` is always populated with cleanly rephrased, structured
 * symptom items combining Round 0 statement, follow-up HPI answers, visual findings,
 * and test report findings, focused on the top 2–3 main issues in the order they started.
 */
export function rephraseAndEnsureChiefComplaints(params: {
  statement?: string;
  chiefComplaints?: ChiefComplaintEntry[];
  hpi?: HPIStructured;
  visualFindings?: VisualClinicalFinding[];
  extractedLabValues?: ExtractedLabReportValue[];
  hasVoiceAudio?: boolean;
  hasPhotos?: boolean;
  defaultDuration?: string;
  defaultDurationAssumed?: boolean;
}): ChiefComplaintEntry[] {
  const existingValid = (params.chiefComplaints || []).filter(
    (c) => c && typeof c.symptom === 'string' && c.symptom.trim().length > 0
  );

  const nonAssumedExisting = existingValid.find(
    (c) => !c.durationAssumed && c.duration && c.duration.trim().length > 0
  );
  const resolvedDuration =
    nonAssumedExisting?.duration ||
    existingValid[0]?.duration ||
    params.defaultDuration ||
    'Not specified (assumed recent onset)';
  const resolvedAssumed = nonAssumedExisting
    ? false
    : (existingValid[0]?.durationAssumed ??
      params.defaultDurationAssumed ??
      true);

  const result: ChiefComplaintEntry[] = [];
  const addEntry = (
    symptomLabel: string,
    dur = resolvedDuration,
    assumed = resolvedAssumed
  ) => {
    const clean = (symptomLabel || '').trim();
    if (!clean) return;
    const formatted = clean.charAt(0).toUpperCase() + clean.slice(1);
    const lowerClean = formatted.toLowerCase();
    if (
      result.some(
        (r) =>
          r.symptom.toLowerCase() === lowerClean ||
          (lowerClean === 'acute pain / discomfort' &&
            (r.symptom.toLowerCase().includes('pain') ||
              r.symptom.toLowerCase().includes('ache') ||
              r.symptom.toLowerCase().includes('discomfort')))
      )
    ) {
      return;
    }
    if (
      lowerClean !== 'acute pain / discomfort' &&
      (lowerClean.includes('pain') ||
        lowerClean.includes('ache') ||
        lowerClean.includes('discomfort'))
    ) {
      const genericIdx = result.findIndex(
        (r) => r.symptom.toLowerCase() === 'acute pain / discomfort'
      );
      if (genericIdx !== -1) {
        result[genericIdx] = {
          symptom: formatted,
          duration: dur,
          durationAssumed: assumed,
        };
        return;
      }
    }
    result.push({
      symptom: formatted,
      duration: dur,
      durationAssumed: assumed,
    });
  };

  const hpi = params.hpi;

  // 1. If a specific pain site was confirmed in HPI, refine any generic abdominal/chest pain
  if (hpi?.painAnalysis?.present && hpi.painAnalysis.site) {
    const site = hpi.painAnalysis.site;
    const sev = hpi.painAnalysis.severity?.toLowerCase().includes('severe')
      ? 'Severe '
      : '';
    addEntry(`${sev}pain in ${site.toLowerCase()}`);
  }

  // 2. Add complaints from the user's statement in the exact order they were stated
  if (params.statement && params.statement.trim()) {
    const rephrasedFromStatement = rephraseClutteredSymptomText(
      params.statement
    );
    for (const rep of rephrasedFromStatement) {
      if (
        hpi?.painAnalysis?.site &&
        /abdominal pain and discomfort/i.test(rep)
      ) {
        continue;
      }
      addEntry(rep);
    }
  }

  // 3. Add existing chiefComplaints (rephrasing if raw/cluttered)
  for (const item of existingValid) {
    const rephrasedList = rephraseClutteredSymptomText(item.symptom);
    if (rephrasedList.length > 0) {
      for (const rep of rephrasedList) {
        if (
          hpi?.painAnalysis?.site &&
          /abdominal pain and discomfort/i.test(rep)
        ) {
          continue;
        }
        addEntry(rep, item.duration || resolvedDuration, item.durationAssumed);
      }
    } else {
      addEntry(
        item.symptom,
        item.duration || resolvedDuration,
        item.durationAssumed
      );
    }
  }

  // 4. Add structured HPI symptoms if not already represented in result
  if (hpi?.painAnalysis?.present && result.length === 0) {
    const sev = hpi.painAnalysis.severity?.toLowerCase().includes('severe')
      ? 'Severe '
      : '';
    if (hpi.painAnalysis.character) {
      addEntry(`${sev}${hpi.painAnalysis.character}`);
    } else {
      addEntry('Acute pain / discomfort');
    }
  }

  if (hpi?.vomiting?.present) {
    const vLabel =
      hpi.vomiting.contentAndColor &&
      !/none/i.test(hpi.vomiting.contentAndColor)
        ? `Vomiting (${hpi.vomiting.contentAndColor.toLowerCase()})`
        : 'Nausea and vomiting';
    const existingVomitIdx = result.findIndex((r) =>
      /vomit|nausea/i.test(r.symptom)
    );
    if (existingVomitIdx !== -1 && vLabel.includes('(')) {
      result[existingVomitIdx].symptom = vLabel;
    } else if (existingVomitIdx === -1) {
      addEntry(vLabel);
    }
  }

  if (hpi?.fever?.present) {
    const fLabel = hpi.fever.chillsOrRigors
      ? 'High-grade fever with chills and rigors'
      : hpi.fever.tempDetails && !/^present$/i.test(hpi.fever.tempDetails)
        ? `Fever (${hpi.fever.tempDetails})`
        : 'Fever';
    const existingFeverIdx = result.findIndex((r) => /fever/i.test(r.symptom));
    if (existingFeverIdx !== -1 && fLabel !== 'Fever') {
      result[existingFeverIdx].symptom = fLabel;
    } else if (existingFeverIdx === -1) {
      addEntry(fLabel);
    }
  }

  // 5. Include visual findings from uploaded photos / silent video if not already represented
  if (Array.isArray(params.visualFindings) && params.visualFindings.length > 0) {
    for (const vf of params.visualFindings) {
      if (vf?.findingEn?.trim()) {
        addEntry(vf.findingEn.trim());
      }
    }
  }

  // 6. Include uploaded test report summary if no symptoms were stated
  if (
    result.length === 0 &&
    Array.isArray(params.extractedLabValues) &&
    params.extractedLabValues.length > 0
  ) {
    const testNames = params.extractedLabValues
      .map((l) => l.testName?.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(', ');
    addEntry(
      testNames
        ? `Test report review (${testNames})`
        : 'Medical test report evaluation'
    );
  }

  // 7. Guaranteed non-empty fallback
  if (result.length === 0) {
    if (params.hasVoiceAudio) {
      addEntry('Spoken symptom check-up');
    } else if (params.hasPhotos) {
      addEntry('Uploaded affected area / test report check');
    } else {
      addEntry('General symptom & health check-up');
    }
  }

  // Focus on the top 2–3 main issues in the order they started
  return result.slice(0, 3);
}

/**
 * Formats a non-empty list of ChiefComplaintEntry items into a clean, readable
 * summary string in English or Bangla.
 */
export function formatRephrasedSymptomsSummary(
  chiefComplaints: ChiefComplaintEntry[],
  language: 'en' | 'bn' = 'en'
): string {
  const valid = (chiefComplaints || []).filter(
    (c) => c && c.symptom && c.symptom.trim().length > 0
  );
  if (valid.length === 0) {
    return language === 'bn'
      ? 'সাধারণ লক্ষণ ও স্বাস্থ্য চেকআপ'
      : 'General symptom & health check-up';
  }
  return valid
    .map((c) => {
      const sym =
        language === 'bn' ? translateSymptomPhraseBn(c.symptom) : c.symptom;
      if (c.durationAssumed || !c.duration) return sym;
      const dur =
        language === 'bn' ? translateSymptomPhraseBn(c.duration) : c.duration;
      return `${sym} (${dur})`;
    })
    .join(' · ');
}

export interface SilentVideoCheckTriggerResult {
  shouldShow: boolean;
  checkType: SilentVideoCheckType;
  fps: 1 | 3;
  promptTitleEn: string;
  promptTitleBn: string;
  instructionEn: string;
  instructionBn: string;
}

/**
 * Determines whether the optional 8-second silent camera check card should be shown.
 * Hidden by default (`shouldShow: false`). Shown ONLY if symptoms mention:
 * 1) Facial drooping / weakness (`FACE_STROKE`, fps: 1)
 * 2) Hand shaking / tremor (`HAND_TREMOR`, fps: 3)
 * 3) Breathing difficulty (`BREATHING`, fps: 1)
 */
export function detectSilentVideoCheckTrigger(
  symptomsText: string,
  selectedSymptoms: string[] = []
): SilentVideoCheckTriggerResult {
  const combined = [symptomsText, ...selectedSymptoms]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const promptTitleEn =
    'Want to record an 8-second silent check for the doctor?';
  const promptTitleBn =
    'ডাক্তারের জন্য কি ৮ সেকেন্ডের একটি নীরব ভিডিও পরীক্ষা রেকর্ড করতে চান?';

  if (
    /face droop|facial droop|facial weakness|one side weak|mouth crooked|smile uneven|arm weak|slurred speech|মুখ বেঁকে|এক পাশ অবশ|মুখের এক পাশ|হাত অবশ|কথা জড়িয়ে/i.test(
      combined
    )
  ) {
    return {
      shouldShow: true,
      checkType: 'FACE_STROKE',
      fps: 1,
      promptTitleEn,
      promptTitleBn,
      instructionEn:
        'Smile wide, raise both eyebrows, and hold both arms out for 8 seconds',
      instructionBn:
        'চওড়া হাসি দিন, দুই ভ্রু উপরে তুলুন এবং দুই হাত সামনে সোজা করে ৮ সেকেন্ড ধরে রাখুন',
    };
  }

  if (
    /hand shak|tremor|shaking hand|hands shaking|finger shak|হাত কাঁপা|হাত কাঁপছে|হাতের কাঁপুনি/i.test(
      combined
    )
  ) {
    return {
      shouldShow: true,
      checkType: 'HAND_TREMOR',
      fps: 3,
      promptTitleEn,
      promptTitleBn,
      instructionEn:
        'Hold both hands straight out in front of you with fingers spread for 8 seconds',
      instructionBn:
        'আঙুলগুলো ফাঁকা করে দুই হাত সামনে সোজা রেখে ৮ সেকেন্ড ধরে রাখুন',
    };
  }

  if (
    /breathing difficulty|shortness of breath|hard to breathe|difficulty breathing|breathless|wheezing|gasping|শ্বাসকষ্ট|শ্বাস নিতে কষ্ট|দম নিতে কষ্ট|হাঁপানি/i.test(
      combined
    )
  ) {
    return {
      shouldShow: true,
      checkType: 'BREATHING',
      fps: 1,
      promptTitleEn,
      promptTitleBn,
      instructionEn:
        'Sit upright facing the camera and breathe normally for 8 seconds',
      instructionBn:
        'ক্যামেরার দিকে মুখ করে সোজা হয়ে বসুন এবং ৮ সেকেন্ড স্বাভাবিক শ্বাস নিন',
    };
  }

  return {
    shouldShow: false,
    checkType: 'FACE_STROKE',
    fps: 1,
    promptTitleEn,
    promptTitleBn,
    instructionEn:
      'Smile wide, raise both eyebrows, and hold both arms out for 8 seconds',
    instructionBn:
      'চওড়া হাসি দিন, দুই ভ্রু উপরে তুলুন এবং দুই হাত সামনে সোজা করে ৮ সেকেন্ড ধরে রাখুন',
  };
}

/**
 * Formats extracted test report values into a compact note string to append to `MemberProfile.baselineLabNotes`.
 */
export function formatLabValuesForProfileNote(
  labValues: ExtractedLabReportValue[] = []
): string {
  if (!Array.isArray(labValues) || labValues.length === 0) return '';
  return labValues
    .map((item) => {
      const name = (item.testName || '').trim();
      const val = (item.value || '').trim();
      const unit = (item.unit || '').trim();
      if (!name || !val) return '';
      const flagSuffix =
        item.flag && item.flag !== 'NORMAL' ? ` (${item.flag})` : '';
      return `${name}: ${val}${unit ? ` ${unit}` : ''}${flagSuffix}`;
    })
    .filter(Boolean)
    .join(', ');
}

/**
 * Checks if photos or symptoms show a skin rash, hives, or lip/eyelid swelling,
 * and cross-checks against the member's saved daily medicines, episode self-medications,
 * and recently verified prescriptions to flag a possible medicine reaction.
 */
export function evaluateMedicineReactionRisk(params: {
  statement: string;
  visualFindings?: VisualClinicalFinding[];
  memberProfile: MemberProfile;
  episodeMedications?: string[];
  recentlyVerifiedMedicines?: string[];
}): MedicineReactionAlert | null {
  const visualText = (params.visualFindings || [])
    .map(
      (v) =>
        `${v.findingEn || ''} ${v.findingBn || ''} ${v.clinicalObservationEn || ''}`
    )
    .join(' ');
  const combined = `${params.statement || ''} ${visualText}`.toLowerCase();

  const hasAngioedemaOrAirwaySwelling =
    /lip swell|swollen lip|eyelid swell|swollen eyelid|eye swell|tongue swell|face swell|throat swell|angioedema|anaphylaxis|ঠোঁট ফুলে|চোখের পাতা ফুলে|চোখ ফুলে|মুখ ফুলে|জিহ্বা ফুলে|গলা ফুলে/i.test(
      combined
    );

  const hasRashOrHives =
    /rash|hives|urticaria|red spots|itchy red|blister|skin reaction|drug eruption|erythema|wheal|র‍্যাশ|চাকা চাকা|লাল দানা|চুলকানি ও লাল|ফোসকা|এলার্জি/i.test(
      combined
    );

  if (!hasAngioedemaOrAirwaySwelling && !hasRashOrHives) {
    return null;
  }

  const candidateMeds = Array.from(
    new Set(
      [
        ...(params.memberProfile.regularMedications || []),
        ...(params.episodeMedications || []).filter(
          (m) => !/none/i.test(m)
        ),
        ...(params.recentlyVerifiedMedicines || []),
      ]
        .map((m) => m.trim())
        .filter(Boolean)
    )
  );

  const explicitDrugTriggerInText =
    /after taking|after medicine|antibiotic|painkiller|amoxicillin|penicillin|moxacil|fimoxyl|augmentin|ঔষধ খাওয়ার পর|ওষুধ খাওয়ার পর/i.test(
      combined
    );

  const matchedSavedAllergies = (params.memberProfile.allergies || []).filter(
    (allergy) => {
      const a = allergy.toLowerCase();
      if (!a) return false;
      if (combined.includes(a.split('(')[0].trim())) return true;
      if (
        /penicillin/i.test(a) &&
        /amoxicillin|ampicillin|penicillin|moxacil|fimoxyl|augmentin|flucloxacillin/i.test(
          `${combined} ${candidateMeds.join(' ').toLowerCase()}`
        )
      ) {
        return true;
      }
      if (
        /nsaid|aspirin/i.test(a) &&
        /nsaid|ibuprofen|naproxen|diclofenac|ketorolac|aspirin|torad|rolac/i.test(
          `${combined} ${candidateMeds.join(' ').toLowerCase()}`
        )
      ) {
        return true;
      }
      return false;
    }
  );

  if (
    candidateMeds.length === 0 &&
    matchedSavedAllergies.length === 0 &&
    !explicitDrugTriggerInText
  ) {
    return null;
  }

  const culpritList = Array.from(
    new Set([
      ...candidateMeds.slice(0, 4),
      ...matchedSavedAllergies.map((a) => `Saved allergy: ${a}`),
    ])
  );
  if (culpritList.length === 0) {
    culpritList.push('Recently taken medicine');
  }
  const medsJoined = culpritList.join(', ');

  if (hasAngioedemaOrAirwaySwelling) {
    return {
      triggered: true,
      severity: 'RED',
      culpritMedicines: culpritList,
      headlineEn: 'Urgent: Possible Severe Medicine Reaction',
      headlineBn: 'জরুরি সতর্কতা: ঔষধের তীব্র পার্শ্বপ্রতিক্রিয়ার ঝুঁকি',
      detailEn: `Lip, eyelid, or facial swelling alongside your medicines (${medsJoined}) can be a serious allergic reaction. Pause any newly started medicine and visit an emergency room immediately.`,
      detailBn: `আপনার গ্রহণকৃত ঔষধের (${medsJoined}) সাথে ঠোঁট, চোখের পাতা বা মুখ ফুলে যাওয়া তীব্র এলার্জিজনিত প্রতিক্রিয়ার লক্ষণ হতে পারে। নতুন শুরু করা ঔষধ আপাতত বন্ধ রাখুন এবং দ্রুত নিকটস্থ হাসপাতালের জরুরি বিভাগে যান।`,
    };
  }

  return {
    triggered: true,
    severity: 'AMBER',
    culpritMedicines: culpritList,
    headlineEn: 'Possible Medicine Reaction Detected',
    headlineBn: 'ঔষধের সম্ভাব্য পার্শ্বপ্রতিক্রিয়া বা এলার্জি চিহ্নিত',
    detailEn: `Skin rash or hives may be linked to your current or recent medicines (${medsJoined}). Show these medicines to your doctor before taking the next dose.`,
    detailBn: `ত্বকের র‍্যাশ বা চাকা চাকা ভাব আপনার বর্তমান বা সাম্প্রতিক ঔষধের (${medsJoined}) কারণে হতে পারে। পরবর্তী ডোজ নেওয়ার আগে অবশ্যই ডাক্তারকে এই ঔষধগুলো দেখান।`,
  };
}

/**
 * Checks whether the clinical presentation is an immediate life-threatening emergency
 * requiring Round 0 Short-Circuit (`isComplete = true`, `urgency = 'RED'`).
 */
export function detectRedFlagShortCircuit(
  statement: string,
  hpi: HPIStructured,
  profile: MemberProfile,
  visualFindings: VisualClinicalFinding[] = [],
  medicineReactionAlert?: MedicineReactionAlert | null
): boolean {
  const visualText = visualFindings
    .map(
      (v) =>
        `${v.findingEn || ''} ${v.findingBn || ''} ${v.clinicalObservationEn || ''}`
    )
    .join(' ');
  const s = `${statement || ''} ${visualText}`.toLowerCase();

  if (medicineReactionAlert?.triggered && medicineReactionAlert.severity === 'RED') {
    return true;
  }

  // 1. Severe or crushing chest pain / tightness radiating to jaw, neck, or left arm / sweating
  if (
    (/chest|বুক/i.test(s) &&
      /severe|crushing|left arm|jaw|neck|sweat|বাম হাত|চোয়াল|ঘাড়|ঘাম|তীব্র|প্রচন্ড|প্রচণ্ড/i.test(
        s
      )) ||
    (hpi.painAnalysis?.site?.toLowerCase().includes('chest') &&
      (hpi.painAnalysis?.radiation?.toLowerCase().includes('left arm') ||
        hpi.painAnalysis?.radiation?.toLowerCase().includes('jaw') ||
        hpi.painAnalysis?.radiation?.toLowerCase().includes('neck') ||
        hpi.painAnalysis?.severity?.toLowerCase().includes('severe')))
  ) {
    return true;
  }

  // 2. Acute severe shortness of breath / severe breathing trouble / cyanosis / lip or airway swelling
  if (
    /severe shortness of breath|severe breathing|cannot breathe|can't breathe|gasping|airway swell|lip swell|swollen lip|tongue swell|throat swell|anaphylaxis|angioedema|লিপ নীল|প্রচন্ড শ্বাসকষ্ট|প্রচণ্ড শ্বাসকষ্ট|তীব্র শ্বাসকষ্ট|দম বন্ধ|ঠোঁট ফুলে|জিহ্বা ফুলে|গলা ফুলে|শ্বাসনালী ফুলে/i.test(
      s
    )
  ) {
    return true;
  }

  // 3. Stroke / Sudden hemiparesis / slurred speech / facial droop + arm weakness
  if (
    /stroke|slurred speech|hemiparesis|one side weak|paralysis|facial droop|face droop|facial weakness|arm drift|arm weakness|কথা জড়িয়ে|এক পাশ অবশ|মুখ বেঁকে|স্ট্রোক/i.test(
      s
    )
  ) {
    return true;
  }

  // 4. Massive hematemesis / melena
  if (
    /vomiting blood|hematemesis|black tarry stool|রক্ত বমি|কালো পায়খানা/i.test(
      s
    ) ||
    hpi.vomiting.contentAndColor?.includes('Hematemesis') ||
    hpi.visceralHabits.bowelHabit?.includes('Melena')
  ) {
    return true;
  }

  // 5. Obstetric emergency (bleeding/severe pain in pregnancy/eclampsia)
  if (
    profile.isPregnantOrBreastfeeding &&
    /bleeding|convulsion|seizure|blurred vision|রক্তপাত|খিঁচুনি/i.test(s)
  ) {
    return true;
  }

  // 6. Altered consciousness / syncope
  if (/unconscious|fainted|unresponsive|অজ্ঞান|সংজ্ঞাহীন/i.test(s)) {
    return true;
  }

  // 7. Non-blanching purple spots / petechial rash with high fever (meningococcemia / severe dengue hemorrhagic risk)
  if (
    /non-blanching|non blanching|petechia|purpura|meningit/i.test(s) ||
    (/purple spot|বেগুনি দাগ|রক্তজমাট দাগ/i.test(s) &&
      /fever|জ্বর|high temp|102|103|104/i.test(s))
  ) {
    return true;
  }

  return false;
}

/**
 * Applies user answers from Tap-Chip Micro-Rounds into `hpiStructured` and `ProfileAutoUpdatePayload`.
 */
export function applyRoundAnswersToState(
  currentHpi: HPIStructured,
  currentAnsweredFields: string[],
  roundAnswers: TriageAnswerSubmission[] = [],
  currentChiefComplaints: ChiefComplaintEntry[] = []
): {
  updatedHpi: HPIStructured;
  updatedChiefComplaints: ChiefComplaintEntry[];
  updatedAnsweredFields: string[];
  profileAutoUpdates: ProfileAutoUpdatePayload;
} {
  const hpi: HPIStructured = {
    ...currentHpi,
    painAnalysis: currentHpi.painAnalysis
      ? { ...currentHpi.painAnalysis }
      : null,
    fever: { ...currentHpi.fever },
    vomiting: { ...currentHpi.vomiting },
    constitutionalRedFlags: { ...currentHpi.constitutionalRedFlags },
    visceralHabits: { ...currentHpi.visceralHabits },
    episodeSelfMedication: [...currentHpi.episodeSelfMedication],
    otcHerbalHomeopathicRemedies: [
      ...(currentHpi.otcHerbalHomeopathicRemedies || []),
    ],
    clarifiedSymptoms: [...(currentHpi.clarifiedSymptoms || [])],
    targetedSystemChecks: { ...(currentHpi.targetedSystemChecks || {}) },
    pertinentPositives: [...currentHpi.pertinentPositives],
    pertinentNegatives: [...currentHpi.pertinentNegatives],
  };

  let nextChiefComplaints = currentChiefComplaints.map((c) => ({ ...c }));
  const answeredSet = new Set(currentAnsweredFields);
  const profileUpdates: ProfileAutoUpdatePayload = {
    conditionsToAdd: [],
    allergiesToAdd: [],
    regularMedicationsToAdd: [],
    topicalInhalerDropsMedsToAdd: [],
    pastSurgicalHistoryToAdd: [],
    personalHabitsToAdd: [],
    familyHistoryToAdd: [],
  };

  for (const ans of roundAnswers) {
    answeredSet.add(ans.targetField);
    const values = [
      ...(ans.selectedValues || []),
      ...(ans.customText?.trim() ? [ans.customText.trim()] : []),
    ].filter(Boolean);
    if (values.length === 0) continue;
    const joined = values.join(', ');

    if (ans.targetTier === 'HPI') {
      switch (ans.targetField) {
        case 'hpi.informant':
          hpi.informant = joined;
          break;
        case 'hpi.clarifyVague':
          hpi.clarifiedSymptoms = Array.from(
            new Set([...(hpi.clarifiedSymptoms || []), ...values])
          );
          hpi.pertinentPositives.push(`Clarified symptom: ${joined}`);
          break;
        case 'hpi.dailyActivityImpact':
          hpi.dailyActivityImpact = joined;
          break;
        case 'hpi.mainWorry':
          hpi.patientMainConcern = joined;
          break;
        case 'symptom.duration':
          nextChiefComplaints = nextChiefComplaints.map((c) => ({
            ...c,
            duration: joined,
            durationAssumed: false,
          }));
          break;
        case 'pain.site':
          hpi.painAnalysis = hpi.painAnalysis || { present: true };
          hpi.painAnalysis.site = joined;
          break;
        case 'pain.onsetAndTiming':
          hpi.painAnalysis = hpi.painAnalysis || { present: true };
          if (/sudden|gradual|হঠাৎ|ধীরে/i.test(joined)) {
            hpi.painAnalysis.onset = joined;
          }
          if (/constant|intermittent|comes and goes|টানা|থেমে থেমে/i.test(joined)) {
            hpi.painAnalysis.timingPattern = joined;
          }
          if (!hpi.painAnalysis.onset) {
            hpi.painAnalysis.onset = joined;
          }
          break;
        case 'pain.characterAndRadiation':
          hpi.painAnalysis = hpi.painAnalysis || { present: true };
          hpi.painAnalysis.character = joined;
          if (/back|shoulder|arm|jaw|groin|neck|leg/i.test(joined)) {
            hpi.painAnalysis.radiation = joined;
          } else if (/no radiation|ছড়ায় না|localized/i.test(joined)) {
            hpi.painAnalysis.radiation = 'No radiation';
          }
          if (/constant|intermittent|comes and goes|waves/i.test(joined)) {
            hpi.painAnalysis.timingPattern = joined;
          }
          break;
        case 'pain.aggravating':
          hpi.painAnalysis = hpi.painAnalysis || { present: true };
          hpi.painAnalysis.aggravatingFactors = joined;
          if (/relieved|better|eased|কমে/i.test(joined)) {
            hpi.painAnalysis.relievingFactors = joined;
          }
          break;
        case 'pain.severity':
          hpi.painAnalysis = hpi.painAnalysis || { present: true };
          hpi.painAnalysis.severity = joined;
          break;
        case 'fever':
          if (/no fever|জ্বর নেই|none/i.test(joined)) {
            hpi.fever = { present: false, chillsOrRigors: false };
            if (!hpi.pertinentNegatives.includes('no fever or chills')) {
              hpi.pertinentNegatives.push('no fever or chills');
            }
          } else {
            hpi.fever = {
              present: true,
              tempDetails: joined,
              chillsOrRigors: /chill|rigor|কাঁপুনি/i.test(joined),
            };
            hpi.pertinentPositives.push(`fever (${joined})`);
          }
          break;
        case 'vomiting.details':
          if (/no vomiting|বমি নেই|বমি হয়নি|none/i.test(joined)) {
            hpi.vomiting = { present: false };
            if (!hpi.pertinentNegatives.includes('no vomiting')) {
              hpi.pertinentNegatives.push('no vomiting');
            }
          } else {
            hpi.vomiting = {
              present: true,
              projectile: /projectile|ছিটকে/i.test(joined)
                ? 'Projectile'
                : 'Non-projectile',
              contentAndColor: joined,
            };
          }
          break;
        case 'visceral.habits':
        case 'system.stomachBowel':
          if (/normal|স্বাভাবিক/i.test(joined)) {
            hpi.visceralHabits = {
              bowelHabit: 'Normal',
              bladderHabit: hpi.visceralHabits.bladderHabit || 'Normal',
            };
          } else {
            if (
              /diarrhea|constipation|melena|stool|blood|mucus|পায়খানা|রক্ত|আম/i.test(
                joined
              )
            ) {
              hpi.visceralHabits.bowelHabit = joined;
            }
            if (/dysuria|urine|frequency|প্রস্রাব/i.test(joined)) {
              hpi.visceralHabits.bladderHabit = joined;
            }
            if (!hpi.visceralHabits.bowelHabit) {
              hpi.visceralHabits.bowelHabit = joined;
            }
          }
          if (ans.targetField === 'system.stomachBowel') {
            hpi.targetedSystemChecks = {
              ...(hpi.targetedSystemChecks || {}),
              'Stomach & Bowel': joined,
            };
          }
          break;
        case 'system.urinary':
          hpi.visceralHabits.bladderHabit = joined;
          hpi.targetedSystemChecks = {
            ...(hpi.targetedSystemChecks || {}),
            Urinary: joined,
          };
          break;
        case 'system.chestHeart':
          hpi.targetedSystemChecks = {
            ...(hpi.targetedSystemChecks || {}),
            'Chest & Heart': joined,
          };
          break;
        case 'system.breathingCough':
          hpi.targetedSystemChecks = {
            ...(hpi.targetedSystemChecks || {}),
            'Breathing & Cough': joined,
          };
          break;
        case 'system.jointsMuscles':
          hpi.targetedSystemChecks = {
            ...(hpi.targetedSystemChecks || {}),
            'Joints & Muscles': joined,
          };
          break;
        case 'system.hormonesSugar':
          hpi.targetedSystemChecks = {
            ...(hpi.targetedSystemChecks || {}),
            'Hormones & Sugar': joined,
          };
          break;
        case 'system.nervesBrain':
          hpi.targetedSystemChecks = {
            ...(hpi.targetedSystemChecks || {}),
            'Nerves & Brain': joined,
          };
          break;
        case 'hpi.recentTravel':
          hpi.recentTravel = joined;
          break;
        case 'hpi.personalIntimate':
          if (!/skip|prefer not/i.test(joined)) {
            hpi.personalIntimateNote = joined;
          }
          break;
        case 'constitutional.redFlags':
          if (/none|no weight loss|স্বাভাবিক/i.test(joined)) {
            hpi.constitutionalRedFlags = {
              weightLoss: false,
              anorexia: false,
            };
            if (
              !hpi.pertinentNegatives.includes('no weight loss or anorexia')
            ) {
              hpi.pertinentNegatives.push('no weight loss or anorexia');
            }
          } else {
            hpi.constitutionalRedFlags = {
              weightLoss: /weight|ওজন/i.test(joined),
              anorexia: /appetite|anorexia|রুচি/i.test(joined),
              fatigueDetails: /tired|fatigue|weak|ক্লান্তি|দুর্বল/i.test(joined)
                ? joined
                : undefined,
            };
            hpi.pertinentPositives.push(joined);
          }
          break;
        case 'episodeSelfMedication':
          if (/none|কোনো ঔষধ খাইনি|কোনো ঔষধ খাওয়া হয়নি/i.test(joined)) {
            hpi.episodeSelfMedication = ['None taken yet'];
          } else {
            const otcHerbal = values.filter((v) =>
              /herbal|homeopath|vitamin|tulsi|আয়ুর্বেদিক|হোমিওপ্যাথি|ভিটামিন/i.test(
                v
              )
            );
            if (otcHerbal.length > 0) {
              hpi.otcHerbalHomeopathicRemedies = Array.from(
                new Set([
                  ...(hpi.otcHerbalHomeopathicRemedies || []),
                  ...otcHerbal,
                ])
              );
            }
            hpi.episodeSelfMedication = Array.from(
              new Set([
                ...hpi.episodeSelfMedication.filter((m) => !/none/i.test(m)),
                ...values,
              ])
            );
          }
          break;
        default:
          hpi.pertinentPositives.push(joined);
          break;
      }
    } else if (ans.targetTier === 'PROFILE') {
      switch (ans.targetField) {
        case 'profile.comorbidities':
          if (values.includes('None') && values.length === 1) {
            profileUpdates.conditionsConfirmedNone = true;
          }
          profileUpdates.conditionsToAdd?.push(
            ...values.filter((v) => v !== 'None')
          );
          break;
        case 'profile.completeMedicines': {
          if (
            values.some((v) => v === 'None' || /no regular/i.test(v)) &&
            values.length === 1
          ) {
            profileUpdates.regularMedsConfirmedNone = true;
            profileUpdates.medicationAdherence = 'No regular medicines taken';
            hpi.medicationAdherenceNote = 'No regular medicines taken';
          } else {
            const nonNone = values.filter(
              (v) => v !== 'None' && !/no regular/i.test(v)
            );
            for (const v of nonNone) {
              if (/inhaler|drop|cream|ointment|মলম|ড্রপ|ইনহেলার/i.test(v)) {
                profileUpdates.topicalInhalerDropsMedsToAdd?.push(v);
              } else if (/miss|skip|ভুলে|বাদ পড়ে/i.test(v)) {
                profileUpdates.medicationAdherence = v;
                hpi.medicationAdherenceNote = v;
              } else if (/adherent|every day|নিয়মিত/i.test(v)) {
                profileUpdates.medicationAdherence =
                  profileUpdates.medicationAdherence ||
                  'Takes regular medicines daily without missing doses';
                hpi.medicationAdherenceNote =
                  hpi.medicationAdherenceNote ||
                  'Takes regular medicines daily without missing doses';
              } else {
                profileUpdates.regularMedicationsToAdd?.push(v);
              }
            }
          }
          break;
        }
        case 'profile.allergies':
          if (
            values.some((v) => v === 'None' || /nkda|no allergy|no known/i.test(v)) &&
            values.length === 1
          ) {
            profileUpdates.allergiesConfirmedNone = true;
          } else {
            const validAllergies = values.filter(
              (v) => v !== 'None' && !/nkda|no allergy|no known/i.test(v)
            );
            profileUpdates.allergiesToAdd?.push(...validAllergies);
            if (
              validAllergies.some((v) =>
                /rash|swelling|hives|stomach upset|intolerance|nausea/i.test(v)
              )
            ) {
              const reactionText = validAllergies.join('; ');
              profileUpdates.allergyReactionDetails = reactionText;
              hpi.allergyReactionClarification = reactionText;
            }
          }
          break;
        case 'profile.lmpAndPregnancy':
          profileUpdates.lmpDate = joined;
          if (/regular/i.test(joined)) {
            profileUpdates.cycleRegularity = 'Regular';
          } else if (/post-menopausal|menopause/i.test(joined)) {
            profileUpdates.cycleRegularity = 'Menopause';
          } else if (/irregular/i.test(joined)) {
            profileUpdates.cycleRegularity = 'Irregular';
          }
          if (/missed|overdue|pregnant|গর্ভবতী/i.test(joined)) {
            profileUpdates.isPregnantOrBreastfeeding = true;
          }
          break;
        case 'profile.menstrualDetails':
          profileUpdates.flowDurationDays = joined;
          if (/regular/i.test(joined) && !/irregular/i.test(joined)) {
            profileUpdates.cycleRegularity = 'Regular';
          } else if (/irregular/i.test(joined)) {
            profileUpdates.cycleRegularity = 'Irregular';
          }
          break;
        case 'profile.pastSurgicalHistory':
          if (values.includes('None') && values.length === 1) {
            profileUpdates.surgeriesConfirmedNone = true;
          }
          profileUpdates.pastSurgicalHistoryToAdd?.push(
            ...values.filter((v) => v !== 'None')
          );
          break;
        case 'profile.personalHabits':
          profileUpdates.personalHabitsToAdd?.push(...values);
          break;
        case 'profile.workExposure':
          profileUpdates.workExposure = joined;
          hpi.workExposureNote = joined;
          break;
        case 'profile.homeSupport':
          profileUpdates.homeSupportAndStairs = joined;
          hpi.homeSupportNote = joined;
          break;
        case 'profile.waterSupply':
          profileUpdates.waterSupply = joined;
          break;
        case 'profile.familyHistory':
          profileUpdates.familyHistoryToAdd?.push(...values);
          hpi.householdIllnessNote = joined;
          break;
        default:
          break;
      }
    }
  }

  const ensuredChiefComplaints = rephraseAndEnsureChiefComplaints({
    chiefComplaints: nextChiefComplaints,
    hpi,
  });

  return {
    updatedHpi: hpi,
    updatedChiefComplaints: ensuredChiefComplaints,
    updatedAnsweredFields: Array.from(answeredSet),
    profileAutoUpdates: profileUpdates,
  };
}

/**
 * Conditional Clinical Branching Matrix (Required vs. Optional Rules):
 * Selects up to 3 high-yield Tap-Chip Questions for the current round (Rounds 1 to 3 max)
 * strictly skipping any slot already answered in the initial statement, previous rounds, or MemberProfile.
 */
export function buildNextMicroRoundQuestions(
  currentRound: number,
  statement: string,
  hpi: HPIStructured,
  profile: MemberProfile,
  answeredFields: string[]
): TapChipQuestion[] {
  if (currentRound > 3) return [];
  const answered = new Set(answeredFields);
  const candidateQuestions: TapChipQuestion[] = [];
  const lower = (statement || '').toLowerCase();

  const isAbdominalOrGi =
    Boolean(hpi.painAnalysis?.present) ||
    Boolean(hpi.vomiting.present) ||
    /stomach|abdomen|belly|epigastric|hypochondrium|gastric|indigestion|vomit|diarrhea|stool|bowel|পেট|বমি|গ্যাস্ট্রিক|বদহজম|পায়খানা/i.test(
      lower
    );

  const isChestOrHeart =
    /chest|heart|palpitation|tightness in chest|বুক|হৃদস্পন্দন|বুক ধড়ফড়/i.test(
      lower
    ) || Boolean(hpi.painAnalysis?.site?.toLowerCase().includes('chest'));

  const isBreathingOrCough =
    /breath|cough|phlegm|sputum|asthma|wheez|শ্বাস|কাশি|কফ|হাঁপানি/i.test(
      lower
    );

  const isChestOrResp = isChestOrHeart || isBreathingOrCough;

  const isUrinary =
    /urine|urinary|urination|dysuria|bladder|প্রস্রাব|প্রস্রাবে/i.test(lower);

  const isJointsOrMuscles =
    /joint|knee|back pain|neck pain|muscle|arthritis|গিরা|হাঁটু|কোমর|ঘাড়|পেশী/i.test(
      lower
    );

  const isHormonesOrSugar =
    /thirst|sugar|thyroid|sweat|weight|পিপাসা|সুগার|থাইরয়েড/i.test(lower);

  const isNervesOrBrain =
    /numb|tingl|weakness|paralysis|tremor|hand shak|headache|dizz|faint|blackout|\bfits?\b|অবশ|ঝিনঝিন|কাঁপা|মাথা ঘোরা|খিঁচুনি|অজ্ঞান/i.test(
      lower
    );

  const isSkinOrHandRash =
    /rash|itch|hives|eczema|blister|allergy|skin|র‍্যাশ|চুলকানি|ফোসকা|এলার্জি|অ্যালার্জি/i.test(
      lower
    );

  const isGenitalOrIntimate =
    /genital|vaginal discharge|urethral discharge|groin sore|intimate|যোনিপথে|সাদাস্রাব|গোপনাঙ্গে/i.test(
      lower
    );

  // ============================================================================
  // 1. REQUIRED FLOW CHECKS (EVERY CHECK-UP)
  // ============================================================================

  // R1. Clarify Vague Words (if user mentions "dizziness", "indigestion", "allergy", or "fits/blackouts")
  const mentionsDizziness =
    /dizz|vertigo|lightheaded|মাথা ঘোরা|মাথা চক্কর/i.test(lower);
  const mentionsIndigestion =
    /indigestion|gastric|acidity|heartburn|বদহজম|গ্যাস্ট্রিক|অম্বল|এসিডিটি/i.test(
      lower
    );
  const mentionsAllergy = /allergy|allergic|এলার্জি|অ্যালার্জি/i.test(lower);
  const mentionsFitsBlackout =
    /\bfits?\b|blackout|faint|seizure|খিঁচুনি|অজ্ঞান|চোখে অন্ধকার/i.test(lower);

  if (
    !answered.has('hpi.clarifyVague') &&
    (mentionsDizziness ||
      mentionsIndigestion ||
      mentionsAllergy ||
      mentionsFitsBlackout)
  ) {
    if (mentionsDizziness) {
      candidateQuestions.push({
        id: 'q_clarify_dizziness',
        questionEn: 'When you say dizziness, what did it feel like?',
        questionBn: 'মাথা ঘোরা বলতে আপনার ঠিক কেমন অনুভূতি হচ্ছে?',
        targetField: 'hpi.clarifyVague',
        targetTier: 'HPI',
        options: [
          {
            labelEn: 'Room spinning around me',
            labelBn: 'চারপাশ ঘুরছে এমন মনে হওয়া',
            value: 'Room spinning around (Vertigo)',
          },
          {
            labelEn: 'Feeling faint when standing up',
            labelBn: 'দাঁড়ালে মাথা হালকা লাগা বা অন্ধকার দেখা',
            value: 'Feeling faint / lightheaded on standing',
          },
          {
            labelEn: 'Unsteady balance while walking',
            labelBn: 'হাঁটার সময় ভারসাম্য রাখতে অসুবিধা',
            value: 'Unsteady balance while walking',
          },
        ],
        allowCustomText: true,
      });
    } else if (mentionsFitsBlackout) {
      candidateQuestions.push({
        id: 'q_clarify_fits_blackout',
        questionEn: 'What happened during the blackout or fit?',
        questionBn: 'অজ্ঞান বা খিঁচুনির সময় ঠিক কী ঘটেছিল?',
        targetField: 'hpi.clarifyVague',
        targetTier: 'HPI',
        options: [
          {
            labelEn: 'Fainted briefly and woke up quickly',
            labelBn: 'অল্প সময়ের জন্য অজ্ঞান হয়ে দ্রুত জ্ঞান ফেরা',
            value: 'Brief fainting episode with rapid recovery (Syncope)',
          },
          {
            labelEn: 'Body shaking or jerking with confusion after',
            labelBn: 'হাত-পা কাঁপুনি বা খিঁচুনি এবং পরে তন্দ্রাভাব',
            value: 'Limb jerking / convulsive fit with post-event confusion',
          },
          {
            labelEn: 'Vision went dark without falling down',
            labelBn: 'চোখে অন্ধকার দেখা কিন্তু পড়ে যাননি',
            value: 'Transient darkening of vision without loss of consciousness',
          },
        ],
        allowCustomText: true,
      });
    } else if (mentionsIndigestion) {
      candidateQuestions.push({
        id: 'q_clarify_indigestion',
        questionEn: 'When you say indigestion or gastric, what do you feel most?',
        questionBn: 'বদহজম বা গ্যাস্ট্রিক বলতে সবচেয়ে বেশি কোনটি অনুভব করছেন?',
        targetField: 'hpi.clarifyVague',
        targetTier: 'HPI',
        options: [
          {
            labelEn: 'Burning rising into the chest',
            labelBn: 'বুক জ্বালাপোড়া বা গলায় টক ভাব ওঠা',
            value: 'Chest burning / acid reflux (Heartburn)',
          },
          {
            labelEn: 'Pain or burning in upper stomach',
            labelBn: 'পেটের উপরিভাগে ব্যথা বা জ্বালাপোড়া',
            value: 'Upper stomach pain / epigastric burning',
          },
          {
            labelEn: 'Bloating or feeling full quickly after food',
            labelBn: 'পেট ফাঁপা বা অল্প খেলেই পেট ভরে যাওয়া',
            value: 'Post-meal bloating and early fullness',
          },
        ],
        allowCustomText: true,
      });
    } else if (mentionsAllergy) {
      candidateQuestions.push({
        id: 'q_clarify_allergy',
        questionEn: 'When you say allergy, what happened on the body?',
        questionBn: 'অ্যালার্জির কারণে শরীরে ঠিক কী লক্ষণ দেখা দিয়েছে?',
        targetField: 'hpi.clarifyVague',
        targetTier: 'HPI',
        options: [
          {
            labelEn: 'Visible skin rash, red spots, or itching',
            labelBn: 'ত্বকে লাল র‍্যাশ, চাকা চাকা বা চুলকানি',
            value: 'Visible skin rash / hives with itching',
          },
          {
            labelEn: 'Swelling of lips, eyelids, or face',
            labelBn: 'ঠোঁট, চোখের পাতা বা মুখ ফুলে যাওয়া',
            value: 'Swelling of lips, eyelids, or face',
          },
          {
            labelEn: 'Stomach upset or nausea only',
            labelBn: 'শুধু পেট খারাপ বা বমি ভাব',
            value: 'Stomach upset or nausea without rash',
          },
        ],
        allowCustomText: true,
      });
    }
  }

  // R2. Duration Check (if not mentioned in the initial statement)
  if (!answered.has('symptom.duration')) {
    candidateQuestions.push({
      id: 'q_symptom_duration',
      questionEn: 'How long have these symptoms been present?',
      questionBn: 'এই লক্ষণগুলো কতদিন বা কতক্ষণ ধরে হচ্ছে?',
      targetField: 'symptom.duration',
      targetTier: 'HPI',
      options: [
        {
          labelEn: 'Less than 24 hours (Today)',
          labelBn: '২৪ ঘণ্টার কম (আজ থেকে)',
          value: 'Less than 24 hours',
        },
        {
          labelEn: '2 to 3 days',
          labelBn: '২ থেকে ৩ দিন',
          value: '2–3 days',
        },
        {
          labelEn: '4 to 7 days',
          labelBn: '৪ থেকে ৭ দিন',
          value: '4–7 days',
        },
        {
          labelEn: 'More than 1 week',
          labelBn: '১ সপ্তাহের বেশি',
          value: 'More than 1 week',
        },
      ],
      allowCustomText: true,
    });
  }

  // ============================================================================
  // 2. OPTIONAL TRIGGERED QUESTIONS: PAIN DETAILS (Only if pain, tightness, or burning is present)
  // ============================================================================
  if (hpi.painAnalysis?.present) {
    if (!hpi.painAnalysis.site && !answered.has('pain.site')) {
      candidateQuestions.push({
        id: 'q_pain_site',
        questionEn: 'Where exactly is the pain located?',
        questionBn: 'ব্যথাটি ঠিক কোন জায়গায় হচ্ছে?',
        targetField: 'pain.site',
        targetTier: 'HPI',
        options: [
          {
            labelEn: 'Upper right abdomen (RHC)',
            labelBn: 'পেটের ডান পাশে উপরে',
            value: 'Right hypochondrium (Upper right abdomen)',
          },
          {
            labelEn: 'Upper middle stomach (Epigastric)',
            labelBn: 'বুক ও পেটের মাঝখানে',
            value: 'Epigastric (Upper central abdomen)',
          },
          {
            labelEn: 'Lower abdomen / Pelvic',
            labelBn: 'তলপেটে',
            value: 'Lower abdomen / Pelvic',
          },
          {
            labelEn: 'Central chest',
            labelBn: 'বুকের মাঝখানে',
            value: 'Central chest',
          },
        ],
        allowCustomText: true,
      });
    }

    if (
      (!hpi.painAnalysis.character || !hpi.painAnalysis.radiation) &&
      !answered.has('pain.characterAndRadiation')
    ) {
      candidateQuestions.push({
        id: 'q_pain_character_radiation',
        questionEn:
          'How did the pain start, what does it feel like, and does it spread?',
        questionBn:
          'ব্যথাটি কীভাবে শুরু হয়েছে, ধরন কেমন এবং অন্য কোথাও ছড়ায় কি?',
        targetField: 'pain.characterAndRadiation',
        targetTier: 'HPI',
        multiSelect: true,
        options: [
          {
            labelEn: 'Sudden cramping waves (comes and goes)',
            labelBn: 'হঠাৎ শুরু ও থেমে থেমে কামড়ানো ব্যথা',
            value: 'Colicky cramping pain (comes and goes)',
          },
          {
            labelEn: 'Sharp, burning, or constant dull ache',
            labelBn: 'জ্বালাপোড়া বা একটানা ব্যথা',
            value: 'Sharp burning or constant pain',
          },
          {
            labelEn: 'Spreads to back, shoulder, neck, or leg',
            labelBn: 'পিঠে, কাঁধে, ঘাড়ে বা পায়ে ছড়ায়',
            value: 'Radiating to back and right shoulder',
          },
          {
            labelEn: 'Stays in one spot (No spreading)',
            labelBn: 'এক জায়গায় স্থির থাকে (ছড়ায় না)',
            value: 'Localized, no radiation',
          },
        ],
        allowCustomText: true,
      });
    }

    if (
      !hpi.painAnalysis.aggravatingFactors &&
      !answered.has('pain.aggravating')
    ) {
      candidateQuestions.push({
        id: 'q_pain_aggravating',
        questionEn: 'What makes the pain worse or eases it?',
        questionBn: 'কিসে ব্যথা বাড়ে বা আরাম পাওয়া যায়?',
        targetField: 'pain.aggravating',
        targetTier: 'HPI',
        options: [
          {
            labelEn: 'Worse after fatty / oily food',
            labelBn: 'তেল-চর্বিযুক্ত খাবারের পরে বাড়ে',
            value: 'Worse after fatty or heavy meals',
          },
          {
            labelEn: 'Worse with deep breathing, coughing, or movement',
            labelBn: 'লম্বা শ্বাস নিলে, কাশি দিলে বা নড়াচড়ায় বাড়ে',
            value: 'Worse with breathing, coughing, or posture change',
          },
          {
            labelEn: 'Better when leaning forward or resting',
            labelBn: 'সামনে ঝুঁকে বসলে বা বিশ্রামে কিছুটা কমে',
            value: 'Partially relieved by leaning forward or rest',
          },
          {
            labelEn: 'Worse on empty stomach',
            labelBn: 'খালি পেটে বাড়ে',
            value: 'Worse on empty stomach',
          },
        ],
        allowCustomText: true,
      });
    }

    if (!hpi.painAnalysis.severity && !answered.has('pain.severity')) {
      candidateQuestions.push({
        id: 'q_pain_severity',
        questionEn: 'How strong is the pain on a scale of 1 to 10?',
        questionBn: '১ থেকে ১০-এর মধ্যে ব্যথার তীব্রতা কতটুকু?',
        targetField: 'pain.severity',
        targetTier: 'HPI',
        options: [
          {
            labelEn: 'Mild (1–3 / 10)',
            labelBn: 'হালকা ব্যথা (১–৩ / ১০)',
            value: 'Mild (3/10)',
          },
          {
            labelEn: 'Moderate (4–6 / 10)',
            labelBn: 'মাঝারি ব্যথা (৪–৬ / ১০)',
            value: 'Moderate (5/10)',
          },
          {
            labelEn: 'Severe (7–10 / 10)',
            labelBn: 'তীব্র ব্যথা (৭–১০ / ১০)',
            value: 'Severe (8/10)',
          },
        ],
        allowCustomText: true,
      });
    }
  }

  // ============================================================================
  // 3. REQUIRED FLOW: DAILY ACTIVITY IMPACT & WHO IS ANSWERING
  // ============================================================================
  if (!hpi.dailyActivityImpact && !answered.has('hpi.dailyActivityImpact')) {
    candidateQuestions.push({
      id: 'q_daily_activity_impact',
      questionEn: 'How much does this problem limit daily life right now?',
      questionBn: 'এই সমস্যার কারণে দৈনন্দিন কাজে কতটা অসুবিধা হচ্ছে?',
      targetField: 'hpi.dailyActivityImpact',
      targetTier: 'HPI',
      options: [
        {
          labelEn: 'Able to do normal daily routine',
          labelBn: 'স্বাভাবিক কাজকর্ম করা যাচ্ছে',
          value: 'Normal routine maintained',
        },
        {
          labelEn: 'Trouble walking, working, or eating normally',
          labelBn: 'হাঁটাচলা, কাজ বা খাবার খেতে কষ্ট হচ্ছে',
          value: 'Trouble walking or working normally',
        },
        {
          labelEn: 'Resting in bed most of the day',
          labelBn: 'বিছানায় শুয়ে বিশ্রাম নিতে হচ্ছে',
          value: 'Resting in bed due to symptoms',
        },
      ],
      allowCustomText: true,
    });
  }

  if (!hpi.informant && !answered.has('hpi.informant')) {
    candidateQuestions.push({
      id: 'q_who_is_answering',
      questionEn: 'Who is answering these questions today?',
      questionBn: 'আজকের এই তথ্যগুলো কে দিচ্ছেন?',
      targetField: 'hpi.informant',
      targetTier: 'HPI',
      options: [
        {
          labelEn: 'Myself (for my own health)',
          labelBn: 'আমি নিজেই (নিজের জন্য)',
          value: 'Self (Patient)',
        },
        {
          labelEn: 'For a child',
          labelBn: 'সন্তান বা শিশুর জন্য',
          value: 'Parent / Carer (for child)',
        },
        {
          labelEn: 'For an elderly parent',
          labelBn: 'বয়স্ক বাবা বা মায়ের জন্য',
          value: 'Family member / Carer (for elderly parent)',
        },
        {
          labelEn: 'For another family member',
          labelBn: 'পরিবারের অন্য সদস্যের জন্য',
          value: 'Family member / Carer',
        },
      ],
      allowCustomText: true,
    });
  }

  // ============================================================================
  // 4. TARGETED BODY-SYSTEM CHECKS (Asked ONLY for the matching complaint)
  // ============================================================================

  // Fever check (when GI, respiratory, urinary, or infectious complaints present)
  if (hpi.fever.present === null && !answered.has('fever')) {
    candidateQuestions.push({
      id: 'q_fever_check',
      questionEn: 'Is there any fever, chills, or shivering?',
      questionBn: 'সাথে কি জ্বর বা কাঁপুনি আছে?',
      targetField: 'fever',
      targetTier: 'HPI',
      options: [
        {
          labelEn: 'No fever',
          labelBn: 'জ্বর নেই',
          value: 'No fever',
        },
        {
          labelEn: 'Mild / low-grade fever',
          labelBn: 'হালকা জ্বর (৯৯–১০০°F)',
          value: 'Low-grade fever (99-100°F)',
        },
        {
          labelEn: 'High fever with chills/rigors',
          labelBn: 'কাঁপুনি দিয়ে তীব্র জ্বর',
          value: 'High-grade fever with chills and rigors',
        },
      ],
      allowCustomText: true,
    });
  }

  // Targeted System: Chest / Heart
  if (isChestOrHeart && !answered.has('system.chestHeart')) {
    candidateQuestions.push({
      id: 'q_system_chest_heart',
      questionEn:
        'Do you wake up breathless at night or feel a racing/thumping heart?',
      questionBn:
        'রাতে কি হঠাৎ শ্বাসকষ্টে ঘুম ভেঙে যায় বা বুক ধড়ফড় করে?',
      targetField: 'system.chestHeart',
      targetTier: 'HPI',
      multiSelect: true,
      options: [
        {
          labelEn: 'Neither of these',
          labelBn: 'কোনোটিই নয়',
          value: 'No night breathlessness or palpitations',
        },
        {
          labelEn: 'Waking up breathless at night',
          labelBn: 'রাতে শ্বাসকষ্টে ঘুম ভেঙে যাওয়া',
          value: 'Waking up breathless at night (Paroxysmal nocturnal dyspnea)',
        },
        {
          labelEn: 'Racing or thumping heartbeat',
          labelBn: 'বুক ধড়ফড় করা বা দ্রুত হৃদস্পন্দন',
          value: 'Racing or thumping heart (Palpitations)',
        },
      ],
      allowCustomText: true,
    });
  }

  // Targeted System: Breathing / Cough
  if (isBreathingOrCough && !answered.has('system.breathingCough')) {
    candidateQuestions.push({
      id: 'q_system_breathing_cough',
      questionEn:
        'Is there phlegm, blood in cough, or breathlessness when climbing stairs?',
      questionBn:
        'কাশির সাথে কফ বা রক্ত আসে কি, অথবা সিঁড়ি ভাঙলে শ্বাসকষ্ট হয়?',
      targetField: 'system.breathingCough',
      targetTier: 'HPI',
      multiSelect: true,
      options: [
        {
          labelEn: 'Dry cough only (no phlegm)',
          labelBn: 'শুকনো কাশি (কফ নেই)',
          value: 'Dry cough without phlegm',
        },
        {
          labelEn: 'White, yellow, or green phlegm',
          labelBn: 'সাদা, হলুদ বা সবুজ কফ',
          value: 'Productive cough with yellow/green phlegm',
        },
        {
          labelEn: 'Breathless when walking or climbing stairs',
          labelBn: 'হাঁটলে বা সিঁড়ি ভাঙলে শ্বাসকষ্ট',
          value: 'Breathlessness on climbing stairs / exertion',
        },
        {
          labelEn: 'Blood streak in cough',
          labelBn: 'কাশির সাথে রক্ত আসা',
          value: 'Coughing up blood (Hemoptysis)',
        },
      ],
      allowCustomText: true,
    });
  }

  // Targeted System: Stomach / Bowel
  if (
    isAbdominalOrGi &&
    !hpi.vomiting.contentAndColor &&
    hpi.vomiting.present !== false &&
    !answered.has('vomiting.details')
  ) {
    candidateQuestions.push({
      id: 'q_vomiting_breakdown',
      questionEn: 'Is there vomiting? If so, what did it look like?',
      questionBn: 'বমি হয়েছে কি? হলে বমির রং বা ধরন কেমন ছিল?',
      targetField: 'vomiting.details',
      targetTier: 'HPI',
      options: [
        {
          labelEn: 'Greenish-yellow / bitter (Bilious)',
          labelBn: 'সবুজ বা হলদে তিক্ত পানি (পিত্ত)',
          value: 'Non-projectile bilious greenish-yellow fluid',
        },
        {
          labelEn: 'Undigested food / acidic water',
          labelBn: 'হজম না হওয়া খাবার বা টক পানি',
          value: 'Non-projectile undigested food and acidic fluid',
        },
        {
          labelEn: 'Forceful (Projectile) vomiting',
          labelBn: 'প্রচন্ড বেগে ছিটকে বমি',
          value: 'Projectile vomiting',
        },
        {
          labelEn: 'No vomiting',
          labelBn: 'বমি হয়নি',
          value: 'No vomiting',
        },
      ],
      allowCustomText: true,
    });
  }

  if (
    isAbdominalOrGi &&
    !hpi.visceralHabits.bowelHabit &&
    !answered.has('visceral.habits') &&
    !answered.has('system.stomachBowel')
  ) {
    candidateQuestions.push({
      id: 'q_visceral_habits',
      questionEn:
        'Has there been any bowel habit change, or blood or mucus in the stool?',
      questionBn:
        'পায়খানার অভ্যাসে কোনো পরিবর্তন বা পায়খানার সাথে রক্ত/আম যাচ্ছে কি?',
      targetField: 'visceral.habits',
      targetTier: 'HPI',
      multiSelect: true,
      options: [
        {
          labelEn: 'Normal stool and urine habits',
          labelBn: 'পায়খানা ও প্রস্রাব স্বাভাবিক',
          value: 'Normal bowel and bladder habits',
        },
        {
          labelEn: 'Loose watery stool or constipation',
          labelBn: 'পাতলা পায়খানা বা কোষ্ঠকাঠিন্য',
          value: 'Altered bowel habit (Loose motion / Constipation)',
        },
        {
          labelEn: 'Blood or mucus in stool',
          labelBn: 'পায়খানার সাথে রক্ত বা আম যাওয়া',
          value: 'Blood or mucus in stool',
        },
        {
          labelEn: 'Dark urine or pale stool',
          labelBn: 'গাঢ় হলুদ প্রস্রাব বা সাদাটে পায়খানা',
          value: 'Dark high-colored urine',
        },
      ],
      allowCustomText: true,
    });
  }

  // Targeted System: Urinary
  if (
    isUrinary &&
    !hpi.visceralHabits.bladderHabit &&
    !answered.has('system.urinary')
  ) {
    candidateQuestions.push({
      id: 'q_system_urinary',
      questionEn:
        'Is there burning/pain when passing urine or waking at night to urinate?',
      questionBn:
        'প্রস্রাবে কি জ্বালাপোড়া/ব্যথা আছে অথবা রাতে বারবার প্রস্রাব করতে উঠতে হয়?',
      targetField: 'system.urinary',
      targetTier: 'HPI',
      multiSelect: true,
      options: [
        {
          labelEn: 'Burning or pain passing urine',
          labelBn: 'প্রস্রাবে জ্বালাপোড়া বা ব্যথা',
          value: 'Burning or pain passing urine (Dysuria)',
        },
        {
          labelEn: 'Waking up frequently at night to urinate',
          labelBn: 'রাতে বারবার প্রস্রাবের জন্য ঘুম ভাঙা',
          value: 'Waking at night to urinate (Nocturia)',
        },
        {
          labelEn: 'Reddish or cloudy urine',
          labelBn: 'লালচে বা ঘোলাটে প্রস্রাব',
          value: 'Reddish / cloudy urine (Hematuria)',
        },
      ],
      allowCustomText: true,
    });
  }

  // Targeted System: Joints / Muscles
  if (isJointsOrMuscles && !answered.has('system.jointsMuscles')) {
    candidateQuestions.push({
      id: 'q_system_joints_muscles',
      questionEn:
        'Is there joint swelling or redness, or trouble walking or dressing?',
      questionBn:
        'গিরা কি ফুলে গেছে বা লাল হয়েছে, অথবা হাঁটাচলা ও কাপড় পরতে কষ্ট হয়?',
      targetField: 'system.jointsMuscles',
      targetTier: 'HPI',
      multiSelect: true,
      options: [
        {
          labelEn: 'Pain only (no visible swelling)',
          labelBn: 'শুধু ব্যথা (ফোলা বা লাল ভাব নেই)',
          value: 'Joint/muscle pain without swelling',
        },
        {
          labelEn: 'Visible joint swelling, warmth, or redness',
          labelBn: 'গিরা ফুলে যাওয়া, গরম বা লাল হওয়া',
          value: 'Visible joint swelling and redness',
        },
        {
          labelEn: 'Trouble walking, climbing stairs, or dressing',
          labelBn: 'হাঁটতে, সিঁড়ি ভাঙতে বা কাপড় পরতে কষ্ট',
          value: 'Difficulty walking or dressing independently',
        },
      ],
      allowCustomText: true,
    });
  }

  // Targeted System: Hormones / Sugar
  if (isHormonesOrSugar && !answered.has('system.hormonesSugar')) {
    candidateQuestions.push({
      id: 'q_system_hormones_sugar',
      questionEn:
        'Have you noticed unusual thirst or feeling unusually hot or cold?',
      questionBn:
        'অতিরিক্ত পিপাসা লাগা বা স্বাভাবিকের চেয়ে বেশি গরম বা ঠান্ডা অনুভূত হয় কি?',
      targetField: 'system.hormonesSugar',
      targetTier: 'HPI',
      multiSelect: true,
      options: [
        {
          labelEn: 'No unusual thirst or temperature change',
          labelBn: 'না, এমন কিছু হয়নি',
          value: 'No unusual thirst or heat/cold intolerance',
        },
        {
          labelEn: 'Unusual thirst and dry mouth',
          labelBn: 'অতিরিক্ত পিপাসা ও গলা শুকিয়ে যাওয়া',
          value: 'Unusual thirst (Polydipsia)',
        },
        {
          labelEn: 'Feeling unusually hot, sweaty, or cold',
          labelBn: 'অস্বাভাবিক গরম/ঘাম বা অতিরিক্ত ঠান্ডা লাগা',
          value: 'Feeling unusually hot or cold (Temperature intolerance)',
        },
      ],
      allowCustomText: true,
    });
  }

  // Targeted System: Nerves / Brain
  if (isNervesOrBrain && !answered.has('system.nervesBrain')) {
    candidateQuestions.push({
      id: 'q_system_nerves_brain',
      questionEn:
        'Is there any numbness, tingling, weakness, or clumsiness in the arms or legs?',
      questionBn:
        'হাত বা পায়ে কি অবশ ভাব, ঝিনঝিন করা, দুর্বলতা বা জিনিসপত্র ধরতে অসুবিধা হচ্ছে?',
      targetField: 'system.nervesBrain',
      targetTier: 'HPI',
      multiSelect: true,
      options: [
        {
          labelEn: 'No numbness or limb weakness',
          labelBn: 'হাত-পা অবশ বা দুর্বলতা নেই',
          value: 'No limb numbness, tingling, or weakness',
        },
        {
          labelEn: 'Numbness or pins-and-needles tingling',
          labelBn: 'হাত-পা অবশ বা ঝিনঝিন করা',
          value: 'Numbness or tingling in arms/legs (Paresthesia)',
        },
        {
          labelEn: 'Weakness or clumsiness in hand or leg',
          labelBn: 'হাত বা পায়ে শক্তি কম পাওয়া',
          value: 'Weakness or clumsiness in arms/legs',
        },
      ],
      allowCustomText: true,
    });
  }

  // ============================================================================
  // 5. REQUIRED FLOW: COMPLETE MEDICINE & ALLERGY CHECK (SAVED TO PROFILE)
  // ============================================================================

  // Over-the-counter, herbal, homeopathic, or vitamin remedies taken for this illness
  if (
    hpi.episodeSelfMedication.length === 0 &&
    !answered.has('episodeSelfMedication')
  ) {
    candidateQuestions.push({
      id: 'q_episode_self_med',
      questionEn:
        'Have any over-the-counter tablets, herbal, homeopathic, or vitamin remedies been taken for this illness?',
      questionBn:
        'এই অসুস্থতার জন্য কি কোনো ফার্মেসির ঔষধ, হারবাল, হোমিওপ্যাথিক বা ভিটামিন খাওয়া হয়েছে?',
      targetField: 'episodeSelfMedication',
      targetTier: 'HPI',
      multiSelect: true,
      options: [
        {
          labelEn: 'None taken yet',
          labelBn: 'কোনো ঔষধ খাওয়া হয়নি',
          value: 'None taken yet',
        },
        {
          labelEn: 'Gastric med (Sergel / Maxpro / Seclo)',
          labelBn: 'গ্যাস্ট্রিকের ঔষধ (Sergel / Seclo)',
          value: 'Tab/Cap. PPI (Sergel/Seclo 20mg)',
        },
        {
          labelEn: 'Napa / Paracetamol or Painkiller',
          labelBn: 'নাপা / প্যারাসিটামল বা ব্যথার ঔষধ',
          value: 'Tab. Napa (Paracetamol 500mg)',
        },
        {
          labelEn: 'Herbal, Homeopathic, or Vitamin remedy',
          labelBn: 'হারবাল, হোমিওপ্যাথিক বা ভিটামিন',
          value: 'Herbal / Homeopathic / Vitamin remedy',
        },
      ],
      allowCustomText: true,
    });
  }

  // Regular medicines — explicitly reminding to include inhalers, drops, and skin creams + missed doses
  const hasCompleteMedicinesChecked =
    (profile.regularMedications.length > 0 &&
      Boolean(profile.backgroundVault.medicationAdherence)) ||
    Boolean(profile.regularMedsConfirmedNone) ||
    answered.has('profile.completeMedicines');

  if (!hasCompleteMedicinesChecked) {
    candidateQuestions.push({
      id: 'q_profile_complete_medicines',
      questionEn: `Does ${profile.name} use regular medicines (including inhalers, drops, or skin creams), and are any doses missed?`,
      questionBn: `${profile.name} কি নিয়মিত কোনো ঔষধ (ইনহেলার, ড্রপ বা মলমসহ) ব্যবহার করেন এবং কোনো ডোজ বাদ পড়ে কি?`,
      targetField: 'profile.completeMedicines',
      targetTier: 'PROFILE',
      multiSelect: true,
      options: [
        {
          labelEn: 'No regular tablets, inhalers, drops, or creams',
          labelBn: 'নিয়মিত কোনো ট্যাবলেট, ইনহেলার, ড্রপ বা মলম নেই',
          value: 'None',
        },
        {
          labelEn: 'Takes daily tablets regularly (no missed doses)',
          labelBn: 'প্রতিদিন নিয়মিত ট্যাবলেট খান (ডোজ বাদ পড়ে না)',
          value: 'Takes regular tablets daily (no missed doses)',
        },
        {
          labelEn: 'Uses an inhaler, eye/ear drops, or skin cream',
          labelBn: 'ইনহেলার, চোখ/কানের ড্রপ বা ত্বকের মলম ব্যবহার করেন',
          value: 'Uses inhaler, drops, or medicated skin cream',
        },
        {
          labelEn: 'Sometimes misses or skips doses',
          labelBn: 'মাঝে মাঝে ঔষধের ডোজ বাদ পড়ে',
          value: 'Sometimes misses regular medicine doses',
        },
      ],
      allowCustomText: true,
    });
  }

  // Drug Allergy Check — clarifying whether it caused skin rash/swelling or stomach upset
  const hasAllergiesConfirmed =
    profile.allergies.length > 0 ||
    Boolean(profile.allergiesConfirmedNone) ||
    answered.has('profile.allergies');

  if (!hasAllergiesConfirmed) {
    candidateQuestions.push({
      id: 'q_profile_allergies',
      questionEn: `Does ${profile.name} have any medicine allergy—and did it cause a skin rash/swelling or stomach upset?`,
      questionBn: `${profile.name}-এর কি কোনো ঔষধে অ্যালার্জি আছে (র‍্যাশ/ফোলা নাকি শুধু পেট খারাপ)?`,
      targetField: 'profile.allergies',
      targetTier: 'PROFILE',
      multiSelect: true,
      options: [
        {
          labelEn: 'No known drug allergies (NKDA)',
          labelBn: 'কোনো ঔষধে অ্যালার্জি নেই (NKDA)',
          value: 'None',
        },
        {
          labelEn: 'Painkillers / Antibiotics — caused skin rash or swelling',
          labelBn: 'ব্যথার ঔষধ/অ্যান্টিবায়োটিক — ত্বকে র‍্যাশ বা ফোলা হয়েছিল',
          value: 'True allergy (skin rash/swelling): Aspirin/NSAIDs or Antibiotics',
        },
        {
          labelEn: 'Sulfa or Penicillin — caused skin rash or hives',
          labelBn: 'সালফা বা পেনিসিলিন — র‍্যাশ বা চুলকানি হয়েছিল',
          value: 'True allergy (skin rash/hives): Penicillin / Sulfa',
        },
        {
          labelEn: 'Medicine caused stomach upset or nausea only',
          labelBn: 'ঔষধে শুধু পেট খারাপ বা বমি ভাব হয়েছিল (র‍্যাশ নয়)',
          value: 'Stomach upset / GI intolerance only (not rash)',
        },
      ],
      allowCustomText: true,
    });
  }

  // ============================================================================
  // 6. REMAINING OPTIONAL TRIGGERED QUESTIONS
  // ============================================================================

  // Comorbidities check (if missing in profile and not confirmed none)
  const hasCoreComorbiditiesRecorded =
    profile.conditions.length > 0 ||
    Boolean(profile.conditionsConfirmedNone) ||
    answered.has('profile.comorbidities');

  if (
    !hasCoreComorbiditiesRecorded &&
    (isChestOrResp || isAbdominalOrGi || profile.age >= 35)
  ) {
    candidateQuestions.push({
      id: 'q_profile_comorbidities',
      questionEn: `Does ${profile.name} have any long-term medical conditions? (Saves to profile)`,
      questionBn: `${profile.name}-এর কি নিচের কোনো দীর্ঘমেয়াদী রোগ আছে? (প্রোফাইলে সংরক্ষিত থাকবে)`,
      targetField: 'profile.comorbidities',
      targetTier: 'PROFILE',
      multiSelect: true,
      options: [
        {
          labelEn: 'No known chronic conditions',
          labelBn: 'দীর্ঘমেয়াদী কোনো রোগ নেই',
          value: 'None',
        },
        {
          labelEn: 'Hypertension (High BP)',
          labelBn: 'উচ্চ রক্তচাপ (HTN)',
          value: 'Hypertension (HTN)',
        },
        {
          labelEn: 'Type-2 Diabetes (DM)',
          labelBn: 'ডায়াবেটিস (DM)',
          value: 'Type-2 Diabetes (DM)',
        },
        {
          labelEn: 'Gastric / Peptic Ulcer',
          labelBn: 'গ্যাস্ট্রিক বা আলসার (PUD)',
          value: 'Gastric/PUD',
        },
      ],
      allowCustomText: true,
    });
  }

  // Female Period & Pregnancy Check: Trigger ONLY for females aged 12–50 with stomach/pelvic pain, weakness, urinary symptoms, or before medicine guidance
  const isFemaleReproductiveAge =
    profile.sex === 'Female' && profile.age >= 12 && profile.age <= 50;
  const hasFemaleTriggerSymptoms =
    isAbdominalOrGi ||
    isUrinary ||
    /weak|fatigue|dizz|pelvic|lower abdomen|period|menstrual|bleed|দুর্বল|তলপেট|মাসিক/i.test(
      lower
    );

  if (
    isFemaleReproductiveAge &&
    hasFemaleTriggerSymptoms &&
    !profile.backgroundVault.femaleHistory.lmpDate &&
    !answered.has('profile.lmpAndPregnancy')
  ) {
    candidateQuestions.push({
      id: 'q_female_lmp',
      questionEn:
        'When was the last menstrual period, or could there be a pregnancy?',
      questionBn:
        'সর্বশেষ মাসিক কবে হয়েছিল বা গর্ভাবস্থার সম্ভাবনা আছে কি?',
      targetField: 'profile.lmpAndPregnancy',
      targetTier: 'PROFILE',
      options: [
        {
          labelEn: 'Regular (< 4 weeks ago)',
          labelBn: 'নিয়মিত (৪ সপ্তাহের মধ্যে হয়েছে)',
          value: 'Regular (< 4 weeks ago), Not pregnant',
        },
        {
          labelEn: 'Missed / Overdue (> 4 weeks)',
          labelBn: 'মাসিক পিছিয়েছে (> ৪ সপ্তাহ)',
          value: 'Missed / Overdue (> 4 weeks)',
        },
        {
          labelEn: 'Pregnant or Breastfeeding',
          labelBn: 'গর্ভবতী বা স্তন্যদানকারী মা',
          value: 'Currently Pregnant / Breastfeeding',
        },
        {
          labelEn: 'Post-menopausal',
          labelBn: 'মেনোপজ (মাসিক বন্ধ)',
          value: 'Post-menopausal',
        },
      ],
      allowCustomText: true,
    });
  }

  if (
    isFemaleReproductiveAge &&
    hasFemaleTriggerSymptoms &&
    !profile.backgroundVault.femaleHistory.flowDurationDays &&
    !answered.has('profile.menstrualDetails')
  ) {
    candidateQuestions.push({
      id: 'q_female_menstrual_flow',
      questionEn:
        'How is the menstrual cycle and flow pattern normally? (Saves to profile)',
      questionBn:
        'মাসিক চক্র ও রক্তপাতের ধরন সাধারণত কেমন থাকে? (প্রোফাইলে সংরক্ষিত থাকবে)',
      targetField: 'profile.menstrualDetails',
      targetTier: 'PROFILE',
      options: [
        {
          labelEn: 'Regular (3–5 days, normal flow)',
          labelBn: 'নিয়মিত (৩–৫ দিন, স্বাভাবিক প্রবাহ)',
          value: 'Regular (3–5 days, normal flow)',
        },
        {
          labelEn: 'Heavy flow (> 7 days or clots)',
          labelBn: 'অতিরিক্ত রক্তপাত (> ৭ দিন বা চাকা)',
          value: 'Heavy flow (> 7 days)',
        },
        {
          labelEn: 'Irregular / Scanty flow',
          labelBn: 'অনিয়মিত বা পরিমাণে কম',
          value: 'Irregular / Light flow',
        },
        {
          labelEn: 'Painful periods (Cramping)',
          labelBn: 'মাসিকের সময় তীব্র পেট ব্যথা',
          value: 'Painful periods (Dysmenorrhea)',
        },
      ],
      allowCustomText: true,
    });
  }

  // Weight Loss & Tiredness: Trigger ONLY if symptoms last over 1 week, repeated infections occur, or chest/stomach issues are reported
  const isOverOneWeekOrRepeated =
    /week|month|সপ্তাহ|মাস|repeated|again and again|বারবার/i.test(lower);
  if (
    (isOverOneWeekOrRepeated || isChestOrResp || isAbdominalOrGi) &&
    hpi.constitutionalRedFlags.weightLoss === null &&
    !answered.has('constitutional.redFlags')
  ) {
    candidateQuestions.push({
      id: 'q_weight_tiredness',
      questionEn:
        'Has there been any unexplained weight loss, poor appetite, or unusual tiredness?',
      questionBn:
        'সম্প্রতি কি অকারণে ওজন কমে যাওয়া, খাবারে অরুচি বা অতিরিক্ত ক্লান্তি দেখা দিয়েছে?',
      targetField: 'constitutional.redFlags',
      targetTier: 'HPI',
      multiSelect: true,
      options: [
        {
          labelEn: 'No weight loss or unusual tiredness',
          labelBn: 'ওজন কমেনি বা অতিরিক্ত ক্লান্তি নেই',
          value: 'No weight loss or anorexia',
        },
        {
          labelEn: 'Unexplained weight loss recently',
          labelBn: 'সম্প্রতি ওজন কমে গেছে',
          value: 'Recent unexplained weight loss',
        },
        {
          labelEn: 'Loss of appetite and constant tiredness',
          labelBn: 'খাবারে অরুচি ও সারাক্ষণ ক্লান্তি',
          value: 'Loss of appetite and persistent tiredness',
        },
      ],
      allowCustomText: true,
    });
  }

  // Contextual Past Surgical History (Triggered on abdominal/pelvic pain if blank in profile)
  if (
    isAbdominalOrGi &&
    profile.backgroundVault.pastSurgicalHistory.length === 0 &&
    !profile.surgeriesConfirmedNone &&
    !answered.has('profile.pastSurgicalHistory')
  ) {
    candidateQuestions.push({
      id: 'q_profile_surgery',
      questionEn:
        'Any previous abdominal or pelvic surgery? (Saves to profile)',
      questionBn:
        'পূর্বে কি পেটে কোনো অপারেশন হয়েছে? (প্রোফাইলে সংরক্ষিত থাকবে)',
      targetField: 'profile.pastSurgicalHistory',
      targetTier: 'PROFILE',
      multiSelect: true,
      options: [
        {
          labelEn: 'No past surgery',
          labelBn: 'কোনো অপারেশন হয়নি',
          value: 'None',
        },
        {
          labelEn: 'Gallbladder (Cholecystectomy)',
          labelBn: 'পিত্তথলির অপারেশন (Gallbladder)',
          value: 'Cholecystectomy (Gallbladder)',
        },
        {
          labelEn: 'Appendix (Appendectomy)',
          labelBn: 'অ্যাপেন্ডিক্স অপারেশন',
          value: 'Appendectomy',
        },
        {
          labelEn: 'C-Section (LUCS)',
          labelBn: 'সিজারিয়ান অপারেশন (LUCS)',
          value: 'LUCS (C-Section)',
        },
      ],
      allowCustomText: true,
    });
  }

  // Work & Dust/Chemical Exposure: Trigger ONLY on breathing issues, hand rashes, hearing loss, or joint/back strain
  const hasWorkExposureTrigger =
    isBreathingOrCough ||
    isSkinOrHandRash ||
    isJointsOrMuscles ||
    /hearing|ear|শ্রবণ|কানে কম/i.test(lower);

  if (
    hasWorkExposureTrigger &&
    !profile.backgroundVault.workExposure &&
    !answered.has('profile.workExposure')
  ) {
    candidateQuestions.push({
      id: 'q_work_exposure',
      questionEn:
        'Does daily work involve dust, smoke, chemicals, or heavy lifting?',
      questionBn:
        'দৈনন্দিন কাজে কি ধুলাবালি, ধোঁয়া, রাসায়নিক বা ভারী জিনিস তোলার বিষয় আছে?',
      targetField: 'profile.workExposure',
      targetTier: 'PROFILE',
      options: [
        {
          labelEn: 'No dust, chemical, or heavy strain exposure',
          labelBn: 'ধুলাবালি বা রাসায়নিকের সংস্পর্শ নেই',
          value: 'No occupational dust, chemical, or heavy lifting exposure',
        },
        {
          labelEn: 'Exposed to dust, smoke, or factory fumes',
          labelBn: 'ধুলাবালি বা ধোঁয়ার সংস্পর্শে কাজ',
          value: 'Regular exposure to dust or smoke at work',
        },
        {
          labelEn: 'Handles soaps, detergents, or chemicals',
          labelBn: 'সাবান, ডিটারজেন্ট বা রাসায়নিকের কাজ',
          value: 'Frequent skin contact with detergents or chemicals',
        },
        {
          labelEn: 'Heavy lifting or long hours sitting/standing',
          labelBn: 'ভারী কাজ বা দীর্ঘক্ষণ বসে/দাঁড়িয়ে কাজ',
          value: 'Heavy physical lifting or prolonged posture strain',
        },
      ],
      allowCustomText: true,
    });
  }

  // Tobacco & Alcohol:
  // - Smoking, chewed tobacco (paan/jorda), or secondhand smoke ONLY on lung, heart, stomach, or mouth issues.
  // - Alcohol ONLY on liver, stomach, nerve, or injury cases.
  const hasTobaccoTrigger =
    isChestOrResp ||
    isAbdominalOrGi ||
    /mouth|oral|tongue|throat|মুখের ঘা|গলা/i.test(lower);
  const hasAlcoholTrigger =
    isAbdominalOrGi ||
    isNervesOrBrain ||
    /liver|jaundice|injury|fall|লিভার|জন্ডিস|আঘাত/i.test(lower);

  if (
    (hasTobaccoTrigger || hasAlcoholTrigger) &&
    profile.backgroundVault.personalHabits.length === 0 &&
    !answered.has('profile.personalHabits')
  ) {
    const habitOptions = [
      {
        labelEn: 'None of these',
        labelBn: 'কোনোটিই নয়',
        value: 'Non-smoker, no tobacco or alcohol',
      },
      {
        labelEn: 'Smoking or secondhand smoke at home/work',
        labelBn: 'ধূমপান বা পরোক্ষ ধূমপানের সংস্পর্শ',
        value: 'Smoking / Secondhand smoke exposure',
      },
      {
        labelEn: 'Chewed tobacco (Paan / Jorda / Gul)',
        labelBn: 'পান, জর্দা বা গুলের অভ্যাস',
        value: 'Chewed tobacco (Paan/Jorda)',
      },
    ];
    if (hasAlcoholTrigger) {
      habitOptions.push({
        labelEn: 'Occasional or regular alcohol use',
        labelBn: 'অ্যালকোহল গ্রহণের ইতিহাস',
        value: 'Alcohol intake history',
      });
    }
    candidateQuestions.push({
      id: 'q_profile_habits',
      questionEn: hasAlcoholTrigger
        ? 'Is there any exposure to smoking, chewed tobacco (paan/jorda), or alcohol?'
        : 'Is there any exposure to smoking, secondhand smoke, or chewed tobacco (paan/jorda)?',
      questionBn:
        'ধূমপান, পরোক্ষ ধোঁয়া বা পান-জর্দা গ্রহণের অভ্যাস আছে কি?',
      targetField: 'profile.personalHabits',
      targetTier: 'PROFILE',
      multiSelect: true,
      options: habitOptions,
      allowCustomText: true,
    });
  }

  // Recent Travel: Trigger ONLY on unexplained fever, diarrhea, or jaundice
  const hasTravelTrigger =
    Boolean(hpi.fever.present) ||
    /fever|diarrhea|loose motion|jaundice|yellow eye|জ্বর|পাতলা পায়খানা|ডায়রিয়া|জন্ডিস/i.test(
      lower
    );

  if (hasTravelTrigger && !hpi.recentTravel && !answered.has('hpi.recentTravel')) {
    candidateQuestions.push({
      id: 'q_recent_travel',
      questionEn:
        'Has there been any recent travel or outside food/water in the last 2 weeks?',
      questionBn:
        'গত ২ সপ্তাহে কি কোথাও ভ্রমণ বা বাইরের খাবার/পানি খাওয়া হয়েছে?',
      targetField: 'hpi.recentTravel',
      targetTier: 'HPI',
      options: [
        {
          labelEn: 'No recent travel or outside food',
          labelBn: 'ভ্রমণ বা বাইরের খাবার খাওয়া হয়নি',
          value: 'No recent travel',
        },
        {
          labelEn: 'Recent travel outside home district',
          labelBn: 'সম্প্রতি জেলার বাইরে ভ্রমণ করা হয়েছে',
          value: 'Recent travel in last 2 weeks',
        },
        {
          labelEn: 'Ate street food or unsafe drinking water',
          labelBn: 'বাইরের খাবার বা অনিরাপদ পানি পান করা হয়েছে',
          value: 'Recent outside food / unboiled water intake',
        },
      ],
      allowCustomText: true,
    });
  }

  // Home Support & Stairs: Trigger ONLY for elderly patients (age >= 60), severe illness, or breathing/walking limits
  const hasHomeSupportTrigger =
    profile.age >= 60 ||
    isBreathingOrCough ||
    isJointsOrMuscles ||
    Boolean(hpi.painAnalysis?.severity?.toLowerCase().includes('severe')) ||
    Boolean(hpi.dailyActivityImpact?.toLowerCase().includes('bed'));

  if (
    hasHomeSupportTrigger &&
    !profile.backgroundVault.homeSupportAndStairs &&
    !answered.has('profile.homeSupport')
  ) {
    candidateQuestions.push({
      id: 'q_home_support',
      questionEn:
        'Is there someone at home to help, and are there stairs to climb?',
      questionBn:
        'বাসায় দেখাশোনার জন্য কেউ আছেন কি এবং সিঁড়ি বেয়ে উঠতে হয় কি?',
      targetField: 'profile.homeSupport',
      targetTier: 'PROFILE',
      options: [
        {
          labelEn: 'Family helper at home, easy ground/lift access',
          labelBn: 'বাসায় সাহায্যকারী আছেন ও সিঁড়ির সমস্যা নেই',
          value: 'Good family support at home; no stair barrier',
        },
        {
          labelEn: 'Has to climb stairs daily with family help',
          labelBn: 'বাসায় সিঁড়ি বেয়ে উঠতে হয় (পরিবারের সাহায্য আছে)',
          value: 'Family support present, but must climb stairs at home',
        },
        {
          labelEn: 'Lives alone or limited help at home',
          labelBn: 'বাসায় একা থাকেন বা সাহায্যকারী কম',
          value: 'Limited home support / lives alone',
        },
      ],
      allowCustomText: true,
    });
  }

  // Family & Household Illness: Trigger ONLY for chronic family conditions (heart, diabetes, asthma) or when someone else at home is sick
  const hasFamilyOrHouseholdTrigger =
    isChestOrResp ||
    isHormonesOrSugar ||
    Boolean(hpi.fever.present) ||
    /diarrhea|cough|rash|infection|জ্বর|কাশি|ডায়রিয়া/i.test(lower);

  if (
    hasFamilyOrHouseholdTrigger &&
    profile.backgroundVault.familyHistory.length === 0 &&
    !answered.has('profile.familyHistory')
  ) {
    candidateQuestions.push({
      id: 'q_family_household',
      questionEn:
        'Does anyone in the family have heart disease, diabetes, or asthma—or is anyone else at home sick right now?',
      questionBn:
        'পরিবারে কি কারো হৃদরোগ, ডায়াবেটিস বা হাঁপানি আছে, অথবা বাসায় অন্য কেউ কি এখন অসুস্থ?',
      targetField: 'profile.familyHistory',
      targetTier: 'PROFILE',
      multiSelect: true,
      options: [
        {
          labelEn: 'No family history or sick household member',
          labelBn: 'কারো নেই এবং বাসায় অন্য কেউ অসুস্থ নয়',
          value: 'No significant family or household illness',
        },
        {
          labelEn: 'Family history of Diabetes or High BP / Heart disease',
          labelBn: 'পরিবারে ডায়াবেটিস বা হৃদরোগের ইতিহাস আছে',
          value: 'Family history of Diabetes / Heart disease',
        },
        {
          labelEn: 'Family history of Asthma or Allergy',
          labelBn: 'পরিবারে হাঁপানি বা অ্যালার্জির ইতিহাস আছে',
          value: 'Family history of Asthma / Atopy',
        },
        {
          labelEn: 'Someone else at home has similar symptoms right now',
          labelBn: 'বাসায় অন্য একজনেরও বর্তমানে একই লক্ষণ আছে',
          value: 'Household member currently has similar illness',
        },
      ],
      allowCustomText: true,
    });
  }

  // Personal / Intimate Questions: Trigger ONLY when urinary/genital symptoms directly require it; ask permission first and always provide a Skip button
  if (
    (isGenitalOrIntimate || isUrinary) &&
    !hpi.personalIntimateNote &&
    !answered.has('hpi.personalIntimate')
  ) {
    candidateQuestions.push({
      id: 'q_personal_intimate',
      questionEn:
        'Is there any unusual discharge, itching, or soreness in the private area?',
      questionBn:
        'প্রস্রাবের রাস্তায় বা গোপনাঙ্গে কি কোনো অস্বাভাবিক স্রাব, চুলকানি বা ঘা আছে?',
      targetField: 'hpi.personalIntimate',
      targetTier: 'HPI',
      requiresPermissionFirst: true,
      permissionPromptEn:
        'Because of your symptoms, I need to ask a few personal questions—is that okay?',
      permissionPromptBn:
        'আপনার লক্ষণগুলোর কারণে কয়েকটি ব্যক্তিগত প্রশ্ন করা প্রয়োজন—তা কি ঠিক আছে?',
      options: [
        {
          labelEn: 'No discharge, itching, or soreness',
          labelBn: 'না, এমন কোনো লক্ষণ নেই',
          value: 'No genital discharge, itching, or soreness',
        },
        {
          labelEn: 'Unusual discharge or itching present',
          labelBn: 'অস্বাভাবিক স্রাব বা চুলকানি আছে',
          value: 'Associated discharge or local itching present',
        },
        {
          labelEn: 'Skip this question',
          labelBn: 'এই প্রশ্নটি এড়িয়ে যান (Skip)',
          value: 'Skipped by patient',
        },
      ],
      allowCustomText: true,
    });
  }

  // Return at most 3 high-yield questions per micro-round
  return candidateQuestions.slice(0, 3);
}

/**
 * Generates standard MBBS Clinical English Prose (`hpiClinicalProse`) ready for a doctor to read in 10 seconds,
 * strictly reporting ONLY facts actually stated or confirmed by the patient without fabricating unasked negatives.
 */
export function generateClinicalProseHPI(
  profile: MemberProfile,
  chiefComplaints: ChiefComplaintEntry[],
  hpi: HPIStructured,
  answeredFields: string[] = []
): string {
  const answered = new Set(answeredFields);
  const marital = profile.backgroundVault.maritalStatus
    ? `${profile.backgroundVault.maritalStatus.toLowerCase()} `
    : '';
  const sexNoun =
    profile.sex === 'Female'
      ? 'female'
      : profile.sex === 'Male'
        ? 'male'
        : 'patient';

  const knownHistory =
    profile.conditions.length > 0
      ? `with a history of ${profile.conditions.join(', ')}`
      : profile.conditionsConfirmedNone || answered.has('profile.comorbidities')
        ? 'with no long-term health conditions'
        : 'with long-term health history not yet mentioned';

  const primaryComplaint = chiefComplaints[0];
  const isDurationAssumed = Boolean(primaryComplaint?.durationAssumed);
  const durationPhrase =
    primaryComplaint && !isDurationAssumed
      ? `for ${primaryComplaint.duration}`
      : '(duration not mentioned; assumed recent onset)';

  const sentences: string[] = [];

  if (
    hpi.informant &&
    !/^self/i.test(hpi.informant) &&
    !/myself/i.test(hpi.informant)
  ) {
    sentences.push(`History provided by ${hpi.informant.toLowerCase()}.`);
  }

  if (hpi.painAnalysis?.present) {
    const site = hpi.painAnalysis.site
      ? hpi.painAnalysis.site.toLowerCase()
      : 'unspecified area';
    const descriptors = [
      hpi.painAnalysis.onset ? hpi.painAnalysis.onset.toLowerCase() : '',
      hpi.painAnalysis.severity ? hpi.painAnalysis.severity.toLowerCase() : '',
      hpi.painAnalysis.character ? hpi.painAnalysis.character.toLowerCase() : '',
    ]
      .filter(Boolean)
      .join(' ');
    const painWord = descriptors ? `${descriptors} pain` : 'pain';
    const rad = hpi.painAnalysis.radiation
      ? `, ${hpi.painAnalysis.radiation.toLowerCase()}`
      : '';
    const agg = hpi.painAnalysis.aggravatingFactors
      ? `, ${hpi.painAnalysis.aggravatingFactors.toLowerCase()}`
      : '';

    sentences.push(
      `A ${profile.age}-year-old ${marital}${sexNoun} (${knownHistory}) presented with ${painWord} in the ${site} ${durationPhrase}${rad}${agg}.`
    );
  } else {
    const ccText = chiefComplaints
      .map((c) =>
        c.durationAssumed
          ? `${c.symptom.toLowerCase()} (duration not mentioned)`
          : `${c.symptom.toLowerCase()} for ${c.duration}`
      )
      .join(' and ');
    sentences.push(
      `A ${profile.age}-year-old ${marital}${sexNoun} (${knownHistory}) presented with ${ccText || 'recent symptoms'}.`
    );
  }

  if (hpi.clarifiedSymptoms && hpi.clarifiedSymptoms.length > 0) {
    sentences.push(
      `Symptom clarification: ${hpi.clarifiedSymptoms.join('; ')}.`
    );
  }

  if (hpi.vomiting.present === true) {
    const proj = hpi.vomiting.projectile
      ? `${hpi.vomiting.projectile.toLowerCase()} `
      : '';
    const content = hpi.vomiting.contentAndColor
      ? ` (${hpi.vomiting.contentAndColor.toLowerCase()})`
      : '';
    sentences.push(`This is accompanied by ${proj}vomiting${content}.`);
  }

  if (hpi.fever.present === true) {
    sentences.push(
      `There is a history of ${hpi.fever.tempDetails ? hpi.fever.tempDetails.toLowerCase() : 'fever'}${hpi.fever.chillsOrRigors ? ' with chills and shivering' : ''}.`
    );
  }

  if (
    hpi.targetedSystemChecks &&
    Object.keys(hpi.targetedSystemChecks).length > 0
  ) {
    const sysChecks = Object.entries(hpi.targetedSystemChecks)
      .map(([sys, val]) => `${sys}: ${val}`)
      .join('; ');
    sentences.push(`Targeted system review — ${sysChecks}.`);
  }

  // Pertinent negatives sentence: ONLY include items the patient answered
  const reportedNegatives: string[] = [];
  if (hpi.fever.present === false) {
    reportedNegatives.push('fever or chills');
  }
  if (hpi.vomiting.present === false) {
    reportedNegatives.push('vomiting');
  }
  if (hpi.constitutionalRedFlags.weightLoss === false) {
    reportedNegatives.push('weight loss or loss of appetite');
  }

  if (reportedNegatives.length > 0) {
    sentences.push(`No history of ${reportedNegatives.join(', ')}.`);
  }

  // Visceral habits sentence: ONLY state if patient actually provided bowel/bladder habits
  const bowel = hpi.visceralHabits.bowelHabit;
  const bladder = hpi.visceralHabits.bladderHabit;
  if (bowel || bladder) {
    if (
      bowel?.toLowerCase() === 'normal' &&
      bladder?.toLowerCase() === 'normal'
    ) {
      sentences.push('Bowel and bladder habits are normal.');
    } else {
      const parts: string[] = [];
      if (bowel) parts.push(`Bowel habit: ${bowel}`);
      if (bladder) parts.push(`Bladder habit: ${bladder}`);
      sentences.push(`${parts.join('; ')}.`);
    }
  }

  if (hpi.dailyActivityImpact) {
    sentences.push(`Daily activity impact: ${hpi.dailyActivityImpact}.`);
  }

  // Episode self-medication sentence: ONLY state if patient reported self-medication
  if (hpi.episodeSelfMedication.length > 0) {
    const meds = hpi.episodeSelfMedication.join(', ');
    if (/none/i.test(meds)) {
      sentences.push('No medicine has been taken for this problem yet.');
    } else {
      sentences.push(`Already took ${meds} for this problem.`);
    }
  }

  if (hpi.recentTravel && !/no recent travel/i.test(hpi.recentTravel)) {
    sentences.push(`Recent travel/exposure: ${hpi.recentTravel}.`);
  }

  // Female menstrual history sentence: ONLY state if recorded by the patient
  if (profile.sex === 'Female') {
    const fh = profile.backgroundVault.femaleHistory;
    const mParts: string[] = [];
    if (fh?.cycleRegularity) mParts.push(`cycle: ${fh.cycleRegularity}`);
    if (fh?.lmpDate) mParts.push(`LMP: ${fh.lmpDate}`);
    if (fh?.flowDurationDays) mParts.push(`flow: ${fh.flowDurationDays}`);
    if (mParts.length > 0) {
      sentences.push(`Menstrual history (${mParts.join(', ')}).`);
    }
  }

  if (hpi.patientMainConcern) {
    sentences.push(
      `Patient's main concern / note for doctor: "${hpi.patientMainConcern}".`
    );
  }

  return sentences.join(' ');
}

/**
 * Computes simple, everyday explanations for anything the patient didn't mention
 * or that had to be assumed for the check-up result.
 */
export function buildClinicalAssumptionsList(
  profile: MemberProfile,
  chiefComplaints: ChiefComplaintEntry[],
  hpi: HPIStructured,
  answeredFields: string[] = []
): string[] {
  const answered = new Set(answeredFields);
  const assumptions: string[] = [];

  if (chiefComplaints.some((c) => c.durationAssumed)) {
    assumptions.push(
      "Since you didn't mention how long you've had this symptom, we assumed it started recently to be safe."
    );
  }

  if (hpi.painAnalysis?.present) {
    const missingPainSlots: string[] = [];
    if (!hpi.painAnalysis.site && !answered.has('pain.site')) {
      missingPainSlots.push('exact spot');
    }
    if (
      !hpi.painAnalysis.character &&
      !answered.has('pain.character') &&
      !answered.has('pain.characterAndRadiation')
    ) {
      missingPainSlots.push('how the pain feels');
    }
    if (!hpi.painAnalysis.aggravatingFactors && !answered.has('pain.aggravating')) {
      missingPainSlots.push('what makes it better or worse');
    }
    if (missingPainSlots.length > 0) {
      assumptions.push(
        `You didn't mention a few pain details (${missingPainSlots.join(', ')}), so we matched the most common causes for now.`
      );
    }
  }

  const unaskedReviewItems: string[] = [];
  if (hpi.fever.present === null && !answered.has('fever')) {
    unaskedReviewItems.push('fever');
  }
  if (
    !hpi.visceralHabits.bowelHabit &&
    !hpi.visceralHabits.bladderHabit &&
    !answered.has('visceral.habits') &&
    !answered.has('system.stomachBowel') &&
    !answered.has('system.urinary')
  ) {
    unaskedReviewItems.push('stomach or urine habits');
  }
  if (
    hpi.episodeSelfMedication.length === 0 &&
    !answered.has('episodeSelfMedication')
  ) {
    unaskedReviewItems.push('any medicine already taken today');
  }
  if (unaskedReviewItems.length > 0) {
    assumptions.push(
      `Other details like ${unaskedReviewItems.join(', ')} weren't mentioned, so we left them blank for your doctor to ask you directly.`
    );
  }

  const unverifiedProfileItems: string[] = [];
  if (
    profile.conditions.length === 0 &&
    !profile.conditionsConfirmedNone &&
    !answered.has('profile.comorbidities')
  ) {
    unverifiedProfileItems.push('long-term health conditions');
  }
  if (
    profile.allergies.length === 0 &&
    !profile.allergiesConfirmedNone &&
    !answered.has('profile.allergies')
  ) {
    unverifiedProfileItems.push('drug allergies');
  }
  if (
    profile.regularMedications.length === 0 &&
    !profile.regularMedsConfirmedNone &&
    !answered.has('profile.completeMedicines')
  ) {
    unverifiedProfileItems.push('regular daily medicines');
  }
  if (unverifiedProfileItems.length > 0) {
    assumptions.push(
      `Your profile doesn't list ${unverifiedProfileItems.join(', ')} yet, so please tell your doctor before taking any new medicine.`
    );
  }

  return assumptions;
}

export interface CaseSheetMultimodalExtras {
  uploadedPhotoThumbnails?: string[];
  visualFindings?: VisualClinicalFinding[];
  extractedLabValues?: ExtractedLabReportValue[];
  medicineReactionAlert?: MedicineReactionAlert | null;
  extractedPrescriptionMedicines?: string[];
  doctorDiagnosisOnPad?: string;
}

/**
 * Generates Output A (Triage Urgency, Differentials, Safety Notes, Filtered Workup, Specialty Key)
 * and Output B (`ClinicalCaseSheet`).
 */
export function generateTriageAndCaseSheet(
  profile: MemberProfile,
  statement: string,
  chiefComplaints: ChiefComplaintEntry[],
  hpi: HPIStructured,
  forceRedFlag = false,
  answeredFields: string[] = [],
  extras?: CaseSheetMultimodalExtras
): ClinicalCaseSheet {
  const visualFindings = extras?.visualFindings || [];
  const extractedLabValues = extras?.extractedLabValues || [];
  const extractedPrescriptionMedicines =
    extras?.extractedPrescriptionMedicines || [];
  const doctorDiagnosisOnPad = extras?.doctorDiagnosisOnPad;
  const ensuredChiefComplaints = rephraseAndEnsureChiefComplaints({
    statement,
    chiefComplaints,
    hpi,
    visualFindings,
    extractedLabValues,
    hasPhotos: Boolean(
      (extras?.uploadedPhotoThumbnails &&
        extras.uploadedPhotoThumbnails.length > 0) ||
        visualFindings.length > 0 ||
        extractedLabValues.length > 0 ||
        extractedPrescriptionMedicines.length > 0
    ),
  });
  chiefComplaints = ensuredChiefComplaints;

  const medicineReactionAlert =
    extras?.medicineReactionAlert !== undefined
      ? extras.medicineReactionAlert
      : evaluateMedicineReactionRisk({
          statement,
          visualFindings,
          memberProfile: profile,
          episodeMedications: hpi.episodeSelfMedication,
          recentlyVerifiedMedicines: extractedPrescriptionMedicines,
        });

  const lower = [
    statement,
    doctorDiagnosisOnPad,
    ...chiefComplaints.map((c) => c.symptom),
    hpi.painAnalysis?.site,
    hpi.painAnalysis?.character,
    hpi.painAnalysis?.radiation,
    hpi.vomiting.contentAndColor,
    hpi.visceralHabits.bowelHabit,
    hpi.visceralHabits.bladderHabit,
    ...visualFindings.map(
      (v) => `${v.findingEn} ${v.clinicalObservationEn}`
    ),
    ...extractedLabValues.map((l) => `${l.testName} ${l.summaryEn}`),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const isRed =
    forceRedFlag ||
    detectRedFlagShortCircuit(
      statement,
      hpi,
      profile,
      visualFindings,
      medicineReactionAlert
    );

  const isBiliaryOrGallbladder =
    /right hypochondrium|upper right|ডান|bilious|সবুজ|gallbladder|fatty/i.test(
      lower
    );
  const isChestCardiac = /chest|বুক|left arm|jaw|angina|coronary/i.test(lower);
  const isUrinaryOrRenal =
    /dysuria|burning micturition|প্রস্রাবে জ্বালাপোড়া|loin|flank/i.test(lower);
  const isSkinOrDermatology =
    /rash|hives|urticaria|eczema|fungal|tinea|wound|swelling|erythema|blister|র‍্যাশ|চুলকানি|ফোসকা/i.test(
      lower
    );
  const isNeurological =
    /facial droop|face droop|tremor|hand shak|slurred speech|hemiparesis|মুখ বেঁকে|হাত কাঁপা|এক পাশ অবশ/i.test(
      lower
    );
  const isGyne =
    profile.sex === 'Female' &&
    (/lower abdomen|pelvic|তলপেট|menstrual|missed|bleeding|মাসিক/i.test(
      lower
    ) ||
      profile.backgroundVault.femaleHistory.lmpDate
        ?.toLowerCase()
        .includes('missed'));

  let urgency: 'RED' | 'AMBER' | 'GREEN' = isRed ? 'RED' : 'AMBER';
  let urgencyHeadlineEn = isRed
    ? 'Emergency Room Evaluation Now'
    : 'Consult Specialist Within 24 Hours';
  let urgencyHeadlineBn = isRed
    ? 'জরুরি ভিত্তিতে হাসপাতালের জরুরি বিভাগে যান'
    : 'আগামী ২৪ ঘণ্টার মধ্যে বিশেষজ্ঞ ডাক্তারের পরামর্শ নিন';

  let recommendedSpecialtyKey: SpecialtyKey = 'INTERNAL_MEDICINE';
  let recommendedSpecialtyTitleEn = 'Internal Medicine Specialist';
  let recommendedSpecialtyTitleBn = 'মেডিসিন বিশেষজ্ঞ';
  let differentials: DifferentialDiagnosisItem[] = [];
  let candidateWorkup: string[] = [];

  if (isChestCardiac) {
    urgency = 'RED';
    urgencyHeadlineEn = 'Emergency Cardiac Evaluation Immediately';
    urgencyHeadlineBn =
      'জরুরি ভিত্তিতে হৃদরোগ বা হাসপাতালের জরুরি বিভাগে যান';
    recommendedSpecialtyKey = 'CARDIOLOGY';
    recommendedSpecialtyTitleEn = 'Cardiologist / Emergency Department';
    recommendedSpecialtyTitleBn = 'হৃদরোগ বিশেষজ্ঞ / জরুরি বিভাগ';
    differentials = [
      {
        conditionNameEn: 'Acute Coronary Syndrome (ACS) / Myocardial Ischemia',
        conditionNameBn: 'হৃদযন্ত্রের রক্তপ্রবাহজনিত জটিলতা (ACS)',
        likelihood: 'High',
        explanationEn:
          'Central chest pain or tightness with radiation or autonomic symptoms requires immediate 12-lead ECG and Troponin-I to rule out cardiac ischemia.',
        explanationBn:
          'বুকের মাঝখানে চাপ বা ব্যথা বাম হাতে/চোয়ালে ছড়ালে সাথে সাথে ইসিজি (ECG) এবং ট্রপোনিন-আই পরীক্ষা করে হার্টের ঝুঁকি যাচাই করা আবশ্যক।',
        matchingFeatures: [
          hpi.painAnalysis?.site || 'Central chest discomfort',
          hpi.painAnalysis?.radiation || 'High-risk profile',
        ],
      },
      {
        conditionNameEn: 'Severe Gastroesophageal Reflux / Esophageal Spasm',
        conditionNameBn: 'তীব্র গ্যাস্ট্রো-ইসোফেজিয়াল রিফ্লাক্স (GERD)',
        likelihood: 'Moderate',
        explanationEn:
          'Acid reflux can closely mimic retrosternal chest pain, especially after meals, but cardiac causes must be excluded first.',
        explanationBn:
          'তীব্র গ্যাস্ট্রিক বা এসিড রিফ্লাক্সের কারণেও বুকে জ্বালাপোড়া ও চাপ হতে পারে, তবে আগে হার্টের পরীক্ষা নিশ্চিত করা জরুরি।',
        matchingFeatures: ['Retrosternal pain', 'Epigastric overlap'],
      },
    ];
    candidateWorkup = [
      '12-Lead ECG (Stat)',
      'High-Sensitivity Troponin-I',
      'CBC & Random Blood Sugar (RBS)',
      'Serum Electrolytes & Creatinine',
    ];
  } else if (isNeurological) {
    urgency = isRed ? 'RED' : 'AMBER';
    urgencyHeadlineEn = isRed
      ? 'Immediate Emergency Hospital Visit (Neurological Warning)'
      : 'Consult Neuromedicine Specialist Soon';
    urgencyHeadlineBn = isRed
      ? 'দ্রুত হাসপাতালের জরুরি বিভাগে যান (স্নায়বিক ঝুঁকির লক্ষণ)'
      : 'দ্রুত নিউরোমেডিসিন বিশেষজ্ঞের পরামর্শ নিন';
    recommendedSpecialtyKey = 'NEUROMEDICINE';
    recommendedSpecialtyTitleEn = 'Neuromedicine Specialist';
    recommendedSpecialtyTitleBn = 'নিউরোমেডিসিন ও স্নায়ুরোগ বিশেষজ্ঞ';
    differentials = [
      {
        conditionNameEn: isRed
          ? 'Acute Cerebrovascular Event (Stroke / TIA) or Facial Nerve Palsy'
          : 'Essential / Postural Tremor or Peripheral Neuropathy',
        conditionNameBn: isRed
          ? 'স্ট্রোক / মস্তিষ্কে রক্তক্ষরণ বা ফেসিয়াল নার্ভ পালসি'
          : 'হাতের কাঁপুনি (Tremor) বা স্নায়বিক দুর্বলতা',
        likelihood: 'High',
        explanationEn: isRed
          ? 'Sudden facial weakness, uneven smile, or arm weakness requires urgent brain imaging and neurological assessment.'
          : 'Rhythmic hand shaking or neurological signs should be evaluated alongside thyroid and metabolic tests.',
        explanationBn: isRed
          ? 'হঠাৎ মুখ বেঁকে যাওয়া বা হাতের দুর্বলতা দেখা দিলে দ্রুত মস্তিষ্কের স্ক্যান ও বিশেষজ্ঞ পরীক্ষা প্রয়োজন।'
          : 'হাত কাঁপা বা স্নায়বিক লক্ষণের জন্য থাইরয়েড ও স্নায়ুর পরীক্ষা করা প্রয়োজন।',
        matchingFeatures:
          visualFindings.length > 0
            ? visualFindings.map((v) => v.findingEn)
            : chiefComplaints.map((c) => c.symptom),
      },
    ];
    candidateWorkup = isRed
      ? [
          'Non-Contrast CT Scan of Brain (Stat)',
          'Random Blood Sugar (RBS) & 12-Lead ECG',
          'Serum Electrolytes & Lipid Profile',
        ]
      : [
          'Serum TSH & Free T4',
          'Random Blood Sugar (RBS) & Serum Electrolytes',
          'CBC & Vitamin B12 Level',
        ];
  } else if (isBiliaryOrGallbladder) {
    urgency =
      hpi.fever.present && hpi.fever.chillsOrRigors ? 'RED' : 'AMBER';
    urgencyHeadlineEn =
      urgency === 'RED'
        ? 'Urgent Hospital Evaluation (Suspected Acute Cholecystitis)'
        : 'Consult Gastroenterologist / Hepatobiliary Surgeon Within 24h';
    urgencyHeadlineBn =
      urgency === 'RED'
        ? 'জরুরি ভিত্তিতে হাসপাতালে যান (পিত্তথলির তীব্র প্রদাহের ঝুঁকি)'
        : 'আগামী ২৪ ঘণ্টার মধ্যে গ্যাস্ট্রোএন্টারোলজি বা হেপাটোবিলিয়ারি বিশেষজ্ঞ দেখান';
    recommendedSpecialtyKey = 'GASTROENTEROLOGY';
    recommendedSpecialtyTitleEn =
      'Gastroenterology / Hepatobiliary Surgery';
    recommendedSpecialtyTitleBn =
      'গ্যাস্ট্রোএন্টারোলজি / হেপাটোবিলিয়ারি সার্জারি বিশেষজ্ঞ';
    differentials = [
      {
        conditionNameEn: 'Acute Biliary Colic / Acute Cholecystitis',
        conditionNameBn:
          'পিত্তথলির পাথর বা প্রদাহ (Acute Cholecystitis / Biliary Colic)',
        likelihood: 'High',
        explanationEn:
          'Sudden severe right upper abdominal (RHC) colicky pain radiating to the back/shoulder with bilious greenish vomiting strongly points toward gallbladder or biliary tract obstruction.',
        explanationBn:
          'পেটের ডান দিকে উপরের অংশে তীব্র ব্যথা এবং সবুজ পিত্ত বমি পিত্তথলির পাথর বা প্রদাহের (Cholecystitis) প্রধান লক্ষণ।',
        matchingFeatures: [
          hpi.painAnalysis?.site || 'Right hypochondrium pain',
          hpi.vomiting.contentAndColor || 'Bilious vomiting',
          ...(hpi.painAnalysis?.radiation ? [hpi.painAnalysis.radiation] : []),
        ],
      },
      {
        conditionNameEn: 'Acute Duodenal Ulcer / Severe Acid Peptic Disease',
        conditionNameBn: 'তীব্র পেপটিক আলসার বা ডিওডেনাইটিস',
        likelihood: 'Moderate',
        explanationEn:
          'Upper abdominal pain with nausea/vomiting that does not respond to oral PPIs can indicate acute duodenal inflammation.',
        explanationBn:
          'পেটের উপরিভাগে তীব্র ব্যথা ও বমি যা সাধারণ গ্যাস্ট্রিকের ঔষধে কমে না, তা পেপটিক আলসারের লক্ষণ হতে পারে।',
        matchingFeatures: [
          'Upper abdominal pain',
          ...(hpi.episodeSelfMedication.length > 0
            ? [`Minimal relief after ${hpi.episodeSelfMedication[0]}`]
            : []),
        ],
      },
      {
        conditionNameEn: 'Acute Pancreatitis',
        conditionNameBn: 'অগ্ন্যাশয়ের প্রদাহ (Acute Pancreatitis)',
        likelihood: 'Possible',
        explanationEn:
          'Important differential when upper abdominal pain radiates to the back and is accompanied by repeated bilious vomiting.',
        explanationBn:
          'পেটের উপরের ব্যথা পিঠে ছড়ালে এবং বারবার বমি হলে অগ্ন্যাশয়ের প্রদাহ (Pancreatitis) পরীক্ষা করে দেখা প্রয়োজন।',
        matchingFeatures: ['Severe upper abdominal pain', 'Repeated vomiting'],
      },
    ];
    candidateWorkup = [
      'USG of Whole Abdomen (Focusing on Hepatobiliary System / Gallbladder)',
      'CBC with ESR',
      'Liver Function Tests (S. Bilirubin, ALT, AST, ALP)',
      'Serum Amylase & Serum Lipase',
    ];
  } else if (isGyne) {
    recommendedSpecialtyKey = 'GYNECOLOGY';
    recommendedSpecialtyTitleEn = 'Gynecologist & Obstetrician';
    recommendedSpecialtyTitleBn =
      'স্ত্রীরোগ ও প্রসূতিবিদ্যা বিশেষজ্ঞ (Gynecologist)';
    differentials = [
      {
        conditionNameEn:
          'Pelvic Inflammatory / Ovarian or Early Pregnancy Complication',
        conditionNameBn:
          'জরায়ু/ডিম্বাশয়ের জটিলতা বা প্রারম্ভিক গর্ভকালীন সমস্যা',
        likelihood: 'High',
        explanationEn:
          'Lower abdominal/pelvic pain in reproductive-age females requires pelvic ultrasound and β-hCG evaluation, especially if menstruation is delayed.',
        explanationBn:
          'তলপেটে ব্যথা এবং মাসিক সংক্রান্ত তথ্যের ভিত্তিতে পেলভিক আলট্রাসনোগ্রাম করে ডিম্বাশয় বা গর্ভকালীন জটিলতা যাচাই করা জরুরি।',
        matchingFeatures: [
          hpi.painAnalysis?.site || 'Lower abdominal pain',
          profile.backgroundVault.femaleHistory.lmpDate ||
            'Female reproductive age',
        ],
      },
      {
        conditionNameEn: 'Acute Urinary Tract Infection (UTI)',
        conditionNameBn: 'প্রস্রাবের সংক্রমণ (UTI)',
        likelihood: 'Moderate',
        explanationEn:
          'Suprapubic pain with urinary frequency or burning is frequently caused by lower urinary tract infection.',
        explanationBn:
          'তলপেটে ব্যথা ও প্রস্রাবে জ্বালাপোড়া প্রস্রাবের ইনফেকশনের (UTI) সাধারণ লক্ষণ।',
        matchingFeatures: ['Suprapubic discomfort'],
      },
    ];
    candidateWorkup = [
      'USG of Lower Abdomen & Pelvis',
      'Urine R/M/E & Culture/Sensitivity',
      'Urine for Pregnancy Test / Serum β-hCG (if L.M.P delayed)',
      'CBC with Hemoglobin',
    ];
  } else if (isUrinaryOrRenal) {
    recommendedSpecialtyKey = 'NEPHROLOGY';
    recommendedSpecialtyTitleEn = 'Nephrologist / Internal Medicine';
    recommendedSpecialtyTitleBn = 'কিডনি ও মেডিসিন বিশেষজ্ঞ';
    differentials = [
      {
        conditionNameEn: 'Acute Urinary Tract Infection (UTI) / Pyelonephritis',
        conditionNameBn: 'প্রস্রাবের সংক্রমণ (UTI)',
        likelihood: 'High',
        explanationEn:
          'Burning micturition with fever or flank/lower abdominal discomfort strongly suggests urinary tract infection.',
        explanationBn:
          'প্রস্রাবে জ্বালাপোড়া এবং জ্বর বা তলপেটে ব্যথা প্রস্রাবের ইনফেকশন নির্দেশ করে।',
        matchingFeatures: [
          hpi.visceralHabits.bladderHabit || 'Dysuria',
          ...(hpi.fever.present ? ['Fever'] : []),
        ],
      },
      {
        conditionNameEn: 'Nephrolithiasis (Renal Calculus)',
        conditionNameBn: 'কিডনি বা মূত্রনালীর পাথর',
        likelihood: 'Possible',
        explanationEn:
          'Colicky loin-to-groin pain with urinary symptoms can arise from a passing ureteric stone.',
        explanationBn:
          'কোমর থেকে তলপেটে ব্যথা এবং প্রস্রাবের সমস্যা কিডনির পাথরের কারণে হতে পারে।',
        matchingFeatures: ['Urinary symptoms'],
      },
    ];
    candidateWorkup = [
      'Urine R/M/E & C/S',
      'CBC with ESR',
      'Serum Creatinine',
      'USG of KUB Region',
    ];
  } else if (isSkinOrDermatology) {
    recommendedSpecialtyKey = 'DERMATOLOGY';
    recommendedSpecialtyTitleEn = 'Dermatologist (Skin & Allergy Specialist)';
    recommendedSpecialtyTitleBn = 'চর্ম ও এলার্জি রোগ বিশেষজ্ঞ';
    differentials = [
      {
        conditionNameEn: medicineReactionAlert?.triggered
          ? 'Suspected Drug-Induced Skin Reaction / Urticaria'
          : 'Acute Allergic Contact Dermatitis / Urticaria or Skin Infection',
        conditionNameBn: medicineReactionAlert?.triggered
          ? 'ঔষধজনিত ত্বকের এলার্জি বা র‍্যাশ (Drug Reaction)'
          : 'ত্বকের অ্যাকিউট এলার্জি বা সংক্রমণ',
        likelihood: 'High',
        explanationEn: medicineReactionAlert?.triggered
          ? `Skin rash or swelling noticed alongside ${medicineReactionAlert.culpritMedicines.join(', ')} should be reviewed promptly to rule out a drug reaction.`
          : 'Visible skin changes or rash require direct dermatological examination before applying steroid creams.',
        explanationBn: medicineReactionAlert?.triggered
          ? `${medicineReactionAlert.culpritMedicines.join(', ')} গ্রহণের সাথে ত্বকের র‍্যাশ বা ফোলা ভাব দেখা দেওয়ায় এটি ঔষধের প্রতিক্রিয়া কি না তা দ্রুত যাচাই করা প্রয়োজন।`
          : 'ত্বকের র‍্যাশ বা পরিবর্তনের ক্ষেত্রে স্টেরয়েড মলম ব্যবহারের পূর্বে চর্মরোগ বিশেষজ্ঞের পরামর্শ নেওয়া উচিত।',
        matchingFeatures:
          visualFindings.length > 0
            ? visualFindings.map((v) => v.findingEn)
            : chiefComplaints.map((c) => c.symptom),
      },
    ];
    candidateWorkup = [
      'CBC with Differential (Eosinophil Count) & ESR',
      'Serum IgE Level (if recurrent allergy)',
      'Liver & Renal Function Tests (ALT, Serum Creatinine)',
    ];
  } else {
    recommendedSpecialtyKey = 'INTERNAL_MEDICINE';
    recommendedSpecialtyTitleEn = 'Internal Medicine Specialist';
    recommendedSpecialtyTitleBn = 'মেডিসিন বিশেষজ্ঞ';
    differentials = [
      {
        conditionNameEn:
          'Acute Acid Peptic Disease / Gastritis or Viral Syndrome',
        conditionNameBn: 'অ্যাকিউট গ্যাস্ট্রাইটিস বা ভাইরাল সংক্রমণ',
        likelihood: 'High',
        explanationEn:
          'Matches the reported symptom timeline and clinical history; targeted physical exam and baseline workup will confirm.',
        explanationBn:
          'উল্লেখিত লক্ষণ এবং সময়কালের সাথে সামঞ্জস্যপূর্ণ; চিকিৎসকের সরাসরি পরীক্ষা ও প্রাথমিক ল্যাব টেস্টের মাধ্যমে নিশ্চিত হওয়া যাবে।',
        matchingFeatures: chiefComplaints.map((c) => c.symptom),
      },
      {
        conditionNameEn: 'Enteric / Hepatobiliary or Metabolic Disturbance',
        conditionNameBn: 'পরিপাকতন্ত্র বা বিপাকীয় তারতম্য',
        likelihood: 'Moderate',
        explanationEn:
          'Should be evaluated in light of existing comorbidities and ongoing medications.',
        explanationBn:
          'রোগীর পূর্বের রোগ এবং নিয়মিত ঔষধের প্রেক্ষাপটে মূল্যায়ন করা প্রয়োজন।',
        matchingFeatures:
          profile.conditions.length > 0
            ? profile.conditions.slice(0, 2)
            : ['Clinical correlation advised'],
      },
    ];
    candidateWorkup = [
      'CBC with ESR',
      'USG of Whole Abdomen',
      'Random Blood Sugar (RBS)',
      'Serum Creatinine & ALT (SGPT)',
    ];
  }

  // Filter out tests already recorded in baselineLabNotes or newly uploaded lab values
  const newlyExtractedTestNames = extractedLabValues
    .map((l) => l.testName.toLowerCase())
    .join(' ');
  const labNotesLower =
    `${profile.baselineLabNotes || ''} ${newlyExtractedTestNames}`.toLowerCase();
  const filteredWorkup = candidateWorkup.filter((test) => {
    if (
      /creatinine/i.test(test) &&
      (/creatinine\s*\d/i.test(labNotesLower) ||
        extractedLabValues.some((l) => /creatinine/i.test(l.testName)))
    ) {
      return false;
    }
    return true;
  });

  // Build Personalized Pre-Consultation Safety Warnings
  const safetyEn: string[] = [];
  const safetyBn: string[] = [];

  if (medicineReactionAlert?.triggered) {
    safetyEn.push(medicineReactionAlert.detailEn);
    safetyBn.push(medicineReactionAlert.detailBn);
  }

  const nsaidRiskFacts: string[] = [];
  profile.conditions.forEach((c) => {
    if (/gastric|pud|peptic|ulcer|kidney|ckd|asthma/i.test(c)) {
      nsaidRiskFacts.push(c);
    }
  });
  profile.allergies.forEach((a) => {
    if (/nsaid|aspirin/i.test(a)) {
      nsaidRiskFacts.push(`Allergy: ${a}`);
    }
  });
  if (/creatinine/i.test(labNotesLower) && profile.baselineLabNotes?.trim()) {
    nsaidRiskFacts.push(profile.baselineLabNotes.trim());
  }

  const hasNsaidRisk = nsaidRiskFacts.length > 0 || isBiliaryOrGallbladder;
  const statementMentionsNsaid =
    /nsaid|ibuprofen|naproxen|diclofenac|ketorolac|torad|rolac|voltalin|aceclofenac|painkiller|ব্যথার ঔষধ/i.test(
      `${statement} ${(hpi.episodeSelfMedication || []).join(' ')}`
    );

  if (hasNsaidRisk) {
    const reasonSuffixEn =
      nsaidRiskFacts.length > 0
        ? ` Because your saved profile lists ${nsaidRiskFacts.join(' and ')},`
        : '';
    const reasonSuffixBn =
      nsaidRiskFacts.length > 0
        ? ` আপনার সংরক্ষিত প্রোফাইলে ${nsaidRiskFacts.join(' ও ')} উল্লেখ থাকায়,`
        : '';
    safetyEn.push(
      `${
        statementMentionsNsaid ? 'NSAID Safety Warning:' : 'Painkiller Caution:'
      }${reasonSuffixEn} do NOT take over-the-counter NSAID painkillers (such as Ibuprofen, Naproxen, Diclofenac/Voltalin, or Ketorolac/Torad/Rolac) as they can worsen stomach ulcers, kidney strain, or airway symptoms.`
    );
    safetyBn.push(
      `${
        statementMentionsNsaid ? 'ব্যথার ঔষধ সতর্কতা:' : ''
      }${reasonSuffixBn} ডাক্তারের পরামর্শ ছাড়া NSAID ব্যথার ঔষধ (যেমন Ibuprofen, Naproxen, Diclofenac বা Torad/Ketorolac) খাবেন না—এতে গ্যাস্ট্রিক আলসার বা কিডনির ঝুঁকি বাড়তে পারে।`.trim()
    );
  }

  const savedAsthmaCondition = profile.conditions.find((c) =>
    /asthma|copd/i.test(c)
  );
  const mentionsBetaBlocker =
    /beta[- ]?blocker|propranolol|indever|atenolol|metoprolol|bisoprolol|carvedilol|nebivolol|timolol/i.test(
      `${statement} ${(hpi.episodeSelfMedication || []).join(' ')} ${(
        profile.regularMedications || []
      ).join(' ')}`
    );

  if (savedAsthmaCondition && mentionsBetaBlocker) {
    safetyEn.push(
      `Beta-Blocker Safety Alert: Your saved profile lists ${savedAsthmaCondition}. Beta-blockers (such as Propranolol/Indever or Atenolol) can trigger airway tightening (bronchospasm) — confirm a safer alternative with your doctor before taking.`
    );
    safetyBn.push(
      `বিটা-ব্লকার সতর্কতা: আপনার প্রোফাইলে ${savedAsthmaCondition} উল্লেখ আছে। বিটা-ব্লকার জাতীয় ঔষধ (যেমন Propranolol/Indever বা Atenolol) শ্বাসকষ্ট বাড়িয়ে দিতে পারে—গ্রহণ করার আগে অবশ্যই ডাক্তারের সাথে নিরাপদ বিকল্প নিশ্চিত করুন।`
    );
  }

  if (isBiliaryOrGallbladder) {
    safetyEn.push(
      'Stay fasting (empty stomach / NPO, only small sips of plain water if needed) so an emergency Abdominal Ultrasound (USG) of the gallbladder can be performed accurately.'
    );
    safetyBn.push(
      'আপাতত ভারী বা তেল-চর্বিযুক্ত খাবার বন্ধ রাখুন (খালি পেটে থাকুন), যাতে প্রয়োজনে সাথে সাথে পেটের আলট্রাসনোগ্রাম (USG) নির্ভুলভাবে করা যায়।'
    );
  }

  if (profile.isPregnantOrBreastfeeding) {
    safetyEn.push(
      'Pregnancy/Lactation Safety Active: Inform the physician immediately before taking any antiemetic, antibiotic, or analgesic.'
    );
    safetyBn.push(
      'গর্ভাবস্থা/স্তন্যদান সতর্কতা: যেকোনো বমির ঔষধ, অ্যান্টিবায়োটিক বা ব্যথার ঔষধ গ্রহণের পূর্বে অবশ্যই ডাক্তারকে জানান।'
    );
  }

  if (safetyEn.length === 0) {
    safetyEn.push(
      'Maintain oral hydration and bring your current medicine strips and this Doctor Case Sheet to the consultation.'
    );
    safetyBn.push(
      'পর্যাপ্ত পানি পান করুন এবং ডাক্তারের কাছে যাওয়ার সময় বর্তমান ঔষধের পাতা ও এই কেস শিটটি সাথে নিন।'
    );
  }

  const baseHpiProse = generateClinicalProseHPI(
    profile,
    chiefComplaints,
    hpi,
    answeredFields
  );
  const visualAndLabSentences: string[] = [];
  if (visualFindings.length > 0) {
    visualAndLabSentences.push(
      `Visual inspection findings: ${visualFindings
        .map((v) => v.clinicalObservationEn || v.findingEn)
        .join('; ')}.`
    );
  }
  if (extractedLabValues.length > 0) {
    visualAndLabSentences.push(
      `Uploaded test report values: ${formatLabValuesForProfileNote(
        extractedLabValues
      )}.`
    );
  }
  if (doctorDiagnosisOnPad) {
    visualAndLabSentences.push(
      `Uploaded prescription diagnosis/notes: ${doctorDiagnosisOnPad}.`
    );
  }
  if (extractedPrescriptionMedicines.length > 0) {
    visualAndLabSentences.push(
      `Medicines listed on uploaded prescription: ${extractedPrescriptionMedicines.join(', ')}.`
    );
  }
  if (medicineReactionAlert?.triggered) {
    visualAndLabSentences.push(
      `Suspected adverse drug reaction evaluated against: ${medicineReactionAlert.culpritMedicines.join(
        ', '
      )}.`
    );
  }
  const hpiProse = [baseHpiProse, ...visualAndLabSentences]
    .filter(Boolean)
    .join(' ');

  const clinicalAssumptions = buildClinicalAssumptionsList(
    profile,
    chiefComplaints,
    hpi,
    answeredFields
  );
  const nowIso = new Date().toISOString();
  const id = `cs-${Date.now()}`;
  const shareCode = generateShareCode(`${profile.id}-${statement}-${nowIso}`);

  const usedProfileContext = extractUsedProfileContext(
    profile,
    [
      statement,
      ...safetyEn,
      medicineReactionAlert?.detailEn || '',
      hpiProse,
    ].join(' '),
    [
      ...nsaidRiskFacts,
      ...(savedAsthmaCondition && mentionsBetaBlocker
        ? [savedAsthmaCondition]
        : []),
      ...(profile.isPregnantOrBreastfeeding ? ['Pregnancy / Lactation'] : []),
    ]
  );

  const doctorQuestions = buildContextualCheckupDoctorQuestions({
    primarySymptomEn: chiefComplaints[0]?.symptom,
    primaryConditionEn: differentials[0]?.conditionNameEn,
    primaryConditionBn: differentials[0]?.conditionNameBn,
    suggestedTests: filteredWorkup,
    hasMedicineReaction: Boolean(medicineReactionAlert?.triggered),
    usedProfileContext,
    urgency,
  });

  const triageOutput: TriageOutputStructured = {
    urgency,
    urgencyHeadlineEn,
    urgencyHeadlineBn,
    differentialDiagnoses: differentials,
    recommendedSpecialtyKey,
    recommendedSpecialtyTitleEn,
    recommendedSpecialtyTitleBn,
    preConsultationSafetyNotesEn: safetyEn,
    preConsultationSafetyNotesBn: safetyBn,
    suggestedPreliminaryWorkup: filteredWorkup,
    questionsForDoctorEn: doctorQuestions.en,
    questionsForDoctorBn: doctorQuestions.bn,
  };

  const rephrasedStatementFallback = formatRephrasedSymptomsSummary(
    chiefComplaints,
    'en'
  );

  return {
    id,
    shareCode,
    memberId: profile.id,
    memberName: profile.name,
    examinedAt: nowIso,
    patientStatement: statement.trim() || rephrasedStatementFallback,
    chiefComplaints,
    hpiStructured: hpi,
    hpiClinicalProse: hpiProse,
    answeredFields,
    clinicalAssumptions,
    triageOutput,
    uploadedPhotoThumbnails: extras?.uploadedPhotoThumbnails,
    visualFindings: visualFindings.length > 0 ? visualFindings : undefined,
    extractedLabValues:
      extractedLabValues.length > 0 ? extractedLabValues : undefined,
    extractedPrescriptionMedicines:
      extractedPrescriptionMedicines.length > 0
        ? extractedPrescriptionMedicines
        : undefined,
    doctorDiagnosisOnPad,
    medicineReactionAlert: medicineReactionAlert || null,
    usedProfileContext:
      usedProfileContext.length > 0 ? usedProfileContext : undefined,
  };
}

/**
 * Extracts exact, human-readable saved profile facts (chronic conditions, allergies,
 * saved lab notes, daily medicines, pregnancy) that informed a personalized check-up
 * or safety warning, prioritizing facts directly referenced in the current encounter.
 */
export function extractUsedProfileContext(
  profile: MemberProfile,
  contextText = '',
  priorityFacts: string[] = []
): string[] {
  const candidates: string[] = [];
  const pushClean = (val?: string | null) => {
    const trimmed = typeof val === 'string' ? val.trim() : '';
    if (!trimmed || /^none$/i.test(trimmed)) return;
    candidates.push(trimmed);
  };

  priorityFacts.forEach(pushClean);
  (profile.conditions || []).forEach(pushClean);
  (profile.allergies || []).forEach(pushClean);
  if (profile.baselineLabNotes?.trim()) {
    pushClean(profile.baselineLabNotes.trim());
  }
  (profile.regularMedications || []).forEach(pushClean);
  if (profile.isPregnantOrBreastfeeding) {
    pushClean('Pregnancy / Lactation');
  }

  const deduped = Array.from(new Set(candidates));
  if (deduped.length === 0) return [];

  const lowerContext = contextText.toLowerCase();
  const priorityLower = new Set(priorityFacts.map((f) => f.trim().toLowerCase()));

  const scored = deduped.map((fact, idx) => {
    const lower = fact.toLowerCase();
    const coreToken = lower.split(/[(:]/)[0].trim();
    const isPriority = priorityLower.has(lower);
    const isMentioned =
      Boolean(coreToken && coreToken.length >= 3 && lowerContext.includes(coreToken)) ||
      (lower.includes('creatinine') && /creatinine|kidney|renal|nsaid/i.test(lowerContext)) ||
      (lower.includes('ulcer') && /ulcer|gastric|nsaid|stomach/i.test(lowerContext)) ||
      (lower.includes('asthma') && /asthma|wheez|breath|beta|nsaid/i.test(lowerContext)) ||
      (lower.includes('penicillin') && /penicillin|amoxicillin|rash|hives|allergy/i.test(lowerContext));

    return {
      fact,
      score: (isPriority ? 10 : 0) + (isMentioned ? 5 : 0),
      idx,
    };
  });

  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  return scored.slice(0, 6).map((s) => s.fact);
}

/**
 * Deterministic multi-turn orchestrator for `POST /api/clinical-triage`
 * (used as the baseline and fallback for the Gemini API route, and directly unit-tested).
 */
export function runDeterministicAdaptiveTriageStep(
  req: ClinicalTriageRequestPayload
): ClinicalTriageResponsePayload {
  const memberProfile = normalizeToMemberProfile(req.memberProfile);
  const currentRound =
    typeof req.currentRound === 'number' ? req.currentRound : 0;
  const statementText = (
    req.symptomsText ??
    req.initialStatement ??
    ''
  ).trim();
  const hasPhotos = Array.isArray(req.photos) && req.photos.length > 0;
  const hasVoiceAudio = Boolean(req.voiceAudio?.base64Data);

  // Start from either Round 0 extraction or accumulated state
  const round0 = extractSilentEntitiesRound0(statementText, memberProfile);

  const baseChiefComplaints =
    req.accumulatedState?.chiefComplaints &&
    req.accumulatedState.chiefComplaints.length > 0
      ? req.accumulatedState.chiefComplaints
      : round0.chiefComplaints;

  const baseHpi: HPIStructured = {
    ...(req.accumulatedState?.hpiStructured || round0.hpiStructured),
  };
  const baseAnsweredSet = new Set(
    req.accumulatedState?.answeredFields || round0.answeredFields
  );
  if (req.informant && req.informant.trim()) {
    baseHpi.informant = req.informant.trim();
    baseAnsweredSet.add('hpi.informant');
  }
  if (req.patientMainConcern && req.patientMainConcern.trim()) {
    baseHpi.patientMainConcern = req.patientMainConcern.trim();
    baseAnsweredSet.add('hpi.mainWorry');
  }
  const baseAnswered = Array.from(baseAnsweredSet);
  const baseVisualFindings = req.accumulatedState?.visualFindings || [];
  const baseExtractedLabValues = req.accumulatedState?.extractedLabValues || [];

  // Apply any answers submitted from the latest round
  const applied = applyRoundAnswersToState(
    baseHpi,
    baseAnswered,
    req.roundAnswers || [],
    baseChiefComplaints
  );

  applied.updatedChiefComplaints = rephraseAndEnsureChiefComplaints({
    statement: statementText,
    chiefComplaints: applied.updatedChiefComplaints,
    hpi: applied.updatedHpi,
    visualFindings: baseVisualFindings,
    extractedLabValues: baseExtractedLabValues,
    hasVoiceAudio,
    hasPhotos,
  });

  const formattedLabNotes = formatLabValuesForProfileNote(
    baseExtractedLabValues
  );
  if (formattedLabNotes) {
    applied.profileAutoUpdates.baselineLabNotesToAppend = formattedLabNotes;
  }

  // Merge profile auto-updates into a working copy of memberProfile
  const mergedProfileResult = mergeProfileAutoUpdates(
    memberProfile,
    applied.profileAutoUpdates
  );
  const workingProfile = mergedProfileResult.updatedProfile;

  const medicineReactionAlert =
    req.accumulatedState?.medicineReactionAlert ||
    evaluateMedicineReactionRisk({
      statement: statementText,
      visualFindings: baseVisualFindings,
      memberProfile: workingProfile,
      episodeMedications: applied.updatedHpi.episodeSelfMedication,
      recentlyVerifiedMedicines: req.recentlyVerifiedMedicines,
    });

  // Check Red-Flag Short-Circuit on Round 0 or later
  const isRedFlag = detectRedFlagShortCircuit(
    statementText,
    applied.updatedHpi,
    workingProfile,
    baseVisualFindings,
    medicineReactionAlert
  );

  const nextRoundNumber = currentRound + 1;
  const candidateQuestions =
    isRedFlag || req.forceComplete || currentRound >= 3
      ? []
      : buildNextMicroRoundQuestions(
          nextRoundNumber,
          statementText,
          applied.updatedHpi,
          workingProfile,
          applied.updatedAnsweredFields
        );

  const isComplete =
    Boolean(isRedFlag) ||
    Boolean(req.forceComplete) ||
    currentRound >= 3 ||
    candidateQuestions.length === 0;

  const photoThumbnails = (req.photos || [])
    .slice(0, 5)
    .map(
      (p) =>
        p.previewDataUrl ||
        `data:${p.mimeType || 'image/webp'};base64,${p.base64Data}`
    );

  const caseSheet = isComplete
    ? generateTriageAndCaseSheet(
        workingProfile,
        statementText,
        applied.updatedChiefComplaints,
        applied.updatedHpi,
        isRedFlag,
        applied.updatedAnsweredFields,
        {
          uploadedPhotoThumbnails:
            photoThumbnails.length > 0 ? photoThumbnails : undefined,
          visualFindings: baseVisualFindings,
          extractedLabValues: baseExtractedLabValues,
          medicineReactionAlert,
        }
      )
    : null;

  const usedProfileContext =
    caseSheet?.usedProfileContext && caseSheet.usedProfileContext.length > 0
      ? caseSheet.usedProfileContext
      : extractUsedProfileContext(workingProfile, statementText);

  return {
    isComplete,
    currentRound: isComplete ? currentRound : nextRoundNumber,
    redFlagShortCircuit: isRedFlag,
    extractedEntityBadges: round0.extractedBadges,
    chiefComplaints: applied.updatedChiefComplaints,
    hpiStructured: applied.updatedHpi,
    answeredFields: applied.updatedAnsweredFields,
    nextQuestions: isComplete ? [] : candidateQuestions,
    profileAutoUpdates: applied.profileAutoUpdates,
    caseSheet,
    visualFindings:
      baseVisualFindings.length > 0 ? baseVisualFindings : undefined,
    extractedLabValues:
      baseExtractedLabValues.length > 0 ? baseExtractedLabValues : undefined,
    medicineReactionAlert: medicineReactionAlert || null,
    usedProfileContext:
      usedProfileContext.length > 0 ? usedProfileContext : undefined,
    modelUsed: 'nirnoydx-clinical-matrix-v2',
  };
}

/**
 * Verified Bangladeshi Specialist Directory (Rajshahi, Dhaka, Chattogram)
 * Backing `GET /api/specialists` when Supabase `public.specialist_directory` is empty or offline.
 */
export const VERIFIED_BD_SPECIALISTS: SpecialistDoctorItem[] = [
  {
    id: 'spec-rmch-gastro-1',
    nameEn: 'Prof. Dr. Md. Shafiqul Islam',
    nameBn: 'অধ্যাপক ডা. মো. শফিকুল ইসলাম',
    qualifications: 'MBBS, FCPS (Medicine), MD (Gastroenterology)',
    specialtyKey: 'GASTROENTEROLOGY',
    specialtyTitleEn: 'Gastroenterology, Liver & Pancreas Specialist',
    specialtyTitleBn: 'পরিপাকতন্ত্র, লিভার ও প্যানক্রিয়াস বিশেষজ্ঞ',
    designationAndHospitalEn:
      'Professor & Head, Dept. of Gastroenterology · Rajshahi Medical College Hospital (RMCH)',
    designationAndHospitalBn:
      'অধ্যাপক ও বিভাগীয় প্রধান, গ্যাস্ট্রোএন্টারোলজি বিভাগ · রাজশাহী মেডিকেল কলেজ হাসপাতাল (RMCH)',
    chamberNameAndAddressEn:
      'Popular Diagnostic Centre, Laxmipur Mor, Rajshahi',
    chamberNameAndAddressBn:
      'পপুলার ডায়াগনস্টিক সেন্টার, লক্ষ্মীপুর মোড়, রাজশাহী',
    city: 'Rajshahi',
    visitingHoursEn: '4:00 PM – 9:00 PM (Closed Friday)',
    visitingHoursBn: 'বিকাল ৪:০০ – রাত ৯:০০ (শুক্রবার বন্ধ)',
    serialPhone: '+8801711882201',
    consultationFeeBdt: 800,
  },
  {
    id: 'spec-rmch-hpb-1',
    nameEn: 'Dr. A.K.M. Golam Kibria',
    nameBn: 'ডা. এ.কে.এম. গোলাম কিবরিয়া',
    qualifications: 'MBBS, BCS (Health), MS (Hepatobiliary & Laparoscopic Surgery)',
    specialtyKey: 'HEPATOBILIARY_SURGERY',
    specialtyTitleEn: 'Hepatobiliary, Gallbladder & Laparoscopic Surgeon',
    specialtyTitleBn: 'পিত্তথলি, লিভার ও ল্যাপারোস্কোপিক সার্জন',
    designationAndHospitalEn:
      'Associate Professor, Dept. of Surgery · Rajshahi Medical College Hospital (RMCH)',
    designationAndHospitalBn:
      'সহযোগী অধ্যাপক, সার্জারি বিভাগ · রাজশাহী মেডিকেল কলেজ হাসপাতাল (RMCH)',
    chamberNameAndAddressEn:
      'Ibn Sina Diagnostic & Consultation Center, Laxmipur, Rajshahi',
    chamberNameAndAddressBn:
      'ইবনে সিনা ডায়াগনস্টিক অ্যান্ড কনসালটেশন সেন্টার, লক্ষ্মীপুর, রাজশাহী',
    city: 'Rajshahi',
    visitingHoursEn: '5:00 PM – 8:30 PM (Sat–Thu)',
    visitingHoursBn: 'বিকাল ৫:০০ – রাত ৮:৩০ (শনি–বৃহস্পতি)',
    serialPhone: '+8801712349910',
    consultationFeeBdt: 700,
  },
  {
    id: 'spec-rmch-med-1',
    nameEn: 'Prof. Dr. Khalilur Rahman',
    nameBn: 'অধ্যাপক ডা. খলিলুর রহমান',
    qualifications: 'MBBS, FCPS (Internal Medicine), FRCP (Edin)',
    specialtyKey: 'INTERNAL_MEDICINE',
    specialtyTitleEn: 'Internal Medicine & Complex Diagnosis Specialist',
    specialtyTitleBn: 'মেডিসিন বিশেষজ্ঞ',
    designationAndHospitalEn:
      'Professor of Medicine · Rajshahi Medical College Hospital (RMCH)',
    designationAndHospitalBn:
      'অধ্যাপক, মেডিসিন বিভাগ · রাজশাহী মেডিকেল কলেজ হাসপাতাল (RMCH)',
    chamberNameAndAddressEn:
      'Islami Bank Medical College Hospital, Laxmipur, Rajshahi',
    chamberNameAndAddressBn:
      'ইসলামী ব্যাংক হাসপাতাল, লক্ষ্মীপুর, রাজশাহী',
    city: 'Rajshahi',
    visitingHoursEn: '4:30 PM – 8:30 PM (Closed Friday)',
    visitingHoursBn: 'বিকাল ৪:৩০ – রাত ৮:৩০ (শুক্রবার বন্ধ)',
    serialPhone: '+8801715004412',
    consultationFeeBdt: 800,
  },
  {
    id: 'spec-rmch-cardio-1',
    nameEn: 'Prof. Dr. Md. Rais Uddin',
    nameBn: 'অধ্যাপক ডা. মো. রইস উদ্দিন',
    qualifications: 'MBBS, MD (Cardiology), FACC',
    specialtyKey: 'CARDIOLOGY',
    specialtyTitleEn: 'Clinical & Interventional Cardiologist',
    specialtyTitleBn: 'হৃদরোগ ও উচ্চ রক্তচাপ বিশেষজ্ঞ',
    designationAndHospitalEn:
      'Professor, Dept. of Cardiology · Rajshahi Medical College Hospital (RMCH)',
    designationAndHospitalBn:
      'অধ্যাপক, কার্ডিওলজি বিভাগ · রাজশাহী মেডিকেল কলেজ হাসপাতাল (RMCH)',
    chamberNameAndAddressEn:
      'Labaid Diagnostics, Laxmipur, Rajshahi',
    chamberNameAndAddressBn:
      'ল্যাবএইড ডায়াগনস্টিকস, লক্ষ্মীপুর, রাজশাহী',
    city: 'Rajshahi',
    visitingHoursEn: '5:00 PM – 9:00 PM (Sat–Thu)',
    visitingHoursBn: 'বিকাল ৫:০০ – রাত ৯:০০ (শনি–বৃহস্পতি)',
    serialPhone: '+8801766551109',
    consultationFeeBdt: 800,
  },
  {
    id: 'spec-rmch-gyne-1',
    nameEn: 'Prof. Dr. Rokeya Khatun',
    nameBn: 'অধ্যাপক ডা. রোকেয়া খাতুন',
    qualifications: 'MBBS, FCPS (Obs & Gynae), DGO',
    specialtyKey: 'GYNECOLOGY',
    specialtyTitleEn: 'Gynecologist, Obstetrician & High-Risk Pregnancy Specialist',
    specialtyTitleBn: 'স্ত্রীরোগ ও প্রসূতিবিদ্যা বিশেষজ্ঞ',
    designationAndHospitalEn:
      'Professor, Dept. of Obs & Gynae · Rajshahi Medical College Hospital (RMCH)',
    designationAndHospitalBn:
      'অধ্যাপক, গাইনি ও অবস বিভাগ · রাজশাহী মেডিকেল কলেজ হাসপাতাল (RMCH)',
    chamberNameAndAddressEn:
      'Popular Diagnostic Centre, Laxmipur, Rajshahi',
    chamberNameAndAddressBn:
      'পপুলার ডায়াগনস্টিক সেন্টার, লক্ষ্মীপুর, রাজশাহী',
    city: 'Rajshahi',
    visitingHoursEn: '4:00 PM – 8:00 PM (Sat–Thu)',
    visitingHoursBn: 'বিকাল ৪:০০ – রাত ৮:০০ (শনি–বৃহস্পতি)',
    serialPhone: '+8801711903321',
    consultationFeeBdt: 700,
  },
  {
    id: 'spec-rmch-nephro-1',
    nameEn: 'Dr. Md. Monirul Islam',
    nameBn: 'ডা. মো. মনিরুল ইসলাম',
    qualifications: 'MBBS, MD (Nephrology)',
    specialtyKey: 'NEPHROLOGY',
    specialtyTitleEn: 'Kidney Diseases, Dialysis & Hypertension Specialist',
    specialtyTitleBn: 'কিডনি রোগ ও মেডিসিন বিশেষজ্ঞ',
    designationAndHospitalEn:
      'Associate Professor, Dept. of Nephrology · Rajshahi Medical College Hospital (RMCH)',
    designationAndHospitalBn:
      'সহযোগী অধ্যাপক, নেফ্রোলজি বিভাগ · রাজশাহী মেডিকেল কলেজ হাসপাতাল (RMCH)',
    chamberNameAndAddressEn:
      'Royal Diagnostic & Hospital, Laxmipur, Rajshahi',
    chamberNameAndAddressBn:
      'রয়্যাল ডায়াগনস্টিক অ্যান্ড হাসপাতাল, লক্ষ্মীপুর, রাজশাহী',
    city: 'Rajshahi',
    visitingHoursEn: '5:00 PM – 8:30 PM (Sat–Thu)',
    visitingHoursBn: 'বিকাল ৫:০০ – রাত ৮:৩০ (শনি–বৃহস্পতি)',
    serialPhone: '+8801713445590',
    consultationFeeBdt: 700,
  },
  {
    id: 'spec-dmch-gastro-1',
    nameEn: 'Prof. Dr. Mahmud Hasan',
    nameBn: 'অধ্যাপক ডা. মাহমুদ হাসান',
    qualifications: 'MBBS, FCPS (Medicine), MD (Gastroenterology)',
    specialtyKey: 'GASTROENTEROLOGY',
    specialtyTitleEn: 'Gastroenterology & Hepatobiliary Specialist',
    specialtyTitleBn: 'গ্যাস্ট্রোএন্টারোলজি ও লিভার বিশেষজ্ঞ',
    designationAndHospitalEn:
      'Professor, Dept. of Gastroenterology · Dhaka Medical College Hospital (DMCH)',
    designationAndHospitalBn:
      'অধ্যাপক, গ্যাস্ট্রোএন্টারোলজি বিভাগ · ঢাকা মেডিকেল কলেজ হাসপাতাল (DMCH)',
    chamberNameAndAddressEn:
      'Popular Diagnostic Centre, Dhanmondi Road 2, Dhaka',
    chamberNameAndAddressBn:
      'পপুলার ডায়াগনস্টিক সেন্টার, ধানমন্ডি রোড ২, ঢাকা',
    city: 'Dhaka',
    visitingHoursEn: '5:30 PM – 9:30 PM (Sat–Thu)',
    visitingHoursBn: 'বিকাল ৫:৩০ – রাত ৯:৩০ (শনি–বৃহস্পতি)',
    serialPhone: '+8809613787801',
    consultationFeeBdt: 1000,
  },
  {
    id: 'spec-dmch-med-1',
    nameEn: 'Prof. Dr. Titu Miah',
    nameBn: 'অধ্যাপক ডা. টিটু মিঞা',
    qualifications: 'MBBS, FCPS (Internal Medicine)',
    specialtyKey: 'INTERNAL_MEDICINE',
    specialtyTitleEn: 'Internal Medicine & Rheumatology Specialist',
    specialtyTitleBn: 'মেডিসিন বিশেষজ্ঞ',
    designationAndHospitalEn:
      'Professor of Medicine · Dhaka Medical College Hospital (DMCH)',
    designationAndHospitalBn:
      'অধ্যাপক, মেডিসিন বিভাগ · ঢাকা মেডিকেল কলেজ হাসপাতাল (DMCH)',
    chamberNameAndAddressEn:
      'Labaid Specialized Hospital, Dhanmondi Road 4, Dhaka',
    chamberNameAndAddressBn:
      'ল্যাবএইড স্পেশালাইজড হাসপাতাল, ধানমন্ডি রোড ৪, ঢাকা',
    city: 'Dhaka',
    visitingHoursEn: '6:00 PM – 9:00 PM (Closed Friday)',
    visitingHoursBn: 'সন্ধ্যা ৬:০০ – রাত ৯:০০ (শুক্রবার বন্ধ)',
    serialPhone: '+8801713330088',
    consultationFeeBdt: 1000,
  },
  {
    id: 'spec-dmch-cardio-1',
    nameEn: 'Prof. Dr. Abdul Wadud Chowdhury',
    nameBn: 'অধ্যাপক ডা. আব্দুল ওয়াদুদ চৌধুরী',
    qualifications: 'MBBS, FCPS (Medicine), MD (Cardiology)',
    specialtyKey: 'CARDIOLOGY',
    specialtyTitleEn: 'Senior Interventional Cardiologist',
    specialtyTitleBn: 'হৃদরোগ বিশেষজ্ঞ',
    designationAndHospitalEn:
      'Head of Cardiology · Dhaka Medical College Hospital (DMCH)',
    designationAndHospitalBn:
      'বিভাগীয় প্রধান, কার্ডিওলজি · ঢাকা মেডিকেল কলেজ হাসপাতাল (DMCH)',
    chamberNameAndAddressEn:
      'Green Life Hospital, Green Road, Dhanmondi, Dhaka',
    chamberNameAndAddressBn:
      'গ্রিন লাইফ হাসপাতাল, গ্রিন রোড, ধানমন্ডি, ঢাকা',
    city: 'Dhaka',
    visitingHoursEn: '5:00 PM – 8:30 PM (Sat–Thu)',
    visitingHoursBn: 'বিকাল ৫:০০ – রাত ৮:৩০ (শনি–বৃহস্পতি)',
    serialPhone: '+8801714091122',
    consultationFeeBdt: 1000,
  },
  {
    id: 'spec-cmch-med-1',
    nameEn: 'Prof. Dr. Md. Amir Hossain',
    nameBn: 'অধ্যাপক ডা. মো. আমির হোসেন',
    qualifications: 'MBBS, FCPS (Internal Medicine), FRCP',
    specialtyKey: 'INTERNAL_MEDICINE',
    specialtyTitleEn: 'Internal Medicine & Gastroenterology Specialist',
    specialtyTitleBn: 'মেডিসিন ও পরিপাকতন্ত্র বিশেষজ্ঞ',
    designationAndHospitalEn:
      'Professor of Medicine · Chattogram Medical College Hospital (CMCH)',
    designationAndHospitalBn:
      'অধ্যাপক, মেডিসিন বিভাগ · চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল (CMCH)',
    chamberNameAndAddressEn:
      'Chevron Clinical Laboratory, Panchlaish, Chattogram',
    chamberNameAndAddressBn:
      'শেভরন ক্লিনিক্যাল ল্যাবরেটরি, পাঁচলাইশ, চট্টগ্রাম',
    city: 'Chattogram',
    visitingHoursEn: '5:00 PM – 9:00 PM (Sat–Thu)',
    visitingHoursBn: 'বিকাল ৫:০০ – রাত ৯:০০ (শনি–বৃহস্পতি)',
    serialPhone: '+8801711723390',
    consultationFeeBdt: 900,
  },
  {
    id: 'spec-somch-med-1',
    nameEn: 'Prof. Dr. Shishir Chakraborty',
    nameBn: 'অধ্যাপক ডা. শিশির চক্রবর্তী',
    qualifications: 'MBBS, FCPS (Medicine), MD (Internal Medicine)',
    specialtyKey: 'INTERNAL_MEDICINE',
    specialtyTitleEn: 'Internal Medicine & Hepatology Specialist',
    specialtyTitleBn: 'মেডিসিন ও লিভার বিশেষজ্ঞ',
    designationAndHospitalEn:
      'Professor, Dept. of Medicine · MAG Osmani Medical College Hospital (SOMCH), Sylhet',
    designationAndHospitalBn:
      'অধ্যাপক, মেডিসিন বিভাগ · এমএজি ওসমানী মেডিকেল কলেজ হাসপাতাল, সিলেট',
    chamberNameAndAddressEn:
      'Popular Medical Centre, Subhanighat, Sylhet',
    chamberNameAndAddressBn:
      'পপুলার মেডিকেল সেন্টার, সোবহানীঘাট, সিলেট',
    city: 'Sylhet',
    visitingHoursEn: '4:30 PM – 8:30 PM (Sat–Thu)',
    visitingHoursBn: 'বিকাল ৪:৩০ – রাত ৮:৩০ (শনি–বৃহস্পতি)',
    serialPhone: '+8801712084415',
    consultationFeeBdt: 800,
  },
  {
    id: 'spec-kmch-med-1',
    nameEn: 'Prof. Dr. S.M. Kamal',
    nameBn: 'অধ্যাপক ডা. এস.এম. কামাল',
    qualifications: 'MBBS, FCPS (Medicine), FACP',
    specialtyKey: 'INTERNAL_MEDICINE',
    specialtyTitleEn: 'Internal Medicine & Gastroenterology Consultant',
    specialtyTitleBn: 'মেডিসিন বিশেষজ্ঞ',
    designationAndHospitalEn:
      'Professor of Medicine · Khulna Medical College Hospital (KMCH)',
    designationAndHospitalBn:
      'অধ্যাপক, মেডিসিন বিভাগ · খুলনা মেডিকেল কলেজ হাসপাতাল (KMCH)',
    chamberNameAndAddressEn:
      'Khulna City Medical College Hospital, Moylapota, Khulna',
    chamberNameAndAddressBn:
      'খুলনা সিটি মেডিকেল কলেজ হাসপাতাল, ময়লাপোতা, খুলনা',
    city: 'Khulna',
    visitingHoursEn: '4:00 PM – 8:00 PM (Sat–Thu)',
    visitingHoursBn: 'বিকাল ৪:০০ – রাত ৮:০০ (শনি–বৃহস্পতি)',
    serialPhone: '+8801711298841',
    consultationFeeBdt: 700,
  },
  {
    id: 'spec-sbmch-med-1',
    nameEn: 'Prof. Dr. Md. Zahirul Haque',
    nameBn: 'অধ্যাপক ডা. মো. জহিরুল হক',
    qualifications: 'MBBS, FCPS (Medicine), MD',
    specialtyKey: 'INTERNAL_MEDICINE',
    specialtyTitleEn: 'Internal Medicine & Neuromedicine Specialist',
    specialtyTitleBn: 'মেডিসিন বিশেষজ্ঞ',
    designationAndHospitalEn:
      'Professor, Dept. of Medicine · Sher-e-Bangla Medical College Hospital (SBMCH), Barishal',
    designationAndHospitalBn:
      'অধ্যাপক, মেডিসিন বিভাগ · শের-ই-বাংলা মেডিকেল কলেজ হাসপাতাল, বরিশাল',
    chamberNameAndAddressEn:
      'Popular Diagnostic Centre, Bangla Bazar, Barishal',
    chamberNameAndAddressBn:
      'পপুলার ডায়াগনস্টিক সেন্টার, বাংলা বাজার, বরিশাল',
    city: 'Barishal',
    visitingHoursEn: '4:30 PM – 8:30 PM (Sat–Thu)',
    visitingHoursBn: 'বিকাল ৪:৩০ – রাত ৮:৩০ (শনি–বৃহস্পতি)',
    serialPhone: '+8801715662209',
    consultationFeeBdt: 700,
  },
  {
    id: 'spec-rpmch-med-1',
    nameEn: 'Prof. Dr. Md. Mahfuzer Rahman',
    nameBn: 'অধ্যাপক ডা. মো. মাহফুজার রহমান',
    qualifications: 'MBBS, FCPS (Internal Medicine)',
    specialtyKey: 'INTERNAL_MEDICINE',
    specialtyTitleEn: 'Internal Medicine & Cardiology Specialist',
    specialtyTitleBn: 'মেডিসিন ও হৃদরোগ বিশেষজ্ঞ',
    designationAndHospitalEn:
      'Professor of Medicine · Rangpur Medical College Hospital (RpMCH)',
    designationAndHospitalBn:
      'অধ্যাপক, মেডিসিন বিভাগ · রংপুর মেডিকেল কলেজ হাসপাতাল (RpMCH)',
    chamberNameAndAddressEn:
      'Popular Diagnostic Centre, Jail Road, Dhap, Rangpur',
    chamberNameAndAddressBn:
      'পপুলার ডায়াগনস্টিক সেন্টার, জেল রোড, ধাপ, রংপুর',
    city: 'Rangpur',
    visitingHoursEn: '4:00 PM – 8:30 PM (Sat–Thu)',
    visitingHoursBn: 'বিকাল ৪:০০ – রাত ৮:৩০ (শনি–বৃহস্পতি)',
    serialPhone: '+8801712994418',
    consultationFeeBdt: 700,
  },
  {
    id: 'spec-mmch-med-1',
    nameEn: 'Prof. Dr. Matiur Rahman',
    nameBn: 'অধ্যাপক ডা. মতিউর রহমান',
    qualifications: 'MBBS, FCPS (Medicine), MD (Gastroenterology)',
    specialtyKey: 'INTERNAL_MEDICINE',
    specialtyTitleEn: 'Internal Medicine & Hepatobiliary Specialist',
    specialtyTitleBn: 'মেডিসিন ও লিভার বিশেষজ্ঞ',
    designationAndHospitalEn:
      'Professor, Dept. of Medicine · Mymensingh Medical College Hospital (MMCH)',
    designationAndHospitalBn:
      'অধ্যাপক, মেডিসিন বিভাগ · ময়মনসিংহ মেডিকেল কলেজ হাসপাতাল (MMCH)',
    chamberNameAndAddressEn:
      'Popular Diagnostic Centre, Charpara, Mymensingh',
    chamberNameAndAddressBn:
      'পপুলার ডায়াগনস্টিক সেন্টার, চরপাড়া, ময়মনসিংহ',
    city: 'Mymensingh',
    visitingHoursEn: '4:30 PM – 8:30 PM (Sat–Thu)',
    visitingHoursBn: 'বিকাল ৪:৩০ – রাত ৮:৩০ (শনি–বৃহস্পতি)',
    serialPhone: '+8801711673302',
    consultationFeeBdt: 700,
  },
];

export function filterSpecialistsByKeyAndCity(
  specialtyKey?: string,
  city?: string,
  sourceList: SpecialistDoctorItem[] = VERIFIED_BD_SPECIALISTS
): SpecialistDoctorItem[] {
  const cleanCity = (city || 'Rajshahi').trim().toLowerCase();
  const cleanKey = (specialtyKey || 'INTERNAL_MEDICINE').trim().toUpperCase();

  // For biliary/gallbladder complaints, include both GASTROENTEROLOGY and HEPATOBILIARY_SURGERY
  const matchingSpecialtyKeys = new Set<string>([cleanKey]);
  if (cleanKey === 'GASTROENTEROLOGY' || cleanKey === 'HEPATOBILIARY_SURGERY') {
    matchingSpecialtyKeys.add('GASTROENTEROLOGY');
    matchingSpecialtyKeys.add('HEPATOBILIARY_SURGERY');
  }

  const exactCityAndSpecialty = sourceList.filter(
    (doc) =>
      doc.city.toLowerCase() === cleanCity &&
      matchingSpecialtyKeys.has(doc.specialtyKey)
  );
  if (exactCityAndSpecialty.length > 0) {
    return exactCityAndSpecialty;
  }

  const sameSpecialtyAnyCity = sourceList.filter((doc) =>
    matchingSpecialtyKeys.has(doc.specialtyKey)
  );
  if (sameSpecialtyAnyCity.length > 0) {
    return sameSpecialtyAnyCity;
  }

  const sameCityInternalMed = sourceList.filter(
    (doc) => doc.city.toLowerCase() === cleanCity
  );
  return sameCityInternalMed.length > 0
    ? sameCityInternalMed
    : sourceList.slice(0, 3);
}

/**
 * Safely strips markdown code fences and parses a raw JSON array of Bangladeshi specialist doctors
 * returned by Gemini Google Search Grounding (`tools: [{ googleSearch: {} }]`).
 */
export function parseLiveWebSpecialistsJson(
  rawText: string,
  division: string,
  specialtyKey: SpecialtyKey,
  specialtyTitleEn = 'Clinical Specialist',
  fallbackSourceUrl = 'https://www.doctorbangladesh.com'
): SpecialistDoctorItem[] {
  if (!rawText || typeof rawText !== 'string') return [];

  // Strip ```json ... ``` or ``` ... ``` fences and extract the JSON array `[...]`
  const stripped = rawText
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  const firstBracket = stripped.indexOf('[');
  const lastBracket = stripped.lastIndexOf(']');
  if (firstBracket === -1 || lastBracket === -1 || lastBracket <= firstBracket) {
    return [];
  }

  const jsonCandidate = stripped.slice(firstBracket, lastBracket + 1);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonCandidate);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) return [];

  const canonicalDivision = normalizeBangladeshDivision(division);

  return parsed
    .map((item: any, idx: number): SpecialistDoctorItem | null => {
      const doctorName = String(
        item?.doctor_name || item?.nameEn || item?.name || ''
      ).trim();
      if (!doctorName) return null;

      const qualifications = String(
        item?.qualifications || item?.degrees || 'MBBS, FCPS'
      ).trim();
      const designation = String(
        item?.designation || 'Consultant Specialist'
      ).trim();
      const institute = String(
        item?.institute ||
          item?.hospital ||
          `${canonicalDivision} Medical College & Hospital`
      ).trim();
      const chamberName = String(
        item?.chamber_name || item?.chamber || 'Diagnostic & Consultation Center'
      ).trim();
      const chamberAddress = String(
        item?.chamber_address || canonicalDivision
      ).trim();
      const visitingHours = String(
        item?.visiting_hours ||
          item?.visitingHoursEn ||
          '5:00 PM – 9:00 PM (Closed Friday)'
      ).trim();
      const appointmentPhone = String(
        item?.appointment_phone || item?.serialPhone || item?.phone || ''
      ).trim();
      const sourceUrl = String(item?.source_url || fallbackSourceUrl).trim();

      const combinedDesignationHospital = institute
        ? `${designation} · ${institute}`
        : designation;
      const combinedChamber =
        chamberAddress &&
        !chamberName.toLowerCase().includes(chamberAddress.toLowerCase())
          ? `${chamberName}, ${chamberAddress}`
          : chamberName;

      return {
        id: `web-${canonicalDivision.toLowerCase()}-${specialtyKey.toLowerCase()}-${idx + 1}`,
        doctor_name: doctorName,
        nameEn: doctorName,
        nameBn: String(item?.nameBn || doctorName),
        qualifications,
        specialtyKey,
        specialty_key: specialtyKey,
        specialtyTitleEn,
        specialtyTitleBn: specialtyTitleEn,
        designation,
        institute,
        designationAndHospitalEn: combinedDesignationHospital,
        designationAndHospitalBn: combinedDesignationHospital,
        chamber_name: chamberName,
        chamber_address: chamberAddress,
        chamberNameAndAddressEn: combinedChamber,
        chamberNameAndAddressBn: combinedChamber,
        city: canonicalDivision,
        division: canonicalDivision,
        visiting_hours: visitingHours,
        visitingHoursEn: visitingHours,
        visitingHoursBn: visitingHours,
        appointment_phone: appointmentPhone,
        serialPhone: appointmentPhone,
        source_url: sourceUrl,
      };
    })
    .filter((doc): doc is SpecialistDoctorItem => doc !== null);
}

const SYMPTOM_PHRASE_BN_MAP: Array<[RegExp, string]> = [
  [/Severe pain in right hypochondrium \(upper right abdomen\)/gi, 'পেটের ডান দিকে উপরিভাগে তীব্র ব্যথা'],
  [/Pain in right hypochondrium \(upper right abdomen\)/gi, 'পেটের ডান দিকে উপরিভাগে ব্যথা'],
  [/Severe pain in epigastric region \(upper central abdomen\)/gi, 'পেটের উপরিভাগে মাঝখানে তীব্র ব্যথা'],
  [/Pain in epigastric region \(upper central abdomen\)/gi, 'পেটের উপরিভাগে মাঝখানে ব্যথা'],
  [/Pain in epigastric \(upper central abdomen\)/gi, 'পেটের উপরিভাগে মাঝখানে ব্যথা'],
  [/Severe pain in central \/ retrosternal chest/gi, 'বুকের মাঝখানে তীব্র ব্যথা'],
  [/Pain in central \/ retrosternal chest/gi, 'বুকের মাঝখানে ব্যথা'],
  [/Pain in central chest/gi, 'বুকের মাঝখানে ব্যথা'],
  [/Severe pain in lower abdomen \/ suprapubic/gi, 'তলপেটে তীব্র ব্যথা'],
  [/Pain in lower abdomen \/ suprapubic/gi, 'তলপেটে ব্যথা'],
  [/Pain in lower abdomen \/ pelvic/gi, 'তলপেটে ব্যথা'],
  [/Abdominal pain and discomfort/gi, 'পেটে ব্যথা ও অস্বস্তি'],
  [/Acute pain \/ discomfort/gi, 'তীব্র ব্যথা ও অস্বস্তি'],
  [/Colicky cramping pain/gi, 'থেমে থেমে কামড়ানো ব্যথা'],
  [/Sharp burning pain/gi, 'জ্বালাপোড়া বা তীব্র ব্যথা'],
  [/Vomiting \(bilious \/ greenish-yellow fluid\)/gi, 'বমি (পিত্তমিশ্রিত সবুজ-হলুদ তরল)'],
  [/Vomiting \(blood-stained \/ coffee-ground \(hematemesis\)\)/gi, 'রক্তমিশ্রিত বমি'],
  [/High-grade fever with chills and rigors/gi, 'কাঁপুনিসহ তীব্র জ্বর'],
  [/Acute watery diarrhea/gi, 'পাতলা পায়খানা (ডায়রিয়া)'],
  [/Black tarry stool \(Melena\)/gi, 'কালো পায়খানা (মেলেনা)'],
  [/Constipation/gi, 'কোষ্ঠকাঠিন্য'],
  [/Burning micturition \(Dysuria\)/gi, 'প্রস্রাবে জ্বালাপোড়া'],
  [/Right upper abdominal pain/gi, 'পেটের ডান দিকে উপরিভাগে ব্যথা'],
  [/Pain in the right upper abdomen/gi, 'পেটের ডান দিকে উপরিভাগে ব্যথা'],
  [/Right upper belly pain/gi, 'পেটের ডান দিকে ব্যথা'],
  [/Burning pain and gas in upper stomach/gi, 'পেটের উপরিভাগে জ্বালাপোড়া ও গ্যাস'],
  [/Burning pain in upper stomach/gi, 'পেটের উপরিভাগে জ্বালাপোড়া'],
  [/Stomach burning \/ gas/gi, 'পেট জ্বালাপোড়া / গ্যাস'],
  [/Central chest tightness and discomfort/gi, 'বুকের মাঝখানে চাপ ও অস্বস্তি'],
  [/Central chest tightness/gi, 'বুকের মাঝখানে চাপ'],
  [/Chest tightness/gi, 'বুক চাপ'],
  [/Shortness of breath \/ breathing difficulty/gi, 'শ্বাসকষ্ট বা শ্বাস নিতে অসুবিধা'],
  [/Skin rash and itching/gi, 'ত্বকে র‍্যাশ ও চুলকানি'],
  [/Skin rash \/ itching/gi, 'ত্বকে র‍্যাশ বা চুলকানি'],
  [/Lip, eyelid, or facial swelling/gi, 'ঠোঁট, চোখের পাতা বা মুখ ফুলে যাওয়া'],
  [/Sudden facial weakness or numbness/gi, 'হঠাৎ মুখ বা শরীরের এক পাশ অবশ হওয়া'],
  [/Hand shaking \(Tremor\)/gi, 'হাত কাঁপা (ট্রেমর)'],
  [/General weakness and body ache/gi, 'শারীরিক দুর্বলতা ও শরীর ব্যথা'],
  [/Recent weight loss or reduced appetite/gi, 'সাম্প্রতিক ওজন হ্রাস বা খাবারে অরুচি'],
  [/Spoken symptom check-up/gi, 'ভয়েস নোটের মাধ্যমে লক্ষণ চেকআপ'],
  [/Uploaded affected area \/ test report check/gi, 'আক্রান্ত স্থানের ছবি / টেস্ট রিপোর্ট যাচাই'],
  [/General symptom & health check-up/gi, 'সাধারণ লক্ষণ ও স্বাস্থ্য চেকআপ'],
  [/Cough and cold/gi, 'কাশি ও সর্দি'],
  [/Cough & cold/gi, 'কাশি ও সর্দি'],
  [/Nausea and vomiting/gi, 'বমি ভাব ও বমি'],
  [/Vomiting \/ Nausea/gi, 'বমি ভাব'],
  [/Vomiting/gi, 'বমি'],
  [/Headache/gi, 'মাথাব্যথা'],
  [/Dizziness/gi, 'মাথা ঘোরা'],
  [/Fever/gi, 'জ্বর'],
  [/Less than 24 hours/gi, '২৪ ঘণ্টার কম'],
  [/2–3 days/gi, '২–৩ দিন'],
  [/2-3 days/gi, '২–৩ দিন'],
  [/4–7 days/gi, '৪–৭ দিন'],
  [/4-7 days/gi, '৪–৭ দিন'],
  [/More than 1 week/gi, '১ সপ্তাহের বেশি'],
  [/Not specified \(assumed recent onset\)/gi, 'সময় উল্লেখ নেই (সাম্প্রতিক ধরে নেওয়া হয়েছে)'],
  [/Duration not stated/gi, 'সময় উল্লেখ নেই'],
];

export function translateSymptomPhraseBn(text: string): string {
  if (!text) return '';
  let out = text;
  for (const [pattern, bn] of SYMPTOM_PHRASE_BN_MAP) {
    out = out.replace(pattern, bn);
  }
  return out;
}

export function translateClinicalAssumptionBn(text: string): string {
  if (!text) return '';
  if (/didn't mention how many days/i.test(text)) {
    return 'আপনি কতদিন ধরে এই সমস্যায় ভুগছেন তা উল্লেখ করেননি, তাই আমরা এটিকে সাম্প্রতিক সমস্যা হিসেবে ধরে নিয়েছি।';
  }
  if (/didn't mention if you have a fever/i.test(text)) {
    return 'আপনি জ্বরের কথা উল্লেখ করেননি, তাই আমরা ধরে নিয়েছি বর্তমানে তীব্র জ্বর বা কাঁপুনি নেই।';
  }
  if (/didn't mention vomiting/i.test(text)) {
    return 'আপনি বমির কথা উল্লেখ করেননি, তাই আমরা ধরে নিয়েছি তীব্র বা বারবার বমি হচ্ছে না।';
  }
  if (/long-term health conditions weren't selected/i.test(text)) {
    return 'দীর্ঘমেয়াদী রোগের তথ্য নির্বাচন করা হয়নি, তাই আমরা ধরে নিয়েছি আপনার ডায়াবেটিস বা উচ্চ রক্তচাপের মতো দীর্ঘমেয়াদী রোগ নেই।';
  }
  if (/medicine allergies weren't selected/i.test(text)) {
    return 'ঔষধের অ্যালার্জির তথ্য দেওয়া হয়নি, তাই আমরা ধরে নিয়েছি আপনার কোনো ঔষধে গুরুতর অ্যালার্জি নেই।';
  }
  return text;
}

/**
 * Converts a completed `ClinicalCaseSheet` into a rich `ClinicalAuditResponse`
 * so Check-Up histories render with full triage details in Recent Checks (`VerdictDashboard`).
 */
export function caseSheetToClinicalAuditResponse(
  sheet: ClinicalCaseSheet,
  profile?: Partial<PatientProfile>
): ClinicalAuditResponse {
  const urg = sheet.triageOutput.urgency;
  const overallSafetyVerdict =
    urg === 'RED'
      ? 'HIGH_RISK_ALERT'
      : urg === 'GREEN'
        ? 'ALL_CLEAR'
        : 'NEEDS_DOCTOR_REVIEW';
  const overallStatus =
    urg === 'RED'
      ? 'DANGER_ALERT'
      : urg === 'GREEN'
        ? 'ALL_SAFE'
        : 'CAUTION_NEEDED';

  const symptomSummaryEn = sheet.chiefComplaints
    .map((c) => (c.durationAssumed ? c.symptom : `${c.symptom} (${c.duration})`))
    .join(' · ');
  const symptomSummaryBn = sheet.chiefComplaints
    .map((c) =>
      c.durationAssumed
        ? translateSymptomPhraseBn(c.symptom)
        : `${translateSymptomPhraseBn(c.symptom)} (${translateSymptomPhraseBn(c.duration)})`
    )
    .join(' · ');

  const likelyCauses = sheet.triageOutput.differentialDiagnoses.map((d) => ({
    nameEn: d.conditionNameEn,
    nameBn: d.conditionNameBn,
    categoryEn: d.conditionNameEn,
    categoryBn: d.conditionNameBn,
    probabilityNoteEn: d.likelihood,
    probabilityNoteBn:
      d.likelihood === 'High'
        ? 'সম্ভাবনা বেশি'
        : d.likelihood === 'Moderate'
          ? 'মাঝারি সম্ভাবনা'
          : 'সম্ভাব্য',
    explanationEn: d.explanationEn,
    explanationBn: d.explanationBn,
  }));

  const questionsEn =
    sheet.triageOutput.questionsForDoctorEn &&
    sheet.triageOutput.questionsForDoctorEn.length > 0
      ? sheet.triageOutput.questionsForDoctorEn
      : [
          ...sheet.triageOutput.preConsultationSafetyNotesEn,
          ...sheet.triageOutput.suggestedPreliminaryWorkup.map(
            (w) => `Suggested test to discuss: ${w}`
          ),
        ];
  const questionsBn =
    sheet.triageOutput.questionsForDoctorBn &&
    sheet.triageOutput.questionsForDoctorBn.length > 0
      ? sheet.triageOutput.questionsForDoctorBn
      : [
          ...sheet.triageOutput.preConsultationSafetyNotesBn,
          ...sheet.triageOutput.suggestedPreliminaryWorkup.map(
            (w) => `ডাক্তারের সাথে আলোচনা করুন (পরীক্ষা): ${w}`
          ),
        ];

  const symptomPills = sheet.chiefComplaints.map((c) =>
    c.durationAssumed ? c.symptom : `${c.symptom} (${c.duration})`
  );

  return {
    detectedMode: 'SYMPTOM_TRIAGE',
    overallStatus,
    overallSafetyVerdict,
    overallTitleEn:
      sheet.patientStatement ||
      symptomSummaryEn ||
      sheet.triageOutput.urgencyHeadlineEn,
    overallTitleBn:
      (sheet.patientStatement
        ? translateSymptomPhraseBn(sheet.patientStatement)
        : '') ||
      symptomSummaryBn ||
      sheet.triageOutput.urgencyHeadlineBn,
    overallSummaryEn: sheet.triageOutput.urgencyHeadlineEn,
    overallSummaryBn: sheet.triageOutput.urgencyHeadlineBn,
    patientSummaryEn: sheet.hpiClinicalProse,
    patientSummaryBn: sheet.triageOutput.urgencyHeadlineBn,
    patientContextUsed: profile as PatientProfile | undefined,
    usedProfileContext: sheet.usedProfileContext,
    auditItems: [],
    auditedMedicines: [],
    questionsForDoctor: questionsEn,
    questionsForDoctorEn: questionsEn,
    questionsForDoctorBn: questionsBn,
    triage: {
      urgency:
        urg === 'RED' ? 'EMERGENCY' : urg === 'GREEN' ? 'ROUTINE' : 'SOON',
      urgencyLevel:
        urg === 'RED' ? 'EMERGENCY' : urg === 'GREEN' ? 'ROUTINE' : 'SOON',
      recommendedSpecialtyKey: sheet.triageOutput.recommendedSpecialtyKey,
      recommendedDepartmentEn: sheet.triageOutput.recommendedSpecialtyTitleEn,
      recommendedDepartmentBn: sheet.triageOutput.recommendedSpecialtyTitleBn,
      recommendedSpecialistEn: sheet.triageOutput.recommendedSpecialtyTitleEn,
      recommendedSpecialistBn: sheet.triageOutput.recommendedSpecialtyTitleBn,
      reasoningEn: sheet.hpiClinicalProse,
      reasoningBn: sheet.triageOutput.urgencyHeadlineBn,
      possibleConditionCategories: likelyCauses,
      likelyCauses,
      questionsForDoctorEn: questionsEn,
      questionsForDoctorBn: questionsBn,
      patientStatement: sheet.patientStatement,
      reportedSymptoms: symptomPills,
      clinicalAssumptions: sheet.clinicalAssumptions || [],
    },
    timestamp: sheet.examinedAt,
    processedAt: sheet.examinedAt,
  };
}
