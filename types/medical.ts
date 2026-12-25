import type {
  BangladeshDivision,
  BloodGroupOption,
  DoctorBangladeshCitySlug,
  MemberBackgroundVault,
  MemberProfile,
  ClinicalCaseSheet,
  SpecialtyKey,
} from '@/types/clinical-case-sheet';

export type {
  BangladeshDivision,
  BloodGroupOption,
  DoctorBangladeshCitySlug,
  MemberBackgroundVault,
  MemberProfile,
  ClinicalCaseSheet,
  SpecialtyKey,
};

export type PatientGender = 'Male' | 'Female' | 'Other';

export type ChronicConditionTag =
  | 'Gastric/PUD'
  | 'Hypertension (HTN)'
  | 'Type-2 Diabetes (DM)'
  | 'Asthma/COPD'
  | 'Kidney Disease (CKD)'
  | 'Ischemic Heart Disease (IHD)'
  | 'Tuberculosis (TB)'
  | 'Liver Disease'
  | 'Diabetes'
  | 'High BP'
  | 'Kidney Issue'
  | 'Asthma'
  | 'Gastric/Ulcer'
  | 'Heart Disease'
  | 'Pregnancy'
  | string;

export interface PatientProfile {
  id: string;
  name: string;
  relation?: string;
  age: number;
  gender: PatientGender;
  sex?: PatientGender;
  bloodGroup?: BloodGroupOption;
  weightKg?: number;
  heightCm?: number;
  preferredDivision?: BangladeshDivision;
  preferredCitySlug?: DoctorBangladeshCitySlug;
  chronicConditions: ChronicConditionTag[];
  conditions?: string[];
  conditionsConfirmedNone?: boolean;
  allergies: string[];
  allergiesConfirmedNone?: boolean;
  regularMedications?: string[];
  regularMedsConfirmedNone?: boolean;
  surgeriesConfirmedNone?: boolean;
  isProfileConfigured?: boolean;
  baselineLabNotes?: string;
  healthNotes?: string;
  isPregnantOrBreastfeeding?: boolean;
  isPregnantOrLactating?: boolean;
  pregnancyOrLactation?: boolean;
  isSampleProfile?: boolean;
  backgroundVault?: MemberBackgroundVault;
}

import type { ImageQualityDiagnostic } from '@/types/kurenix';
export type { ImageQualityDiagnostic };

export type UploadSlotType = 'PRESCRIPTION' | 'MEDICINE_STRIP' | 'LAB_REPORT';

export interface CompressedImageItem {
  id: string;
  slotType: UploadSlotType;
  label: string;
  previewUrl: string;
  base64DataUrl: string;
  base64Data?: string;
  mimeType: string;
  originalSizeBytes: number;
  compressedSizeBytes: number;
  compressionRatioPercent: number;
  qualityCheck: ImageQualityDiagnostic;
}

export type CompressedMedicalImage = CompressedImageItem;

export type VerificationStatus =
  | 'EXACT_MATCH'
  | 'SAFE_BRAND_SWAP'
  | 'DOSAGE_MISMATCH'
  | 'WRONG_GENERIC'
  | 'PATIENT_CONTRAINDICATION'
  | 'PRESCRIPTION_ONLY_VERIFIED'
  | 'STRIP_ONLY_IDENTIFIED'
  | 'UNVERIFIED_DB_MISS'
  | 'UNCLEAR_NEED_CONFIRMATION';

export type DispensingVerdictType =
  | 'SAFE_MATCH'
  | 'SAFE_GENERIC_EQUIVALENT'
  | 'STRENGTH_MISMATCH'
  | 'WRONG_GENERIC_DANGER'
  | 'PATIENT_CONTRAINDICATION'
  | 'UNVERIFIED_STRIP'
  | 'NEEDS_CONFIRMATION';

export interface DispensingAuditItem {
  id: string;
  status?: VerificationStatus;
  verdict?: DispensingVerdictType;
  needsConfirmation?: boolean;
  verdictTitleBn?: string;
  verdictTitleEn?: string;
  explanationBn: string;
  explanationEn: string;
  prescribed: {
    brandName: string;
    genericName: string;
    strength?: string;
    dosageForm?: string;
    dosageSchedule?: string;
    mealInstruction?: string;
    duration?: string;
    manufacturer?: string;
  } | null;
  dispensed: {
    brandName: string;
    genericName: string;
    strength?: string;
    dosageForm?: string;
    manufacturer?: string;
  } | null;
  canonicalGenericName?: string;
  resolvedGeneric?: {
    genericId?: number;
    genericName: string;
    slug?: string;
    matchedBrandName?: string;
    matchedStrength?: string;
    matchedDosageForm?: string;
    manufacturer?: string;
    unitPriceBdt?: number;
    stripPriceBdt?: number;
    indication?: string;
    indicationDescription?: string;
    therapeuticClass?: string;
    sideEffectsDescription?: string;
    precautionsDescription?: string;
    contraindicationsDescription?: string;
    dosageDescription?: string;
    pregnancyCategory?: string;
    matchConfidence?: number;
  } | null;
  schedule?: {
    morning: number;
    noon: number;
    night: number;
    rawNotation: string;
    mealTiming: 'BEFORE_MEAL' | 'AFTER_MEAL' | 'WITH_MEAL' | 'ANYTIME';
    durationText?: string;
    instructionsBn?: string;
  };
  offLabelNoteBn?: string;
  offLabelNoteEn?: string;
  contraindicationAlerts: string[];
  contraindicationAlertsBn?: string[];
  contraindicationAlertsEn?: string[];
  usedProfileContext?: string[];
  estimatedUnitPriceBdt?: number;
  sameGenericAlternatives?: {
    brandId: number;
    brandName: string;
    strength: string;
    dosageForm: string;
    manufacturer: string;
    unitPrice?: string;
  }[];
}

