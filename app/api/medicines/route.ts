import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  normalizeStrength,
  sanitizeClinicalText,
  formatBanglaClinicalText,
  generateMedicineSearchVariants,
} from '@/lib/medex-normalizer';
import { PRE_SEEDED_BD_MEDICINES } from '@/lib/offline-cache';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
};

export interface SameGenericAlternative {
  brandId: number;
  brandName: string;
  dosageForm: string;
  strength: string;
  manufacturer: string;
  unitPrice: number;
}

export interface MedicineExplorerItem {
  id: number;
  brandId: number;
  brandName: string;
  genericId: number;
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
  dosageForm: string;
  strength: string;
  strengthNormalized: string;
  manufacturer: string;
  unitPrice: number;
  indicationBn: string;
  indicationEn: string;
  dosageGuideBn: string;
  dosageGuideEn: string;
  contraindicationsBn: string;
  contraindicationsEn: string;
  sideEffectsBn: string;
  sideEffectsEn: string;
  offLabelUses: string[];
  safetyRules: Record<string, any>;
  sameGenericAlternatives: SameGenericAlternative[];
}

const CANONICAL_BD_EXPLORER_CATALOG: Omit<
  MedicineExplorerItem,
  'id' | 'sameGenericAlternatives'
>[] = [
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
    indicationBn:
      'অতিরিক্ত গ্যাস্ট্রিক অ্যাসিড, বুক জ্বালাপোড়া (GERD), পেপটিক আলসার এবং ব্যথার ঔষধজনিত গ্যাস্ট্রিক প্রতিরোধে ব্যবহৃত হয়।',
    indicationEn:
      'Gastroesophageal reflux disease (GERD), erosive esophagitis, peptic ulcer disease, and NSAID-induced ulcer prophylaxis.',
    dosageGuideBn:
      'সাধারণত খাবার গ্রহণের ৩০ মিনিট আগে ১টি ক্যাপসুল দিনে ১ থেকে ২ বার (১+০+১ অথবা ১+০+০)।',
    dosageGuideEn:
      'Usually 20 mg to 40 mg once or twice daily taken 30 minutes before meals.',
    contraindicationsBn:
      'প্রোটন পাম্প ইনহিবিটর (PPI) জাতীয় ঔষধে অ্যালার্জি থাকলে নিষিদ্ধ; তীব্র লিভারের সমস্যায় সতর্কতা প্রয়োজন।',
    contraindicationsEn:
      'Known hypersensitivity to substituted benzimidazoles; severe hepatic impairment requires dose caution.',
    sideEffectsBn: 'মাথাব্যথা, হালকা বমি ভাব, পেট ফাঁপা বা পাতলা পায়খানা হতে পারে।',
    sideEffectsEn: 'Mild headache, nausea, flatulence, abdominal discomfort, or diarrhea.',
    offLabelUses: ['Stress ulcer prophylaxis', 'NSAID-induced gastropathy prevention'],
    safetyRules: { mealTiming: 'before_meal', hepaticCaution: true },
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
    indicationBn:
      'গ্যাস্ট্রিক অ্যাসিডিটি, বুক জ্বালাপোড়া (GERD) এবং পাকস্থলীর আলসার নিরাময়ে ব্যবহৃত হয় (Sergel 20mg-এর সমমানের জেনেরিক)।',
    indicationEn:
      'GERD, acid reflux, and peptic ulcer healing (chemically identical generic to Sergel 20 mg).',
    dosageGuideBn:
      'খাবার ৩০ মিনিট আগে দিনে ১ বা ২ বার (১+০+১ অথবা ১+০+০)।',
    dosageGuideEn: 'Take 30 minutes before breakfast or dinner (1+0+1 or 1+0+0).',
    contraindicationsBn:
      'ইসোমিপ্রাজল বা অন্যান্য PPI ঔষধে সংবেদনশীলতা থাকলে পরিহার করুন।',
    contraindicationsEn: 'Hypersensitivity to esomeprazole or other proton pump inhibitors.',
    sideEffectsBn: 'সামান্য মাথাব্যথা, মুখ শুকিয়ে যাওয়া বা পেটে অস্বস্তি।',
    sideEffectsEn: 'Headache, dry mouth, or mild gastrointestinal upset.',
    offLabelUses: ['NSAID gastroprotection'],
    safetyRules: { mealTiming: 'before_meal', hepaticCaution: true },
  },
  {
    brandId: 103,
    brandName: 'Nexum',
    genericId: 2,
    genericName: 'Esomeprazole',
    categoryKey: 'GASTRIC',
    categoryLabelBn: 'গ্যাস্ট্রিক ও আলসার',
    categoryLabelEn: 'Gastric & Ulcer',
    dosageForm: 'Capsule',
    strength: '20 mg',
    strengthNormalized: '20MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 7.0,
    indicationBn:
      'বুক জ্বালাপোড়া, অ্যাসিড রিফ্লাক্স ও গ্যাস্ট্রিক আলসারের চিকিৎসায় ব্যবহৃত হয়।',
    indicationEn: 'Acid reflux, GERD, and duodenal/gastric ulcer therapy.',
    dosageGuideBn: 'খাবার ৩০ মিনিট আগে ১টি ক্যাপসুল দিনে ১–২ বার।',
    dosageGuideEn: '1 capsule 30 minutes before meals once or twice daily.',
    contraindicationsBn: 'PPI ঔষধে অ্যালার্জি বা তীব্র লিভার রোগে সতর্কতা।',
    contraindicationsEn: 'Hypersensitivity to PPIs; monitor in severe liver disease.',
    sideEffectsBn: 'হালকা মাথাব্যথা বা কোষ্ঠকাঠিন্য।',
    sideEffectsEn: 'Mild headache, constipation, or nausea.',
    offLabelUses: ['NSAID ulcer prophylaxis'],
    safetyRules: { mealTiming: 'before_meal', hepaticCaution: true },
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
    indicationBn:
      'গ্যাস্ট্রিক আলসার, অ্যাসিডিটি এবং বুক জ্বালাপোড়া কমাতে বাংলাদেশে বহুল ব্যবহৃত ঔষধ।',
    indicationEn:
      'Benign gastric and duodenal ulcers, GERD, and hyperacidity management.',
    dosageGuideBn: 'সকালে ও রাতে খাবারের ৩০ মিনিট আগে (১+০+১)।',
    dosageGuideEn: '20 mg once or twice daily 30 minutes before meals.',
    contraindicationsBn: 'ওমিপ্রাজল সংবেদনশীলতায় নিষিদ্ধ।',
    contraindicationsEn: 'Hypersensitivity to omeprazole.',
    sideEffectsBn: 'হালকা মাথাব্যথা, বমি ভাব বা পেটে গ্যাস।',
    sideEffectsEn: 'Headache, abdominal pain, or mild nausea.',
    offLabelUses: ['Zollinger-Ellison syndrome'],
    safetyRules: { mealTiming: 'before_meal' },
  },
  {
    brandId: 105,
    brandName: 'Losectil',
    genericId: 3,
    genericName: 'Omeprazole',
    categoryKey: 'GASTRIC',
    categoryLabelBn: 'গ্যাস্ট্রিক ও আলসার',
    categoryLabelEn: 'Gastric & Ulcer',
    dosageForm: 'Capsule',
    strength: '20 mg',
    strengthNormalized: '20MG',
    manufacturer: 'Eskayef Pharmaceuticals Ltd. (SK+F)',
    unitPrice: 6.0,
    indicationBn: 'গ্যাস্ট্রিক অ্যাসিডিটি ও পেপটিক আলসারের চিকিৎসায় ব্যবহৃত (Seclo 20mg-এর সমমানের)।',
    indicationEn: 'Peptic ulcer and GERD treatment (same generic as Seclo 20 mg).',
    dosageGuideBn: 'খাবার ৩০ মিনিট আগে দিনে ১–২ বার।',
    dosageGuideEn: '20 mg before meals once or twice daily.',
    contraindicationsBn: 'ওমিপ্রাজলে অ্যালার্জি থাকলে পরিহার্য।',
    contraindicationsEn: 'Hypersensitivity to proton pump inhibitors.',
    sideEffectsBn: 'মাথাব্যথা বা পেটে হালকা অস্বস্তি।',
    sideEffectsEn: 'Mild headache or GI discomfort.',
    offLabelUses: [],
    safetyRules: { mealTiming: 'before_meal' },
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
    indicationBn:
      'জ্বর, মাথাব্যথা, দাঁত ব্যথা, শরীর ব্যথা এবং হালকা থেকে মাঝারি ব্যথা উপশমে ব্যবহৃত হয়।',
    indicationEn:
      'Fever (pyrexia), headache, migraine, toothache, and mild-to-moderate musculoskeletal pain.',
    dosageGuideBn:
      'ভরা পেটে ১টি ট্যাবলেট দিনে ৩ বার (১+১+১)। ২৪ ঘণ্টায় ৪০০০ মি.গ্রা. (৮টি ট্যাবলেট)-এর বেশি খাওয়া যাবে না।',
    dosageGuideEn:
      '500 mg to 1000 mg every 6–8 hours after meals. Maximum adult dose: 4000 mg per 24 hours.',
    contraindicationsBn:
      'তীব্র লিভার রোগ বা হেপাটাইটিস (উচ্চ SGPT/ALT) থাকলে অতিরিক্ত ডোজ বিপজ্জনক।',
    contraindicationsEn:
      'Severe hepatic impairment or active liver disease; avoid duplicate paracetamol brands.',
    sideEffectsBn: 'সঠিক ডোজে পার্শ্বপ্রতিক্রিয়া খুবই কম; অতিরিক্ত ডোজে লিভারের ক্ষতি হতে পারে।',
    sideEffectsEn: 'Rare at therapeutic doses; hepatotoxicity in overdose.',
    offLabelUses: ['Post-vaccination fever prophylaxis'],
    safetyRules: { hepaticCaution: true, maxDailyDoseMg: 4000 },
  },
  {
    brandId: 202,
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
    indicationBn:
      'জ্বর ও শরীর ব্যথা কমাতে ব্যবহৃত হয় (Napa 500mg-এর সম্পূর্ণ সমমানের জেনেরিক প্যারাসিটামল)।',
    indicationEn:
      'Fever and mild-to-moderate pain relief (chemically identical generic to Napa 500 mg).',
    dosageGuideBn: 'খাবার পরে ১টি করে দিনে ৩ বার (১+১+১)।',
    dosageGuideEn: '1 tablet 3 times daily after food (max 4000 mg/day).',
    contraindicationsBn: 'লিভারের তীব্র সমস্যায় সতর্কতা অবলম্বন করুন।',
    contraindicationsEn: 'Severe hepatic dysfunction.',
    sideEffectsBn: 'নির্ধারিত মাত্রায় নিরাপদ।',
    sideEffectsEn: 'Well tolerated at standard therapeutic doses.',
    offLabelUses: [],
    safetyRules: { hepaticCaution: true, maxDailyDoseMg: 4000 },
  },
  {
    brandId: 203,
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
    indicationBn:
      'দীর্ঘস্থায়ী জ্বর, জয়েন্ট বা হাঁটুর ব্যথা এবং পেশির ব্যথায় ৮ ঘণ্টা পর্যন্ত আরাম দেয়।',
    indicationEn:
      'Sustained-release paracetamol for persistent fever, osteoarthritis pain, and muscular ache.',
    dosageGuideBn:
      'খাবার পরে ১টি ট্যাবলেট দিনে ২ বা ৩ বার (১+০+১)। চিবিয়ে বা ভেঙে খাবেন না।',
    dosageGuideEn:
      '1 tablet every 8 hours after meals; swallow whole without crushing.',
    contraindicationsBn: 'লিভারের রোগ বা অন্য প্যারাসিটামলের সাথে একসাথে খাবেন না।',
    contraindicationsEn: 'Severe liver disease; do not combine with other paracetamol products.',
    sideEffectsBn: 'স্বাভাবিক মাত্রায় নিরাপদ।',
    sideEffectsEn: 'Minimal side effects at recommended dosing.',
    offLabelUses: ['Osteoarthritis baseline analgesia'],
    safetyRules: { hepaticCaution: true, maxDailyDoseMg: 4000 },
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
    indicationBn:
      'দীর্ঘস্থায়ী ব্যথা ও জ্বরে ব্যবহৃত এক্সটেন্ডেড-রিলিজ প্যারাসিটামল (Napa Extend 665mg-এর সমমানের)।',
    indicationEn:
      'Extended-release 665 mg paracetamol (chemically identical to Napa Extend 665 mg).',
    dosageGuideBn: 'খাবার পরে দিনে ২–৩ বার (১+০+১)।',
    dosageGuideEn: '1 tablet every 8 hours after meals.',
    contraindicationsBn: 'লিভারের জটিলতায় ডাক্তারের পরামর্শ নিন।',
    contraindicationsEn: 'Hepatic impairment requires medical supervision.',
    sideEffectsBn: 'স্বাভাবিক মাত্রায় নিরাপদ।',
    sideEffectsEn: 'Generally well tolerated.',
    offLabelUses: [],
    safetyRules: { hepaticCaution: true, maxDailyDoseMg: 4000 },
  },
  {
    brandId: 205,
    brandName: 'Rolac',
    genericId: 5,
    genericName: 'Ketorolac Tromethamine',
    categoryKey: 'FEVER_PAIN',
    categoryLabelBn: 'জ্বর ও ব্যথা',
    categoryLabelEn: 'Fever & Pain',
    dosageForm: 'Tablet',
    strength: '10 mg',
    strengthNormalized: '10MG',
    manufacturer: 'Renata Limited',
    unitPrice: 12.0,
    indicationBn:
      'অপারেশন পরবর্তী তীব্র ব্যথা, দাঁতের তীব্র ব্যথা বা আঘাতজনিত তীব্র ব্যথায় স্বল্পমেয়াদে ব্যবহৃত হয়।',
    indicationEn:
      'Short-term management of moderate-to-severe acute pain (post-operative or dental pain).',
    dosageGuideBn:
      'ভরা পেটে ১টি ট্যাবলেট দিনে ২ বার (সর্বোচ্চ ৫ দিনের বেশি একটানা খাওয়া নিষেধ)।',
    dosageGuideEn:
      '10 mg after meals every 8–12 hours. Maximum duration must not exceed 5 days.',
    contraindicationsBn:
      'কিডনির সমস্যা (উচ্চ S. Creatinine), পেপটিক আলসার, হাঁপানি এবং গর্ভাবস্থায় সম্পূর্ণ নিষিদ্ধ (DANGER)।',
    contraindicationsEn:
      'STRICTLY CONTRAINDICATED in renal impairment (elevated Serum Creatinine), active peptic ulcer, NSAID-sensitive asthma, and pregnancy.',
    sideEffectsBn: 'পাকস্থলীতে জ্বালাপোড়া, আলসার, কিডনির কার্যক্ষমতা হ্রাস।',
    sideEffectsEn: 'GI bleeding/ulceration, acute kidney injury, elevated blood pressure.',
    offLabelUses: ['Acute renal colic'],
    safetyRules: {
      renalCaution: true,
      asthmaCaution: true,
      pregnancyCaution: true,
      maxDurationDays: 5,
    },
  },
  {
    brandId: 206,
    brandName: 'Torad',
    genericId: 5,
    genericName: 'Ketorolac Tromethamine',
    categoryKey: 'FEVER_PAIN',
    categoryLabelBn: 'জ্বর ও ব্যথা',
    categoryLabelEn: 'Fever & Pain',
    dosageForm: 'Tablet',
    strength: '10 mg',
    strengthNormalized: '10MG',
    manufacturer: 'Incepta Pharmaceuticals Ltd.',
    unitPrice: 12.0,
    indicationBn:
      'তীব্র ব্যথা উপশমে স্বল্পমেয়াদে ব্যবহৃত শক্তিশালী ব্যথার ঔষধ (Rolac 10mg-এর সমমানের)।',
    indicationEn:
      'Short-term acute pain management (chemically identical generic to Rolac 10 mg).',
    dosageGuideBn: 'খাবার পরে দিনে ১–২ বার (সর্বোচ্চ ৫ দিন)।',
    dosageGuideEn: '10 mg after meals for no more than 5 days.',
    contraindicationsBn:
      'কিডনি রোগ (উচ্চ ক্রিয়েটিনিন), গ্যাস্ট্রিক আলসার ও হাঁপানিতে নিষিদ্ধ।',
    contraindicationsEn:
      'Contraindicated in kidney disease, peptic ulcer, and asthma.',
    sideEffectsBn: 'বুক জ্বালাপোড়া ও কিডনির ওপর চাপ।',
    sideEffectsEn: 'Gastric irritation and nephrotoxicity risk.',
    offLabelUses: [],
    safetyRules: {
      renalCaution: true,
      asthmaCaution: true,
      pregnancyCaution: true,
      maxDurationDays: 5,
    },
  },
  {
    brandId: 301,
    brandName: 'Monas',
    genericId: 4,
    genericName: 'Montelukast',
    categoryKey: 'ALLERGY_ASTHMA',
    categoryLabelBn: 'অ্যালার্জি ও হাঁপানি',
    categoryLabelEn: 'Allergy & Asthma',
    dosageForm: 'Tablet',
    strength: '10 mg',
    strengthNormalized: '10MG',
    manufacturer: 'ACME Laboratories Ltd.',
    unitPrice: 16.0,
    indicationBn:
      'হাঁপানি (Asthma) প্রতিরোধে, দীর্ঘমেয়াদী সর্দি-হাঁচি (Allergic Rhinitis) এবং শ্বাসকষ্ট নিয়ন্ত্রণে ব্যবহৃত হয়।',
    indicationEn:
      'Prophylaxis and chronic treatment of asthma, exercise-induced bronchoconstriction, and seasonal/perennial allergic rhinitis.',
    dosageGuideBn: 'প্রতিদিন রাতে ঘুমানোর আগে ১টি ট্যাবলেট (০+০+১)।',
    dosageGuideEn: 'One 10 mg tablet once daily in the evening (0+0+1).',
    contraindicationsBn:
      'মন্টেলুকাস্টে অ্যালার্জি থাকলে নিষিদ্ধ; হঠাৎ তীব্র শ্বাসকষ্টের ইনহেলারের বিকল্প নয়।',
    contraindicationsEn:
      'Hypersensitivity to montelukast; not for reversal of acute asthma attacks.',
    sideEffectsBn: 'হালকা ঘুম ভাব, মাথাব্যথা বা মেজাজের পরিবর্তন হতে পারে।',
    sideEffectsEn: 'Mild headache, drowsiness, or vivid dreams.',
    offLabelUses: ['Chronic idiopathic urticaria'],
    safetyRules: {},
  },
  {
    brandId: 302,
    brandName: 'M-Kast',
    genericId: 4,
    genericName: 'Montelukast',
    categoryKey: 'ALLERGY_ASTHMA',
    categoryLabelBn: 'অ্যালার্জি ও হাঁপানি',
    categoryLabelEn: 'Allergy & Asthma',
    dosageForm: 'Tablet',
    strength: '10 mg',
    strengthNormalized: '10MG',
    manufacturer: 'Drug International Ltd.',
    unitPrice: 15.0,
    indicationBn:
      'হাঁপানি ও অ্যালার্জিক সর্দি-কাশি নিয়ন্ত্রণে ব্যবহৃত (Monas 10mg-এর সমমানের ও সাশ্রয়ী বিকল্প)।',
    indicationEn:
      'Asthma prophylaxis and allergic rhinitis (chemically identical generic to Monas 10 mg).',
    dosageGuideBn: 'রাতে ১টি করে ট্যাবলেট (০+০+১)।',
    dosageGuideEn: '10 mg once daily at bedtime (0+0+1).',
    contraindicationsBn: 'মন্টেলুকাস্টে সংবেদনশীলতা থাকলে পরিহার্য।',
    contraindicationsEn: 'Hypersensitivity to montelukast.',
    sideEffectsBn: 'হালকা মাথাব্যথা বা ক্লান্তি।',
    sideEffectsEn: 'Mild headache or fatigue.',
    offLabelUses: [],
    safetyRules: {},
  },
  {
    brandId: 303,
    brandName: 'Arokast',
    genericId: 4,
    genericName: 'Montelukast',
    categoryKey: 'ALLERGY_ASTHMA',
    categoryLabelBn: 'অ্যালার্জি ও হাঁপানি',
    categoryLabelEn: 'Allergy & Asthma',
    dosageForm: 'Tablet',
    strength: '10 mg',
    strengthNormalized: '10MG',
    manufacturer: 'Aristopharma Ltd.',
    unitPrice: 15.5,
    indicationBn: 'অ্যালার্জিক রাইনাইটিস ও হাঁপানি প্রতিরোধে ব্যবহৃত (Monas 10mg-এর সমমানের)।',
    indicationEn: 'Allergic rhinitis and asthma maintenance (same generic as Monas 10 mg).',
    dosageGuideBn: 'প্রতিদিন রাতে ১টি ট্যাবলেট (০+০+১)।',
    dosageGuideEn: '10 mg once daily in the evening.',
    contraindicationsBn: 'মন্টেলুকাস্টে অ্যালার্জি থাকলে নিষিদ্ধ।',
    contraindicationsEn: 'Hypersensitivity to montelukast.',
    sideEffectsBn: 'হালকা মাথাব্যথা।',
    sideEffectsEn: 'Mild headache.',
    offLabelUses: [],
    safetyRules: {},
  },
  {
    brandId: 401,
    brandName: 'Bizoran',
    genericId: 7,
    genericName: 'Amlodipine + Olmesartan Medoxomil',
    categoryKey: 'HIGH_BP',
    categoryLabelBn: 'উচ্চ রক্তচাপ (High BP)',
    categoryLabelEn: 'High BP & Cardiac',
    dosageForm: 'Tablet',
    strength: '5/20 mg',
    strengthNormalized: '5MG+20MG',
    manufacturer: 'Beximco Pharmaceuticals Ltd.',
    unitPrice: 14.0,
    indicationBn:
      'উচ্চ রক্তচাপ (Hypertension) নিয়ন্ত্রণে ব্যবহৃত কম্বিনেশন ঔষধ, যখন একটি ঔষধে প্রেশার পুরোপুরি নিয়ন্ত্রণে আসে না।',
    indicationEn:
      'Hypertension control using dual calcium-channel blocker (Amlodipine 5 mg) and ARB (Olmesartan 20 mg).',
    dosageGuideBn:
      'প্রতিদিন নির্দিষ্ট সময়ে ১টি ট্যাবলেট (সাধারণত রাতে ০+০+১ বা সকালে ১+০+০)। ডাক্তারের পরামর্শ ছাড়া হঠাৎ বন্ধ করবেন না।',
    dosageGuideEn:
      '1 tablet once daily at the same time each day. Do not discontinue abruptly.',
    contraindicationsBn:
      'গর্ভাবস্থায় সম্পূর্ণ নিষিদ্ধ (DANGER)। তীব্র কিডনি আর্টারি স্টেনোসিসে সতর্কতা প্রয়োজন।',
    contraindicationsEn:
      'Strictly contraindicated in pregnancy (fetal toxicity); monitor renal function and serum potassium.',
    sideEffectsBn: 'হালকা মাথা ঘোরা বা পায়ের গোড়ালিতে সামান্য পানি আসা (Ankle edema)।',
    sideEffectsEn: 'Mild dizziness, flushing, or peripheral ankle edema.',
    offLabelUses: [],
    safetyRules: { pregnancyCaution: true, renalCaution: true },
  },
  {
    brandId: 402,
    brandName: 'Camlosart',
    genericId: 7,
    genericName: 'Amlodipine + Olmesartan Medoxomil',
    categoryKey: 'HIGH_BP',
    categoryLabelBn: 'উচ্চ রক্তচাপ (High BP)',
    categoryLabelEn: 'High BP & Cardiac',
    dosageForm: 'Tablet',
    strength: '5/20 mg',
    strengthNormalized: '5MG+20MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 14.0,
    indicationBn:
      'উচ্চ রক্তচাপ নিয়ন্ত্রণে ব্যবহৃত (Bizoran 5/20mg-এর সম্পূর্ণ সমমানের জেনেরিক কম্বিনেশন)।',
    indicationEn:
      'Hypertension therapy (chemically identical generic combination to Bizoran 5/20 mg).',
    dosageGuideBn: 'দিনে ১টি ট্যাবলেট নিয়মিত।',
    dosageGuideEn: '1 tablet once daily.',
    contraindicationsBn: 'গর্ভাবস্থায় সম্পূর্ণ নিষিদ্ধ।',
    contraindicationsEn: 'Contraindicated during pregnancy.',
    sideEffectsBn: 'হালকা মাথা ঘোরা বা গোড়ালি ফোলা।',
    sideEffectsEn: 'Dizziness or mild ankle swelling.',
    offLabelUses: [],
    safetyRules: { pregnancyCaution: true, renalCaution: true },
  },
  {
    brandId: 501,
    brandName: 'Amaryl',
    genericId: 8,
    genericName: 'Glimepiride',
    categoryKey: 'DIABETES',
    categoryLabelBn: 'ডায়াবেটিস (Diabetes)',
    categoryLabelEn: 'Diabetes',
    dosageForm: 'Tablet',
    strength: '2 mg',
    strengthNormalized: '2MG',
    manufacturer: 'Sanofi Bangladesh Ltd.',
    unitPrice: 11.5,
    indicationBn:
      'টাইপ-২ ডায়াবেটিস রোগীদের রক্তের সুগার নিয়ন্ত্রণে রাখার জন্য ব্যবহৃত হয়।',
    indicationEn:
      'Type 2 Diabetes Mellitus glycemic control as monotherapy or with Metformin.',
    dosageGuideBn:
      'সকালের প্রধান নাস্তার ঠিক আগে বা প্রথম লোকমার সাথে ১টি ট্যাবলেট (১+০+০)। ঔষধ খেয়ে খাবার বাদ দেবেন না।',
    dosageGuideEn:
      'Take once daily immediately before or with the first main meal (breakfast). Never skip meals after taking.',
    contraindicationsBn:
      'টাইপ-১ ডায়াবেটিস, ডায়াবেটিক কিটোঅ্যাসিডোসিস, গর্ভাবস্থা এবং তীব্র কিডনি বা লিভার রোগে নিষিদ্ধ।',
    contraindicationsEn:
      'Type 1 diabetes, diabetic ketoacidosis, severe renal/hepatic impairment, and pregnancy.',
    sideEffectsBn:
      'রক্তের সুগার কমে যাওয়া (Hypoglycemia: মাথা ঘোরা, অতিরিক্ত ঘাম, বুক ধরফর করা)।',
    sideEffectsEn:
      'Hypoglycemia (sweating, tremor, dizziness) if meals are delayed or skipped.',
    offLabelUses: [],
    safetyRules: {
      renalCaution: true,
      hepaticCaution: true,
      pregnancyCaution: true,
    },
  },
  {
    brandId: 502,
    brandName: 'Secrin',
    genericId: 8,
    genericName: 'Glimepiride',
    categoryKey: 'DIABETES',
    categoryLabelBn: 'ডায়াবেটিস (Diabetes)',
    categoryLabelEn: 'Diabetes',
    dosageForm: 'Tablet',
    strength: '2 mg',
    strengthNormalized: '2MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 7.0,
    indicationBn:
      'টাইপ-২ ডায়াবেটিস নিয়ন্ত্রণে ব্যবহৃত (Amaryl 2mg-এর সমমানের জেনেরিক ও সাশ্রয়ী বিকল্প)।',
    indicationEn:
      'Type 2 diabetes control (chemically identical generic to Amaryl 2 mg at lower cost).',
    dosageGuideBn: 'সকালের নাস্তার ঠিক আগে ১টি ট্যাবলেট (১+০+০)।',
    dosageGuideEn: '1 tablet daily with breakfast.',
    contraindicationsBn: 'গর্ভাবস্থা এবং তীব্র কিডনি/লিভার সমস্যায় নিষিদ্ধ।',
    contraindicationsEn: 'Contraindicated in pregnancy and severe kidney/liver disease.',
    sideEffectsBn: 'সময়মতো না খেলে সুগার কমে যেতে পারে (Hypoglycemia)।',
    sideEffectsEn: 'Risk of hypoglycemia if meals are skipped.',
    offLabelUses: [],
    safetyRules: {
      renalCaution: true,
      hepaticCaution: true,
      pregnancyCaution: true,
    },
  },
  {
    brandId: 601,
    brandName: 'Zimax',
    genericId: 9,
    genericName: 'Azithromycin',
    categoryKey: 'ANTIBIOTIC',
    categoryLabelBn: 'অ্যান্টিবায়োটিক',
    categoryLabelEn: 'Antibiotic',
    dosageForm: 'Tablet',
    strength: '500 mg',
    strengthNormalized: '500MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 35.0,
    indicationBn:
      'গলা ব্যথা, টনসিলের ইনফেকশন, সাইনুসাইটিস, শ্বাসতন্ত্রের ব্যাকটেরিয়াল ইনফেকশন ও টাইফয়েড জ্বরে ব্যবহৃত অ্যান্টিবায়োটিক।',
    indicationEn:
      'Bacterial respiratory tract infections, pharyngitis/tonsillitis, sinusitis, skin infections, and enteric fever.',
    dosageGuideBn:
      'দিনে ১টি ট্যাবলেট (৫০০ মি.গ্রা.) টানা ৩ থেকে ৫ দিন। অ্যান্টিবায়োটিকের পূর্ণ কোর্স অবশ্যই শেষ করতে হবে।',
    dosageGuideEn:
      '500 mg once daily for 3 to 5 days. Always complete the full prescribed antibiotic course.',
    contraindicationsBn:
      'ম্যাক্রোলাইড অ্যান্টিবায়োটিকে (Azithromycin/Erythromycin) অ্যালার্জি বা তীব্র লিভার রোগে নিষিদ্ধ।',
    contraindicationsEn:
      'Known hypersensitivity to azithromycin/macrolides or history of cholestatic jaundice.',
    sideEffectsBn: 'পেটে হালকা মোচড়ানো, পাতলা পায়খানা বা বমি ভাব।',
    sideEffectsEn: 'Mild diarrhea, abdominal cramping, or nausea.',
    offLabelUses: [],
    safetyRules: { hepaticCaution: true },
  },
  {
    brandId: 602,
    brandName: 'Tridosil',
    genericId: 9,
    genericName: 'Azithromycin',
    categoryKey: 'ANTIBIOTIC',
    categoryLabelBn: 'অ্যান্টিবায়োটিক',
    categoryLabelEn: 'Antibiotic',
    dosageForm: 'Tablet',
    strength: '500 mg',
    strengthNormalized: '500MG',
    manufacturer: 'Incepta Pharmaceuticals Ltd.',
    unitPrice: 35.0,
    indicationBn:
      'ব্যাকটেরিয়াল ইনফেকশন ও গলা/শ্বাসতন্ত্রের সংক্রমণে ব্যবহৃত (Zimax 500mg-এর সমমানের জেনেরিক)।',
    indicationEn:
      'Macrolide antibiotic for bacterial infections (chemically identical generic to Zimax 500 mg).',
    dosageGuideBn: 'দিনে ১টি ট্যাবলেট ডাক্তারের পরামর্শ অনুযায়ী ৩–৫ দিন।',
    dosageGuideEn: '500 mg once daily for 3–5 days.',
    contraindicationsBn: 'অ্যাজিথ্রোমাইসিনে অ্যালার্জি থাকলে নিষিদ্ধ।',
    contraindicationsEn: 'Hypersensitivity to macrolide antibiotics.',
    sideEffectsBn: 'হালকা পেট খারাপ বা বমি ভাব।',
    sideEffectsEn: 'Mild GI upset.',
    offLabelUses: [],
    safetyRules: { hepaticCaution: true },
  },
  {
    brandId: 701,
    brandName: 'Tryptin',
    genericId: 6,
    genericName: 'Amitriptyline',
    categoryKey: 'FEVER_PAIN',
    categoryLabelBn: 'মাইগ্রেন ও স্নায়ু ব্যথা',
    categoryLabelEn: 'Migraine & Nerve Pain',
    dosageForm: 'Tablet',
    strength: '10 mg',
    strengthNormalized: '10MG',
    manufacturer: 'Square Pharmaceuticals PLC',
    unitPrice: 2.0,
    indicationBn:
      'মাইগ্রেন মাথাব্যথা প্রতিরোধে, টেনশন হেডেক, হাত-পা ঝিনঝিন করা (Neuropathic pain) এবং ঘুমের সমস্যায় স্বল্প মাত্রায় ব্যবহৃত হয়।',
    indicationEn:
      'Migraine prophylaxis, chronic tension headache, diabetic neuropathic pain, and depression.',
    dosageGuideBn:
      'হালকা ঘুম ভাব হতে পারে বলে প্রতিদিন রাতে খাবার পরে ১টি ট্যাবলেট (০+০+১) সেবন করা হয়।',
    dosageGuideEn:
      'Usually 10 mg to 25 mg once daily at night (0+0+1) due to mild sedative effect.',
    contraindicationsBn:
      'সাম্প্রতিক হার্ট অ্যাটাক (MI) বা মারাত্মক হার্ট রিদমের সমস্যায় নিষিদ্ধ।',
    contraindicationsEn:
      'Recent myocardial infarction or severe cardiac conduction block.',
    sideEffectsBn: 'মুখ শুকিয়ে যাওয়া ও রাতে ঘুম ভাব হওয়া স্বাভাবিক।',
    sideEffectsEn: 'Dry mouth and mild nighttime drowsiness.',
    offLabelUses: [
      'Migraine prophylaxis',
      'Tension headache prevention',
      'Neuropathic pain & tingling',
      'Irritable Bowel Syndrome (IBS)',
    ],
    safetyRules: { cardiacCaution: true },
  },
];

