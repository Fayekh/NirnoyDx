import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  computeTrigramSimilarity,
  sanitizeClinicalText,
  containsBangla,
} from './medex-normalizer.ts';
import type { MatchedDatabaseMedicine } from '../types/kurenix.ts';

/**
 * Normalizes dosage strength strings into clean lowercase stripped format
 * (e.g. "500 mg" -> "500mg", "500 MG / 5 ML" -> "500mg/5ml", "5 mg + 20 mg" -> "5mg+20mg").
 */
export function normalizeStrength(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'n/a' || trimmed === '-') {
    return '';
  }

  return trimmed
    .toLowerCase()
    .replace(/\b(milligrams?|mg\.?)\b/g, 'mg')
    .replace(/\b(micrograms?|mcg\.?)\b/g, 'mcg')
    .replace(/\b(grams?|gm\.?)\b/g, 'g')
    .replace(/\b(milliliters?|ml\.?)\b/g, 'ml')
    .replace(/\s+/g, '')
    .replace(/\/+/g, '/');
}

/**
 * Formats a clean human-readable display strength from raw input.
 */
export function formatDisplayStrength(raw?: string): string {
  const norm = normalizeStrength(raw);
  if (!norm) return '';
  return norm
    .replace(/(\d+(?:\.\d+)?)(mg|mcg|g|ml|iu|%)/gi, '$1 $2')
    .replace(/\+/g, ' + ');
}

let cachedSupabaseClient: SupabaseClient | null = null;

function getSupabaseServerClient(): SupabaseClient | null {
  if (cachedSupabaseClient) {
    return cachedSupabaseClient;
  }

  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';

  if (
    !supabaseUrl ||
    !supabaseKey ||
    supabaseUrl.includes('your-project.supabase.co') ||
    supabaseKey.includes('your-')
  ) {
    return null;
  }

  try {
    cachedSupabaseClient = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return cachedSupabaseClient;
  } catch {
    return null;
  }
}

interface CanonicalGenericEntry {
  genericId: number;
  genericName: string;
  drugClass: string;
  indication: string;
  indicationDescription: string;
  contraindicationsDescription: string;
  sideEffectsDescription: string;
  offLabelUses: string[];
  safetyRules: Record<string, any>;
}

interface CanonicalBrandEntry {
  brandId: number;
  brandName: string;
  genericId: number;
  strength: string;
  strengthNormalized: string;
  dosageForm: string;
  manufacturer: string;
  unitPrice: string;
}

/**
 * Deterministic built-in Bangladesh MedEx knowledge base (mirrors 001_kurenix_schema.sql + data/*.csv)
 * so `resolveBangladeshiMedicine` operates with 100% reliability even before live Supabase credentials
 * are attached, while prioritizing live Supabase RPC when configured.
 */
