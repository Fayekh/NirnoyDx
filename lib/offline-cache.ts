import type { VerificationResponse } from '@/types/kurenix';
import type { ClinicalAuditResponse, DispensingAuditItem } from '@/types/medical';
import type {
  ClinicalCaseSheet,
  MemberProfile,
} from '@/types/clinical-case-sheet';

export const OFFLINE_DB_NAME = 'nirnoydx_offline_db';
export const LEGACY_OFFLINE_DB_NAME = 'kurenix_offline_db';
export const OFFLINE_DB_VERSION = 2;
export const MEDICINES_STORE_NAME = 'medicines_store';
export const VERDICTS_STORE_NAME = 'verdicts_store';
export const PROFILES_STORE_NAME = 'profiles';
export const CASE_SHEETS_STORE_NAME = 'case_sheets_store';
const MAX_OFFLINE_VERDICTS = 50;
const MAX_OFFLINE_CASE_SHEETS = 50;

export interface OfflineVerdictRecord {
  id: string;
  createdAt: string;
  profileName: string;
  response: VerificationResponse & Partial<ClinicalAuditResponse>;
}

export interface OfflineMedicineRecord {
  brandId: number;
  brandName: string;
  genericId?: number;
  genericName: string;
  categoryKey:
    | 'FEVER_PAIN'
    | 'GASTRIC'
    | 'ANTIBIOTIC'
    | 'DIABETES'
    | 'HIGH_BP'
    | 'ALLERGY_ASTHMA';
  categoryLabelBn: string;
  categoryLabelEn: string;
  strength: string;
  strengthNormalized?: string;
  dosageForm: string;
  manufacturer: string;
  unitPrice: number;
  indication: string;
  indicationDescription: string;
  contraindicationsDescription: string;
  sideEffectsDescription: string;
  indicationBn: string;
  indicationEn: string;
  dosageGuideBn: string;
  dosageGuideEn: string;
  contraindicationsBn: string;
  contraindicationsEn: string;
  sideEffectsBn: string;
  sideEffectsEn: string;
  alternatives: {
    brandId: number;
    brandName: string;
    dosageForm: string;
    strength: string;
    manufacturer: string;
    unitPrice: number;
  }[];
  sameGenericAlternatives: {
    brandId: number;
    brandName: string;
    dosageForm: string;
    strength: string;
    manufacturer: string;
    unitPrice: number;
  }[];
}

/**
 * Pre-seeded offline fallback catalog for the top 30 Bangladeshi emergency & common medicines
 * (DGDA registered brands across Gastric, Fever/Pain, Antibiotic, Allergy/Asthma, Cardiac/BP, and Diabetes).
 */
