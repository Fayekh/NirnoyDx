import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeStrength,
  resolveBangladeshiMedicine,
} from './supabase-medicine-resolver.ts';
import {
  parseBangladeshiDosingSchedule,
  runDeterministicClinicalAudit,
} from './clinical-audit-engine.ts';
import {
  extractDrugsFromSymptomText,
  BANGLADESHI_CLINICAL_SYSTEM_PROMPT,
  replaceBanglaDigits,
  normalizeExtractedDrugFields,
} from './gemini-extractor.ts';
import type { PatientProfile, MultimodalExtractionResult } from '../types/kurenix.ts';

const SAMPLE_AMMA_PROFILE: PatientProfile = {
  id: 'profile_amma',
  name: 'Amma',
  age: 52,
  gender: 'Female',
  weightKg: 62,
  chronicConditions: ['Diabetes', 'High BP', 'Kidney Issue'],
  allergies: [],
  isPregnantOrLactating: false,
};

test('normalizeStrength strips spaces and preserves combination strengths', () => {
  assert.equal(normalizeStrength('500 MG'), '500mg');
  assert.equal(normalizeStrength('5 mg + 20 mg'), '5mg+20mg');
  assert.equal(normalizeStrength('100 mg / 5 ml'), '100mg/5ml');
});

test('resolveBangladeshiMedicine resolves canonical brands and self-heals unknown brands from foil generic', async () => {
  const sergel = await resolveBangladeshiMedicine('Sergel', '20 mg');
  assert.ok(sergel);
  assert.equal(sergel.genericName, 'Esomeprazole');
  assert.equal(sergel.strengthNormalized, '20mg');
  assert.equal(sergel.isSelfHealedFromFoil, false);

  // Unknown commercial brand "EsomepNewBrand", but foil strip prints "Esomeprazole"
  const selfHealed = await resolveBangladeshiMedicine(
    'EsomepNewBrand',
    '20 mg',
    'Esomeprazole',
    'NewBD Pharma'
  );
  assert.ok(selfHealed);
  assert.equal(selfHealed.genericName, 'Esomeprazole');
  assert.equal(selfHealed.isSelfHealedFromFoil, true);
});

test('parseBangladeshiDosingSchedule converts 1+0+1 and meal timing accurately', () => {
  const sched = parseBangladeshiDosingSchedule('1+0+1', 'before_meal', '1 month');
  assert.equal(sched.morning, '1');
  assert.equal(sched.noon, '0');
  assert.equal(sched.night, '1');
  assert.ok(sched.mealInstructionBn.includes('৩০ মিনিট আগে'));
});

test('runDeterministicClinicalAudit detects SAFE_BRAND_SWAP (Sergel 20mg -> Maxpro 20mg) and DOSAGE_MISMATCH', async () => {
  const extraction: MultimodalExtractionResult = {
    prescribedDrugs: [
      {
        brandNameRaw: 'Sergel',
        genericHint: 'Esomeprazole',
        strengthRaw: '20 mg',
        scheduleRaw: '1+0+1',
        mealTiming: 'before_meal',
        visualConfidence: 0.95,
      },
      {
        brandNameRaw: 'Bizoran',
        genericHint: 'Amlodipine + Olmesartan Medoxomil',
        strengthRaw: '5 mg + 20 mg',
        scheduleRaw: '0+0+1',
        mealTiming: 'after_meal',
        visualConfidence: 0.94,
      },
    ],
    dispensedStrips: [
      {
        brandNameOnStrip: 'Maxpro',
        genericNamePrintedOnStrip: 'Esomeprazole',
        strengthOnStrip: '20 mg',
        visualConfidence: 0.98,
      },
      {
        brandNameOnStrip: 'Bizoran',
        genericNamePrintedOnStrip: 'Amlodipine + Olmesartan Medoxomil',
        strengthOnStrip: '5 mg + 40 mg', // Double ARB strength!
        visualConfidence: 0.97,
      },
    ],
    labBiomarkers: [],
    structuredSymptoms: { normalizedSymptoms: ['GERD', 'Hypertension'] },
    modelUsed: 'test-model',
    imagesAnalyzed: 2,
  };

  const healthyProfile: PatientProfile = {
    id: 'me',
    name: 'Me',
    age: 28,
    gender: 'Male',
    chronicConditions: [],
    allergies: [],
  };

  const result = await runDeterministicClinicalAudit(extraction, healthyProfile);
  assert.equal(result.scenarioMode, 'DISPENSING_CHECK');
  assert.equal(result.verdictLevel, 'DANGER_ROSE');
  assert.equal(result.auditedMedicines[0].status, 'SAFE_BRAND_SWAP');
  assert.equal(result.auditedMedicines[1].status, 'DOSAGE_MISMATCH');
});