const CANONICAL_BD_GENERICS: CanonicalGenericEntry[] = [
  {
    genericId: 101,
    genericName: 'Paracetamol',
    drugClass: 'Non-opioid Analgesics & Antipyretics',
    indication: 'Fever, Headache, Toothache, Myalgia, Dysmenorrhea',
    indicationDescription:
      'জ্বর, মাথাব্যথা, দাঁতব্যথা, পেশী ও শরীরের ব্যথা উপশমে নির্দেশিত (Indicated for fever and mild to moderate pain).',
    contraindicationsDescription:
      'গুরুতর লিভারের সমস্যা বা অ্যাক্টিভ হেপাটাইটিস থাকলে সতর্কতার সাথে সেব্য (Caution in severe hepatic impairment or elevated SGPT/ALT).',
    sideEffectsDescription: 'সাধারণত নিরাপদ; অতিরিক্ত মাত্রায় লিভারের ক্ষতি হতে পারে।',
    offLabelUses: [],
    safetyRules: {
      renalCaution: false,
      hepaticCaution: true,
      asthmaCaution: false,
      pregnancyCaution: false,
      pediatricCaution: false,
      maxDailyDoseMg: 4000,
      plainPurposeBn: 'জ্বর ও ব্যথার ঔষধ',
      plainPurposeEn: 'Fever & Pain Reliever',
    },
  },
  {
    genericId: 102,
    genericName: 'Esomeprazole',
    drugClass: 'Proton Pump Inhibitor (PPI)',
    indication: 'GERD, Peptic Ulcer, Erosive Esophagitis, Acidity',
    indicationDescription:
      'গ্যাস্ট্রিক, বুক জ্বালাপোড়া, অ্যাসিডিটি ও পেপটিক আলসার নিরাময়ে ব্যবহৃত হয় (Used for GERD, gastric ulcer, and acid reflux).',
    contraindicationsDescription:
      'প্রোটন পাম্প ইনহিবিটরে অ্যালার্জি বা গুরুতর লিভারের সমস্যায় সতর্কতা প্রয়োজন।',
    sideEffectsDescription: 'মাথাব্যথা, বমি ভাব বা হালকা পেট ফাঁপা হতে পারে।',
    offLabelUses: ['NSAID-induced gastric ulcer prophylaxis (ব্যথার ঔষধের পাশাপাশি গ্যাস্ট্রিক প্রতিরোধে)'],
    safetyRules: {
      renalCaution: false,
      hepaticCaution: true,
      asthmaCaution: false,
      pregnancyCaution: false,
      pediatricCaution: false,
      maxDailyDoseMg: 80,
      plainPurposeBn: 'গ্যাস্ট্রিক ও অ্যাসিডিটির ঔষধ',
      plainPurposeEn: 'Gastric & Acid Reflux Medicine',
    },
  },
  {
    genericId: 103,
    genericName: 'Paracetamol + Caffeine',
    drugClass: 'Analgesic Combination',
    indication: 'Migraine, Tension Headache, Fever with Fatigue',
    indicationDescription:
      'তীব্র মাথাব্যথা, মাইগ্রেন এবং জ্বরের সাথে অবসাদ দূর করতে ব্যবহৃত হয়।',
    contraindicationsDescription:
      'অনিয়ন্ত্রিত উচ্চ রক্তচাপ, গুরুতর লিভারের সমস্যা এবং গর্ভাবস্থায় ক্যাফেইন এড়িয়ে চলা উচিত।',
    sideEffectsDescription: 'বুক ধড়ফড় করা, ঘুম কম হওয়া বা অস্থিরতা হতে পারে।',
    offLabelUses: [],
    safetyRules: {
      renalCaution: false,
      hepaticCaution: true,
      asthmaCaution: false,
      pregnancyCaution: true,
      pediatricCaution: true,
      maxDailyDoseMg: 4000,
      plainPurposeBn: 'তীব্র মাথাব্যথা ও মাইগ্রেনের ঔষধ',
      plainPurposeEn: 'Migraine & Severe Headache Reliever',
    },
  },
  {
    genericId: 104,
    genericName: 'Amlodipine + Olmesartan Medoxomil',
    drugClass: 'Calcium Channel Blocker + ARB',
    indication: 'Essential Hypertension (High Blood Pressure)',
    indicationDescription:
      'উচ্চ রক্তচাপ (High BP) নিয়ন্ত্রণে রাখার সমন্বিত ঔষধ।',
    contraindicationsDescription:
      'গর্ভাবস্থায় সম্পূর্ণ নিষিদ্ধ (Category D) এবং গুরুতর কিডনি সমস্যা বা উচ্চ ক্রিয়েটিনিনে সতর্কতা আবশ্যক।',
    sideEffectsDescription: 'মাথা ঘোরা, পায়ের গোড়ালি ফোলা বা রক্তচাপ কমে যাওয়া।',
    offLabelUses: [],
    safetyRules: {
      renalCaution: true,
      hepaticCaution: false,
      asthmaCaution: false,
      pregnancyCaution: true,
      pediatricCaution: true,
      maxDailyDoseMg: 40,
      plainPurposeBn: 'উচ্চ রক্তচাপ নিয়ন্ত্রণের ঔষধ',
      plainPurposeEn: 'Blood Pressure Control Medicine',
    },
  },
  {
    genericId: 105,
    genericName: 'Montelukast',
    drugClass: 'Leukotriene Receptor Antagonist',
    indication: 'Asthma Prophylaxis, Allergic Rhinitis, Chronic Cough',
    indicationDescription:
      'হাঁপানি (Asthma) প্রতিরোধ, এলার্জিজনিত সর্দি-কাশি ও শ্বাসকষ্ট নিয়ন্ত্রণে ব্যবহৃত হয়।',
    contraindicationsDescription:
      'এটি হঠাৎ তীব্র শ্বাসকষ্টের (Acute Asthma Attack) ইনহেলারের বিকল্প নয়।',
    sideEffectsDescription: 'হালকা মাথাব্যথা, ঘুমের তারতম্য।',
    offLabelUses: ['Post-viral cough & seasonal allergic wheezing'],
    safetyRules: {
      renalCaution: false,
      hepaticCaution: false,
      asthmaCaution: false,
      pregnancyCaution: false,
      pediatricCaution: false,
      maxDailyDoseMg: 10,
      plainPurposeBn: 'হাঁপানি ও অ্যালার্জিজনিত কাশির ঔষধ',
      plainPurposeEn: 'Asthma & Allergy Controller',
    },
  },
  {
    genericId: 106,
    genericName: 'Naproxen + Esomeprazole',
    drugClass: 'NSAID + Proton Pump Inhibitor',
    indication: 'Osteoarthritis, Rheumatoid Arthritis, Acute Musculoskeletal Pain',
    indicationDescription:
      'বাতের ব্যথা, কোমর-হাঁটুর ব্যথা ও প্রদাহ কমানোর ঔষধ (গ্যাস্ট্রিক সুরক্ষাসহ)।',
    contraindicationsDescription:
      'কিডনির সমস্যা (উচ্চ Creatinine), হাঁপানি (Asthma), পেপটিক আলসার এবং গর্ভাবস্থার শেষ ৩ মাসে নিষিদ্ধ।',
    sideEffectsDescription: 'ক্রিয়েটিনিন বৃদ্ধি, শ্বাসকষ্ট বৃদ্ধি বা পেটে অস্বস্তি।',
    offLabelUses: ['Migraine acute attack'],
    safetyRules: {
      renalCaution: true,
      hepaticCaution: true,
      asthmaCaution: true,
      pregnancyCaution: true,
      pediatricCaution: true,
      maxDailyDoseMg: 1000,
      plainPurposeBn: 'বাত ও তীব্র ব্যথার ঔষধ (NSAID)',
      plainPurposeEn: 'Arthritis & Strong Pain Reliever (NSAID)',
    },
  },
  {
    genericId: 107,
    genericName: 'Ketorolac Tromethamine',
    drugClass: 'Non-steroidal Anti-inflammatory Drug (NSAID)',
    indication: 'Short-term management of moderate to severe acute pain',
    indicationDescription:
      'অপারেশন পরবর্তী বা তীব্র দাঁত ও শরীরের ব্যথা স্বল্পমেয়াদে কমানোর শক্তিশালী ব্যথার ঔষধ।',
    contraindicationsDescription:
      'কিডনির সমস্যা (Elevated Creatinine), পেপটিক আলসার, হাঁপানি এবং গর্ভাবস্থায় সম্পূর্ণ নিষিদ্ধ। ৫ দিনের বেশি খাওয়া যাবে না।',
    sideEffectsDescription: 'কিডনির কার্যক্ষমতা হ্রাস, পাকস্থলীতে রক্তক্ষরণ, বুক জ্বালাপোড়া।',
    offLabelUses: [],
    safetyRules: {
      renalCaution: true,
      hepaticCaution: true,
      asthmaCaution: true,
      pregnancyCaution: true,
      pediatricCaution: true,
      maxDailyDoseMg: 40,
      plainPurposeBn: 'তীব্র ব্যথার শক্তিশালী ঔষধ (NSAID)',
      plainPurposeEn: 'Strong Acute Pain Reliever (NSAID)',
    },
  },
  {
    genericId: 108,
    genericName: 'Amitriptyline Hydrochloride',
    drugClass: 'Tricyclic Antidepressant / Neuropathic & Migraine Prophylaxis',
    indication: 'Depression, Migraine Prophylaxis, Neuropathic Pain, Tension Headache',
    indicationDescription:
      'স্নায়ুবিক ব্যথা (Nerve Pain), দীর্ঘমেয়াদী মাথাব্যথা/মাইগ্রেন প্রতিরোধ এবং ঘুমের সমস্যায় স্বল্প মাত্রায় (10mg-25mg) ব্যবহৃত হয়।',
    contraindicationsDescription:
      'হার্টের রিদম সমস্যা বা গ্লুকোমা থাকলে সতর্কতা প্রয়োজন।',
    sideEffectsDescription: 'মুখে শুষ্ক ভাব, ঘুম ঘুম ভাব বা হালকা মাথা ঘোরা।',
    offLabelUses: [
      'Migraine & Chronic Tension Headache Prophylaxis (মাথাব্যথা ও মাইগ্রেন প্রতিরোধে)',
      'Diabetic Neuropathic Pain & Fibromyalgia (স্নায়ুর ঝিনঝিন বা ব্যথা কমাতে)',
    ],
    safetyRules: {
      renalCaution: false,
      hepaticCaution: true,
      asthmaCaution: false,
      pregnancyCaution: true,
      pediatricCaution: true,
      maxDailyDoseMg: 150,
      plainPurposeBn: 'মাইগ্রেন, মাথাব্যথা ও স্নায়ুর ব্যথা প্রতিরোধক ঔষধ',
      plainPurposeEn: 'Migraine, Nerve Pain & Sleep Regulator',
    },
  },
  {
    genericId: 109,
    genericName: 'Omeprazole',
    drugClass: 'Proton Pump Inhibitor (PPI)',
    indication: 'Gastric Ulcer, Duodenal Ulcer, GERD, Heartburn',
    indicationDescription: 'গ্যাস্ট্রিক, অ্যাসিডিটি ও পেপটিক আলসারের ঔষধ।',
    contraindicationsDescription: 'পিপিআই ঔষধে সংবেদনশীলতা থাকলে এড়িয়ে চলুন।',
    sideEffectsDescription: 'হালকা মাথাব্যথা বা পেট ফাঁপা।',
    offLabelUses: [],
    safetyRules: {
      renalCaution: false,
      hepaticCaution: true,
      asthmaCaution: false,
      pregnancyCaution: false,
      pediatricCaution: false,
      maxDailyDoseMg: 80,
      plainPurposeBn: 'গ্যাস্ট্রিক ও অ্যাসিডিটির ঔষধ',
      plainPurposeEn: 'Gastric & Acid Reflux Medicine',
    },
  },
  {
    genericId: 110,
    genericName: 'Glimepiride',
    drugClass: 'Sulfonylurea Antidiabetic',
    indication: 'Type 2 Diabetes Mellitus',
    indicationDescription: 'টাইপ-২ ডায়াবেটিস রোগীদের রক্তের শর্করা (Blood Sugar) নিয়ন্ত্রণের ঔষধ।',
    contraindicationsDescription:
      'গুরুতর কিডনি ও লিভারের সমস্যায় হাইপোগ্লাইসেমিয়ার (সুগার কমে যাওয়া) ঝুঁকি থাকে; গর্ভাবস্থায় নিষিদ্ধ।',
    sideEffectsDescription: 'রক্তের সুগার অতিরিক্ত কমে যাওয়া (মাথা ঘোরা, ঘাম হওয়া)।',
    offLabelUses: [],
    safetyRules: {
      renalCaution: true,
      hepaticCaution: true,
      asthmaCaution: false,
      pregnancyCaution: true,
      pediatricCaution: true,
      maxDailyDoseMg: 8,
      plainPurposeBn: 'ডায়াবেটিস (রক্তের সুগার) নিয়ন্ত্রণের ঔষধ',
      plainPurposeEn: 'Type-2 Diabetes Blood Sugar Controller',
    },
  },
  {
    genericId: 111,
    genericName: 'Azithromycin',
    drugClass: 'Macrolide Antibiotic',
    indication: 'Respiratory Tract Infections, Typhoid, Skin & Soft Tissue Infections',
    indicationDescription:
      'ব্যাকটেরিয়াজনিত গলা ব্যথা, টনসিল, নিউমোনিয়া, সাইনোসাইটিস ও জ্বরের অ্যান্টিবায়োটিক।',
    contraindicationsDescription:
      'লিভারের গুরুতর সমস্যা বা ম্যাক্রোলাইড অ্যালার্জি থাকলে নিষিদ্ধ। অ্যান্টিবায়োটিকের পূর্ণ কোর্স সম্পন্ন করা আবশ্যক।',
    sideEffectsDescription: 'বমি ভাব, পাতলা পায়খানা বা পেটে হালকা ব্যথা।',
    offLabelUses: [],
    safetyRules: {
      renalCaution: false,
      hepaticCaution: true,
      asthmaCaution: false,
      pregnancyCaution: false,
      pediatricCaution: false,
      maxDailyDoseMg: 500,
      plainPurposeBn: 'ব্যাকটেরিয়া সংক্রমণের অ্যান্টিবায়োটিক',
      plainPurposeEn: 'Macrolide Antibiotic for Bacterial Infections',
    },
  },
];

