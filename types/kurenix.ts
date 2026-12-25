export type PatientGender = 'Male' | 'Female' | 'Other';

export interface PatientProfile {
  id: string;
  name: string;
  age: number;
  gender: PatientGender;
  weightKg?: number;
  chronicConditions: string[];
  allergies: string[];
  healthNotes?: string;
  isPregnantOrLactating?: boolean;
  pregnancyOrLactation?: boolean;
  isSampleProfile?: boolean;
}

export type MediaSlotHint =
  | 'Prescription (প্রেসক্রিপশন)'
  | 'Medicine Strip (ঔষধের পাতা)'
  | 'Lab Report (টেস্ট রিপোর্ট)';

export interface ImageQualityDiagnostic {
  status: 'GOOD' | 'BLURRY' | 'FOIL_GLARE' | 'TOO_DARK';
  sharpnessScore: number;
  glarePercent: number;
  warningBn?: string;
  warningEn?: string;
}

export interface CompressedMediaItem {
  id: string;
  file: File;
  previewUrl: string;
  base64Data: string;
  mimeType: 'image/webp';
  originalSizeBytes: number;
  compressedSizeBytes: number;
  detectedSlotHint?: MediaSlotHint;
  width?: number;
  height?: number;
  qualityCheck: ImageQualityDiagnostic;
}

export interface VoiceNotePayload {
  blob: Blob;
  base64Data: string;
  mimeType: 'audio/webm';
  durationSeconds: number;
}

export interface VerificationRequestPayload {
  profile: PatientProfile;
  images: {
    base64Data: string;
    mimeType: string;
  }[];
  voiceAudio?: {
    base64Data: string;
    mimeType: string;
  };
  symptomText?: string;
  language: 'bn' | 'en';
  uiLang?: 'bn' | 'en';
}

/* ============================================================================
 * STEP 3: MULTIMODAL EXTRACTION & CLINICAL AUDIT ENGINE TYPES
 * ============================================================================ */

export type ScenarioMode =
  | 'DISPENSING_CHECK'
  | 'PRESCRIPTION_AUDIT'
  | 'STRIP_EXPLAINER'
  | 'SYMPTOM_TRIAGE';

export type VerdictLevel = 'SAFE_GREEN' | 'CAUTION_AMBER' | 'DANGER_ROSE';

export type MealTiming = 'before_meal' | 'after_meal' | 'with_meal' | 'anytime';

export interface ExtractedPrescriptionDrug {
  brandNameRaw: string;
  genericHint?: string;
  strengthRaw?: string;
  dosageForm?: string;
  scheduleRaw?: string;
  mealTiming?: MealTiming;
  durationRaw?: string;
  visualConfidence: number;
  isCutOrUnclear?: boolean;
}

export interface ExtractedDispensedStrip {
  brandNameOnStrip: string;
  genericNamePrintedOnStrip?: string;
  strengthOnStrip?: string;
  dosageFormOnStrip?: string;
  manufacturerOnStrip?: string;
  visualConfidence: number;
  isCutOrUnclear?: boolean;
}

export interface ExtractedLabBiomarker {
  testName: string;
  value: string;
  unit: string;
  flag: 'NORMAL' | 'HIGH' | 'LOW' | 'CRITICAL';
  clinicalNoteBn: string;
  clinicalNoteEn: string;
}

export interface MatchedDatabaseMedicine {
  brandId: number;
  brandName: string;
  genericId: number;
  genericName: string;
  strength: string;
  strengthNormalized: string;
  dosageForm: string;
  manufacturer: string;
  unitPrice: string;
  indication: string;
  indicationDescription: string;
  contraindicationsDescription: string;
  sideEffectsDescription: string;
  offLabelUses: string[];
  safetyRules: Record<string, any>;
  similarityScore: number;
  isSelfHealedFromFoil: boolean;
}

export type AuditedMedicineStatus =
  | 'MATCH_EXACT'
  | 'SAFE_BRAND_SWAP'
  | 'DOSAGE_MISMATCH'
  | 'WRONG_DRUG_LASA'
  | 'DUPLICATE_GENERIC'
  | 'UNCLEAR_HANDWRITING'
  | 'CLINICAL_CONTRAINDICATION'
  | 'VERIFIED_SINGLE';