export interface ClinicalAuditResponse {
  detectedMode?: string;
  verificationMode?:
    | 'FULL_MATCH'
    | 'RX_ONLY'
    | 'STRIPS_ONLY'
    | 'TEXT_ONLY'
    | 'IRRELEVANT'
    | 'WRONG_TAB_SYMPTOM';
  inputStatus?: 'VALID' | 'IRRELEVANT' | 'WRONG_TAB_SYMPTOM';
  isIrrelevant?: boolean;
  skippedPhotoCount?: number;
  userMessageEn?: string;
  userMessageBn?: string;
  overallStatus?: 'ALL_SAFE' | 'CAUTION_NEEDED' | 'DANGER_ALERT';
  overallSafetyVerdict?: 'ALL_CLEAR' | 'NEEDS_DOCTOR_REVIEW' | 'HIGH_RISK_ALERT';
  isIrrelevantPhoto?: boolean;
  overallTitleBn?: string;
  overallTitleEn?: string;
  overallSummaryBn?: string;
  overallSummaryEn?: string;
  patientSummaryBn?: string;
  patientSummaryEn?: string;
  patientContextUsed?: PatientProfile;
  usedProfileContext?: string[];
  medicines?: DispensingAuditItem[];
  auditItems?: DispensingAuditItem[];
  auditedMedicines?: DispensingAuditItem[];
  warnings?: {
    id?: string;
    severity?: string;
    titleBn?: string;
    titleEn?: string;
    detailBn?: string;
    detailEn?: string;
    matchedProfileFact?: string;
  }[];
  clinicalAlerts?: {
    id?: string;
    severity?: string;
    titleBn?: string;
    titleEn?: string;
    detailBn?: string;
    detailEn?: string;
    matchedProfileFact?: string;
  }[];
  interactions?: string[];
  labSummary?: {
    testName: string;
    valueText: string;
    status: 'NORMAL' | 'HIGH' | 'LOW' | 'CRITICAL';
    noteBn: string;
    noteEn: string;
  }[];
  labAnalysis?: {
    testName: string;
    observedValue: string;
    unit: string;
    status: 'NORMAL' | 'HIGH' | 'LOW' | 'CRITICAL';
    plainMeaningBn: string;
    plainMeaningEn: string;
  }[];
  binarySafetyCheck?: {
    questionBn: string;
    questionEn: string;
    warningIfYesBn: string;
    warningIfYesEn: string;
    reassuranceIfNoBn: string;
    reassuranceIfNoEn: string;
  } | null;
  questionsForDoctor: string[];
  questionsForDoctorBn?: string[];
  questionsForDoctorEn?: string[];
  triage?: {
    urgency?: 'ROUTINE' | 'SOON' | 'EMERGENCY';
    urgencyLevel?: 'ROUTINE' | 'SOON' | 'URGENT_ER' | 'EMERGENCY';
    recommendedSpecialtyKey?: SpecialtyKey;
    recommendedDepartmentBn?: string;
    recommendedDepartmentEn?: string;
    recommendedSpecialistBn?: string;
    recommendedSpecialistEn?: string;
    reasoningBn?: string;
    reasoningEn?: string;
    possibleConditionCategories?: {
      nameBn?: string;
      nameEn?: string;
      categoryBn?: string;
      categoryEn?: string;
      probabilityNoteBn?: string;
      probabilityNoteEn?: string;
      explanationBn?: string;
      explanationEn?: string;
    }[];
    likelyCauses?: {
      nameBn?: string;
      nameEn?: string;
      categoryBn?: string;
      categoryEn?: string;
      probabilityNoteBn?: string;
      probabilityNoteEn?: string;
      explanationBn?: string;
      explanationEn?: string;
    }[];
    questionsForDoctorBn?: string[];
    questionsForDoctorEn?: string[];
    patientStatement?: string;
    reportedSymptoms?: string[];
    clinicalAssumptions?: string[];
  };
  disclaimerBn?: string;
  modelUsed?: string;
  timestamp?: string;
  processedAt?: string;
}

export interface VerificationRequestPayload {
  patientProfile?: PatientProfile | null;
  images: {
    slotType?: UploadSlotType;
    mimeType: string;
    base64Data: string;
    label?: string;
  }[];
  symptomsText?: string;
  voiceAudioBase64?: string;
  voiceAudioMimeType?: string;
  language: 'bn' | 'en';
}

export const SCAN_HISTORY_STORAGE_KEY = 'kurenix_scan_history_v1';

export interface ScanHistoryItem {
  id: string;
  timestamp: string;
  profileId: string;
  profileName: string;
  mode: string;
  verdict: 'ALL_CLEAR' | 'NEEDS_DOCTOR_REVIEW' | 'HIGH_RISK_ALERT';
  summaryBn: string;
  summaryEn: string;
  medicineCount: number;
}

export interface StoredScanHistoryEntry {
  id: string;
  profileId: string;
  profileName: string;
  createdAt: string;
  overallStatus: ClinicalAuditResponse['overallStatus'];
  overallTitleBn: string;
  overallTitleEn: string;
  medicineCount: number;
  result: ClinicalAuditResponse;
}