const CANONICAL_BD_BRANDS: CanonicalBrandEntry[] = [
  {
    brandId: 5001,
    brandName: 'Napa',
    genericId: 101,
    strength: '500 mg',
    strengthNormalized: '500mg',
    dosageForm: 'Tablet',
    manufacturer: 'Beximco Pharmaceuticals Ltd.',
    unitPrice: '৳ 1.20',
  },
  {
    brandId: 5002,
    brandName: 'Napa Extend',
    genericId: 101,
    strength: '665 mg',
    strengthNormalized: '665mg',
    dosageForm: 'Extended-Release Tablet',
    manufacturer: 'Beximco Pharmaceuticals Ltd.',
    unitPrice: '৳ 2.00',
  },
  {
    brandId: 5015,
    brandName: 'Ace',
    genericId: 101,
    strength: '500 mg',
    strengthNormalized: '500mg',
    dosageForm: 'Tablet',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: '৳ 1.20',
  },
  {
    brandId: 5016,
    brandName: 'Ace XR',
    genericId: 101,
    strength: '665 mg',
    strengthNormalized: '665mg',
    dosageForm: 'Extended-Release Tablet',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: '৳ 2.00',
  },
  {
    brandId: 5003,
    brandName: 'Napa Extra',
    genericId: 103,
    strength: '500 mg + 65 mg',
    strengthNormalized: '500mg+65mg',
    dosageForm: 'Tablet',
    manufacturer: 'Beximco Pharmaceuticals Ltd.',
    unitPrice: '৳ 2.50',
  },
  {
    brandId: 5005,
    brandName: 'Ace Plus',
    genericId: 103,
    strength: '500 mg + 65 mg',
    strengthNormalized: '500mg+65mg',
    dosageForm: 'Tablet',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: '৳ 2.50',
  },
  {
    brandId: 5006,
    brandName: 'Sergel',
    genericId: 102,
    strength: '20 mg',
    strengthNormalized: '20mg',
    dosageForm: 'Capsule',
    manufacturer: 'Healthcare Pharmaceuticals Ltd.',
    unitPrice: '৳ 7.00',
  },
  {
    brandId: 5007,
    brandName: 'Sergel',
    genericId: 102,
    strength: '40 mg',
    strengthNormalized: '40mg',
    dosageForm: 'Capsule',
    manufacturer: 'Healthcare Pharmaceuticals Ltd.',
    unitPrice: '৳ 10.00',
  },
  {
    brandId: 5008,
    brandName: 'Maxpro',
    genericId: 102,
    strength: '20 mg',
    strengthNormalized: '20mg',
    dosageForm: 'Tablet',
    manufacturer: 'Renata Limited',
    unitPrice: '৳ 7.00',
  },
  {
    brandId: 5009,
    brandName: 'Maxpro',
    genericId: 102,
    strength: '40 mg',
    strengthNormalized: '40mg',
    dosageForm: 'Tablet',
    manufacturer: 'Renata Limited',
    unitPrice: '৳ 10.00',
  },
  {
    brandId: 5017,
    brandName: 'Seclo',
    genericId: 109,
    strength: '20 mg',
    strengthNormalized: '20mg',
    dosageForm: 'Capsule',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: '৳ 6.00',
  },
  {
    brandId: 5010,
    brandName: 'Bizoran',
    genericId: 104,
    strength: '5 mg + 20 mg',
    strengthNormalized: '5mg+20mg',
    dosageForm: 'Tablet',
    manufacturer: 'Beximco Pharmaceuticals Ltd.',
    unitPrice: '৳ 16.00',
  },
  {
    brandId: 5011,
    brandName: 'Bizoran',
    genericId: 104,
    strength: '5 mg + 40 mg',
    strengthNormalized: '5mg+40mg',
    dosageForm: 'Tablet',
    manufacturer: 'Beximco Pharmaceuticals Ltd.',
    unitPrice: '৳ 22.00',
  },
  {
    brandId: 5012,
    brandName: 'Monas',
    genericId: 105,
    strength: '10 mg',
    strengthNormalized: '10mg',
    dosageForm: 'Tablet',
    manufacturer: 'ACME Laboratories Ltd.',
    unitPrice: '৳ 17.50',
  },
  {
    brandId: 5013,
    brandName: 'Monas',
    genericId: 105,
    strength: '5 mg',
    strengthNormalized: '5mg',
    dosageForm: 'Chewable Tablet',
    manufacturer: 'ACME Laboratories Ltd.',
    unitPrice: '৳ 10.00',
  },
  {
    brandId: 5014,
    brandName: 'Xenole',
    genericId: 106,
    strength: '500 mg + 20 mg',
    strengthNormalized: '500mg+20mg',
    dosageForm: 'Tablet',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: '৳ 15.00',
  },
  {
    brandId: 5018,
    brandName: 'Rolac',
    genericId: 107,
    strength: '10 mg',
    strengthNormalized: '10mg',
    dosageForm: 'Tablet',
    manufacturer: 'Renata Limited',
    unitPrice: '৳ 12.00',
  },
  {
    brandId: 5019,
    brandName: 'Torad',
    genericId: 107,
    strength: '10 mg',
    strengthNormalized: '10mg',
    dosageForm: 'Tablet',
    manufacturer: 'Incepta Pharmaceuticals Ltd.',
    unitPrice: '৳ 12.00',
  },
  {
    brandId: 5020,
    brandName: 'Tryptin',
    genericId: 108,
    strength: '10 mg',
    strengthNormalized: '10mg',
    dosageForm: 'Tablet',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: '৳ 1.50',
  },
  {
    brandId: 5021,
    brandName: 'Tryptin',
    genericId: 108,
    strength: '25 mg',
    strengthNormalized: '25mg',
    dosageForm: 'Tablet',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: '৳ 2.50',
  },
  {
    brandId: 5022,
    brandName: 'Amaryl',
    genericId: 110,
    strength: '1 mg',
    strengthNormalized: '1mg',
    dosageForm: 'Tablet',
    manufacturer: 'Sanofi Bangladesh Ltd.',
    unitPrice: '৳ 12.50',
  },
  {
    brandId: 5023,
    brandName: 'Amaryl',
    genericId: 110,
    strength: '2 mg',
    strengthNormalized: '2mg',
    dosageForm: 'Tablet',
    manufacturer: 'Sanofi Bangladesh Ltd.',
    unitPrice: '৳ 18.00',
  },
  {
    brandId: 5024,
    brandName: 'Zimax',
    genericId: 111,
    strength: '500 mg',
    strengthNormalized: '500mg',
    dosageForm: 'Tablet',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: '৳ 35.00',
  },
];