export interface AuditedMedicineSchedule {
  morning: string;
  noon: string;
  night: string;
  mealInstructionBn: string;
  mealInstructionEn: string;
  durationText: string;
}

export interface AuditedMedicineItem {
  id: string;
  prescribed: ExtractedPrescriptionDrug | null;
  dispensed: ExtractedDispensedStrip | null;
  dbPrescribed: MatchedDatabaseMedicine | null;
  dbDispensed: MatchedDatabaseMedicine | null;
  status: AuditedMedicineStatus;
  verdictLevel: VerdictLevel;
  headlineBn: string;
  headlineEn: string;
  explanationBn: string;
  explanationEn: string;
  purposePlainBn: string;
  purposePlainEn: string;
  offLabelNoteBn?: string;
  offLabelNoteEn?: string;
  schedule: AuditedMedicineSchedule;
}

export interface BinaryMicroPrompt {
  id: string;
  questionBn: string;
  questionEn: string;
  relatedDrugName: string;
  conditionTag: string;
  warningIfYesBn: string;
  warningIfYesEn: string;
}

export interface TriageRecommendation {
  possibleConditionCategories: {
    nameBn: string;
    nameEn: string;
    probabilityNoteBn: string;
    probabilityNoteEn: string;
  }[];
  recommendedSpecialistBn: string;
  recommendedSpecialistEn: string;
  urgencyLevel: 'ROUTINE' | 'SOON' | 'URGENT_ER';
  questionsForDoctorBn: string[];
  questionsForDoctorEn: string[];
}

export interface ClinicalAlertItem {
  id: string;
  severity: VerdictLevel;
  titleBn: string;
  titleEn: string;
  detailBn: string;
  detailEn: string;
  matchedProfileFact?: string;
}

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

export interface SameGenericAlternativeItem {
  brandId: number;
  brandName: string;
  strength: string;
  dosageForm: string;
  manufacturer: string;
  unitPrice?: string;
}

export interface MultimodalExtractionResult {
  prescribedDrugs: ExtractedPrescriptionDrug[];
  dispensedStrips: ExtractedDispensedStrip[];
  labBiomarkers: ExtractedLabBiomarker[];
  structuredSymptoms: {
    normalizedSymptoms: string[];
    voiceTranscriptBangla?: string;
    doctorDiagnosisOnPad?: string;
  };
  triage?: TriageRecommendation;
  inputStatus?: InputRelevanceStatus;
  skippedPhotoCount?: number;
  userMessageEn?: string;
  userMessageBn?: string;
  questionsForDoctorEn?: string[];
  questionsForDoctorBn?: string[];
  isIrrelevantPhoto?: boolean;
  usedProfileContext?: string[];
  modelUsed: string;
  imagesAnalyzed: number;
}

export interface VerificationResponse {
  verdictLevel: VerdictLevel;
  scenarioMode: ScenarioMode;
  verificationMode?: VerificationMode;
  inputStatus?: InputRelevanceStatus;
  isIrrelevant?: boolean;
  skippedPhotoCount?: number;
  userMessageEn?: string;
  userMessageBn?: string;
  verdictTitleBn: string;
  verdictTitleEn: string;
  verdictSummaryBn: string;
  verdictSummaryEn: string;
  isIrrelevantPhoto?: boolean;
  auditedMedicines: AuditedMedicineItem[];
  clinicalAlerts: ClinicalAlertItem[];
  microPrompts: BinaryMicroPrompt[];
  labFindings: ExtractedLabBiomarker[];
  structuredSymptoms: {
    normalizedSymptoms: string[];
    voiceTranscriptBangla?: string;
    doctorDiagnosisOnPad?: string;
  };
  triage?: TriageRecommendation;
  questionsForDoctorEn?: string[];
  questionsForDoctorBn?: string[];
  usedProfileContext?: string[];
  meta: {
    modelUsed: string;
    processingTimeMs: number;
    imagesAnalyzed: number;
  };
}
