import { containsBangla } from './medex-normalizer.ts';

export type VerificationMode =
  | 'FULL_MATCH'
  | 'RX_ONLY'
  | 'STRIPS_ONLY'
  | 'TEXT_ONLY'
  | 'IRRELEVANT'
  | 'WRONG_TAB_SYMPTOM';

export type InputRelevanceStatus =
  | 'VALID'
  | 'IRRELEVANT'
  | 'WRONG_TAB_SYMPTOM';

export interface TextMedicineCandidate {
  brandName: string;
  strength?: string;
}

const STOP_WORDS = new Set([
  'i',
  'am',
  'taking',
  'take',
  'took',
  'have',
  'has',
  'had',
  'for',
  'with',
  'and',
  'or',
  'the',
  'a',
  'an',
  'my',
  'is',
  'are',
  'was',
  'were',
  'of',
  'in',
  'on',
  'at',
  'to',
  'from',
  'by',
  'after',
  'before',
  'meal',
  'meals',
  'food',
  'daily',
  'once',
  'twice',
  'thrice',
  'morning',
  'night',
  'evening',
  'day',
  'days',
  'week',
  'weeks',
  'month',
  'months',
  'tablet',
  'tablets',
  'tab',
  'tabs',
  'capsule',
  'capsules',
  'cap',
  'caps',
  'syrup',
  'drops',
  'cream',
  'gel',
  'injection',
  'medicine',
  'medicines',
  'med',
  'meds',
  'drug',
  'drugs',
  'check',
  'verify',
  'please',
  'can',
  'could',
  'should',
  'doctor',
  'prescribed',
  'prescription',
  'pain',
  'fever',
  'headache',
  'cough',
  'cold',
  'acidity',
  'gastric',
  'ulcer',
  'stomach',
  'chest',
  'back',
  'knee',
  'joint',
  'body',
  'ache',
  'rash',
  'itching',
  'allergy',
  'diabetes',
  'pressure',
  'blood',
  'high',
  'low',
  'kidney',
  'liver',
  'asthma',
  'vomiting',
  'nausea',
  'diarrhea',
  'weakness',
  'dizziness',
  'sleep',
  'severe',
  'mild',
  'since',
  'today',
  'yesterday',
  'safe',
  'together',
  'these',
  'this',
  'that',
  'about',
  'what',
  'how',
  'why',
  'when',
]);

/**
 * Extracts candidate medicine names (and optional dosage strengths) from free-form text
 * such as "Napa 500mg, Sergel 20mg" or "Taking Rolac 10mg and Amlodipine 5mg for knee pain".
 * Pure deterministic function suitable for TEXT_ONLY verification supplementation and fallback.
 */