export const PRE_SEEDED_BD_MEDICINES: OfflineMedicineRecord[] = [
  {
    brandId: 101,
    brandName: 'Sergel',
    genericId: 2,
    genericName: 'Esomeprazole',
    categoryKey: 'GASTRIC',
    categoryLabelBn: 'গ্যাস্ট্রিক ও আলসার',
    categoryLabelEn: 'Gastric & Ulcer',
    dosageForm: 'Capsule',
    strength: '20 mg',
    strengthNormalized: '20MG',
    manufacturer: 'Healthcare Pharmaceuticals Ltd.',
    unitPrice: 7.0,
    indication: 'GERD, Peptic Ulcer & Acidity',
    indicationDescription:
      'Gastroesophageal reflux disease (GERD), erosive esophagitis, peptic ulcer disease, and NSAID-induced ulcer prophylaxis.',
    contraindicationsDescription:
      'Known hypersensitivity to proton pump inhibitors; caution in severe hepatic impairment.',
    sideEffectsDescription:
      'Mild headache, nausea, flatulence, abdominal discomfort, or diarrhea.',
    indicationBn:
      'অতিরিক্ত গ্যাস্ট্রিক অ্যাসিড, বুক জ্বালাপোড়া (GERD), পেপটিক আলসার এবং ব্যথার ঔষধজনিত গ্যাস্ট্রিক প্রতিরোধে ব্যবহৃত হয়।',
    indicationEn:
      'Gastroesophageal reflux disease (GERD), erosive esophagitis, peptic ulcer disease, and NSAID-induced ulcer prophylaxis.',
    dosageGuideBn:
      'সাধারণত খাবার গ্রহণের ৩০ মিনিট আগে ১টি ক্যাপসুল দিনে ১ থেকে ২ বার (১+০+১ অথবা ১+০+০)।',
    dosageGuideEn:
      'Usually 20 mg once or twice daily taken 30 minutes before meals (1+0+1 a/c).',
    contraindicationsBn:
      'প্রোটন পাম্প ইনহিবিটর (PPI) জাতীয় ঔষধে অ্যালার্জি থাকলে নিষিদ্ধ; তীব্র লিভারের সমস্যায় সতর্কতা প্রয়োজন।',
    contraindicationsEn:
      'Known hypersensitivity to proton pump inhibitors; caution in severe hepatic impairment.',
    sideEffectsBn: 'মাথাব্যথা, হালকা বমি ভাব, পেট ফাঁপা বা পাতলা পায়খানা হতে পারে।',
    sideEffectsEn: 'Mild headache, nausea, flatulence, or diarrhea.',
    alternatives: [
      {
        brandId: 102,
        brandName: 'Maxpro',
        dosageForm: 'Tablet',
        strength: '20 mg',
        manufacturer: 'Renata Limited',
        unitPrice: 7.0,
      },
      {
        brandId: 103,
        brandName: 'Nexum',
        dosageForm: 'Capsule',
        strength: '20 mg',
        manufacturer: 'Square Pharmaceuticals PLC',
        unitPrice: 7.0,
      },
    ],
    sameGenericAlternatives: [],
  },
  {
    brandId: 102,
    brandName: 'Maxpro',
    genericId: 2,
    genericName: 'Esomeprazole',
    categoryKey: 'GASTRIC',
    categoryLabelBn: 'গ্যাস্ট্রিক ও আলসার',
    categoryLabelEn: 'Gastric & Ulcer',
    dosageForm: 'Tablet',
    strength: '20 mg',
    strengthNormalized: '20MG',
    manufacturer: 'Renata Limited',
    unitPrice: 7.0,
    indication: 'GERD & Peptic Ulcer',
    indicationDescription:
      'Treatment of acid reflux, heartburn, and gastric or duodenal ulcers (same generic as Sergel 20mg).',
    contraindicationsDescription: 'Hypersensitivity to esomeprazole or PPIs.',
    sideEffectsDescription: 'Headache, mild GI upset, or dizziness.',
    indicationBn:
      'গ্যাস্ট্রিক অ্যাসিডিটি, বুক জ্বালাপোড়া এবং পাকস্থলীর আলসার নিরাময়ে ব্যবহৃত হয় (Sergel 20mg-এর সমমানের জেনেরিক)।',
    indicationEn:
      'Treatment of acid reflux, heartburn, and gastric or duodenal ulcers (same generic as Sergel 20mg).',
    dosageGuideBn: 'খাবার খাওয়ার ৩০ মিনিট আগে ১+০+১ অথবা চিকিৎসকের পরামর্শ অনুযায়ী।',
    dosageGuideEn: 'Take 30 minutes before meals (1+0+1 or 1+0+0).',
    contraindicationsBn: 'ইসোমিপ্রাজল বা পিপিআই গ্রুপের ঔষধে সংবেদনশীলতা থাকলে নিষিদ্ধ।',
    contraindicationsEn: 'Hypersensitivity to esomeprazole or PPIs.',
    sideEffectsBn: 'মাথাব্যথা, পেট ফাঁপা বা মৃদু বমি ভাব।',
    sideEffectsEn: 'Headache, mild GI upset, or dizziness.',
    alternatives: [
      {
        brandId: 101,
        brandName: 'Sergel',
        dosageForm: 'Capsule',
        strength: '20 mg',
        manufacturer: 'Healthcare Pharmaceuticals Ltd.',
        unitPrice: 7.0,
      },
    ],
    sameGenericAlternatives: [],
  },
  {
    brandId: 104,
    brandName: 'Seclo',
    genericId: 3,
    genericName: 'Omeprazole',
    categoryKey: 'GASTRIC',
    categoryLabelBn: 'গ্যাস্ট্রিক ও আলসার',
    categoryLabelEn: 'Gastric & Ulcer',
    dosageForm: 'Capsule',
    strength: '20 mg',
    strengthNormalized: '20MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 6.0,
    indication: 'Gastric Acidity & Ulcer',
    indicationDescription:
      'Gastric and duodenal ulcer, GERD, and acid hypersecretion.',
    contraindicationsDescription: 'Hypersensitivity to omeprazole.',
    sideEffectsDescription: 'Headache, abdominal pain, nausea.',
    indicationBn: 'গ্যাস্ট্রিক অ্যাসিডিটি, পেপটিক আলসার ও বুক জ্বালাপোড়ায় ব্যবহৃত হয়।',
    indicationEn: 'Gastric and duodenal ulcer, GERD, and acid hypersecretion.',
    dosageGuideBn: 'খাবারের ৩০ মিনিট আগে ১টি ক্যাপসুল দিনে ১-২ বার (১+০+১)।',
    dosageGuideEn: '1 capsule once or twice daily 30 minutes before meals.',
    contraindicationsBn: 'ওমিপ্রাজল গ্রুপের ঔষধে অ্যালার্জি থাকলে নিষিদ্ধ।',
    contraindicationsEn: 'Hypersensitivity to omeprazole.',
    sideEffectsBn: 'মাথাব্যথা, বমি ভাব বা পেট ফাঁপা।',
    sideEffectsEn: 'Headache, abdominal pain, nausea.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 105,
    brandName: 'Pantonix',
    genericId: 4,
    genericName: 'Pantoprazole',
    categoryKey: 'GASTRIC',
    categoryLabelBn: 'গ্যাস্ট্রিক ও আলসার',
    categoryLabelEn: 'Gastric & Ulcer',
    dosageForm: 'Tablet',
    strength: '20 mg',
    strengthNormalized: '20MG',
    manufacturer: 'Incepta Pharmaceuticals Ltd.',
    unitPrice: 7.0,
    indication: 'Erosive Esophagitis & GERD',
    indicationDescription: 'Proton pump inhibitor for GERD and peptic ulcer.',
    contraindicationsDescription: 'Hypersensitivity to pantoprazole.',
    sideEffectsDescription: 'Mild headache or diarrhea.',
    indicationBn: 'অ্যাসিডিটি, রিফ্লাক্স এবং পেপটিক আলসার প্রতিরোধে ব্যবহৃত হয়।',
    indicationEn: 'Proton pump inhibitor for GERD and peptic ulcer.',
    dosageGuideBn: 'খাবারের ৩০ মিনিট আগে ১+০+১ অথবা ১+০+০।',
    dosageGuideEn: 'Take 30 minutes before breakfast/dinner.',
    contraindicationsBn: 'প্যান্টোপ্রাজল সংবেদনশীলতায় নিষিদ্ধ।',
    contraindicationsEn: 'Hypersensitivity to pantoprazole.',
    sideEffectsBn: 'হালকা মাথাব্যথা বা পেটের অস্বস্তি।',
    sideEffectsEn: 'Mild headache or diarrhea.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 106,
    brandName: 'Finix',
    genericId: 5,
    genericName: 'Rabeprazole Sodium',
    categoryKey: 'GASTRIC',
    categoryLabelBn: 'গ্যাস্ট্রিক ও আলসার',
    categoryLabelEn: 'Gastric & Ulcer',
    dosageForm: 'Tablet',
    strength: '20 mg',
    strengthNormalized: '20MG',
    manufacturer: 'Opsonin Pharma Ltd.',
    unitPrice: 7.0,
    indication: 'GERD & Duodenal Ulcer',
    indicationDescription: 'Fast-acting proton pump inhibitor for acid peptic disease.',
    contraindicationsDescription: 'Hypersensitivity to rabeprazole.',
    sideEffectsDescription: 'Headache, nausea, abdominal pain.',
    indicationBn: 'দ্রুত গ্যাস্ট্রিক অ্যাসিড নিয়ন্ত্রণ ও আলসার নিরাময়ে ব্যবহৃত হয়।',
    indicationEn: 'Fast-acting proton pump inhibitor for acid peptic disease.',
    dosageGuideBn: 'খাবারের আগে ১টি ট্যাবলেট দিনে ১-২ বার।',
    dosageGuideEn: '1 tablet once or twice daily before meals.',
    contraindicationsBn: 'র‍্যাবিপ্রাজল সংবেদনশীলতায় নিষিদ্ধ।',
    contraindicationsEn: 'Hypersensitivity to rabeprazole.',
    sideEffectsBn: 'মাথাব্যথা বা হালকা বমি ভাব।',
    sideEffectsEn: 'Headache, nausea, abdominal pain.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 107,
    brandName: 'Motigut',
    genericId: 6,
    genericName: 'Domperidone',
    categoryKey: 'GASTRIC',
    categoryLabelBn: 'গ্যাস্ট্রিক ও আলসার',
    categoryLabelEn: 'Gastric & Ulcer',
    dosageForm: 'Tablet',
    strength: '10 mg',
    strengthNormalized: '10MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 3.5,
    indication: 'Nausea, Vomiting & Bloating',
    indicationDescription: 'Prokinetic agent for dyspepsia, bloating, nausea, and vomiting.',
    contraindicationsDescription: 'GI hemorrhage, mechanical obstruction, QT prolongation.',
    sideEffectsDescription: 'Dry mouth, transient abdominal cramps.',
    indicationBn: 'বমি ভাব, পেট ফাঁপা ও বদহজম দূর করতে ব্যবহৃত হয়।',
    indicationEn: 'Prokinetic agent for dyspepsia, bloating, nausea, and vomiting.',
    dosageGuideBn: 'খাবারের ১৫-৩০ মিনিট আগে ১+১+১ (দিনে ৩ বার)।',
    dosageGuideEn: '1 tablet 3 times daily (1+1+1) 15–30 minutes before meals.',
    contraindicationsBn: 'হৃদস্পন্দনের অনিয়ম বা অন্ত্রে প্রতিবন্ধকতা থাকলে নিষিদ্ধ।',
    contraindicationsEn: 'GI hemorrhage, mechanical obstruction, QT prolongation.',
    sideEffectsBn: 'মুখ শুকিয়ে যাওয়া বা হালকা মাথাব্যথা।',
    sideEffectsEn: 'Dry mouth, transient abdominal cramps.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 108,
    brandName: 'Omidon',
    genericId: 6,
    genericName: 'Domperidone',
    categoryKey: 'GASTRIC',
    categoryLabelBn: 'গ্যাস্ট্রিক ও আলসার',
    categoryLabelEn: 'Gastric & Ulcer',
    dosageForm: 'Tablet',
    strength: '10 mg',
    strengthNormalized: '10MG',
    manufacturer: 'Incepta Pharmaceuticals Ltd.',
    unitPrice: 3.5,
    indication: 'Dyspepsia, Nausea & Vomiting',
    indicationDescription: 'Relieves delayed gastric emptying, fullness, and nausea.',
    contraindicationsDescription: 'Cardiac conduction intervals prolongation.',
    sideEffectsDescription: 'Dry mouth, headache.',
    indicationBn: 'বমি ভাব, ঢেকুর ওঠা ও পেট ভার হয়ে থাকা কমাতে ব্যবহৃত হয়।',
    indicationEn: 'Relieves delayed gastric emptying, fullness, and nausea.',
    dosageGuideBn: 'খাবারের ১৫-৩০ মিনিট আগে ১+১+১।',
    dosageGuideEn: '1 tablet 15-30 minutes before meals up to 3 times daily.',
    contraindicationsBn: 'গুরুতর হৃদরোগে সতর্কতা প্রয়োজন।',
    contraindicationsEn: 'Cardiac conduction intervals prolongation.',
    sideEffectsBn: 'মুখ শুকিয়ে যাওয়া।',
    sideEffectsEn: 'Dry mouth, headache.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 201,
    brandName: 'Napa',
    genericId: 1,
    genericName: 'Paracetamol',
    categoryKey: 'FEVER_PAIN',
    categoryLabelBn: 'জ্বর ও ব্যথা',
    categoryLabelEn: 'Fever & Pain',
    dosageForm: 'Tablet',
    strength: '500 mg',
    strengthNormalized: '500MG',
    manufacturer: 'Beximco Pharmaceuticals Ltd.',
    unitPrice: 1.2,
    indication: 'Fever & Mild-to-Moderate Pain',
    indicationDescription: 'Analgesic and antipyretic for fever, headache, toothache, and body ache.',
    contraindicationsDescription: 'Severe hepatic impairment; max adult dose 4,000 mg/day.',
    sideEffectsDescription: 'Rare at recommended doses; hepatotoxicity in overdose.',
    indicationBn: 'জ্বর, মাথাব্যথা, দাঁত ব্যথা ও শরীরের সাধারণ ব্যথা কমাতে ব্যবহৃত হয়।',
    indicationEn: 'Analgesic and antipyretic for fever, headache, toothache, and body ache.',
    dosageGuideBn: 'ভরা পেটে ১টি ট্যাবলেট দিনে ৩-৪ বার (১+১+১); ২৪ ঘণ্টায় সর্বোচ্চ ৮টি (৪০০০ মি.গ্রা.)।',
    dosageGuideEn: '1–2 tablets every 6–8 hours after food; max 4,000 mg in 24 hours.',
    contraindicationsBn: 'তীব্র লিভার রোগে সতর্কতা; একসাথে একাধিক প্যারাসিটামল ব্র্যান্ড সেবন করবেন না।',
    contraindicationsEn: 'Severe hepatic impairment; max adult dose 4,000 mg/day.',
    sideEffectsBn: 'নির্ধারিত মাত্রায় পার্শ্বপ্রতিক্রিয়া খুবই কম।',
    sideEffectsEn: 'Rare at recommended doses; hepatotoxicity in overdose.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 202,
    brandName: 'Napa Extend',
    genericId: 1,
    genericName: 'Paracetamol',
    categoryKey: 'FEVER_PAIN',
    categoryLabelBn: 'জ্বর ও ব্যথা',
    categoryLabelEn: 'Fever & Pain',
    dosageForm: 'Tablet',
    strength: '665 mg',
    strengthNormalized: '665MG',
    manufacturer: 'Beximco Pharmaceuticals Ltd.',
    unitPrice: 2.0,
    indication: 'Sustained Fever & Joint/Muscle Pain',
    indicationDescription: 'Extended-release paracetamol 665 mg for longer-lasting fever and osteoarthritis pain relief.',
    contraindicationsDescription: 'Severe hepatic insufficiency; do not crush or chew.',
    sideEffectsDescription: 'Minimal GI upset; liver toxicity if daily limit exceeded.',
    indicationBn: 'দীর্ঘস্থায়ী জ্বর, গিরায় ব্যথা ও মাংসপেশির ব্যথায় ৮ ঘণ্টা পর্যন্ত কার্যকর।',
    indicationEn: 'Extended-release paracetamol 665 mg for longer-lasting fever and pain relief.',
    dosageGuideBn: 'খাবারের পরে ১+০+১ (৮ ঘণ্টা পরপর); ট্যাবলেট না ভেঙে গিলে খাবেন।',
    dosageGuideEn: '1 tablet every 8 hours (1+0+1) after meals; swallow whole.',
    contraindicationsBn: 'লিভারের তীব্র সমস্যায় নিষিদ্ধ; সাধারণ Napa 500-এর সাথে একত্রে খাবেন না।',
    contraindicationsEn: 'Severe hepatic insufficiency; do not combine with other paracetamol products.',
    sideEffectsBn: 'নির্ধারিত মাত্রায় নিরাপদ।',
    sideEffectsEn: 'Minimal GI upset; liver toxicity if daily limit exceeded.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 203,
    brandName: 'Ace',
    genericId: 1,
    genericName: 'Paracetamol',
    categoryKey: 'FEVER_PAIN',
    categoryLabelBn: 'জ্বর ও ব্যথা',
    categoryLabelEn: 'Fever & Pain',
    dosageForm: 'Tablet',
    strength: '500 mg',
    strengthNormalized: '500MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 1.2,
    indication: 'Fever & Pain',
    indicationDescription: 'First-line antipyretic and analgesic (same generic as Napa 500mg).',
    contraindicationsDescription: 'Severe liver disease.',
    sideEffectsDescription: 'Well tolerated at standard doses.',
    indicationBn: 'জ্বর, মাথাব্যথা ও শরীর ব্যথায় ব্যবহৃত হয় (Napa 500mg-এর সমমানের জেনেরিক)।',
    indicationEn: 'First-line antipyretic and analgesic (same generic as Napa 500mg).',
    dosageGuideBn: 'খাবারের পরে ১+১+১ অথবা জ্বর থাকলে ৬ ঘণ্টা পরপর।',
    dosageGuideEn: '1 tablet 3–4 times daily after food.',
    contraindicationsBn: 'লিভারের গুরুতর সমস্যায় সতর্কতা প্রয়োজন।',
    contraindicationsEn: 'Severe liver disease.',
    sideEffectsBn: 'নির্ধারিত মাত্রায় নিরাপদ।',
    sideEffectsEn: 'Well tolerated at standard doses.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 204,
    brandName: 'Ace XR',
    genericId: 1,
    genericName: 'Paracetamol',
    categoryKey: 'FEVER_PAIN',
    categoryLabelBn: 'জ্বর ও ব্যথা',
    categoryLabelEn: 'Fever & Pain',
    dosageForm: 'Tablet',
    strength: '665 mg',
    strengthNormalized: '665MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 2.0,
    indication: 'Extended-Release Fever & Pain Relief',
    indicationDescription: 'Sustained-release 665 mg paracetamol bilayer tablet.',
    contraindicationsDescription: 'Severe hepatic impairment.',
    sideEffectsDescription: 'Rare skin rash or nausea.',
    indicationBn: 'দীর্ঘমেয়াদী জ্বর ও শরীর ব্যথায় ব্যবহৃত হয় (Napa Extend 665-এর সমমানের)।',
    indicationEn: 'Sustained-release 665 mg paracetamol bilayer tablet.',
    dosageGuideBn: 'খাবারের পরে ১+০+১।',
    dosageGuideEn: '1 tablet twice or thrice daily after meals.',
    contraindicationsBn: 'লিভারের সমস্যায় সতর্কতা।',
    contraindicationsEn: 'Severe hepatic impairment.',
    sideEffectsBn: 'খুবই সামান্য।',
    sideEffectsEn: 'Rare skin rash or nausea.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 205,
    brandName: 'Torad',
    genericId: 7,
    genericName: 'Ketorolac Tromethamine',
    categoryKey: 'FEVER_PAIN',
    categoryLabelBn: 'জ্বর ও ব্যথা',
    categoryLabelEn: 'Fever & Pain',
    dosageForm: 'Tablet',
    strength: '10 mg',
    strengthNormalized: '10MG',
    manufacturer: 'Incepta Pharmaceuticals Ltd.',
    unitPrice: 12.0,
    indication: 'Short-Term Acute Severe Pain',
    indicationDescription: 'Potent NSAID for short-term management (max 5 days) of moderate-to-severe acute pain.',
    contraindicationsDescription: 'Renal impairment (high creatinine), active peptic ulcer, asthma, pregnancy.',
    sideEffectsDescription: 'Gastric irritation, GI bleeding risk, elevated serum creatinine.',
    indicationBn: 'তীব্র ব্যথা, দাঁত ব্যথা বা অপারেশন-পরবর্তী ব্যথায় স্বল্পমেয়াদে (৩-৫ দিন) ব্যবহৃত হয়।',
    indicationEn: 'Potent NSAID for short-term management (max 5 days) of moderate-to-severe acute pain.',
    dosageGuideBn: 'অবশ্যই ভরা পেটে ১+০+১ (সর্বোচ্চ ৫ দিনের বেশি খাওয়া নিষেধ)।',
    dosageGuideEn: '1 tablet after meals twice daily for at most 3 to 5 days.',
    contraindicationsBn: 'কিডনি রোগ (ক্রিয়েটিনিন বেশি), পেপটিক আলসার ও অ্যাজমা রোগীদের জন্য ঝুঁকিপূর্ণ।',
    contraindicationsEn: 'Renal impairment (high creatinine), active peptic ulcer, asthma, pregnancy.',
    sideEffectsBn: 'পেটে জ্বালাপোড়া, গ্যাস্ট্রিক আলসার বা কিডনির ওপর চাপ।',
    sideEffectsEn: 'Gastric irritation, GI bleeding risk, elevated serum creatinine.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 206,
    brandName: 'Rolac',
    genericId: 7,
    genericName: 'Ketorolac Tromethamine',
    categoryKey: 'FEVER_PAIN',
    categoryLabelBn: 'জ্বর ও ব্যথা',
    categoryLabelEn: 'Fever & Pain',
    dosageForm: 'Tablet',
    strength: '10 mg',
    strengthNormalized: '10MG',
    manufacturer: 'Renata Limited',
    unitPrice: 12.0,
    indication: 'Acute Severe Pain',
    indicationDescription: 'Short-term NSAID analgesic (same generic as Torad 10mg).',
    contraindicationsDescription: 'CKD/Renal failure, peptic ulcer, NSAID allergy.',
    sideEffectsDescription: 'Dyspepsia, GI ulceration, renal nephrotoxicity.',
    indicationBn: 'তীব্র শরীর বা দাঁতের ব্যথায় স্বল্পমেয়াদে ব্যবহৃত হয়।',
    indicationEn: 'Short-term NSAID analgesic (same generic as Torad 10mg).',
    dosageGuideBn: 'ভরা পেটে ১+০+১ (৩ থেকে ৫ দিন)।',
    dosageGuideEn: 'Take strictly after food for max 5 days.',
    contraindicationsBn: 'কিডনি সমস্যা ও পেপটিক আলসারে নিষিদ্ধ।',
    contraindicationsEn: 'CKD/Renal failure, peptic ulcer, NSAID allergy.',
    sideEffectsBn: 'বুক জ্বালাপোড়া বা পেটে ব্যথা।',
    sideEffectsEn: 'Dyspepsia, GI ulceration, renal nephrotoxicity.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 207,
    brandName: 'Tori',
    genericId: 8,
    genericName: 'Etoricoxib',
    categoryKey: 'FEVER_PAIN',
    categoryLabelBn: 'জ্বর ও ব্যথা',
    categoryLabelEn: 'Fever & Pain',
    dosageForm: 'Tablet',
    strength: '90 mg',
    strengthNormalized: '90MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 14.0,
    indication: 'Arthritis, Gout & Musculoskeletal Pain',
    indicationDescription: 'Selective COX-2 inhibitor for osteoarthritis, rheumatoid arthritis, and acute joint pain.',
    contraindicationsDescription: 'Uncontrolled hypertension, ischemic heart disease, renal dysfunction.',
    sideEffectsDescription: 'Fluid retention, blood pressure elevation, mild GI discomfort.',
    indicationBn: 'বাতের ব্যথা, কোমর ব্যথা ও গিরায় প্রদাহ কমাতে ব্যবহৃত হয়।',
    indicationEn: 'Selective COX-2 inhibitor for osteoarthritis, rheumatoid arthritis, and acute joint pain.',
    dosageGuideBn: 'খাবারের পরে দিনে ১ বার (০+০+১ অথবা ১+০+০)।',
    dosageGuideEn: 'Once daily after meals for the shortest necessary duration.',
    contraindicationsBn: 'অনিয়ন্ত্রিত উচ্চ রক্তচাপ, হৃদরোগ ও কিডনি রোগে সতর্কতা প্রয়োজন।',
    contraindicationsEn: 'Uncontrolled hypertension, ischemic heart disease, renal dysfunction.',
    sideEffectsBn: 'রক্তচাপ বৃদ্ধি বা পায়ে পানি আসা।',
    sideEffectsEn: 'Fluid retention, blood pressure elevation, mild GI discomfort.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 208,
    brandName: 'Napro-A Plus',
    genericId: 9,
    genericName: 'Naproxen + Esomeprazole',
    categoryKey: 'FEVER_PAIN',
    categoryLabelBn: 'জ্বর ও ব্যথা',
    categoryLabelEn: 'Fever & Pain',
    dosageForm: 'Tablet',
    strength: '500 mg + 20 mg',
    strengthNormalized: '500MG+20MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 20.0,
    indication: 'Arthritis & Spine Pain with Gastric Protection',
    indicationDescription: 'Fixed-dose combination of Naproxen 500mg and Esomeprazole 20mg for pain relief with built-in ulcer protection.',
    contraindicationsDescription: 'Severe renal/hepatic disease, third trimester pregnancy.',
    sideEffectsDescription: 'Dizziness, mild dyspepsia.',
    indicationBn: 'বাতের ব্যথা ও মেরুদণ্ডের ব্যথায় ব্যবহৃত হয় (এতে গ্যাস্ট্রিকের ঔষধ Esomeprazole যুক্ত আছে)।',
    indicationEn: 'Fixed-dose combination of Naproxen 500mg and Esomeprazole 20mg for pain relief with built-in ulcer protection.',
    dosageGuideBn: 'খাবারের অন্তত ৩০ মিনিট আগে ১+০+১। আলাদা গ্যাস্ট্রিকের ঔষধের প্রয়োজন নেই।',
    dosageGuideEn: '1 tablet twice daily 30 minutes before meals.',
    contraindicationsBn: 'কিডনি রোগে নিষিদ্ধ; এর সাথে আলাদা Sergel/Maxpro খাওয়ার প্রয়োজন নেই।',
    contraindicationsEn: 'Severe renal/hepatic disease; avoid duplicate PPI therapy.',
    sideEffectsBn: 'হালকা পেট ফাঁপা বা মাথা ঘোরা।',
    sideEffectsEn: 'Dizziness, mild dyspepsia.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 209,
    brandName: 'Tryptin',
    genericId: 10,
    genericName: 'Amitriptyline Hydrochloride',
    categoryKey: 'FEVER_PAIN',
    categoryLabelBn: 'জ্বর ও ব্যথা',
    categoryLabelEn: 'Fever & Pain',
    dosageForm: 'Tablet',
    strength: '10 mg',
    strengthNormalized: '10MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 1.6,
    indication: 'Migraine Prophylaxis & Neuropathic Pain',
    indicationDescription: 'Tricyclic agent commonly prescribed at low dose (10mg HS) in Bangladesh for chronic tension headache, migraine prophylaxis, and nerve pain.',
    contraindicationsDescription: 'Recent myocardial infarction, arrhythmias, narrow-angle glaucoma.',
    sideEffectsDescription: 'Morning drowsiness, dry mouth.',
    indicationBn: 'মাইগ্রেন প্রতিরোধ, স্নায়ুবিক ব্যথা (Neuropathic pain) এবং ঘুমের সমস্যায় রাতে ব্যবহৃত হয়।',
    indicationEn: 'Commonly prescribed at low dose (10mg HS) for migraine prophylaxis and neuropathic pain.',
    dosageGuideBn: 'রাতে ঘুমানোর আগে ১টি ট্যাবলেট (০+০+১)।',
    dosageGuideEn: '1 tablet at bedtime (0+0+1 HS).',
    contraindicationsBn: 'গুরুতর হৃদরোগ বা গ্লুকোমা থাকলে সতর্কতা প্রয়োজন।',
    contraindicationsEn: 'Recent myocardial infarction, arrhythmias, narrow-angle glaucoma.',
    sideEffectsBn: 'ঘুম ঘুম ভাব ও মুখ শুকিয়ে যাওয়া।',
    sideEffectsEn: 'Morning drowsiness, dry mouth.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 301,
    brandName: 'Zimax',
    genericId: 11,
    genericName: 'Azithromycin',
    categoryKey: 'ANTIBIOTIC',
    categoryLabelBn: 'অ্যান্টিবায়োটিক',
    categoryLabelEn: 'Antibiotic',
    dosageForm: 'Tablet',
    strength: '500 mg',
    strengthNormalized: '500MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 35.0,
    indication: 'Respiratory, ENT & Skin Bacterial Infections',
    indicationDescription: 'Macrolide antibiotic for upper/lower respiratory tract, sinus, and skin infections.',
    contraindicationsDescription: 'Macrolide hypersensitivity, history of cholestatic jaundice.',
    sideEffectsDescription: 'Nausea, loose motion, abdominal cramping.',
    indicationBn: 'গলা ব্যথা, টনসিল, শ্বাসতন্ত্র ও ত্বকের ব্যাকটেরিয়াজনিত সংক্রমণে ব্যবহৃত হয়।',
    indicationEn: 'Macrolide antibiotic for upper/lower respiratory tract, sinus, and skin infections.',
    dosageGuideBn: 'দিনে ১টি করে (১+০+০ অথবা ০+১+০) ৩ থেকে ৫ দিন। অ্যান্টিবায়োটিক কোর্স সম্পূর্ণ করুন।',
    dosageGuideEn: '500 mg once daily for 3 to 5 days; complete the full prescribed course.',
    contraindicationsBn: 'অ্যাজিথ্রোমাইসিন অ্যালার্জি বা লিভারের জন্ডিসে নিষিদ্ধ।',
    contraindicationsEn: 'Macrolide hypersensitivity, history of cholestatic jaundice.',
    sideEffectsBn: 'হালকা বমি ভাব বা পাতলা পায়খানা হতে পারে।',
    sideEffectsEn: 'Nausea, loose motion, abdominal cramping.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 302,
    brandName: 'Azithrocin',
    genericId: 11,
    genericName: 'Azithromycin',
    categoryKey: 'ANTIBIOTIC',
    categoryLabelBn: 'অ্যান্টিবায়োটিক',
    categoryLabelEn: 'Antibiotic',
    dosageForm: 'Tablet',
    strength: '500 mg',
    strengthNormalized: '500MG',
    manufacturer: 'Beximco Pharmaceuticals Ltd.',
    unitPrice: 35.0,
    indication: 'Bacterial Infections',
    indicationDescription: 'Broad-spectrum macrolide antibiotic (same generic as Zimax 500mg).',
    contraindicationsDescription: 'Hypersensitivity to azithromycin.',
    sideEffectsDescription: 'Mild diarrhea or abdominal discomfort.',
    indicationBn: 'ব্যাকটেরিয়াজনিত শ্বাসতন্ত্র ও গলার সংক্রমণে ব্যবহৃত হয় (Zimax-এর সমমানের)।',
    indicationEn: 'Broad-spectrum macrolide antibiotic (same generic as Zimax 500mg).',
    dosageGuideBn: 'দিনে ১টি করে ৩-৫ দিন।',
    dosageGuideEn: '1 tablet once daily for 3–5 days.',
    contraindicationsBn: 'ম্যাক্রোলাইড অ্যান্টিবায়োটিকে অ্যালার্জি থাকলে নিষিদ্ধ।',
    contraindicationsEn: 'Hypersensitivity to azithromycin.',
    sideEffectsBn: 'পেটে অস্বস্তি বা পাতলা পায়খানা।',
    sideEffectsEn: 'Mild diarrhea or abdominal discomfort.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 303,
    brandName: 'Azin',
    genericId: 11,
    genericName: 'Azithromycin',
    categoryKey: 'ANTIBIOTIC',
    categoryLabelBn: 'অ্যান্টিবায়োটিক',
    categoryLabelEn: 'Antibiotic',
    dosageForm: 'Tablet',
    strength: '500 mg',
    strengthNormalized: '500MG',
    manufacturer: 'ACME Laboratories Ltd.',
    unitPrice: 35.0,
    indication: 'Respiratory & ENT Infections',
    indicationDescription: 'Macrolide antibiotic (Azithromycin 500mg).',
    contraindicationsDescription: 'Severe hepatic dysfunction.',
    sideEffectsDescription: 'GI upset, nausea.',
    indicationBn: 'শ্বাসতন্ত্র, কান ও গলার সংক্রমণে ব্যবহৃত অ্যান্টিবায়োটিক।',
    indicationEn: 'Macrolide antibiotic (Azithromycin 500mg).',
    dosageGuideBn: 'দিনে ১ বার ৩-৫ দিন।',
    dosageGuideEn: 'Once daily for 3–5 days.',
    contraindicationsBn: 'লিভারের জটিল রোগে সতর্কতা।',
    contraindicationsEn: 'Severe hepatic dysfunction.',
    sideEffectsBn: 'বমি ভাব বা পেট খারাপ।',
    sideEffectsEn: 'GI upset, nausea.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 304,
    brandName: 'Cef-3',
    genericId: 12,
    genericName: 'Cefixime Trihydrate',
    categoryKey: 'ANTIBIOTIC',
    categoryLabelBn: 'অ্যান্টিবায়োটিক',
    categoryLabelEn: 'Antibiotic',
    dosageForm: 'Capsule',
    strength: '200 mg',
    strengthNormalized: '200MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 36.0,
    indication: 'UTI, Typhoid & Respiratory Infections',
    indicationDescription: 'Third-generation oral cephalosporin antibiotic for UTI, enteric fever, and respiratory infections.',
    contraindicationsDescription: 'Cephalosporin or severe penicillin allergy.',
    sideEffectsDescription: 'Loose stools, mild abdominal pain, nausea.',
    indicationBn: 'প্রস্রাবের ইনফেকশন (UTI), টাইফয়েড জ্বর এবং শ্বাসতন্ত্রের সংক্রমণে ব্যবহৃত হয়।',
    indicationEn: 'Third-generation oral cephalosporin antibiotic for UTI, enteric fever, and respiratory infections.',
    dosageGuideBn: 'খাবারের পরে ১+০+১ (দিনে ২ বার) ৭ থেকে ১৪ দিন। পূর্ণ কোর্স সম্পন্ন করুন।',
    dosageGuideEn: '1 capsule twice daily (1+0+1) for 7 to 14 days.',
    contraindicationsBn: 'সেফালোস্পোরিন বা পেনিসিলিন অ্যালার্জি থাকলে চিকিৎসকের পরামর্শ নিন।',
    contraindicationsEn: 'Cephalosporin or severe penicillin allergy.',
    sideEffectsBn: 'পাতলা পায়খানা বা পেটে অস্বস্তি।',
    sideEffectsEn: 'Loose stools, mild abdominal pain, nausea.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 305,
    brandName: 'Kilbac',
    genericId: 13,
    genericName: 'Cefuroxime + Clavulanic Acid',
    categoryKey: 'ANTIBIOTIC',
    categoryLabelBn: 'অ্যান্টিবায়োটিক',
    categoryLabelEn: 'Antibiotic',
    dosageForm: 'Tablet',
    strength: '500 mg',
    strengthNormalized: '500MG',
    manufacturer: 'Incepta Pharmaceuticals Ltd.',
    unitPrice: 55.0,
    indication: 'Sinusitis, Bronchitis, UTI & Skin Infections',
    indicationDescription: 'Second-generation cephalosporin with beta-lactamase inhibitor for resistant bacterial infections.',
    contraindicationsDescription: 'Hypersensitivity to beta-lactam antibiotics.',
    sideEffectsDescription: 'Diarrhea, nausea, candidiasis.',
    indicationBn: 'সাইনুসাইটিস, ব্রংকাইটিস, প্রস্রাবের সংক্রমণ ও ক্ষতের ইনফেকশনে ব্যবহৃত হয়।',
    indicationEn: 'Second-generation cephalosporin with beta-lactamase inhibitor for bacterial infections.',
    dosageGuideBn: 'খাবারের পরে ১+০+১ (দিনে ২ বার) ৫-৭ দিন।',
    dosageGuideEn: '1 tablet twice daily after meals for 5–7 days.',
    contraindicationsBn: 'পেনিসিলিন বা সেফালোস্পোরিন অ্যালার্জিতে নিষিদ্ধ।',
    contraindicationsEn: 'Hypersensitivity to beta-lactam antibiotics.',
    sideEffectsBn: 'পাতলা পায়খানা বা বমি ভাব।',
    sideEffectsEn: 'Diarrhea, nausea, candidiasis.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 306,
    brandName: 'Fluga',
    genericId: 14,
    genericName: 'Fluconazole',
    categoryKey: 'ANTIBIOTIC',
    categoryLabelBn: 'অ্যান্টিবায়োটিক',
    categoryLabelEn: 'Antibiotic',
    dosageForm: 'Capsule',
    strength: '150 mg',
    strengthNormalized: '150MG',
    manufacturer: 'Healthcare Pharmaceuticals Ltd.',
    unitPrice: 23.0,
    indication: 'Fungal & Candidal Infections',
    indicationDescription: 'Systemic triazole antifungal for mucosal and cutaneous fungal infections.',
    contraindicationsDescription: 'Severe hepatic impairment, pregnancy.',
    sideEffectsDescription: 'Nausea, headache, mild liver enzyme elevation.',
    indicationBn: 'ছত্রাকজনিত সংক্রমণ (Fungal infection) ও দাদ নিরাময়ে ব্যবহৃত হয়।',
    indicationEn: 'Systemic triazole antifungal for mucosal and cutaneous fungal infections.',
    dosageGuideBn: 'চিকিৎসকের পরামর্শ অনুযায়ী একক ডোজ অথবা সপ্তাহে ১টি।',
    dosageGuideEn: 'Single dose or weekly as directed by physician.',
    contraindicationsBn: 'গর্ভাবস্থা ও লিভারের গুরুতর রোগে নিষিদ্ধ।',
    contraindicationsEn: 'Severe hepatic impairment, pregnancy.',
    sideEffectsBn: 'বমি ভাব বা মাথাব্যথা।',
    sideEffectsEn: 'Nausea, headache, mild liver enzyme elevation.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 401,
    brandName: 'Monas',
    genericId: 15,
    genericName: 'Montelukast Sodium',
    categoryKey: 'ALLERGY_ASTHMA',
    categoryLabelBn: 'অ্যালার্জি ও ঠান্ডা',
    categoryLabelEn: 'Allergy & Asthma',
    dosageForm: 'Tablet',
    strength: '10 mg',
    strengthNormalized: '10MG',
    manufacturer: 'ACME Laboratories Ltd.',
    unitPrice: 16.0,
    indication: 'Asthma Prophylaxis & Allergic Rhinitis',
    indicationDescription: 'Leukotriene receptor antagonist for chronic asthma maintenance and seasonal allergic rhinitis.',
    contraindicationsDescription: 'Not for acute asthma attack relief; monitor mood changes.',
    sideEffectsDescription: 'Headache, vivid dreams, mild drowsiness.',
    indicationBn: 'অ্যাজমা (শ্বাসকষ্ট) প্রতিরোধ, দীর্ঘমেয়াদী কাশি ও অ্যালার্জিক সর্দি নিয়ন্ত্রণে ব্যবহৃত হয়।',
    indicationEn: 'Leukotriene receptor antagonist for chronic asthma maintenance and allergic rhinitis.',
    dosageGuideBn: 'প্রতিদিন রাতে ১টি ট্যাবলেট (০+০+১)।',
    dosageGuideEn: '1 tablet (10 mg) once daily in the evening (0+0+1).',
    contraindicationsBn: 'হঠাৎ তীব্র শ্বাসকষ্টের ইনহেলারের বিকল্প নয়।',
    contraindicationsEn: 'Not for acute asthma attack relief; monitor mood changes.',
    sideEffectsBn: 'মাথাব্যথা বা ঘুমের তারতম্য।',
    sideEffectsEn: 'Headache, vivid dreams, mild drowsiness.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 402,
    brandName: 'M-Kast',
    genericId: 15,
    genericName: 'Montelukast Sodium',
    categoryKey: 'ALLERGY_ASTHMA',
    categoryLabelBn: 'অ্যালার্জি ও ঠান্ডা',
    categoryLabelEn: 'Allergy & Asthma',
    dosageForm: 'Tablet',
    strength: '10 mg',
    strengthNormalized: '10MG',
    manufacturer: 'Drug International Ltd.',
    unitPrice: 15.0,
    indication: 'Asthma & Allergic Rhinitis',
    indicationDescription: 'Montelukast 10mg tablet (same generic as Monas 10mg).',
    contraindicationsDescription: 'Hypersensitivity to montelukast.',
    sideEffectsDescription: 'Mild headache or upper respiratory symptoms.',
    indicationBn: 'অ্যাজমা ও অ্যালার্জিজনিত সর্দি-কাশিতে রাতে ব্যবহৃত হয় (Monas 10-এর সমমানের)।',
    indicationEn: 'Montelukast 10mg tablet (same generic as Monas 10mg).',
    dosageGuideBn: 'রাতে ১টি ট্যাবলেট (০+০+১)।',
    dosageGuideEn: '1 tablet every night (0+0+1).',
    contraindicationsBn: 'মন্টেলুকাস্ট সংবেদনশীলতায় নিষিদ্ধ।',
    contraindicationsEn: 'Hypersensitivity to montelukast.',
    sideEffectsBn: 'হালকা মাথাব্যথা।',
    sideEffectsEn: 'Mild headache or upper respiratory symptoms.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 403,
    brandName: 'Fexo',
    genericId: 16,
    genericName: 'Fexofenadine Hydrochloride',
    categoryKey: 'ALLERGY_ASTHMA',
    categoryLabelBn: 'অ্যালার্জি ও ঠান্ডা',
    categoryLabelEn: 'Allergy & Asthma',
    dosageForm: 'Tablet',
    strength: '120 mg',
    strengthNormalized: '120MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 9.0,
    indication: 'Allergic Rhinitis, Sneezing & Urticaria',
    indicationDescription: 'Non-sedating second-generation antihistamine for seasonal allergies and hives.',
    contraindicationsDescription: 'Avoid taking with fruit juice (reduces absorption).',
    sideEffectsDescription: 'Minimal sedation, rare headache.',
    indicationBn: 'সর্দি, হাঁচি, নাক দিয়ে পানি পড়া ও ত্বকের অ্যালার্জি কমাতে ব্যবহৃত হয় (ঘুম পায় না)।',
    indicationEn: 'Non-sedating second-generation antihistamine for seasonal allergies and hives.',
    dosageGuideBn: 'দিনে ১টি ট্যাবলেট (০+০+১ অথবা ১+০+০) পানির সাথে।',
    dosageGuideEn: '1 tablet once daily with water.',
    contraindicationsBn: 'ফলের রসের সাথে সেবন করবেন না (কার্যকারিতা কমে যায়)।',
    contraindicationsEn: 'Avoid taking with fruit juice (reduces absorption).',
    sideEffectsBn: 'সাধারণত তন্দ্রাভাব হয় না।',
    sideEffectsEn: 'Minimal sedation, rare headache.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 404,
    brandName: 'Alatrol',
    genericId: 17,
    genericName: 'Cetirizine Dihydrochloride',
    categoryKey: 'ALLERGY_ASTHMA',
    categoryLabelBn: 'অ্যালার্জি ও ঠান্ডা',
    categoryLabelEn: 'Allergy & Asthma',
    dosageForm: 'Tablet',
    strength: '10 mg',
    strengthNormalized: '10MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 3.5,
    indication: 'Allergy, Itching & Cold',
    indicationDescription: 'Antihistamine for allergic rhinitis, chronic urticaria, and skin itching.',
    contraindicationsDescription: 'Severe renal impairment requires dose reduction.',
    sideEffectsDescription: 'Mild drowsiness, dry mouth.',
    indicationBn: 'অ্যালার্জি, চুলকানি, হাঁচি ও ঠান্ডা-সর্দিতে ব্যবহৃত হয়।',
    indicationEn: 'Antihistamine for allergic rhinitis, chronic urticaria, and skin itching.',
    dosageGuideBn: 'রাতে ১টি ট্যাবলেট (০+০+১)।',
    dosageGuideEn: '1 tablet once daily at night (0+0+1).',
    contraindicationsBn: 'গাড়ি চালানোর আগে সতর্কতা কারণ হালকা ঘুম ভাব হতে পারে।',
    contraindicationsEn: 'May cause mild drowsiness; caution when driving.',
    sideEffectsBn: 'হালকা তন্দ্রাভাব ও মুখ শুকিয়ে যাওয়া।',
    sideEffectsEn: 'Mild drowsiness, dry mouth.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 405,
    brandName: 'Tofen',
    genericId: 18,
    genericName: 'Ketotifen Fumarate',
    categoryKey: 'ALLERGY_ASTHMA',
    categoryLabelBn: 'অ্যালার্জি ও ঠান্ডা',
    categoryLabelEn: 'Allergy & Asthma',
    dosageForm: 'Tablet',
    strength: '1 mg',
    strengthNormalized: '1MG',
    manufacturer: 'Beximco Pharmaceuticals Ltd.',
    unitPrice: 2.5,
    indication: 'Allergic Cough & Asthma Prevention',
    indicationDescription: 'Mast cell stabilizer and antihistamine for allergic bronchitis and chronic cough.',
    contraindicationsDescription: 'Avoid alcohol or sedatives.',
    sideEffectsDescription: 'Sedation during initial days, dry mouth.',
    indicationBn: 'অ্যালার্জিজনিত খুসখুসে কাশি ও শ্বাসকষ্ট প্রতিরোধে ব্যবহৃত হয়।',
    indicationEn: 'Mast cell stabilizer and antihistamine for allergic bronchitis and chronic cough.',
    dosageGuideBn: 'রাতে খাবারের পরে ১টি ট্যাবলেট (০+০+১)।',
    dosageGuideEn: '1 mg once or twice daily with evening meal.',
    contraindicationsBn: 'প্রথম কয়েক দিন ঘুম ঘুম ভাব হতে পারে।',
    contraindicationsEn: 'May cause initial drowsiness.',
    sideEffectsBn: 'তন্দ্রাভাব বা মুখ শুষ্কতা।',
    sideEffectsEn: 'Sedation during initial days, dry mouth.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 501,
    brandName: 'Bizoran',
    genericId: 19,
    genericName: 'Amlodipine + Olmesartan Medoxomil',
    categoryKey: 'HIGH_BP',
    categoryLabelBn: 'প্রেসার ও হার্ট',
    categoryLabelEn: 'Cardiac & BP',
    dosageForm: 'Tablet',
    strength: '5 mg + 20 mg',
    strengthNormalized: '5MG+20MG',
    manufacturer: 'Beximco Pharmaceuticals Ltd.',
    unitPrice: 16.0,
    indication: 'Hypertension (High Blood Pressure)',
    indicationDescription: 'Combination calcium channel blocker and ARB for uncontrolled essential hypertension.',
    contraindicationsDescription: 'Pregnancy (Category D/X), severe hypotension, bilateral renal artery stenosis.',
    sideEffectsDescription: 'Peripheral ankle edema, dizziness.',
    indicationBn: 'উচ্চ রক্তচাপ (High BP) নিয়ন্ত্রণে ব্যবহৃত অত্যন্ত কার্যকর কম্বিনেশন ঔষধ।',
    indicationEn: 'Combination calcium channel blocker and ARB for essential hypertension.',
    dosageGuideBn: 'প্রতিদিন নির্দিষ্ট সময়ে ১টি ট্যাবলেট (১+০+০ অথবা ০+০+১) চলবে। ডাক্তারের পরামর্শ ছাড়া বন্ধ করবেন না।',
    dosageGuideEn: '1 tablet once daily continuously; do not stop abruptly.',
    contraindicationsBn: 'গর্ভাবস্থায় সম্পূর্ণ নিষিদ্ধ।',
    contraindicationsEn: 'Strictly contraindicated in pregnancy.',
    sideEffectsBn: 'পায়ের গোড়ালিতে হালকা পানি আসা বা মাথা ঘোরা।',
    sideEffectsEn: 'Peripheral ankle edema, dizziness.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 502,
    brandName: 'Camlosart',
    genericId: 19,
    genericName: 'Amlodipine + Olmesartan Medoxomil',
    categoryKey: 'HIGH_BP',
    categoryLabelBn: 'প্রেসার ও হার্ট',
    categoryLabelEn: 'Cardiac & BP',
    dosageForm: 'Tablet',
    strength: '5 mg + 20 mg',
    strengthNormalized: '5MG+20MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 16.0,
    indication: 'Hypertension (High Blood Pressure)',
    indicationDescription: 'Antihypertensive combination (same generic & strength as Bizoran 5/20).',
    contraindicationsDescription: 'Pregnancy, severe hepatic or biliary obstruction.',
    sideEffectsDescription: 'Mild dizziness or ankle swelling.',
    indicationBn: 'উচ্চ রক্তচাপ নিয়ন্ত্রণে ব্যবহৃত হয় (Bizoran 5/20-এর সমমানের জেনেরিক)।',
    indicationEn: 'Antihypertensive combination (same generic & strength as Bizoran 5/20).',
    dosageGuideBn: 'দিনে ১টি ট্যাবলেট নিয়মিত চলবে।',
    dosageGuideEn: '1 tablet once daily.',
    contraindicationsBn: 'গর্ভাবস্থায় নিষিদ্ধ।',
    contraindicationsEn: 'Pregnancy, severe hepatic or biliary obstruction.',
    sideEffectsBn: 'মাথা ঘোরা বা পা ফোলা।',
    sideEffectsEn: 'Mild dizziness or ankle swelling.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 503,
    brandName: 'Bislol',
    genericId: 20,
    genericName: 'Bisoprolol Fumarate',
    categoryKey: 'HIGH_BP',
    categoryLabelBn: 'প্রেসার ও হার্ট',
    categoryLabelEn: 'Cardiac & BP',
    dosageForm: 'Tablet',
    strength: '2.5 mg',
    strengthNormalized: '2.5MG',
    manufacturer: 'Beximco Pharmaceuticals Ltd.',
    unitPrice: 6.0,
    indication: 'Hypertension, Tachycardia & Heart Failure',
    indicationDescription: 'Cardioselective beta-1 blocker for hypertension, angina, and fast heart rate.',
    contraindicationsDescription: 'Severe bradycardia, decompensated heart failure, severe asthma.',
    sideEffectsDescription: 'Fatigue, slow pulse, cold extremities.',
    indicationBn: 'উচ্চ রক্তচাপ, বুক ধড়ফড়ানি ও হৃদরোগ নিয়ন্ত্রণে ব্যবহৃত হয়।',
    indicationEn: 'Cardioselective beta-1 blocker for hypertension, angina, and fast heart rate.',
    dosageGuideBn: 'সকালে ১টি ট্যাবলেট (১+০+০) চলবে। হঠাৎ বন্ধ করবেন না।',
    dosageGuideEn: '1 tablet once daily in the morning; do not discontinue abruptly.',
    contraindicationsBn: 'তীব্র শ্বাসকষ্ট (Asthma) বা পালস খুব কম থাকলে সতর্কতা প্রয়োজন।',
    contraindicationsEn: 'Severe bradycardia, severe asthma.',
    sideEffectsBn: 'ক্লান্তি ভাব বা হাত-পা ঠান্ডা লাগা।',
    sideEffectsEn: 'Fatigue, slow pulse, cold extremities.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 601,
    brandName: 'Comet',
    genericId: 21,
    genericName: 'Metformin Hydrochloride',
    categoryKey: 'DIABETES',
    categoryLabelBn: 'ডায়াবেটিস',
    categoryLabelEn: 'Diabetes',
    dosageForm: 'Tablet',
    strength: '500 mg',
    strengthNormalized: '500MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 4.5,
    indication: 'Type 2 Diabetes Mellitus',
    indicationDescription: 'First-line biguanide oral antidiabetic that improves insulin sensitivity without causing hypoglycemia alone.',
    contraindicationsDescription: 'Severe renal impairment (eGFR < 30 mL/min), metabolic acidosis.',
    sideEffectsDescription: 'Metallic taste, mild GI upset if taken on empty stomach.',
    indicationBn: 'টাইপ-২ ডায়াবেটিস (রক্তের সুগার) নিয়ন্ত্রণে ব্যবহৃত প্রথম সারির ঔষধ।',
    indicationEn: 'First-line biguanide oral antidiabetic for Type 2 Diabetes Mellitus.',
    dosageGuideBn: 'ভরা পেটে (খাবারের সাথে বা পরপরই) ০+০+১ অথবা ১+০+১ চলবে।',
    dosageGuideEn: 'Take with or immediately after meals (0+0+1 or 1+0+1).',
    contraindicationsBn: 'কিডনির তীব্র সমস্যায় (ক্রিয়েটিনিন অনেক বেশি হলে) চিকিৎসকের পরামর্শ নিন।',
    contraindicationsEn: 'Severe renal impairment (eGFR < 30 mL/min), metabolic acidosis.',
    sideEffectsBn: 'খালি পেটে খেলে বমি ভাব বা পেট খারাপ হতে পারে।',
    sideEffectsEn: 'Metallic taste, mild GI upset if taken on empty stomach.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 602,
    brandName: 'Secrin',
    genericId: 22,
    genericName: 'Glimepiride',
    categoryKey: 'DIABETES',
    categoryLabelBn: 'ডায়াবেটিস',
    categoryLabelEn: 'Diabetes',
    dosageForm: 'Tablet',
    strength: '2 mg',
    strengthNormalized: '2MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 7.0,
    indication: 'Type 2 Diabetes Mellitus',
    indicationDescription: 'Sulfonylurea insulin secretagogue for Type 2 Diabetes (LASA alert: do not confuse with Seclo 20 gastric capsule).',
    contraindicationsDescription: 'Type 1 diabetes, ketoacidosis, severe renal/hepatic dysfunction.',
    sideEffectsDescription: 'Hypoglycemia (sweating, dizziness) if meal is skipped after taking.',
    indicationBn: 'টাইপ-২ ডায়াবেটিস নিয়ন্ত্রণে ব্যবহৃত হয় (সতর্কতা: গ্যাস্ট্রিকের Seclo 20-এর সাথে গুলিয়ে ফেলবেন না)।',
    indicationEn: 'Sulfonylurea for Type 2 Diabetes (do not confuse with Seclo 20 gastric capsule).',
    dosageGuideBn: 'সকালের প্রধান খাবারের ঠিক আগে ১+০+০। ঔষধ খেয়ে কখনোই খাবার বাদ দেবেন না।',
    dosageGuideEn: 'Take immediately before breakfast (1+0+0); never skip a meal after dosing.',
    contraindicationsBn: 'খাবার না খেয়ে এই ঔষধ খেলে সুগার কমে মাথা ঘুরে পড়ার (Hypoglycemia) ঝুঁকি থাকে।',
    contraindicationsEn: 'Risk of hypoglycemia if meals are skipped.',
    sideEffectsBn: 'অতিরিক্ত ঘাম বা মাথা ঘোরা (সুগার কমে গেলে চিনি/মিষ্টি খাবেন)।',
    sideEffectsEn: 'Hypoglycemia (sweating, dizziness) if meal is skipped.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
  {
    brandId: 603,
    brandName: 'Amaryl',
    genericId: 22,
    genericName: 'Glimepiride',
    categoryKey: 'DIABETES',
    categoryLabelBn: 'ডায়াবেটিস',
    categoryLabelEn: 'Diabetes',
    dosageForm: 'Tablet',
    strength: '2 mg',
    strengthNormalized: '2MG',
    manufacturer: 'Sanofi Bangladesh Ltd.',
    unitPrice: 12.0,
    indication: 'Type 2 Diabetes Mellitus',
    indicationDescription: 'Glimepiride 2 mg tablet for glycemic control in Type 2 Diabetes (same generic as Secrin 2mg).',
    contraindicationsDescription: 'Hypersensitivity to sulfonylureas, pregnancy.',
    sideEffectsDescription: 'Hypoglycemia if meals are delayed.',
    indicationBn: 'ডায়াবেটিস নিয়ন্ত্রণে ব্যবহৃত হয় (Secrin 2mg-এর সমমানের জেনেরিক)।',
    indicationEn: 'Glimepiride 2 mg tablet for glycemic control in Type 2 Diabetes.',
    dosageGuideBn: 'সকালের নাস্তার ঠিক আগে ১+০+০ চলবে।',
    dosageGuideEn: 'Once daily immediately before breakfast.',
    contraindicationsBn: 'ঔষধ সেবনের পর খাবার দেরি করবেন না।',
    contraindicationsEn: 'Do not delay meals after taking.',
    sideEffectsBn: 'রক্তের সুগার কমে যাওয়া (Hypoglycemia)।',
    sideEffectsEn: 'Hypoglycemia if meals are delayed.',
    alternatives: [],
    sameGenericAlternatives: [],
  },
];

// Populate sameGenericAlternatives automatically across pre-seeded items
for (const med of PRE_SEEDED_BD_MEDICINES) {
  const alts = PRE_SEEDED_BD_MEDICINES.filter(
    (other) =>
      other.genericName === med.genericName && other.brandId !== med.brandId
  ).map((other) => ({
    brandId: other.brandId,
    brandName: other.brandName,
    dosageForm: other.dosageForm,
    strength: other.strength,
    manufacturer: other.manufacturer,
    unitPrice: other.unitPrice,
  }));
  med.alternatives = alts;
  med.sameGenericAlternatives = alts;
}

// In-memory mirror for environments without window.indexedDB (SSR / Node tests)
const memoryMedicinesMap = new Map<number, OfflineMedicineRecord>();
const memoryVerdictsMap = new Map<string, OfflineVerdictRecord>();

for (const seed of PRE_SEEDED_BD_MEDICINES) {
  memoryMedicinesMap.set(seed.brandId, seed);
}

function normalizeMedicineRecord(raw: any): OfflineMedicineRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const brandId = Number(raw.brandId);
  if (!Number.isFinite(brandId)) return null;

  const unitPriceNum =
    typeof raw.unitPrice === 'number'
      ? raw.unitPrice
      : Number.parseFloat(String(raw.unitPrice || '5')) || 5.0;

  const alts = Array.isArray(raw.sameGenericAlternatives)
    ? raw.sameGenericAlternatives
    : Array.isArray(raw.alternatives)
      ? raw.alternatives
      : [];

  return {
    brandId,
    brandName: String(raw.brandName || ''),
    genericId: Number(raw.genericId) || 0,
    genericName: String(raw.genericName || ''),
    categoryKey: raw.categoryKey || 'GASTRIC',
    categoryLabelBn: String(raw.categoryLabelBn || 'সাধারণ ঔষধ'),
    categoryLabelEn: String(raw.categoryLabelEn || 'Medicine'),
    strength: String(raw.strength || ''),
    strengthNormalized: String(raw.strengthNormalized || raw.strength || '').toUpperCase(),
    dosageForm: String(raw.dosageForm || 'Tablet'),
    manufacturer: String(raw.manufacturer || 'Bangladesh Pharma'),
    unitPrice: unitPriceNum,
    indication: String(
      raw.indication || raw.indicationEn || raw.indicationBn || ''
    ),
    indicationDescription: String(
      raw.indicationDescription || raw.indicationEn || raw.indicationBn || ''
    ),
    contraindicationsDescription: String(
      raw.contraindicationsDescription ||
        raw.contraindicationsEn ||
        raw.contraindicationsBn ||
        ''
    ),
    sideEffectsDescription: String(
      raw.sideEffectsDescription || raw.sideEffectsEn || raw.sideEffectsBn || ''
    ),
    indicationBn: String(
      raw.indicationBn || raw.indicationDescription || raw.indication || ''
    ),
    indicationEn: String(
      raw.indicationEn || raw.indicationDescription || raw.indication || ''
    ),
    dosageGuideBn: String(
      raw.dosageGuideBn || 'চিকিৎসকের পরামর্শ অনুযায়ী সেব্য।'
    ),
    dosageGuideEn: String(
      raw.dosageGuideEn || 'Take as directed by your physician.'
    ),
    contraindicationsBn: String(
      raw.contraindicationsBn || raw.contraindicationsDescription || ''
    ),
    contraindicationsEn: String(
      raw.contraindicationsEn || raw.contraindicationsDescription || ''
    ),
    sideEffectsBn: String(
      raw.sideEffectsBn || raw.sideEffectsDescription || ''
    ),
    sideEffectsEn: String(
      raw.sideEffectsEn || raw.sideEffectsDescription || ''
    ),
    alternatives: alts,
    sameGenericAlternatives: alts,
  };
}

