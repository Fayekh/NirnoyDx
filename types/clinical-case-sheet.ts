export type SpecialtyKey =
  | 'GASTROENTEROLOGY'
  | 'HEPATOBILIARY_SURGERY'
  | 'INTERNAL_MEDICINE'
  | 'CARDIOLOGY'
  | 'GYNECOLOGY'
  | 'NEPHROLOGY'
  | 'PULMONOLOGY'
  | 'NEUROMEDICINE'
  | 'ORTHOPEDICS'
  | 'PEDIATRICS'
  | 'DERMATOLOGY'
  | 'ENT'
  | 'UROLOGY'
  | 'ONCOLOGY';

export type BangladeshDivision =
  | 'Dhaka'
  | 'Chattogram'
  | 'Rajshahi'
  | 'Khulna'
  | 'Sylhet'
  | 'Rangpur'
  | 'Barishal'
  | 'Mymensingh';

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
}

/**
 * Tier 1: Persistent Member Profile (Set Once, Auto-Enriched Over Time)
 */
export interface MemberProfile {
  id: string;
  name: string;
  relation?: string;
  age: number;
  sex: 'Male' | 'Female' | 'Other';
  gender: 'Male' | 'Female' | 'Other';
  weightKg?: number;
  isPregnantOrBreastfeeding: boolean;
  pregnancyOrLactation?: boolean;
  isPregnantOrLactating?: boolean;
  preferredDivision: BangladeshDivision;
  conditions: string[];
  chronicConditions: string[];
  allergies: string[];
  regularMedications: string[];
  baselineLabNotes: string;
  healthNotes?: string;
  backgroundVault: MemberBackgroundVault;
}

export interface ChiefComplaintEntry {
  symptom: string;
  duration: string;
}

export interface PainAnalysisStructured {
  present: boolean;
  site?: string;
  onset?: string;
  character?: string;
  radiation?: string;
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
  pertinentPositives: string[];
  pertinentNegatives: string[];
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
}

/**
 * Tier 2: Episode-Specific Case Sheet (Created Per Check-Up Visit)
 */
export interface ClinicalCaseSheet {
  id: string;
  shareCode: string;
  memberId: string;
  memberName?: string;
  examinedAt: string;
  chiefComplaints: ChiefComplaintEntry[];
  hpiStructured: HPIStructured;
  hpiClinicalProse: string;
  triageOutput: TriageOutputStructured;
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
}

export interface ExtractedEntityBadge {
  labelEn: string;
  labelBn: string;
  value: string;
  tier: 'HPI' | 'PROFILE';
}

export interface ProfileAutoUpdatePayload {
  conditionsToAdd?: string[];
  allergiesToAdd?: string[];
  regularMedicationsToAdd?: string[];
  baselineLabNotesToAppend?: string;
  isPregnantOrBreastfeeding?: boolean;
  occupation?: string;
  maritalStatus?: MaritalStatusOption;
  address?: string;
  city?: string;
  preferredDivision?: BangladeshDivision;
  pastSurgicalHistoryToAdd?: string[];
  personalHabitsToAdd?: string[];
  familyHistoryToAdd?: string[];
  waterSupply?: string;
  immunizationNotes?: string;
  lmpDate?: string;
  cycleRegularity?: string;
  flowDurationDays?: string;
  ageOfLastChild?: string;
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
  currentRound: number;
  forceComplete?: boolean;
  accumulatedState?: {
    chiefComplaints: ChiefComplaintEntry[];
    hpiStructured: HPIStructured;
    answeredFields: string[];
  };
  roundAnswers?: TriageAnswerSubmission[];
  voiceAudio?: {
    base64Data: string;
    mimeType: string;
  };
  language: 'bn' | 'en';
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
  modelUsed: string;
}

export interface SpecialistDoctorItem {
  id: string;
  nameEn: string;
  nameBn: string;
  doctor_name?: string;
  qualifications: string;
  specialtyKey: SpecialtyKey;
  specialty_key?: SpecialtyKey;
  specialtyTitleEn: string;
  specialtyTitleBn: string;
  designation?: string;
  institute?: string;
  designationAndHospitalEn: string;
  designationAndHospitalBn: string;
  chamber_name?: string;
  chamber_address?: string;
  chamberNameAndAddressEn: string;
  chamberNameAndAddressBn: string;
  city: string;
  division?: string;
  visiting_hours?: string;
  visitingHoursEn: string;
  visitingHoursBn: string;
  appointment_phone?: string;
  serialPhone: string;
  source_url?: string;
  consultationFeeBdt?: number;
}