export function extractTextMedicineCandidates(
  rawText: string
): TextMedicineCandidate[] {
  const text = (rawText || '').trim();
  if (text.length < 3) return [];

  const found: TextMedicineCandidate[] = [];
  const seen = new Set<string>();

  const pushCandidate = (rawName: string, rawStrength?: string) => {
    const cleanedName = rawName
      .replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '')
      .replace(/\b(tab|tablet|tablets|cap|capsule|capsules|syp|syrup|inj|drop|drops)\b\.?/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanedName.length < 3) return;

    const words = cleanedName.split(/\s+/).filter(Boolean);
    const nonStopWords = words.filter((w) => !STOP_WORDS.has(w.toLowerCase()));
    if (nonStopWords.length === 0) return;

    const finalName = nonStopWords.slice(0, 3).join(' ');
    if (finalName.length < 3 || /^\d+$/.test(finalName)) return;

    const key = finalName.toLowerCase();
    const cleanedStrength = rawStrength
      ? rawStrength.replace(/\s+/g, ' ').trim()
      : undefined;

    if (seen.has(key)) {
      if (cleanedStrength) {
        const existing = found.find((f) => f.brandName.toLowerCase() === key);
        if (existing && !existing.strength) {
          existing.strength = cleanedStrength;
        }
      }
      return;
    }

    seen.add(key);
    found.push({
      brandName: finalName,
      strength: cleanedStrength,
    });
  };

  // Pass 1: Explicit "<Brand Name> <Strength>" matches (including combinations like "5/20 mg" or "500mg+65mg")
  const explicitRegex =
    /\b([A-Za-z][A-Za-z0-9-]{2,}(?:\s+(?:Extra|Extend|Plus|XR|SR|ER|DS|Max|Forte|Vet|Pediatric|Junior))?)\s*(\d+(?:\.\d+)?(?:\s*[+/]\s*\d+(?:\.\d+)?)?\s*(?:mg|mcg|g|gm|ml|iu|%))\b/gi;
  let match: RegExpExecArray | null;
  while ((match = explicitRegex.exec(text)) !== null) {
    pushCandidate(match[1], match[2]);
  }

  // Pass 2: Delimited clauses (e.g. "Napa, Sergel, Monas" or "Amlodipine and Ketorolac")
  const segments = text
    .split(/(?:[,;\n|]+|\s+(?:and|&|with|plus)\s+|এবং|আর)/i)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const segment of segments) {
    // Strip leading conversational phrases and trailing "for <symptom>" clauses
    const stripped = segment
      .replace(
        /^(?:i\s+am\s+taking|i\s+took|i\s+take|taking|verify|check|my\s+medicines?\s*(?:are|:)?|prescribed|medicines?:?)\s+/i,
        ''
      )
      .replace(/\s+(?:for|because|due\s+to|since|daily|once|twice|before|after)\b.*$/i, '')
      .trim();

    if (!stripped) continue;

    // Check if segment has trailing number without unit (e.g. "Sergel 20" or "Napa 500")
    const bareNumberMatch = stripped.match(
      /^([A-Za-z][A-Za-z0-9-]{2,}(?:\s+(?:Extra|Extend|Plus|XR|SR|ER|DS|Max|Forte))?)\s+(\d+(?:\.\d+)?(?:\s*[+/]\s*\d+(?:\.\d+)?)?)$/i
    );
    if (bareNumberMatch) {
      pushCandidate(bareNumberMatch[1], `${bareNumberMatch[2]} mg`);
      continue;
    }

    // Check if segment already has an explicit unit strength
    const unitMatch = stripped.match(
      /^([A-Za-z][A-Za-z0-9-]{2,}(?:\s+(?:Extra|Extend|Plus|XR|SR|ER|DS|Max|Forte))?)\s+(\d+(?:\.\d+)?(?:\s*[+/]\s*\d+(?:\.\d+)?)?\s*(?:mg|mcg|g|gm|ml|iu|%))$/i
    );
    if (unitMatch) {
      pushCandidate(unitMatch[1], unitMatch[2]);
      continue;
    }

    // Short 1–2 word Latin token (e.g. "Napa", "Sergel", "Napa Extra", "Amlodipine")
    if (/^[A-Za-z][A-Za-z0-9-]{2,}(?:\s+[A-Za-z][A-Za-z0-9-]{1,})?$/.test(stripped)) {
      pushCandidate(stripped);
    }
  }

  return found.slice(0, 12);
}

/**
 * Determines the exact VerificationMode from relevance status, uploaded photos,
 * extracted Rx/Strip items, and text inputs.
 */
export function determineVerificationMode(params: {
  inputStatus: InputRelevanceStatus;
  imagesCount: number;
  hasRxItems: boolean;
  hasStripItems: boolean;
  hasTextInput: boolean;
  hasLabBiomarkers?: boolean;
  hasTriage?: boolean;
}): VerificationMode {
  if (params.inputStatus === 'IRRELEVANT') return 'IRRELEVANT';
  if (params.inputStatus === 'WRONG_TAB_SYMPTOM') return 'WRONG_TAB_SYMPTOM';

  if (params.imagesCount === 0 && params.hasTextInput) {
    return 'TEXT_ONLY';
  }
  if (params.hasRxItems && params.hasStripItems) {
    return 'FULL_MATCH';
  }
  if (params.hasRxItems && !params.hasStripItems) {
    return 'RX_ONLY';
  }
  if (!params.hasRxItems && params.hasStripItems) {
    return 'STRIPS_ONLY';
  }
  if (params.hasLabBiomarkers) {
    return 'RX_ONLY';
  }
  if (params.hasTextInput) {
    return 'TEXT_ONLY';
  }
  if (params.hasTriage) {
    return 'WRONG_TAB_SYMPTOM';
  }
  return 'IRRELEVANT';
}