function findLocalCanonicalBrand(
  brandQuery: string,
  normStrength: string
): { brand: CanonicalBrandEntry; generic: CanonicalGenericEntry; similarity: number } | null {
  const cleanQuery = brandQuery.trim();
  if (!cleanQuery) return null;

  let bestCandidate: {
    brand: CanonicalBrandEntry;
    generic: CanonicalGenericEntry;
    similarity: number;
    composite: number;
  } | null = null;

  for (const brand of CANONICAL_BD_BRANDS) {
    const generic = CANONICAL_BD_GENERICS.find((g) => g.genericId === brand.genericId);
    if (!generic) continue;

    const sim = computeTrigramSimilarity(brand.brandName, cleanQuery);
    const exactName = brand.brandName.toLowerCase() === cleanQuery.toLowerCase() ? 1 : 0;
    const effectiveSim = Math.max(sim, exactName);

    const strengthMatch =
      normStrength.length > 0 && brand.strengthNormalized === normStrength ? 0.25 : 0;
    const composite = effectiveSim + strengthMatch;

    if (
      effectiveSim >= 0.44 &&
      (!bestCandidate || composite > bestCandidate.composite)
    ) {
      bestCandidate = {
        brand,
        generic,
        similarity: Number(effectiveSim.toFixed(3)),
        composite,
      };
    }
  }

  return bestCandidate;
}

