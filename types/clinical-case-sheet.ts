export type SpecialtyKey =
  | 'INTERNAL_MEDICINE'
  | 'CARDIOLOGY'
  | 'GASTROENTEROLOGY'
  | 'HEPATOBILIARY_SURGERY'
  | 'HEPATOLOGY'
  | 'GENERAL_SURGERY'
  | 'COLORECTAL_SURGERY'
  | 'GYNECOLOGY'
  | 'PEDIATRICS'
  | 'ORTHOPEDICS'
  | 'ENT'
  | 'OPHTHALMOLOGY'
  | 'DERMATOLOGY'
  | 'NEUROMEDICINE'
  | 'NEUROSURGERY'
  | 'NEPHROLOGY'
  | 'UROLOGY'
  | 'PULMONOLOGY'
  | 'ENDOCRINOLOGY'
  | 'PHYSICAL_MEDICINE'
  | 'ONCOLOGY'
  | 'PSYCHIATRY'
  | 'DENTISTRY';

export type BangladeshDivision =
  | 'Dhaka'
  | 'Chattogram'
  | 'Rajshahi'
  | 'Khulna'
  | 'Sylhet'
  | 'Rangpur'
  | 'Barishal'
  | 'Mymensingh';

export type DoctorBangladeshCitySlug =
  | 'dhaka'
  | 'chittagong'
  | 'rajshahi'
  | 'khulna'
  | 'sylhet'
  | 'rangpur'
  | 'barisal'
  | 'mymensingh'
  | 'comilla'
  | 'bogra'
  | 'narayanganj'
  | 'pabna'
  | 'kushtia'
  | (string & {});

export type CoreComorbidityChip =
  | 'Gastric/PUD'
  | 'Hypertension (HTN)'
  | 'Type-2 Diabetes (DM)'
  | 'Asthma/COPD'
  | 'Kidney Disease (CKD)'
  | 'Ischemic Heart Disease (IHD)'
  | 'Tuberculosis (TB)'
  | 'Liver Disease'
  | string;

export type MaritalStatusOption =
  | 'Unmarried'
  | 'Married'
  | 'Widowed'
  | 'Divorced'
  | '';

export interface SocioeconomicWaterContext {
  waterSupply?: string;
  housing?: string;
  economicStatus?: string;
}

export interface FemaleMenstrualObstetricHistory {
  lmpDate?: string;
  cycleRegularity?: string;
  flowDurationDays?: string;
  ageOfMenarche?: string;
  ageOfLastChild?: string;
}

export interface MemberBackgroundVault {
  occupation: string;
  maritalStatus: MaritalStatusOption;
  address: string;
  city: string;
  pastSurgicalHistory: string[];
  personalHabits: string[];
  familyHistory: string[];
  socioeconomicWater: SocioeconomicWaterContext;
  immunizationNotes: string;
  femaleHistory: FemaleMenstrualObstetricHistory;
  topicalInhalerDropsMeds?: string[];
  medicationAdherence?: string;
  allergyReactionDetails?: string;
  workExposure?: string;
  homeSupportAndStairs?: string;
}

export type BloodGroupOption =
  | 'A+'
  | 'A-'
  | 'B+'
  | 'B-'
  | 'O+'
  | 'O-'
  | 'AB+'
  | 'AB-'
  | '';

/**
 * Persistent Member Profile (Set Once, Progressively Updated Over Time)
 */
export interface MemberProfile {
  id: string;
  name: string;
  relation?: string;
  age: number;
  sex: 'Male' | 'Female' | 'Other';
  gender: 'Male' | 'Female' | 'Other';
  bloodGroup?: BloodGroupOption;
  weightKg?: number;
  heightCm?: number;
  isPregnantOrBreastfeeding: boolean;
  pregnancyOrLactation?: boolean;
  isPregnantOrLactating?: boolean;
  preferredDivision: BangladeshDivision;
  preferredCitySlug?: DoctorBangladeshCitySlug;
  conditions: string[];
  chronicConditions: string[];
  conditionsConfirmedNone?: boolean;
  allergies: string[];
  allergiesConfirmedNone?: boolean;
  regularMedications: string[];
  regularMedsConfirmedNone?: boolean;
  surgeriesConfirmedNone?: boolean;
  isProfileConfigured?: boolean;
  baselineLabNotes: string;
  healthNotes?: string;
  isSampleProfile?: boolean;
  backgroundVault: MemberBackgroundVault;
}