function attachAlternatives(
  items: Omit<MedicineExplorerItem, 'id' | 'sameGenericAlternatives'>[]
): MedicineExplorerItem[] {
  const mergedInput: Omit<
    MedicineExplorerItem,
    'id' | 'sameGenericAlternatives'
  >[] = [...items];
  const seenKeys = new Set(
    items.map(
      (i) =>
        `${i.brandName.toLowerCase()}__${(i.strengthNormalized || '').toUpperCase()}`
    )
  );

  for (const seed of PRE_SEEDED_BD_MEDICINES) {
    const key = `${seed.brandName.toLowerCase()}__${(seed.strengthNormalized || '').toUpperCase()}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    mergedInput.push({
      brandId: seed.brandId,
      brandName: seed.brandName,
      genericId: seed.genericId || 0,
      genericName: seed.genericName,
      categoryKey: seed.categoryKey,
      categoryLabelBn: seed.categoryLabelBn,
      categoryLabelEn: seed.categoryLabelEn,
      dosageForm: seed.dosageForm,
      strength: seed.strength,
      strengthNormalized: (seed.strengthNormalized || seed.strength || '').toUpperCase(),
      manufacturer: seed.manufacturer,
      unitPrice: seed.unitPrice,
      indicationBn: seed.indicationBn,
      indicationEn: seed.indicationEn,
      dosageGuideBn: seed.dosageGuideBn,
      dosageGuideEn: seed.dosageGuideEn,
      contraindicationsBn: seed.contraindicationsBn,
      contraindicationsEn: seed.contraindicationsEn,
      sideEffectsBn: seed.sideEffectsBn,
      sideEffectsEn: seed.sideEffectsEn,
      offLabelUses: [],
      safetyRules: {},
    });
  }

  return mergedInput.map((med) => {
    const siblings = mergedInput
      .filter(
        (candidate) =>
          (candidate.genericId === med.genericId ||
            candidate.genericName.toLowerCase() ===
              med.genericName.toLowerCase()) &&
          candidate.strengthNormalized === med.strengthNormalized &&
          candidate.brandName.toLowerCase() !== med.brandName.toLowerCase()
      )
      .map((s) => ({
        brandId: s.brandId,
        brandName: s.brandName,
        dosageForm: s.dosageForm,
        strength: s.strength,
        manufacturer: s.manufacturer,
        unitPrice: s.unitPrice,
      }));

    return {
      ...med,
      id: med.brandId,
      sameGenericAlternatives: siblings,
    };
  });
}

function inferCategoryFromGeneric(
  genericName: string,
  indication: string
): {
  categoryKey: MedicineExplorerItem['categoryKey'];
  categoryLabelBn: string;
  categoryLabelEn: string;
} {
  const combined = `${genericName} ${indication}`.toLowerCase();
  if (/esomeprazole|omeprazole|pantoprazole|rabeprazole|famotidine|ulcer|gastric|gerd/.test(combined)) {
    return {
      categoryKey: 'GASTRIC',
      categoryLabelBn: 'গ্যাস্ট্রিক ও আলসার',
      categoryLabelEn: 'Gastric & Ulcer',
    };
  }
  if (/azithromycin|amoxicillin|cefuroxime|cefixime|ciprofloxacin|antibiotic|infection/.test(combined)) {
    return {
      categoryKey: 'ANTIBIOTIC',
      categoryLabelBn: 'অ্যান্টিবায়োটিক',
      categoryLabelEn: 'Antibiotic',
    };
  }
  if (/glimepiride|metformin|linagliptin|sitagliptin|insulin|diabetes|glycemic/.test(combined)) {
    return {
      categoryKey: 'DIABETES',
      categoryLabelBn: 'ডায়াবেটিস (Diabetes)',
      categoryLabelEn: 'Diabetes',
    };
  }
  if (/amlodipine|olmesartan|losartan|bisoprolol|atenolol|hypertension|blood pressure/.test(combined)) {
    return {
      categoryKey: 'HIGH_BP',
      categoryLabelBn: 'উচ্চ রক্তচাপ (High BP)',
      categoryLabelEn: 'High BP & Cardiac',
    };
  }
  if (/montelukast|fexofenadine|cetirizine|asthma|allergic|rhinitis/.test(combined)) {
    return {
      categoryKey: 'ALLERGY_ASTHMA',
      categoryLabelBn: 'অ্যালার্জি ও হাঁপানি',
      categoryLabelEn: 'Allergy & Asthma',
    };
  }
  return {
    categoryKey: 'FEVER_PAIN',
    categoryLabelBn: 'জ্বর ও ব্যথা',
    categoryLabelEn: 'Fever & Pain',
  };
}

function cleanMedexText(raw?: unknown, maxLength = 260): string {
  return sanitizeClinicalText(raw, maxLength);
}

function extractUnitPriceFromPackageText(
  packageContainer?: string | null,
  fallbackPrice = 5.0
): number {
  if (!packageContainer) return fallbackPrice;
  const match = packageContainer.match(/(?:৳|tk\.?|bdt)\s*([0-9]+(?:\.[0-9]+)?)/i);
  if (match && match[1]) {
    const parsed = Number.parseFloat(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return fallbackPrice;
}

const CATEGORY_GENERIC_PATTERNS: Record<string, string[]> = {
  GASTRIC: [
    '%omeprazole%',
    '%esomeprazole%',
    '%pantoprazole%',
    '%rabeprazole%',
    '%famotidine%',
    '%antacid%',
  ],
  ANTIBIOTIC: [
    '%azithromycin%',
    '%amoxicillin%',
    '%cef%',
    '%ciprofloxacin%',
    '%metronidazole%',
  ],
  DIABETES: [
    '%metformin%',
    '%glimepiride%',
    '%linagliptin%',
    '%sitagliptin%',
    '%vildagliptin%',
    '%insulin%',
  ],
  HIGH_BP: [
    '%amlodipine%',
    '%losartan%',
    '%olmesartan%',
    '%bisoprolol%',
    '%atenolol%',
    '%telmisartan%',
  ],
  ALLERGY_ASTHMA: [
    '%montelukast%',
    '%fexofenadine%',
    '%cetirizine%',
    '%levocetirizine%',
    '%salbutamol%',
  ],
  FEVER_PAIN: [
    '%paracetamol%',
    '%naproxen%',
    '%ketorolac%',
    '%aceclofenac%',
    '%ibuprofen%',
    '%tramadol%',
  ],
};

const SEARCHABLE_BRAND_COLUMNS = [
  'brand_name',
  'generic_name_raw',
  'strength',
  'strength_normalized',
  'dosage_form',
  'manufacturer',
] as const;

function sanitizePostgrestToken(raw: string): string {
  return raw
    .replace(/[,()*%\\"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

function tokenizeSearchQuery(q: string): string[] {
  const sanitizedFull = q.replace(/[,()*%\\"']/g, ' ').trim();
  if (!sanitizedFull) return [];

  const tokens: string[] = [];
  const seen = new Set<string>();

  for (const part of sanitizedFull.split(/\s+/)) {
    const clean = sanitizePostgrestToken(part);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tokens.push(clean);
    if (tokens.length >= 5) break;
  }

  return tokens;
}

function buildTokenOrClause(token: string): string {
  return SEARCHABLE_BRAND_COLUMNS.map(
    (col) => `${col}.ilike.%${token}%`
  ).join(',');
}

function buildPrimarySearchOrClauses(q: string): string[] {
  const tokens = tokenizeSearchQuery(q);
  if (tokens.length === 0) return [];
  return tokens.map((token) => buildTokenOrClause(token));
}

function buildPhoneticFallbackOrClauses(q: string): string[] | null {
  const tokens = tokenizeSearchQuery(q);
  if (tokens.length === 0) return null;

  // Apply phonetic variant expansion on the first alphabetic token (e.g. "Seklo 20" -> ["Seclo", "20"])
  const primaryIdx = tokens.findIndex((t) => /[a-zA-Z]{2,}/.test(t));
  if (primaryIdx === -1) return null;

  const targetToken = tokens[primaryIdx];
  const loweredTarget = targetToken.toLowerCase();
  const variants = generateMedicineSearchVariants(targetToken)
    .map(sanitizePostgrestToken)
    .filter((v) => v.length >= 2 && v.toLowerCase() !== loweredTarget);
  const uniqueVariants = Array.from(new Set(variants)).slice(0, 4);
  if (uniqueVariants.length === 0) return null;

  const phoneticClauses: string[] = [];
  for (const term of uniqueVariants) {
    phoneticClauses.push(`brand_name.ilike.${term}%`);
    phoneticClauses.push(`generic_name_raw.ilike.${term}%`);
  }

  const allClauses = [phoneticClauses.join(',')];
  for (let i = 0; i < tokens.length; i++) {
    if (i === primaryIdx) continue;
    allClauses.push(buildTokenOrClause(tokens[i]));
  }
  return allClauses;
}

function buildCategoryOrClause(category: string): string | null {
  if (!category || category === 'ALL') return null;
  const patterns = CATEGORY_GENERIC_PATTERNS[category];
  if (!patterns || patterns.length === 0) return null;
  return patterns.map((p) => `generic_name_raw.ilike.${p}`).join(',');
}

export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;
  const q = (searchParams.get('q') ?? '').trim();
  const rawCategory = (searchParams.get('category') || 'ALL')
    .trim()
    .toUpperCase();

  const parsedLimit = Number.parseInt(searchParams.get('limit') || '30', 10);
  const limit = Math.min(
    100,
    Math.max(1, Number.isFinite(parsedLimit) ? parsedLimit : 30)
  );

  const rawOffsetParam = searchParams.get('offset');
  const rawPageParam = searchParams.get('page');
  let offset = 0;
  if (rawOffsetParam !== null && rawOffsetParam.trim() !== '') {
    const parsedOffset = Number.parseInt(rawOffsetParam, 10);
    offset = Number.isFinite(parsedOffset) ? Math.max(0, parsedOffset) : 0;
  } else if (rawPageParam !== null && rawPageParam.trim() !== '') {
    const parsedPage = Number.parseInt(rawPageParam, 10);
    const safePage = Number.isFinite(parsedPage) ? Math.max(1, parsedPage) : 1;
    offset = (safePage - 1) * limit;
  }

  const fullFallbackList = attachAlternatives(CANONICAL_BD_EXPLORER_CATALOG);
  const canonicalByKey = new Map<string, MedicineExplorerItem>();
  for (const c of fullFallbackList) {
    canonicalByKey.set(
      `${c.brandName.toLowerCase()}__${c.strengthNormalized.toUpperCase()}`,
      c
    );
  }

  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';

  const hasSupabaseCreds =
    Boolean(supabaseUrl) &&
    Boolean(supabaseKey) &&
    !supabaseUrl.includes('placeholder') &&
    !supabaseKey.includes('placeholder');

  if (hasSupabaseCreds) {
    try {
      const supabase = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const primarySearchClauses = buildPrimarySearchOrClauses(q);
      const phoneticSearchClauses = buildPhoneticFallbackOrClauses(q);
      const categoryOrClause = buildCategoryOrClause(rawCategory);

      const selectColumns = `
        id,
        brand_name,
        dosage_form,
        strength,
        strength_normalized,
        manufacturer,
        package_container,
        generic_id,
        generic_name_raw,
        generics (
          id,
          generic_name,
          indication,
          indication_description,
          dosage_description,
          contraindications_description,
          side_effects_description,
          off_label_uses,
          safety_rules
        )
      `;

      const executeUnifiedQuery = async (activeSearchClauses: string[]) => {
        const applyFilters = <T extends { or: (filters: string) => T }>(
          queryBuilder: T
        ): T => {
          let qb = queryBuilder;
          for (const clause of activeSearchClauses) {
            if (clause) {
              qb = qb.or(clause);
            }
          }
          if (categoryOrClause) {
            qb = qb.or(categoryOrClause);
          }
          return qb;
        };

        const { data, count, error } = await applyFilters(
          supabase.from('brands').select(selectColumns, { count: 'exact' })
        )
          .order('brand_name', { ascending: true })
          .order('id', { ascending: true })
          .range(offset, offset + limit - 1);

        if (error && error.code === 'PGRST103') {
          const { count: exactCount } = await applyFilters(
            supabase.from('brands').select('id', { count: 'exact', head: true })
          );
          return {
            rows: [] as any[],
            totalCount: typeof exactCount === 'number' ? exactCount : 0,
            outOfRange: true,
          };
        }

        if (error) {
          throw error;
        }

        const rows = Array.isArray(data) ? data : [];
        return {
          rows,
          totalCount: typeof count === 'number' ? count : rows.length,
          outOfRange: false,
        };
      };

      // Single unified query so `count` and `items` always come from the exact same filtered dataset.
      let queryResult = await executeUnifiedQuery(primarySearchClauses);

      // Only fall back to phonetic prefix matching when the exact search returned 0 total matches
      // (e.g. spelling confusion like "Seklo 20" -> "Seclo 20" or "Sargel" -> "Sergel").
      if (
        queryResult.totalCount === 0 &&
        phoneticSearchClauses &&
        phoneticSearchClauses.length > 0
      ) {
        queryResult = await executeUnifiedQuery(phoneticSearchClauses);
      }

      const rawRows = queryResult.rows;
      const totalCount = queryResult.totalCount;

      if (queryResult.outOfRange || (offset >= totalCount && totalCount > 0)) {
        return NextResponse.json(
          {
            items: [],
            medicines: [],
            totalCount,
            total: 0,
            hasMore: false,
            query: q,
            echoQuery: q,
            offset,
            limit,
            page: Math.floor(offset / limit) + 1,
            category: rawCategory,
          },
          { status: 200, headers: NO_STORE_HEADERS }
        );
      }

      // Fetch sibling brands from Supabase for discovered generic_ids so Same-Generic Alternatives are populated
      const genericIds = Array.from(
        new Set(
          rawRows
            .map((r: any) => Number(r.generic_id))
            .filter((id) => Number.isFinite(id) && id > 0)
        )
      ).slice(0, 20);

      let dbSiblingRows: any[] = [];
      if (genericIds.length > 0) {
        const { data: sibs } = await supabase
          .from('brands')
          .select(
            'id, brand_name, generic_id, strength, strength_normalized, dosage_form, manufacturer, package_container'
          )
          .in('generic_id', genericIds)
          .limit(120);
        if (Array.isArray(sibs)) {
          dbSiblingRows = sibs;
        }
      }

      const items: MedicineExplorerItem[] = [];

      for (const row of rawRows as any[]) {
        const brandIdNum = Number(row.id);
        const bName = String(row.brand_name || '').trim();
        if (!Number.isFinite(brandIdNum) || !bName) continue;

        const rowNormStrength = normalizeStrength(
          String(row.strength || '')
        ).normalized;
        const normStr = String(
          row.strength_normalized || rowNormStrength
        ).toUpperCase();

        const joinedGeneric = Array.isArray(row.generics)
          ? row.generics[0]
          : row.generics;

        const gName = sanitizeClinicalText(
          joinedGeneric?.generic_name ||
            row.generic_name_raw ||
            'Generic Molecule'
        );
        const conciseIndication = cleanMedexText(
          joinedGeneric?.indication ||
            joinedGeneric?.indication_description ||
            '',
          220
        );
        const indicationRaw = cleanMedexText(
          joinedGeneric?.indication_description ||
            joinedGeneric?.indication ||
            '',
          260
        );

        const catInfo = inferCategoryFromGeneric(gName, indicationRaw);
        const canonicalExact = canonicalByKey.get(
          `${bName.toLowerCase()}__${normStr}`
        );
        const canonicalGenericTemplate = CANONICAL_BD_EXPLORER_CATALOG.find(
          (c) => c.genericName.toLowerCase() === gName.toLowerCase()
        );

        const unitPrice = extractUnitPriceFromPackageText(
          row.package_container,
          canonicalExact?.unitPrice ??
            (catInfo.categoryKey === 'ANTIBIOTIC' ? 35.0 : 7.0)
        );

        const canonicalSiblings = CANONICAL_BD_EXPLORER_CATALOG.filter(
          (c) =>
            c.genericName.toLowerCase() === gName.toLowerCase() &&
            c.strengthNormalized.toUpperCase() === normStr &&
            c.brandName.toLowerCase() !== bName.toLowerCase()
        ).map((s) => ({
          brandId: s.brandId,
          brandName: s.brandName,
          dosageForm: s.dosageForm,
          strength: s.strength,
          manufacturer: s.manufacturer,
          unitPrice: s.unitPrice,
        }));

        const supabaseSiblings = dbSiblingRows
          .filter(
            (s) =>
              Number(s.generic_id) === Number(row.generic_id) &&
              String(s.strength_normalized || '').toUpperCase() === normStr &&
              String(s.brand_name || '').toLowerCase() !== bName.toLowerCase()
          )
          .slice(0, 6)
          .map((s) => ({
            brandId: Number(s.id),
            brandName: String(s.brand_name),
            dosageForm: String(s.dosage_form || 'Tablet'),
            strength: String(s.strength || ''),
            manufacturer: String(s.manufacturer || 'Bangladesh Pharma'),
            unitPrice: extractUnitPriceFromPackageText(
              s.package_container,
              unitPrice
            ),
          }));

        const mergedSiblings = [...canonicalSiblings, ...supabaseSiblings].filter(
          (v, i, arr) =>
            arr.findIndex(
              (x) => x.brandName.toLowerCase() === v.brandName.toLowerCase()
            ) === i
        );

        const cleanDosage = cleanMedexText(
          joinedGeneric?.dosage_description,
          240
        );
        const cleanContra = cleanMedexText(
          joinedGeneric?.contraindications_description,
          240
        );
        const cleanSideEffects = cleanMedexText(
          joinedGeneric?.side_effects_description,
          240
        );

        items.push({
          id: brandIdNum,
          brandId: brandIdNum,
          brandName: bName,
          genericId: Number(row.generic_id || joinedGeneric?.id || 0),
          genericName: gName,
          categoryKey: canonicalExact?.categoryKey || catInfo.categoryKey,
          categoryLabelBn:
            canonicalExact?.categoryLabelBn || catInfo.categoryLabelBn,
          categoryLabelEn:
            canonicalExact?.categoryLabelEn || catInfo.categoryLabelEn,
          dosageForm:
            sanitizeClinicalText(row.dosage_form) ||
            canonicalExact?.dosageForm ||
            'Tablet',
          strength:
            sanitizeClinicalText(row.strength) ||
            canonicalExact?.strength ||
            'Standard',
          strengthNormalized: normStr,
          manufacturer:
            sanitizeClinicalText(row.manufacturer) ||
            canonicalExact?.manufacturer ||
            'Bangladesh Pharma',
          unitPrice,
          indicationBn:
            canonicalExact?.indicationBn ||
            canonicalGenericTemplate?.indicationBn ||
            formatBanglaClinicalText(
              conciseIndication || indicationRaw,
              'ডাক্তারের পরামর্শ অনুযায়ী নির্দেশিত রোগে ব্যবহৃত।',
              `${catInfo.categoryLabelBn} চিকিৎসায় ব্যবহৃত`
            ),
          indicationEn:
            canonicalExact?.indicationEn ||
            conciseIndication ||
            indicationRaw ||
            'Used as prescribed by a registered physician.',
          dosageGuideBn:
            canonicalExact?.dosageGuideBn ||
            canonicalGenericTemplate?.dosageGuideBn ||
            'ডাক্তারের প্রেসক্রিপশনে উল্লেখিত মাত্রা (যেমন ১+০+১ বা ০+০+১) অনুযায়ী সেবন করুন।',
          dosageGuideEn:
            canonicalExact?.dosageGuideEn ||
            cleanDosage ||
            'Follow the exact dosing schedule written on your physician prescription.',
          contraindicationsBn:
            canonicalExact?.contraindicationsBn ||
            canonicalGenericTemplate?.contraindicationsBn ||
            formatBanglaClinicalText(
              cleanContra,
              'এই জেনেরিক উপাদানে সংবেদনশীলতা বা অ্যালার্জি থাকলে পরিহার করুন।',
              'সতর্কতা ও প্রতিনির্দেশনা'
            ),
          contraindicationsEn:
            canonicalExact?.contraindicationsEn ||
            cleanContra ||
            'Avoid in known hypersensitivity to the active generic ingredient.',
          sideEffectsBn:
            canonicalExact?.sideEffectsBn ||
            canonicalGenericTemplate?.sideEffectsBn ||
            formatBanglaClinicalText(
              cleanSideEffects,
              'সাধারণ মাত্রায় সহনীয়; অস্বস্তি হলে চিকিৎসকের পরামর্শ নিন।',
              'সম্ভাব্য পার্শ্বপ্রতিক্রিয়া'
            ),
          sideEffectsEn:
            canonicalExact?.sideEffectsEn ||
            cleanSideEffects ||
            'Generally well tolerated at therapeutic doses.',
          offLabelUses: Array.isArray(joinedGeneric?.off_label_uses)
            ? joinedGeneric.off_label_uses.map((u: unknown) =>
                sanitizeClinicalText(u)
              )
            : canonicalExact?.offLabelUses || [],
          safetyRules:
            joinedGeneric?.safety_rules &&
            typeof joinedGeneric.safety_rules === 'object'
              ? joinedGeneric.safety_rules
              : canonicalExact?.safetyRules || {},
          sameGenericAlternatives: mergedSiblings,
        });
      }

      // When the full filtered dataset fits in a single page, put exact/prefix brand matches first
      // (e.g. "Napa" before "Dayhista (Mebhydrolin Napadisylate)", or "Seclo 20" with Seclo first)
      // without changing totalCount or pagination.
      if (q.length > 0 && offset === 0 && totalCount <= limit && items.length > 1) {
        const qLower = q.toLowerCase();
        const primaryToken = tokenizeSearchQuery(q)[0]?.toLowerCase() || qLower;
        const rankItem = (m: MedicineExplorerItem) => {
          const b = m.brandName.toLowerCase();
          const g = m.genericName.toLowerCase();
          if (b === qLower || b === primaryToken) return 0;
          if (b.startsWith(qLower) || b.startsWith(primaryToken)) return 1;
          if (b.includes(qLower) || b.includes(primaryToken)) return 2;
          if (g.startsWith(qLower) || g.startsWith(primaryToken)) return 3;
          return 4;
        };
        items.sort((a, b) => {
          const diff = rankItem(a) - rankItem(b);
          if (diff !== 0) return diff;
          const nameCmp = a.brandName.localeCompare(b.brandName);
          return nameCmp !== 0 ? nameCmp : a.id - b.id;
        });
      }

      const hasMore = offset + items.length < totalCount;

      return NextResponse.json(
        {
          items,
          medicines: items,
          totalCount,
          total: items.length,
          hasMore,
          query: q,
          echoQuery: q,
          offset,
          limit,
          page: Math.floor(offset / limit) + 1,
          category: rawCategory,
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    } catch (err) {
      console.error('[api/medicines] Supabase query error, falling back:', err);
    }
  }

  // Offline / no-Supabase fallback using one unified filter for both count and slice.
  let filteredFallback = fullFallbackList;
  if (rawCategory && rawCategory !== 'ALL') {
    filteredFallback = filteredFallback.filter(
      (item) => item.categoryKey === rawCategory
    );
  }
  if (q.length > 0) {
    const tokens = tokenizeSearchQuery(q).map((t) => t.toLowerCase());
    if (tokens.length > 0) {
      const exactTokenMatches = filteredFallback.filter((item) => {
        const haystack =
          `${item.brandName} ${item.genericName} ${item.strength} ${item.strengthNormalized} ${item.dosageForm} ${item.manufacturer}`.toLowerCase();
        return tokens.every((tok) => haystack.includes(tok));
      });
      if (exactTokenMatches.length > 0) {
        filteredFallback = exactTokenMatches;
      } else {
        const loweredTerms = Array.from(
          new Set([
            q.toLowerCase(),
            ...generateMedicineSearchVariants(q).map((v) => v.toLowerCase()),
          ])
        ).filter(Boolean);
        filteredFallback = filteredFallback.filter((item) => {
          const haystack =
            `${item.brandName} ${item.genericName} ${item.strength} ${item.strengthNormalized} ${item.dosageForm} ${item.manufacturer}`.toLowerCase();
          return loweredTerms.some((term) => haystack.includes(term));
        });
      }
    }
  }

  const fallbackTotal = filteredFallback.length;
  const fallbackItems =
    offset >= fallbackTotal
      ? []
      : filteredFallback.slice(offset, offset + limit);
  const hasMore = offset + fallbackItems.length < fallbackTotal;

  return NextResponse.json(
    {
      items: fallbackItems,
      medicines: fallbackItems,
      totalCount: fallbackTotal,
      total: fallbackItems.length,
      hasMore,
      query: q,
      echoQuery: q,
      offset,
      limit,
      page: Math.floor(offset / limit) + 1,
      category: rawCategory,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