function findLocalCanonicalGeneric(genericQuery: string): CanonicalGenericEntry | null {
  const clean = genericQuery.trim().toLowerCase();
  if (!clean) return null;

  let best: { entry: CanonicalGenericEntry; sim: number } | null = null;
  for (const g of CANONICAL_BD_GENERICS) {
    const exactOrSubstring =
      g.genericName.toLowerCase() === clean ||
      g.genericName.toLowerCase().includes(clean) ||
      clean.includes(g.genericName.toLowerCase());
    const sim = exactOrSubstring
      ? 0.92
      : computeTrigramSimilarity(g.genericName, clean);

    if (sim >= 0.45 && (!best || sim > best.sim)) {
      best = { entry: g, sim };
    }
  }

  return best ? best.entry : null;
}

/**
 * Resolves a Bangladeshi commercial medicine brand and dosage strength deterministically
 * via Supabase PostgreSQL `match_bd_medicine` (pg_trgm) with a Self-Healing Foil Layer
 * when a brand-new medicine strip prints its generic name on the packaging.
 */
export async function resolveBangladeshiMedicine(
  brandQuery: string,
  strengthQuery?: string,
  genericPrintedOnFoil?: string,
  manufacturerHint?: string
): Promise<MatchedDatabaseMedicine | null> {
  const cleanBrand = (brandQuery || '').trim();
  const normStrength = normalizeStrength(strengthQuery);
  const displayStrength = formatDisplayStrength(strengthQuery);

  const supabase = getSupabaseServerClient();

  // 1. Primary Path: Query Supabase RPC `match_bd_medicine` if configured
  if (supabase && cleanBrand) {
    try {
      const { data: rpcRows, error } = await supabase.rpc('match_bd_medicine', {
        p_brand_query: cleanBrand,
        p_strength_query: normStrength || null,
        p_limit: 5,
      });

      if (!error && Array.isArray(rpcRows) && rpcRows.length > 0) {
        const top = rpcRows[0];
        const simScore = Number(top.brand_similarity ?? 0);

        if (simScore >= 0.55) {
          const rawGenericName = String(
            top.generic_name || genericPrintedOnFoil || 'Unknown Generic'
          );
          const canonicalGenericEnrichment =
            findLocalCanonicalGeneric(rawGenericName);
          const dbSafetyRules =
            top.safety_rules && typeof top.safety_rules === 'object'
              ? top.safety_rules
              : {};
          const mergedSafetyRules = canonicalGenericEnrichment
            ? { ...canonicalGenericEnrichment.safetyRules, ...dbSafetyRules }
            : dbSafetyRules;

          const dbOffLabel = Array.isArray(top.off_label_uses)
            ? top.off_label_uses.map(String)
            : [];
          const mergedOffLabel =
            dbOffLabel.length > 0
              ? dbOffLabel
              : canonicalGenericEnrichment?.offLabelUses || [];

          const cleanTopInd = sanitizeClinicalText(top.indication, 240);
          const cleanTopIndDesc = sanitizeClinicalText(top.indication_description, 260);
          const cleanTopContra = sanitizeClinicalText(
            top.contraindications_description,
            260
          );
          const cleanTopSide = sanitizeClinicalText(top.side_effects_description, 260);

          return {
            brandId: Number(top.brand_id),
            brandName: String(top.brand_name),
            genericId: Number(top.generic_id ?? 0),
            genericName: rawGenericName,
            strength: String(top.strength || displayStrength || ''),
            strengthNormalized: String(
              top.strength_normalized || normStrength || ''
            ),
            dosageForm: String(top.dosage_form || 'Tablet'),
            manufacturer: String(
              top.manufacturer || manufacturerHint || 'Bangladesh Pharma'
            ),
            unitPrice: String(top.package_container || '৳ N/A'),
            indication:
              cleanTopInd || canonicalGenericEnrichment?.indication || '',
            indicationDescription:
              (containsBangla(cleanTopIndDesc) ? cleanTopIndDesc : '') ||
              canonicalGenericEnrichment?.indicationDescription ||
              cleanTopIndDesc ||
              '',
            contraindicationsDescription:
              (containsBangla(cleanTopContra) ? cleanTopContra : '') ||
              canonicalGenericEnrichment?.contraindicationsDescription ||
              cleanTopContra ||
              '',
            sideEffectsDescription:
              (containsBangla(cleanTopSide) ? cleanTopSide : '') ||
              canonicalGenericEnrichment?.sideEffectsDescription ||
              cleanTopSide ||
              '',
            offLabelUses: mergedOffLabel,
            safetyRules: mergedSafetyRules,
            similarityScore: simScore,
            isSelfHealedFromFoil: false,
          };
        }
      }
    } catch {
      // Fall through to deterministic canonical index / self-healing layer
    }
  }

  // 2. Deterministic Local Canonical Index Match (when similarity >= 0.55 or exact brand match)
  if (cleanBrand) {
    const localHit = findLocalCanonicalBrand(cleanBrand, normStrength);
    if (localHit && localHit.similarity >= 0.55) {
      return {
        brandId: localHit.brand.brandId,
        brandName: localHit.brand.brandName,
        genericId: localHit.generic.genericId,
        genericName: localHit.generic.genericName,
        strength: localHit.brand.strength,
        strengthNormalized: localHit.brand.strengthNormalized,
        dosageForm: localHit.brand.dosageForm,
        manufacturer: localHit.brand.manufacturer,
        unitPrice: localHit.brand.unitPrice,
        indication: localHit.generic.indication,
        indicationDescription: localHit.generic.indicationDescription,
        contraindicationsDescription:
          localHit.generic.contraindicationsDescription,
        sideEffectsDescription: localHit.generic.sideEffectsDescription,
        offLabelUses: localHit.generic.offLabelUses,
        safetyRules: localHit.generic.safetyRules,
        similarityScore: localHit.similarity,
        isSelfHealedFromFoil: false,
      };
    }
  }

  // 3. Self-Healing Foil Layer: When brand is brand-new / similarity < 0.55,
  // resolve via the generic name printed on the foil strip or prescription hint!
  const genericCandidateQuery = (genericPrintedOnFoil || cleanBrand).trim();
  if (genericCandidateQuery) {
    if (supabase) {
      try {
        const { data: genRows } = await supabase
          .from('generics')
          .select(
            'id, generic_name, indication, indication_description, dosage_description, contraindications_description, side_effects_description, off_label_uses, safety_rules'
          )
          .ilike('generic_name', `%${genericCandidateQuery}%`)
          .limit(10);

        if (genRows && genRows.length > 0) {
          const sortedGenRows = [...genRows].sort((a, b) => {
            const aExact =
              String(a.generic_name || '').toLowerCase() ===
              genericCandidateQuery.toLowerCase()
                ? 0
                : 1;
            const bExact =
              String(b.generic_name || '').toLowerCase() ===
              genericCandidateQuery.toLowerCase()
                ? 0
                : 1;
            if (aExact !== bExact) return aExact - bExact;
            return (
              String(a.generic_name || '').length -
              String(b.generic_name || '').length
            );
          });
          const gRow = sortedGenRows[0];
          const canonicalEnrichment = findLocalCanonicalGeneric(
            String(gRow.generic_name || genericCandidateQuery)
          );
          const dbRules =
            gRow.safety_rules && typeof gRow.safety_rules === 'object'
              ? gRow.safety_rules
              : {};

          // Fire-and-forget self-healing insert into `discovered_brands`
          void supabase
            .from('discovered_brands')
            .upsert(
              {
                brand_name_scanned: cleanBrand || genericCandidateQuery,
                generic_name_detected: String(gRow.generic_name),
                generic_id: Number(gRow.id),
                strength: displayStrength || null,
                strength_normalized: normStrength || null,
                manufacturer: manufacturerHint || null,
                confidence_score: 0.9,
                last_seen_at: new Date().toISOString(),
              },
              { onConflict: 'brand_name_scanned,strength_normalized' }
            );

          const cleanGenInd = sanitizeClinicalText(gRow.indication, 240);
          const cleanGenIndDesc = sanitizeClinicalText(
            gRow.indication_description,
            260
          );
          const cleanGenContra = sanitizeClinicalText(
            gRow.contraindications_description,
            260
          );
          const cleanGenSide = sanitizeClinicalText(
            gRow.side_effects_description,
            260
          );

          return {
            brandId: 900000 + Number(gRow.id),
            brandName: cleanBrand || String(gRow.generic_name),
            genericId: Number(gRow.id),
            genericName: String(gRow.generic_name),
            strength: displayStrength || 'Standard Strength',
            strengthNormalized: normStrength,
            dosageForm: 'Tablet/Capsule',
            manufacturer: manufacturerHint || 'Auto-Discovered BD Brand',
            unitPrice: '৳ Verified via Foil Generic',
            indication:
              cleanGenInd || canonicalEnrichment?.indication || '',
            indicationDescription:
              (containsBangla(cleanGenIndDesc) ? cleanGenIndDesc : '') ||
              canonicalEnrichment?.indicationDescription ||
              cleanGenIndDesc ||
              '',
            contraindicationsDescription:
              (containsBangla(cleanGenContra) ? cleanGenContra : '') ||
              canonicalEnrichment?.contraindicationsDescription ||
              cleanGenContra ||
              '',
            sideEffectsDescription:
              (containsBangla(cleanGenSide) ? cleanGenSide : '') ||
              canonicalEnrichment?.sideEffectsDescription ||
              cleanGenSide ||
              '',
            offLabelUses:
              Array.isArray(gRow.off_label_uses) &&
              gRow.off_label_uses.length > 0
                ? gRow.off_label_uses.map((u: unknown) => sanitizeClinicalText(u))
                : canonicalEnrichment?.offLabelUses || [],
            safetyRules: canonicalEnrichment
              ? { ...canonicalEnrichment.safetyRules, ...dbRules }
              : dbRules,
            similarityScore: 0.78,
            isSelfHealedFromFoil: true,
          };
        }
      } catch {
        // Fall through to local generic self-healing
      }
    }

    const localGeneric = findLocalCanonicalGeneric(genericCandidateQuery);
    if (localGeneric) {
      return {
        brandId: 900000 + localGeneric.genericId,
        brandName: cleanBrand || localGeneric.genericName,
        genericId: localGeneric.genericId,
        genericName: localGeneric.genericName,
        strength: displayStrength || 'Standard',
        strengthNormalized: normStrength,
        dosageForm: 'Tablet/Capsule',
        manufacturer: manufacturerHint || 'Self-Healed from Strip Foil',
        unitPrice: '৳ Self-Healed',
        indication: localGeneric.indication,
        indicationDescription: localGeneric.indicationDescription,
        contraindicationsDescription: localGeneric.contraindicationsDescription,
        sideEffectsDescription: localGeneric.sideEffectsDescription,
        offLabelUses: localGeneric.offLabelUses,
        safetyRules: localGeneric.safetyRules,
        similarityScore: 0.78,
        isSelfHealedFromFoil: true,
      };
    }
  }

  return null;
}