export function buildIrrelevantFallbackMessages(
  status: 'IRRELEVANT' | 'WRONG_TAB_SYMPTOM',
  context: 'VERIFIER' | 'CHECKUP'
): { userMessageEn: string; userMessageBn: string } {
  if (context === 'VERIFIER' && status === 'WRONG_TAB_SYMPTOM') {
    return {
      userMessageEn:
        'This photo looks like a physical symptom rather than a prescription or medicine strip. Switch to Check-Up to review symptoms and get specialist guidance.',
      userMessageBn:
        'এই ছবিটি প্রেসক্রিপশন বা ঔষধের পাতার বদলে শারীরিক লক্ষণের ছবি মনে হচ্ছে। লক্ষণ যাচাই ও বিশেষজ্ঞ ডাক্তারের পরামর্শের জন্য চেক-আপ ব্যবহার করুন।',
    };
  }

  if (context === 'CHECKUP') {
    return {
      userMessageEn:
        "We couldn't find any medical symptom, affected area, or test report in this photo. Please upload a clearer medical photo or describe how you're feeling.",
      userMessageBn:
        'এই ছবিতে কোনো শারীরিক লক্ষণ, আক্রান্ত স্থান বা টেস্ট রিপোর্ট পাওয়া যায়নি। অনুগ্রহ করে পরিষ্কার ছবি দিন অথবা আপনার সমস্যাটি লিখে জানান।',
    };
  }

  return {
    userMessageEn:
      "This photo doesn't show a prescription, medicine strip, or lab report. Please upload a clear photo of your prescription or medicine strip, or type the medicine names below.",
    userMessageBn:
      'এই ছবিতে কোনো প্রেসক্রিপশন, ঔষধের পাতা বা টেস্ট রিপোর্ট দেখা যাচ্ছে না। অনুগ্রহ করে প্রেসক্রিপশন বা ঔষধের পাতার পরিষ্কার ছবি দিন, অথবা নিচে ঔষধের নাম লিখুন।',
  };
}

export interface VerifierHardStopOverride {
  inputStatus: 'IRRELEVANT' | 'WRONG_TAB_SYMPTOM';
  verificationMode: 'IRRELEVANT' | 'WRONG_TAB_SYMPTOM';
  isIrrelevant: true;
  isIrrelevantPhoto: true;
  overallStatus: 'CAUTION_NEEDED';
  overallSafetyVerdict: 'NEEDS_DOCTOR_REVIEW';
  overallTitleEn: string;
  overallTitleBn: string;
  overallSummaryEn: string;
  overallSummaryBn: string;
  patientSummaryEn: string;
  patientSummaryBn: string;
  userMessageEn: string;
  userMessageBn: string;
  medicines: [];
  auditedMedicines: [];
  auditItems: [];
  warnings: [];
  clinicalAlerts: [];
  interactions: [];
  questionsForDoctor: [];
  questionsForDoctorEn: [];
  questionsForDoctorBn: [];
  labSummary: [];
  labFindings: [];
  binarySafetyCheck: null;
  triage: undefined;
  usedProfileContext: undefined;
}

/**
 * Server-side hard-stop sanitizer for Verifier responses when input is IRRELEVANT or WRONG_TAB_SYMPTOM.
 * Guarantees ZERO template leakage (medicines, warnings, interactions, doctor questions all cleared).
 */