export interface ChiefComplaintEntry {
  symptom: string;
  duration: string;
  durationAssumed?: boolean;
}

export interface PainAnalysisStructured {
  present: boolean;
  site?: string;
  onset?: string;
  character?: string;
  radiation?: string;
  timingPattern?: string;
  aggravatingFactors?: string;
  relievingFactors?: string;
  severity?: string;
}

export interface FeverStructured {
  present: boolean | null;
  tempDetails?: string;
  chillsOrRigors?: boolean;
}

export interface VomitingStructured {
  present: boolean | null;
  projectile?: string;
  contentAndColor?: string;
}

export interface ConstitutionalRedFlagsStructured {
  weightLoss?: boolean | null;
  anorexia?: boolean | null;
  fatigueDetails?: string;
}

export interface VisceralHabitsStructured {
  bowelHabit?: string;
  bladderHabit?: string;
}

export interface HPIStructured {
  painAnalysis: PainAnalysisStructured | null;
  fever: FeverStructured;
  vomiting: VomitingStructured;
  constitutionalRedFlags: ConstitutionalRedFlagsStructured;
  visceralHabits: VisceralHabitsStructured;
  episodeSelfMedication: string[];
  otcHerbalHomeopathicRemedies?: string[];
  pertinentPositives: string[];
  pertinentNegatives: string[];
  informant?: string;
  clarifiedSymptoms?: string[];
  dailyActivityImpact?: string;
  patientMainConcern?: string;
  targetedSystemChecks?: Record<string, string>;
  recentTravel?: string;
  workExposureNote?: string;
  homeSupportNote?: string;
  householdIllnessNote?: string;
  personalIntimateNote?: string;
  medicationAdherenceNote?: string;
  allergyReactionClarification?: string;
}

export interface DifferentialDiagnosisItem {
  conditionNameEn: string;
  conditionNameBn: string;
  likelihood: 'High' | 'Moderate' | 'Possible';
  explanationEn: string;
  explanationBn: string;
  matchingFeatures: string[];
}

export interface TriageOutputStructured {
  urgency: 'RED' | 'AMBER' | 'GREEN';
  urgencyHeadlineEn: string;
  urgencyHeadlineBn: string;
  differentialDiagnoses: DifferentialDiagnosisItem[];
  recommendedSpecialtyKey: SpecialtyKey;
  recommendedSpecialtyTitleEn: string;
  recommendedSpecialtyTitleBn: string;
  preConsultationSafetyNotesEn: string[];
  preConsultationSafetyNotesBn: string[];
  suggestedPreliminaryWorkup: string[];
  questionsForDoctorEn?: string[];
  questionsForDoctorBn?: string[];
}

export interface TriagePhotoAttachment {
  id: string;
  base64Data: string;
  mimeType: string;
  previewDataUrl?: string;
  label?: string;
}

export type SilentVideoCheckType =
  | 'FACE_STROKE'
  | 'HAND_TREMOR'
  | 'BREATHING';

export interface SilentVideoAttachment {
  base64Data: string;
  mimeType: string;
  durationSeconds?: number;
  checkType: SilentVideoCheckType;
  fps: 1 | 3;
}

export interface ExtractedLabReportValue {
  testName: string;
  value: string;
  unit: string;
  flag: 'NORMAL' | 'HIGH' | 'LOW' | 'CRITICAL';
  summaryEn: string;
  summaryBn: string;
}