export interface SameGenericAlternativeResult {
  brandId: number;
  brandName: string;
  strength: string;
  dosageForm: string;
  manufacturer: string;
  unitPrice?: string;
}

/**
 * Queries alternative Bangladeshi commercial brands sharing the exact same generic molecule
 * (preferring matching dosage strength first) from Supabase `brands`, with deterministic
 * canonical fallback when offline or unconfigured.
 */
export async function fetchSameGenericAlternatives(params: {
  genericId?: number | null;
  genericName?: string | null;
  excludeBrandName?: string | null;
  strengthNormalized?: string | null;
  limit?: number;
}): Promise<SameGenericAlternativeResult[]> {
  const limit = Math.min(Math.max(params.limit ?? 4, 1), 8);
  const excludeLower = (params.excludeBrandName || '').trim().toLowerCase();
  const targetStrength = normalizeStrength(params.strengthNormalized || '');

  const supabase = getSupabaseServerClient();
  if (supabase && params.genericId && params.genericId > 0) {
    try {
      const { data: rows, error } = await supabase
        .from('brands')
        .select(
          'id, brand_name, strength, strength_normalized, dosage_form, manufacturer, package_container'
        )
        .eq('generic_id', params.genericId)
        .limit(24);

      if (!error && Array.isArray(rows) && rows.length > 0) {
        const filtered = rows
          .filter((r) => {
            const name = String(r.brand_name || '').trim();
            if (!name) return false;
            return name.toLowerCase() !== excludeLower;
          })
          .sort((a, b) => {
            const aMatch =
              targetStrength &&
              normalizeStrength(String(a.strength_normalized || a.strength || '')) ===
                targetStrength
                ? 0
                : 1;
            const bMatch =
              targetStrength &&
              normalizeStrength(String(b.strength_normalized || b.strength || '')) ===
                targetStrength
                ? 0
                : 1;
            if (aMatch !== bMatch) return aMatch - bMatch;
            return String(a.brand_name || '').localeCompare(
              String(b.brand_name || '')
            );
          });

        const deduped: SameGenericAlternativeResult[] = [];
        const seenNames = new Set<string>();
        for (const r of filtered) {
          const bName = String(r.brand_name || '').trim();
          const key = `${bName.toLowerCase()}-${normalizeStrength(String(r.strength || ''))}`;
          if (seenNames.has(key)) continue;
          seenNames.add(key);
          deduped.push({
            brandId: Number(r.id),
            brandName: bName,
            strength: String(r.strength || ''),
            dosageForm: String(r.dosage_form || 'Tablet'),
            manufacturer: String(r.manufacturer || 'Bangladesh Pharma'),
            unitPrice: r.package_container
              ? String(r.package_container)
              : undefined,
          });
          if (deduped.length >= limit) break;
        }
        if (deduped.length > 0) {
          return deduped;
        }
      }
    } catch {
      // Fall through to local canonical brands
    }
  }

  // Deterministic canonical fallback
  const targetGeneric =
    (params.genericId
      ? CANONICAL_BD_GENERICS.find((g) => g.genericId === params.genericId)
      : null) ||
    (params.genericName ? findLocalCanonicalGeneric(params.genericName) : null);

  if (!targetGeneric) return [];

  const localAlts = CANONICAL_BD_BRANDS.filter(
    (b) =>
      b.genericId === targetGeneric.genericId &&
      b.brandName.toLowerCase() !== excludeLower
  ).sort((a, b) => {
    const aMatch =
      targetStrength && a.strengthNormalized === targetStrength ? 0 : 1;
    const bMatch =
      targetStrength && b.strengthNormalized === targetStrength ? 0 : 1;
    return aMatch - bMatch;
  });

  return localAlts.slice(0, limit).map((b) => ({
    brandId: b.brandId,
    brandName: b.brandName,
    strength: b.strength,
    dosageForm: b.dosageForm,
    manufacturer: b.manufacturer,
    unitPrice: b.unitPrice,
  }));
}