export function buildVerifierHardStopPayload<T extends Record<string, unknown>>(
  base: T,
  status: 'IRRELEVANT' | 'WRONG_TAB_SYMPTOM',
  customMessageEn?: string,
  customMessageBn?: string
): Omit<T, keyof VerifierHardStopOverride> & VerifierHardStopOverride {
  const defaults = buildIrrelevantFallbackMessages(status, 'VERIFIER');
  const userMessageEn =
    customMessageEn && customMessageEn.trim().length > 8
      ? customMessageEn.trim()
      : defaults.userMessageEn;
  const userMessageBn =
    customMessageBn &&
    customMessageBn.trim().length > 8 &&
    containsBangla(customMessageBn)
      ? customMessageBn.trim()
      : defaults.userMessageBn;

  const titleEn =
    status === 'WRONG_TAB_SYMPTOM'
      ? 'Symptom Photo Detected'
      : 'No Prescription or Medicine Found';
  const titleBn =
    status === 'WRONG_TAB_SYMPTOM'
      ? 'শারীরিক লক্ষণের ছবি শনাক্ত হয়েছে'
      : 'কোনো প্রেসক্রিপশন বা ঔষধ পাওয়া যায়নি';

  return {
    ...base,
    inputStatus: status,
    verificationMode: status,
    isIrrelevant: true,
    isIrrelevantPhoto: true,
    overallStatus: 'CAUTION_NEEDED',
    overallSafetyVerdict: 'NEEDS_DOCTOR_REVIEW',
    overallTitleEn: titleEn,
    overallTitleBn: titleBn,
    overallSummaryEn: userMessageEn,
    overallSummaryBn: userMessageBn,
    patientSummaryEn: userMessageEn,
    patientSummaryBn: userMessageBn,
    userMessageEn,
    userMessageBn,
    medicines: [],
    auditedMedicines: [],
    auditItems: [],
    warnings: [],
    clinicalAlerts: [],
    interactions: [],
    questionsForDoctor: [],
    questionsForDoctorEn: [],
    questionsForDoctorBn: [],
    labSummary: [],
    labFindings: [],
    binarySafetyCheck: null,
    triage: undefined,
    usedProfileContext: undefined,
  };
}

export interface CheckupHardStopOverride {
  inputStatus: 'IRRELEVANT';
  isIrrelevant: true;
  isIrrelevantPhoto: true;
  isComplete: false;
  userMessageEn: string;
  userMessageBn: string;
  irrelevantPhotoWarningEn: string;
  irrelevantPhotoWarningBn: string;
  chiefComplaints: [];
  nextQuestions: [];
  caseSheet: null;
  questionsForDoctor: [];
  questionsForDoctorEn: [];
  questionsForDoctorBn: [];
  extractedEntityBadges: [];
  visualFindings: [];
  extractedLabValues: [];
  extractedPrescriptionMedicines: [];
  medicineReactionAlert: null;
}

/**
 * Server-side hard-stop sanitizer for Check-Up responses when all photos are IRRELEVANT
 * and no symptom text/voice was provided.
 */
export function buildCheckupHardStopPayload<T extends Record<string, unknown>>(
  base: T,
  customMessageEn?: string,
  customMessageBn?: string
): Omit<T, keyof CheckupHardStopOverride> & CheckupHardStopOverride {
  const defaults = buildIrrelevantFallbackMessages('IRRELEVANT', 'CHECKUP');
  const userMessageEn =
    customMessageEn && customMessageEn.trim().length > 8
      ? customMessageEn.trim()
      : defaults.userMessageEn;
  const userMessageBn =
    customMessageBn &&
    customMessageBn.trim().length > 8 &&
    containsBangla(customMessageBn)
      ? customMessageBn.trim()
      : defaults.userMessageBn;

  return {
    ...base,
    inputStatus: 'IRRELEVANT',
    isIrrelevant: true,
    isIrrelevantPhoto: true,
    isComplete: false,
    userMessageEn,
    userMessageBn,
    irrelevantPhotoWarningEn: userMessageEn,
    irrelevantPhotoWarningBn: userMessageBn,
    chiefComplaints: [],
    nextQuestions: [],
    caseSheet: null,
    questionsForDoctor: [],
    questionsForDoctorEn: [],
    questionsForDoctorBn: [],
    extractedEntityBadges: [],
    visualFindings: [],
    extractedLabValues: [],
    extractedPrescriptionMedicines: [],
    medicineReactionAlert: null,
  };
}

function dedupeStrings(items: string[], maxCount = 5): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of items) {
    const clean = (raw || '').replace(/\s+/g, ' ').trim();
    if (clean.length < 4) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxCount) break;
  }
  return out;
}

/**
 * Ensures `questionsForDoctorEn` always contains clean English questions and
 * `questionsForDoctorBn` always contains real Bangla questions (never untranslated English).
 */