test('runDeterministicClinicalAudit flags Ketorolac (Rolac) in patient with Kidney Issue and attaches off-label note for Tryptin', async () => {
  const extraction: MultimodalExtractionResult = {
    prescribedDrugs: [
      {
        brandNameRaw: 'Rolac',
        genericHint: 'Ketorolac Tromethamine',
        strengthRaw: '10 mg',
        scheduleRaw: '1+0+1',
        mealTiming: 'after_meal',
        visualConfidence: 0.95,
      },
      {
        brandNameRaw: 'Tryptin',
        genericHint: 'Amitriptyline Hydrochloride',
        strengthRaw: '10 mg',
        scheduleRaw: '0+0+1',
        mealTiming: 'after_meal',
        visualConfidence: 0.93,
      },
    ],
    dispensedStrips: [],
    labBiomarkers: [
      {
        testName: 'Serum Creatinine',
        value: '1.8',
        unit: 'mg/dL',
        flag: 'HIGH',
        clinicalNoteBn: 'ক্রিয়েটিনিন বেশি',
        clinicalNoteEn: 'Elevated creatinine',
      },
    ],
    structuredSymptoms: { normalizedSymptoms: ['Migraine', 'Body Pain'] },
    modelUsed: 'test-model',
    imagesAnalyzed: 1,
  };

  const result = await runDeterministicClinicalAudit(extraction, SAMPLE_AMMA_PROFILE);
  assert.equal(result.scenarioMode, 'PRESCRIPTION_AUDIT');
  assert.equal(result.verdictLevel, 'DANGER_ROSE');
  assert.equal(result.auditedMedicines[0].status, 'CLINICAL_CONTRAINDICATION');
  assert.ok(result.clinicalAlerts.some((a) => a.severity === 'DANGER_ROSE'));
  assert.ok(result.auditedMedicines[1].offLabelNoteBn?.includes('মাইগ্রেন'));
});

test('runDeterministicClinicalAudit uses profile.healthNotes to detect kidney risk with NSAIDs', async () => {
  const extraction: MultimodalExtractionResult = {
    prescribedDrugs: [
      {
        brandNameRaw: 'Rolac',
        genericHint: 'Ketorolac Tromethamine',
        strengthRaw: '10 mg',
        scheduleRaw: '1+0+1',
        mealTiming: 'after_meal',
        visualConfidence: 0.96,
      },
    ],
    dispensedStrips: [],
    labBiomarkers: [],
    structuredSymptoms: { normalizedSymptoms: ['Body Pain'] },
    modelUsed: 'test-model',
    imagesAnalyzed: 1,
  };

  const profileWithHealthNotes: PatientProfile = {
    id: 'profile_notes',
    name: 'Karim',
    age: 58,
    gender: 'Male',
    chronicConditions: [],
    allergies: [],
    healthNotes: 'Creatinine 1.6 on last blood report, mild kidney weakness',
  };

  const result = await runDeterministicClinicalAudit(extraction, profileWithHealthNotes);
  assert.equal(result.verdictLevel, 'DANGER_ROSE');
  assert.equal(result.auditedMedicines[0].status, 'CLINICAL_CONTRAINDICATION');
});

test('runDeterministicClinicalAudit returns CAUTION_AMBER with friendly irrelevant-photo message when no medicines, labs, or triage are extracted, and flags cut/unclear items with UNCLEAR_HANDWRITING', async () => {
  const emptyExtraction: MultimodalExtractionResult = {
    prescribedDrugs: [],
    dispensedStrips: [],
    labBiomarkers: [],
    structuredSymptoms: { normalizedSymptoms: [] },
    isIrrelevantPhoto: true,
    modelUsed: 'test-model',
    imagesAnalyzed: 1,
  };

  const result = await runDeterministicClinicalAudit(emptyExtraction, SAMPLE_AMMA_PROFILE);
  assert.equal(result.verdictLevel, 'CAUTION_AMBER');
  assert.equal(result.isIrrelevantPhoto, true);
  assert.equal(
    result.verdictSummaryEn,
    "We couldn't find any medicine, report, or symptom in this photo. Please upload a clear photo of your prescription, medicine strip, or affected area."
  );

  // Test half-cut medicine strip + readable medicine strip
  const cutStripExtraction: MultimodalExtractionResult = {
    prescribedDrugs: [],
    dispensedStrips: [
      {
        brandNameOnStrip: 'Sergel',
        genericNamePrintedOnStrip: 'Esomeprazole',
        strengthOnStrip: '20 mg',
        visualConfidence: 0.96,
        isCutOrUnclear: false,
      },
      {
        brandNameOnStrip: 'Unclear strip',
        strengthOnStrip: '',
        visualConfidence: 0.45,
        isCutOrUnclear: true,
      },
    ],
    labBiomarkers: [],
    structuredSymptoms: { normalizedSymptoms: [] },
    modelUsed: 'test-model',
    imagesAnalyzed: 1,
  };

  const cutResult = await runDeterministicClinicalAudit(
    cutStripExtraction,
    SAMPLE_AMMA_PROFILE
  );
  assert.equal(cutResult.auditedMedicines.length, 2);
  assert.equal(cutResult.auditedMedicines[0].status, 'VERIFIED_SINGLE');
  assert.equal(cutResult.auditedMedicines[1].status, 'UNCLEAR_HANDWRITING');
  assert.ok(cutResult.auditedMedicines[1].headlineEn.includes('Needs Confirmation'));
});