/**
 * Ensures any saved `VerificationResponse` also has the `ClinicalAuditResponse` fields
 * (`auditItems`, `overallSafetyVerdict`, `patientSummaryBn`, etc.) so `VerdictDashboard`
 * renders the full 1+0+1 schedule and off-label notes in 0ms offline.
 */
export function ensureUnifiedAuditResponse(
  raw: VerificationResponse & Partial<ClinicalAuditResponse>
): VerificationResponse & ClinicalAuditResponse {
  if (Array.isArray(raw.auditItems) && raw.overallSafetyVerdict) {
    return raw as VerificationResponse & ClinicalAuditResponse;
  }

  const auditedMeds = Array.isArray(raw.auditedMedicines)
    ? raw.auditedMedicines
    : [];

  const mappedItems: DispensingAuditItem[] = auditedMeds.map((item: any) => {
    // If already in DispensingAuditItem format, return as-is
    if (item && item.schedule && typeof item.schedule.morning === 'number') {
      return item as DispensingAuditItem;
    }

    const dbMatch = item?.dbDispensed || item?.dbPrescribed;
    const morningNum = Number.parseInt(item?.schedule?.morning || '0', 10) || 0;
    const noonNum = Number.parseInt(item?.schedule?.noon || '0', 10) || 0;
    const nightNum = Number.parseInt(item?.schedule?.night || '0', 10) || 0;

    return {
      id: item?.id || `med-${Math.random().toString(36).slice(2, 7)}`,
      status:
        item?.status === 'MATCH_EXACT'
          ? 'EXACT_MATCH'
          : item?.status === 'SAFE_BRAND_SWAP'
            ? 'SAFE_BRAND_SWAP'
            : item?.status === 'DOSAGE_MISMATCH'
              ? 'DOSAGE_MISMATCH'
              : item?.status === 'WRONG_DRUG_LASA'
                ? 'WRONG_GENERIC'
                : item?.status === 'CLINICAL_CONTRAINDICATION' ||
                    item?.status === 'DUPLICATE_GENERIC'
                  ? 'PATIENT_CONTRAINDICATION'
                  : 'PRESCRIPTION_ONLY_VERIFIED',
      verdictTitleBn: item?.headlineBn || item?.verdictTitleBn || '',
      verdictTitleEn: item?.headlineEn || item?.verdictTitleEn || '',
      explanationBn: item?.explanationBn || '',
      explanationEn: item?.explanationEn || '',
      prescribed: item?.prescribed
        ? {
            brandName:
              item?.dbPrescribed?.brandName ||
              item?.prescribed?.brandNameRaw ||
              item?.prescribed?.brandName ||
              '',
            genericName:
              item?.dbPrescribed?.genericName ||
              item?.prescribed?.genericHint ||
              item?.prescribed?.genericName ||
              'Generic',
            strength:
              item?.dbPrescribed?.strength ||
              item?.prescribed?.strengthRaw ||
              item?.prescribed?.strength,
            dosageForm:
              item?.dbPrescribed?.dosageForm || item?.prescribed?.dosageForm,
            dosageSchedule: `${morningNum}+${noonNum}+${nightNum}`,
            mealInstruction: item?.schedule?.mealInstructionBn,
            duration: item?.schedule?.durationText,
          }
        : null,
      dispensed: item?.dispensed
        ? {
            brandName:
              item?.dbDispensed?.brandName ||
              item?.dispensed?.brandNameOnStrip ||
              item?.dispensed?.brandName ||
              '',
            genericName:
              item?.dbDispensed?.genericName ||
              item?.dispensed?.genericNamePrintedOnStrip ||
              item?.dispensed?.genericName ||
              'Generic',
            strength:
              item?.dbDispensed?.strength ||
              item?.dispensed?.strengthOnStrip ||
              item?.dispensed?.strength,
            dosageForm:
              item?.dbDispensed?.dosageForm ||
              item?.dispensed?.dosageFormOnStrip ||
              item?.dispensed?.dosageForm,
            manufacturer:
              item?.dbDispensed?.manufacturer ||
              item?.dispensed?.manufacturerOnStrip ||
              item?.dispensed?.manufacturer,
          }
        : null,
      canonicalGenericName: dbMatch?.genericName || 'Generic Medicine',
      schedule: {
        morning: morningNum,
        noon: noonNum,
        night: nightNum,
        rawNotation: `${morningNum}+${noonNum}+${nightNum}`,
        mealTiming:
          item?.prescribed?.mealTiming === 'before_meal'
            ? 'BEFORE_MEAL'
            : item?.prescribed?.mealTiming === 'after_meal'
              ? 'AFTER_MEAL'
              : 'ANYTIME',
        durationText: item?.schedule?.durationText,
        instructionsBn: item?.schedule?.mealInstructionBn,
      },
      offLabelNoteBn: item?.offLabelNoteBn,
      offLabelNoteEn: item?.offLabelNoteEn,
      contraindicationAlerts: [],
    };
  });

  const verdictLevel = raw.verdictLevel || 'SAFE_GREEN';

  return {
    ...raw,
    detectedMode: raw.detectedMode || raw.scenarioMode || 'DISPENSING_CHECK',
    overallStatus:
      raw.overallStatus ||
      (verdictLevel === 'DANGER_ROSE'
        ? 'DANGER_ALERT'
        : verdictLevel === 'CAUTION_AMBER'
          ? 'CAUTION_NEEDED'
          : 'ALL_SAFE'),
    overallSafetyVerdict:
      raw.overallSafetyVerdict ||
      (verdictLevel === 'DANGER_ROSE'
        ? 'HIGH_RISK_ALERT'
        : verdictLevel === 'CAUTION_AMBER'
          ? 'NEEDS_DOCTOR_REVIEW'
          : 'ALL_CLEAR'),
    overallTitleBn: raw.overallTitleBn || raw.verdictTitleBn || 'ঔষধ যাচাই রিপোর্ট',
    overallTitleEn:
      raw.overallTitleEn || raw.verdictTitleEn || 'Medicine Verification Report',
    overallSummaryBn: raw.overallSummaryBn || raw.verdictSummaryBn || '',
    overallSummaryEn: raw.overallSummaryEn || raw.verdictSummaryEn || '',
    patientSummaryBn: raw.patientSummaryBn || raw.verdictSummaryBn || '',
    patientSummaryEn: raw.patientSummaryEn || raw.verdictSummaryEn || '',
    auditItems: mappedItems,
    auditedMedicines: mappedItems as any,
    questionsForDoctor: raw.questionsForDoctor || [],
  };
}