export function ensureBilingualDoctorQuestions(params: {
  modelQuestionsEn?: string[] | null;
  modelQuestionsBn?: string[] | null;
  legacyQuestions?: string[] | null;
  fallbackEn: string[];
  fallbackBn: string[];
}): {
  questionsForDoctorEn: string[];
  questionsForDoctorBn: string[];
} {
  const legacy = Array.isArray(params.legacyQuestions)
    ? params.legacyQuestions
    : [];
  const legacyBn = legacy.filter((q) => containsBangla(q));
  const legacyEn = legacy.filter((q) => !containsBangla(q));

  const candidateEn = dedupeStrings([
    ...(Array.isArray(params.modelQuestionsEn)
      ? params.modelQuestionsEn.filter((q) => !containsBangla(q))
      : []),
    ...legacyEn,
  ]);

  // Strict Bangla script check so Latin/English text NEVER leaks into Bangla mode
  const candidateBn = dedupeStrings([
    ...(Array.isArray(params.modelQuestionsBn)
      ? params.modelQuestionsBn.filter((q) => containsBangla(q))
      : []),
    ...legacyBn,
  ]);

  return {
    questionsForDoctorEn:
      candidateEn.length > 0 ? candidateEn : dedupeStrings(params.fallbackEn),
    questionsForDoctorBn:
      candidateBn.length > 0 ? candidateBn : dedupeStrings(params.fallbackBn),
  };
}

/**
 * Builds context-aware bilingual doctor questions for Prescription / Medicine Verification.
 */
export function buildContextualVerifierDoctorQuestions(params: {
  medicineNames: string[];
  hasDangerAlert: boolean;
  hasMismatch: boolean;
  hasProfileConflict: boolean;
  usedProfileContext?: string[];
  verificationMode: VerificationMode;
}): { en: string[]; bn: string[] } {
  const en: string[] = [];
  const bn: string[] = [];

  const medLabel = params.medicineNames.slice(0, 2).join(', ');
  const profileLabel = params.usedProfileContext?.[0];

  if (params.hasMismatch && params.verificationMode === 'FULL_MATCH') {
    en.push(
      'The dispensed medicine or strength differs from the prescription — should I exchange it at the pharmacy before taking?'
    );
    bn.push(
      'ফার্মেসি থেকে দেওয়া ঔষধ বা এর মাত্রা প্রেসক্রিপশনের সাথে মিলছে না — এটি খাওয়ার আগে পরিবর্তন করে নেব কি?'
    );
  }

  if (params.hasProfileConflict || params.hasDangerAlert) {
    en.push(
      profileLabel
        ? `Given my saved health history (${profileLabel}), is ${medLabel || 'this medicine'} safe for me or do I need a safer alternative?`
        : `Are any of these medicines (${medLabel || 'listed'}) risky for my current health conditions, or should we switch to a safer option?`
    );
    bn.push(
      profileLabel
        ? `আমার সংরক্ষিত স্বাস্থ্য তথ্য (${profileLabel}) বিবেচনায় ${medLabel || 'এই ঔষধটি'} খাওয়া কি নিরাপদ, নাকি নিরাপদ বিকল্প লাগবে?`
        : `আমার বর্তমান শারীরিক অবস্থায় ${medLabel || 'এই ঔষধগুলো'} খাওয়া কি নিরাপদ, নাকি এর নিরাপদ কোনো বিকল্প নেওয়া উচিত?`
    );
  }

  if (params.medicineNames.length > 1) {
    en.push(
      `Can I take ${medLabel} together at the same time, or should I space them apart around meals?`
    );
    bn.push(
      `${medLabel} একসাথে খাওয়া যাবে কি, নাকি খাবারের আগে-পরে নির্দিষ্ট বিরতি দিয়ে খেতে হবে?`
    );
  } else if (medLabel) {
    en.push(
      `How many days should I continue ${medLabel}, and should I take it before or after meals?`
    );
    bn.push(
      `${medLabel} কত দিন চালিয়ে যেতে হবে এবং এটি খাবারের আগে না পরে খাওয়া উচিত?`
    );
  }

  en.push(
    'Which side effects should prompt me to stop the medicine and contact you right away?'
  );
  bn.push(
    'কোন ধরনের পার্শ্বপ্রতিক্রিয়া দেখা দিলে ঔষধ বন্ধ করে দ্রুত আপনার সাথে যোগাযোগ করব?'
  );

  if (en.length < 3) {
    en.push(
      'Are there any foods, painkillers, or daily medicines I should avoid while taking this?'
    );
    bn.push(
      'এই ঔষধ চলার সময় কোনো খাবার, ব্যথার ঔষধ বা নিয়মিত ঔষধ এড়িয়ে চলতে হবে কি?'
    );
  }

  return {
    en: dedupeStrings(en, 4),
    bn: dedupeStrings(bn, 4),
  };
}