export interface VisualClinicalFinding {
  source: 'PHOTO' | 'SILENT_VIDEO';
  findingEn: string;
  findingBn: string;
  clinicalObservationEn: string;
}

export interface MedicineReactionAlert {
  triggered: boolean;
  severity: 'RED' | 'AMBER';
  culpritMedicines: string[];
  headlineEn: string;
  headlineBn: string;
  detailEn: string;
  detailBn: string;
}

/**
 * Episode-Specific Case Sheet (Created Per Check-Up Visit)
 */
export interface ClinicalCaseSheet {
  id: string;
  shareCode: string;
  memberId: string;
  memberName?: string;
  examinedAt: string;
  patientStatement?: string;
  chiefComplaints: ChiefComplaintEntry[];
  hpiStructured: HPIStructured;
  hpiClinicalProse: string;
  answeredFields?: string[];
  clinicalAssumptions?: string[];
  triageOutput: TriageOutputStructured;
  uploadedPhotoThumbnails?: string[];
  visualFindings?: VisualClinicalFinding[];
  extractedLabValues?: ExtractedLabReportValue[];
  medicineReactionAlert?: MedicineReactionAlert | null;
  extractedPrescriptionMedicines?: string[];
  doctorDiagnosisOnPad?: string;
  usedProfileContext?: string[];
}

/**
 * Adaptive Micro-Round Question Format (Max 2-3 per round)
 */
export interface TapChipOption {
  labelEn: string;
  labelBn: string;
  value: string;
}

export interface TapChipQuestion {
  id: string;
  questionEn: string;
  questionBn: string;
  targetField: string;
  targetTier: 'HPI' | 'PROFILE';
  multiSelect?: boolean;
  options: TapChipOption[];
  allowCustomText: boolean;
  requiresPermissionFirst?: boolean;
  permissionPromptEn?: string;
  permissionPromptBn?: string;
}

export interface ExtractedEntityBadge {
  labelEn: string;
  labelBn: string;
  value: string;
  tier: 'HPI' | 'PROFILE';
}

export interface ProfileAutoUpdatePayload {
  bloodGroup?: BloodGroupOption;
  weightKg?: number | null;
  heightCm?: number | null;
  conditionsToAdd?: string[];
  conditionsConfirmedNone?: boolean;
  allergiesToAdd?: string[];
  allergiesConfirmedNone?: boolean;
  allergyReactionDetails?: string;
  regularMedicationsToAdd?: string[];
  regularMedsConfirmedNone?: boolean;
  topicalInhalerDropsMedsToAdd?: string[];
  medicationAdherence?: string;
  surgeriesConfirmedNone?: boolean;
  baselineLabNotesToAppend?: string;
  isPregnantOrBreastfeeding?: boolean;
  occupation?: string;
  maritalStatus?: MaritalStatusOption;
  address?: string;
  city?: string;
  preferredDivision?: BangladeshDivision;
  preferredCitySlug?: DoctorBangladeshCitySlug;
  pastSurgicalHistoryToAdd?: string[];
  personalHabitsToAdd?: string[];
  familyHistoryToAdd?: string[];
  waterSupply?: string;
  immunizationNotes?: string;
  lmpDate?: string;
  cycleRegularity?: string;
  flowDurationDays?: string;
  ageOfLastChild?: string;
  workExposure?: string;
  homeSupportAndStairs?: string;
}

export interface TriageAnswerSubmission {
  questionId: string;
  targetField: string;
  targetTier: 'HPI' | 'PROFILE';
  selectedValues: string[];
  customText?: string;
}