/**
 * Opens `kurenix_offline_db` (version 1) in browser `indexedDB`, creating
 * `medicines_store` (keyPath: `brandId`) and `verdicts_store` (keyPath: `id`)
 * and pre-seeding the top 30 Bangladeshi medicines on upgrade.
 */
function openOfflineDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(
        OFFLINE_DB_NAME,
        OFFLINE_DB_VERSION
      );

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(MEDICINES_STORE_NAME)) {
          const medStore = db.createObjectStore(MEDICINES_STORE_NAME, {
            keyPath: 'brandId',
          });
          for (const seed of PRE_SEEDED_BD_MEDICINES) {
            medStore.put(seed);
          }
        }
        if (!db.objectStoreNames.contains(VERDICTS_STORE_NAME)) {
          db.createObjectStore(VERDICTS_STORE_NAME, {
            keyPath: 'id',
          });
        }
        if (!db.objectStoreNames.contains(PROFILES_STORE_NAME)) {
          db.createObjectStore(PROFILES_STORE_NAME, {
            keyPath: 'id',
          });
        }
        if (!db.objectStoreNames.contains(CASE_SHEETS_STORE_NAME)) {
          db.createObjectStore(CASE_SHEETS_STORE_NAME, {
            keyPath: 'id',
          });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });
}