/**
 * Builds context-aware bilingual doctor questions for Check-Up / Clinical Triage results.
 */
export function buildContextualCheckupDoctorQuestions(params: {
  primarySymptomEn?: string;
  primaryConditionEn?: string;
  primaryConditionBn?: string;
  suggestedTests?: string[];
  hasMedicineReaction?: boolean;
  usedProfileContext?: string[];
  urgency: 'RED' | 'AMBER' | 'GREEN';
}): { en: string[]; bn: string[] } {
  const en: string[] = [];
  const bn: string[] = [];

  if (params.hasMedicineReaction) {
    en.push(
      'Could my current symptoms be a reaction to a medicine I recently took, and should I stop it immediately?'
    );
    bn.push(
      'আমার বর্তমান লক্ষণগুলো কি সম্প্রতি খাওয়া কোনো ঔষধের পার্শ্বপ্রতিক্রিয়া হতে পারে? ঔষধটি কি এখনই বন্ধ করব?'
    );
  }

  if (params.primaryConditionEn) {
    en.push(
      `Could my symptoms be caused by ${params.primaryConditionEn}, and what other conditions should we rule out?`
    );
    bn.push(
      `আমার এই সমস্যাগুলো কি ${params.primaryConditionBn || params.primaryConditionEn}-এর কারণে হতে পারে, নাকি অন্য কোনো কারণ পরীক্ষা করে দেখা দরকার?`
    );
  } else {
    en.push(
      'What is the most likely cause of my symptoms, and what warning signs mean I need urgent care?'
    );
    bn.push(
      'আমার এই লক্ষণগুলোর সবচেয়ে সম্ভাব্য কারণ কী এবং কোন বিপদচিহ্ন দেখা দিলে দ্রুত হাসপাতালে যেতে হবে?'
    );
  }

  if (params.suggestedTests && params.suggestedTests.length > 0) {
    const testList = params.suggestedTests.slice(0, 2).join(' / ');
    en.push(
      `Do I need tests such as ${testList} before starting treatment?`
    );
    bn.push(
      `চিকিৎসা শুরু করার আগে ${testList}-এর মতো কোনো পরীক্ষা করা কি প্রয়োজন?`
    );
  }

  if (params.usedProfileContext && params.usedProfileContext.length > 0) {
    const fact = params.usedProfileContext[0];
    en.push(
      `Considering my saved health profile (${fact}), which medicines are safest for relieving these symptoms?`
    );
    bn.push(
      `আমার সংরক্ষিত স্বাস্থ্য তথ্য (${fact}) বিবেচনায় এই সমস্যার জন্য কোন ঔষধটি সবচেয়ে নিরাপদ হবে?`
    );
  }

  en.push(
    params.urgency === 'RED'
      ? 'Should I go to an emergency department right away or take any immediate precaution before travelling?'
      : 'If my symptoms do not improve within 2–3 days, when should I follow up with you?'
  );
  bn.push(
    params.urgency === 'RED'
      ? 'আমার কি এখনই জরুরি বিভাগে যাওয়া উচিত, এবং যাওয়ার আগে কোনো তাৎক্ষণিক সতর্কতা নিতে হবে কি?'
      : '২–৩ দিনের মধ্যে লক্ষণ না কমলে বা বেড়ে গেলে কখন আবার আপনার কাছে আসব?'
  );

  return {
    en: dedupeStrings(en, 4),
    bn: dedupeStrings(bn, 4),
  };
}