export interface ClinicalTriageRequestPayload {
  memberProfile: MemberProfile;
  initialStatement: string;
  symptomsText?: string;
  informant?: string;
  patientMainConcern?: string;
  currentRound: number;
  forceComplete?: boolean;
  accumulatedState?: {
    chiefComplaints: ChiefComplaintEntry[];
    hpiStructured: HPIStructured;
    answeredFields: string[];
    visualFindings?: VisualClinicalFinding[];
    extractedLabValues?: ExtractedLabReportValue[];
    medicineReactionAlert?: MedicineReactionAlert | null;
    extractedPrescriptionMedicines?: string[];
    doctorDiagnosisOnPad?: string;
  };
  roundAnswers?: TriageAnswerSubmission[];
  voiceAudio?: {
    base64Data: string;
    mimeType: string;
  };
  photos?: TriagePhotoAttachment[];
  silentVideo?: SilentVideoAttachment;
  recentlyVerifiedMedicines?: string[];
  language: 'bn' | 'en';
  uiLang?: 'bn' | 'en';
}

export interface ClinicalTriageResponsePayload {
  isComplete: boolean;
  currentRound: number;
  redFlagShortCircuit: boolean;
  extractedEntityBadges: ExtractedEntityBadge[];
  chiefComplaints: ChiefComplaintEntry[];
  hpiStructured: HPIStructured;
  answeredFields: string[];
  nextQuestions: TapChipQuestion[];
  profileAutoUpdates: ProfileAutoUpdatePayload;
  caseSheet: ClinicalCaseSheet | null;
  visualFindings?: VisualClinicalFinding[];
  extractedLabValues?: ExtractedLabReportValue[];
  medicineReactionAlert?: MedicineReactionAlert | null;
  extractedPrescriptionMedicines?: string[];
  doctorDiagnosisOnPad?: string;
  isIrrelevantPhoto?: boolean;
  isIrrelevant?: boolean;
  inputStatus?: 'VALID' | 'IRRELEVANT';
  skippedPhotoCount?: number;
  userMessageEn?: string;
  userMessageBn?: string;
  irrelevantPhotoWarningEn?: string;
  irrelevantPhotoWarningBn?: string;
  questionsForDoctor?: string[];
  questionsForDoctorEn?: string[];
  questionsForDoctorBn?: string[];
  usedProfileContext?: string[];
  modelUsed: string;
}

export interface DoctorChamberEntry {
  chamberName: string;
  address: string;
  visitingHours: string;
  appointmentPhone: string;
  clinicUrl?: string;
  lat?: number;
  lng?: number;
  distanceMeters?: number;
}

export interface SpecialistDoctorItem {
  id: string;
  nameEn: string;
  nameBn: string;
  doctor_name?: string;
  bmdc_reg_no?: string;
  qualifications: string;
  experience_years?: string;
  specialty_summary?: string;
  specialtyKey: SpecialtyKey;
  specialty_key?: SpecialtyKey;
  specialtyTitleEn: string;
  specialtyTitleBn: string;
  designation?: string;
  institute?: string;
  designationAndHospitalEn: string;
  designationAndHospitalBn: string;
  rating?: number;
  review_count?: number;
  profile_url?: string;
  photo_url?: string;
  chamber_name?: string;
  chamber_address?: string;
  chamberNameAndAddressEn: string;
  chamberNameAndAddressBn: string;
  city: string;
  city_slug?: DoctorBangladeshCitySlug | string;
  division?: string;
  visiting_hours?: string;
  visitingHoursEn: string;
  visitingHoursBn: string;
  appointment_phone?: string;
  serialPhone: string;
  source_url?: string;
  consultationFeeBdt?: number;
  chambers?: DoctorChamberEntry[];
  lat?: number;
  lng?: number;
  distance_meters?: number;
}

export interface ClinicRosterDoctorItem {
  doctor_name: string;
  qualifications: string;
  specialty_summary?: string;
  designation?: string;
  institute?: string;
  experience_years?: string;
  profile_url?: string;
  photo_url?: string;
}

export interface ClinicDirectoryItem {
  id: string;
  name: string;
  city_slug: DoctorBangladeshCitySlug | string;
  city_label_en: string;
  city_label_bn: string;
  clinic_url: string;
  address: string;
  contact_phone: string;
  lat: number;
  lng: number;
  distance_meters?: number;
  osm_matched?: boolean;
  doctors_roster?: ClinicRosterDoctorItem[];
}