test('extractDrugsFromSymptomText extracts typed Bangladeshi brands and dosages cleanly', () => {
  const drugs = extractDrugsFromSymptomText('Sergel 40mg, Napa Extend, and Losectil 20mg');
  assert.equal(drugs.length, 3);
  assert.equal(drugs[0].brandNameRaw, 'Sergel');
  assert.equal(drugs[0].strengthRaw, '40mg');
  assert.equal(drugs[1].brandNameRaw, 'Napa Extend');
  assert.equal(drugs[2].brandNameRaw, 'Losectil');
});

test('BANGLADESHI_CLINICAL_SYSTEM_PROMPT embeds spatial prior, DGDA brand lexicon, LASA rules, and Bangla shorthand rules', () => {
  assert.ok(BANGLADESHI_CLINICAL_SYSTEM_PROMPT.includes('C/C'));
  assert.ok(BANGLADESHI_CLINICAL_SYSTEM_PROMPT.includes('O/E'));
  assert.ok(BANGLADESHI_CLINICAL_SYSTEM_PROMPT.includes('Dx'));
  assert.ok(BANGLADESHI_CLINICAL_SYSTEM_PROMPT.includes('Adv'));
  for (const brand of [
    'Napa',
    'Napa Extend 665',
    'Ace XR',
    'Sergel',
    'Maxpro',
    'Seclo',
    'Pantonix',
    'Finix',
    'Monas',
    'M-Kast',
    'Fexo',
    'Alatrol',
    'Tofen',
    'Zimax',
    'Azithrocin',
    'Azin',
    'Cef-3',
    'Kilbac',
    'Torad',
    'Rolac',
    'Tori',
    'Napro-A Plus',
    'Bizoran',
    'Camlosart',
    'Bislol',
    'Amaryl',
    'Secrin',
    'Comet',
    'Tryptin',
    'Fluga',
    'Motigut',
    'Omidon',
    'Coralcal-D',
    'Neuro-B',
  ]) {
    assert.ok(
      BANGLADESHI_CLINICAL_SYSTEM_PROMPT.includes(brand),
      `Expected system prompt to include DGDA brand ${brand}`
    );
  }
  assert.ok(BANGLADESHI_CLINICAL_SYSTEM_PROMPT.includes('Seclo 20'));
  assert.ok(BANGLADESHI_CLINICAL_SYSTEM_PROMPT.includes('Secrin 2'));
  assert.ok(BANGLADESHI_CLINICAL_SYSTEM_PROMPT.includes('Monas 10'));
  assert.ok(BANGLADESHI_CLINICAL_SYSTEM_PROMPT.includes('Motigut 10'));
  assert.ok(BANGLADESHI_CLINICAL_SYSTEM_PROMPT.includes('Torad 10'));
  assert.ok(BANGLADESHI_CLINICAL_SYSTEM_PROMPT.includes('Tryptin 10'));
});

test('normalizeExtractedDrugFields normalizes Bangla numerals (১+০+১) and shorthands (OD, BD, TDS, HS, a/c, p/c, খাবার আগে/পরে, চলবে)', () => {
  assert.equal(replaceBanglaDigits('১+০+১'), '1+0+1');

  const d1 = normalizeExtractedDrugFields({
    brandNameRaw: 'Sergel',
    strengthRaw: '২০ mg',
    scheduleRaw: '১+০+১ খাবার আগে',
    durationRaw: '১৪ দিন',
    visualConfidence: 0.95,
  });
  assert.equal(d1.strengthRaw, '20 mg');
  assert.equal(d1.scheduleRaw, '1+0+1');
  assert.equal(d1.mealTiming, 'before_meal');
  assert.equal(d1.durationRaw, '14 days');

  const d2 = normalizeExtractedDrugFields({
    brandNameRaw: 'Motigut',
    strengthRaw: '10 mg',
    scheduleRaw: 'TDS a/c',
    durationRaw: 'চলবে',
    visualConfidence: 0.92,
  });
  assert.equal(d2.scheduleRaw, '1+1+1');
  assert.equal(d2.mealTiming, 'before_meal');
  assert.equal(d2.durationRaw, 'চলবে (Continue)');

  const d3 = normalizeExtractedDrugFields({
    brandNameRaw: 'Tryptin',
    strengthRaw: '10 mg',
    scheduleRaw: 'HS p/c',
    durationRaw: '১ মাস',
    visualConfidence: 0.91,
  });
  assert.equal(d3.scheduleRaw, '0+0+1');
  assert.equal(d3.mealTiming, 'after_meal');
  assert.equal(d3.durationRaw, '1 month');
});