/**
 * Caches a batch of Bangladeshi medicine objects into `medicines_store` (keyPath: `brandId`).
 */
export async function cacheMedicinesBatch(items: any[]): Promise<void> {
  if (!Array.isArray(items) || items.length === 0) return;

  const normalizedBatch: OfflineMedicineRecord[] = [];
  for (const raw of items) {
    const norm = normalizeMedicineRecord(raw);
    if (norm) {
      normalizedBatch.push(norm);
      memoryMedicinesMap.set(norm.brandId, norm);
    }
  }

  if (normalizedBatch.length === 0) return;

  const db = await openOfflineDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(MEDICINES_STORE_NAME, 'readwrite');
      const store = tx.objectStore(MEDICINES_STORE_NAME);
      for (const item of normalizedBatch) {
        store.put(item);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/**
 * Searches `medicines_store` (including the 30+ pre-seeded Bangladeshi emergency/common medicines)
 * by brand name, generic name, strength, or indication, filtered by optional category.
 */
export async function searchOfflineMedicines(
  query: string,
  category?: string
): Promise<OfflineMedicineRecord[]> {
  let allMedicines: OfflineMedicineRecord[] = [];
  const db = await openOfflineDatabase();

  if (db) {
    allMedicines = await new Promise<OfflineMedicineRecord[]>((resolve) => {
      try {
        const tx = db.transaction(MEDICINES_STORE_NAME, 'readonly');
        const store = tx.objectStore(MEDICINES_STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? req.result : [];
          db.close();
          resolve(rows);
        };
        req.onerror = () => {
          db.close();
          resolve([]);
        };
      } catch {
        db.close();
        resolve([]);
      }
    });
  }

  // Merge with pre-seeded and in-memory medicines so the 30+ emergency medicines are always present
  const mergedMap = new Map<number, OfflineMedicineRecord>();
  for (const seed of PRE_SEEDED_BD_MEDICINES) {
    mergedMap.set(seed.brandId, seed);
  }
  for (const memItem of memoryMedicinesMap.values()) {
    mergedMap.set(memItem.brandId, memItem);
  }
  for (const dbItem of allMedicines) {
    if (dbItem && typeof dbItem.brandId === 'number') {
      mergedMap.set(dbItem.brandId, dbItem);
    }
  }

  let results = Array.from(mergedMap.values());

  if (category && category !== 'ALL') {
    results = results.filter((med) => med.categoryKey === category);
  }

  const trimmedQuery = (query || '').trim().toLowerCase();
  if (!trimmedQuery) {
    return results;
  }

  return results
    .filter((med) => {
      const haystack = [
        med.brandName,
        med.genericName,
        med.strength,
        med.manufacturer,
        med.indication,
        med.indicationBn,
        med.indicationEn,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(trimmedQuery);
    })
    .sort((a, b) => {
      const aStarts = a.brandName.toLowerCase().startsWith(trimmedQuery)
        ? 0
        : 1;
      const bStarts = b.brandName.toLowerCase().startsWith(trimmedQuery)
        ? 0
        : 1;
      return aStarts - bStarts;
    });
}

/**
 * Saves a complete `VerificationResponse` report to `verdicts_store` (keyPath: `id`),
 * retaining up to the 50 most recent reports.
 */
export async function saveOfflineVerdict(
  id: string,
  profileName: string,
  response: VerificationResponse | any
): Promise<void> {
  if (!id || !response) return;

  const unified = ensureUnifiedAuditResponse(response);
  const record: OfflineVerdictRecord = {
    id,
    createdAt: unified.timestamp || new Date().toISOString(),
    profileName: profileName || 'Patient',
    response: unified,
  };

  memoryVerdictsMap.set(id, record);
  if (memoryVerdictsMap.size > MAX_OFFLINE_VERDICTS) {
    const sorted = Array.from(memoryVerdictsMap.values()).sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    memoryVerdictsMap.clear();
    for (const item of sorted.slice(0, MAX_OFFLINE_VERDICTS)) {
      memoryVerdictsMap.set(item.id, item);
    }
  }

  const db = await openOfflineDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(VERDICTS_STORE_NAME, 'readwrite');
      const store = tx.objectStore(VERDICTS_STORE_NAME);
      store.put(record);

      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const all = Array.isArray(getAllReq.result)
          ? (getAllReq.result as OfflineVerdictRecord[])
          : [];
        if (all.length > MAX_OFFLINE_VERDICTS) {
          all.sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          const toDelete = all.slice(MAX_OFFLINE_VERDICTS);
          for (const old of toDelete) {
            store.delete(old.id);
          }
        }
      };

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/**
 * Returns up to 50 cached `VerificationResponse` reports sorted newest-first.
 */
export async function getOfflineVerdicts(): Promise<OfflineVerdictRecord[]> {
  const db = await openOfflineDatabase();
  let dbRecords: OfflineVerdictRecord[] = [];

  if (db) {
    dbRecords = await new Promise<OfflineVerdictRecord[]>((resolve) => {
      try {
        const tx = db.transaction(VERDICTS_STORE_NAME, 'readonly');
        const store = tx.objectStore(VERDICTS_STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result)
            ? (req.result as OfflineVerdictRecord[])
            : [];
          db.close();
          resolve(rows);
        };
        req.onerror = () => {
          db.close();
          resolve([]);
        };
      } catch {
        db.close();
        resolve([]);
      }
    });
  }

  const combined = new Map<string, OfflineVerdictRecord>();
  for (const mem of memoryVerdictsMap.values()) {
    combined.set(mem.id, mem);
  }
  for (const row of dbRecords) {
    if (row && row.id) {
      combined.set(row.id, {
        ...row,
        response: ensureUnifiedAuditResponse(row.response),
      });
    }
  }

  return Array.from(combined.values())
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
    .slice(0, MAX_OFFLINE_VERDICTS);
}

/**
 * Clears all saved offline verdicts from `verdicts_store`.
 */
export async function clearOfflineVerdicts(): Promise<void> {
  memoryVerdictsMap.clear();
  const db = await openOfflineDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(VERDICTS_STORE_NAME, 'readwrite');
      const store = tx.objectStore(VERDICTS_STORE_NAME);
      store.clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

const memoryProfilesMap = new Map<string, MemberProfile>();
const memoryCaseSheetsMap = new Map<string, ClinicalCaseSheet>();

/**
 * Tier 1: Saves persistent MemberProfiles into `nirnoydx_offline_db` -> `profiles` store.
 */
export async function saveOfflineMemberProfiles(
  profiles: MemberProfile[]
): Promise<void> {
  if (!Array.isArray(profiles)) return;
  memoryProfilesMap.clear();
  for (const p of profiles) {
    if (p && p.id) {
      memoryProfilesMap.set(p.id, p);
    }
  }

  const db = await openOfflineDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(PROFILES_STORE_NAME, 'readwrite');
      const store = tx.objectStore(PROFILES_STORE_NAME);
      store.clear();
      for (const p of profiles) {
        if (p && p.id) {
          store.put(p);
        }
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/**
 * Tier 1: Loads persistent MemberProfiles from `nirnoydx_offline_db` -> `profiles` store.
 */
export async function getOfflineMemberProfiles(): Promise<MemberProfile[]> {
  const db = await openOfflineDatabase();
  let dbProfiles: MemberProfile[] = [];

  if (db) {
    dbProfiles = await new Promise<MemberProfile[]>((resolve) => {
      try {
        const tx = db.transaction(PROFILES_STORE_NAME, 'readonly');
        const store = tx.objectStore(PROFILES_STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result)
            ? (req.result as MemberProfile[])
            : [];
          db.close();
          resolve(rows);
        };
        req.onerror = () => {
          db.close();
          resolve([]);
        };
      } catch {
        db.close();
        resolve([]);
      }
    });
  }

  if (dbProfiles.length > 0) {
    return dbProfiles;
  }
  return Array.from(memoryProfilesMap.values());
}

/**
 * Tier 2: Saves an episode-specific `ClinicalCaseSheet` into `case_sheets_store` (capped at 50).
 */
export async function saveOfflineCaseSheet(
  sheet: ClinicalCaseSheet
): Promise<void> {
  if (!sheet || !sheet.id) return;
  memoryCaseSheetsMap.set(sheet.id, sheet);

  const db = await openOfflineDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(CASE_SHEETS_STORE_NAME, 'readwrite');
      const store = tx.objectStore(CASE_SHEETS_STORE_NAME);
      store.put(sheet);

      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const all = Array.isArray(getAllReq.result)
          ? (getAllReq.result as ClinicalCaseSheet[])
          : [];
        if (all.length > MAX_OFFLINE_CASE_SHEETS) {
          all.sort(
            (a, b) =>
              new Date(b.examinedAt).getTime() -
              new Date(a.examinedAt).getTime()
          );
          for (const old of all.slice(MAX_OFFLINE_CASE_SHEETS)) {
            store.delete(old.id);
          }
        }
      };

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/**
 * Tier 2: Retrieves saved `ClinicalCaseSheet` records sorted newest-first.
 */
export async function getOfflineCaseSheets(
  memberId?: string
): Promise<ClinicalCaseSheet[]> {
  const db = await openOfflineDatabase();
  let dbSheets: ClinicalCaseSheet[] = [];

  if (db) {
    dbSheets = await new Promise<ClinicalCaseSheet[]>((resolve) => {
      try {
        const tx = db.transaction(CASE_SHEETS_STORE_NAME, 'readonly');
        const store = tx.objectStore(CASE_SHEETS_STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result)
            ? (req.result as ClinicalCaseSheet[])
            : [];
          db.close();
          resolve(rows);
        };
        req.onerror = () => {
          db.close();
          resolve([]);
        };
      } catch {
        db.close();
        resolve([]);
      }
    });
  }

  const combined = new Map<string, ClinicalCaseSheet>();
  for (const mem of memoryCaseSheetsMap.values()) {
    combined.set(mem.id, mem);
  }
  for (const row of dbSheets) {
    if (row && row.id) {
      combined.set(row.id, row);
    }
  }

  const all = Array.from(combined.values()).sort(
    (a, b) =>
      new Date(b.examinedAt).getTime() - new Date(a.examinedAt).getTime()
  );

  if (memberId) {
    return all.filter((s) => s.memberId === memberId);
  }
  return all;
}

/**
 * Deletes a single ClinicalCaseSheet by ID from memory and IndexedDB.
 */
export async function deleteOfflineCaseSheet(sheetId: string): Promise<void> {
  if (!sheetId) return;
  memoryCaseSheetsMap.delete(sheetId);

  const db = await openOfflineDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(CASE_SHEETS_STORE_NAME, 'readwrite');
      const store = tx.objectStore(CASE_SHEETS_STORE_NAME);
      store.delete(sheetId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/**
 * Deletes a single OfflineVerdictRecord by ID from memory and IndexedDB.
 */
export async function deleteOfflineVerdict(verdictId: string): Promise<void> {
  if (!verdictId) return;
  memoryVerdictsMap.delete(verdictId);

  const db = await openOfflineDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(VERDICTS_STORE_NAME, 'readwrite');
      const store = tx.objectStore(VERDICTS_STORE_NAME);
      store.delete(verdictId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}


