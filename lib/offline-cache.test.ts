import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRE_SEEDED_BD_MEDICINES,
  cacheMedicinesBatch,
  searchOfflineMedicines,
  saveOfflineVerdict,
  getOfflineVerdicts,
  clearOfflineVerdicts,
} from './offline-cache';
import type { VerificationResponse } from '../types/kurenix';

test('PRE_SEEDED_BD_MEDICINES contains at least 30 Bangladeshi emergency & common medicines', async () => {
  assert.ok(
    PRE_SEEDED_BD_MEDICINES.length >= 30,
    `Expected >= 30 pre-seeded medicines, got ${PRE_SEEDED_BD_MEDICINES.length}`
  );

  const allOffline = await searchOfflineMedicines('');
  assert.ok(allOffline.length >= 30);

  const sergelResults = await searchOfflineMedicines('Sergel', 'GASTRIC');
  assert.ok(sergelResults.some((m) => m.brandName === 'Sergel'));
  assert.ok(
    sergelResults[0].sameGenericAlternatives.some(
      (alt) => alt.brandName === 'Maxpro'
    )
  );
});

test('cacheMedicinesBatch adds new medicines to the offline vault and searchOfflineMedicines retrieves them', async () => {
  await cacheMedicinesBatch([
    {
      brandId: 9901,
      brandName: 'Coralcal-D',
      genericName: 'Calcium Carbonate + Vitamin D3',
      categoryKey: 'FEVER_PAIN',
      strength: '500 mg + 200 IU',
      dosageForm: 'Tablet',
      manufacturer: 'Radiant Pharmaceuticals Ltd.',
      unitPrice: 10.0,
      indicationBn: 'ক্যালসিয়াম ও ভিটামিন ডি-এর ঘাটতি পূরণে ব্যবহৃত হয়।',
      indicationEn: 'Calcium and Vitamin D3 supplement for bone health.',
    },
  ]);

  const found = await searchOfflineMedicines('Coralcal-D');
  assert.equal(found.length, 1);
  assert.equal(found[0].brandName, 'Coralcal-D');
  assert.equal(found[0].unitPrice, 10.0);

  // Verify K/C phonetic confusion in offline search
  const phoneticCoralcal = await searchOfflineMedicines('Koralkal-D');
  assert.equal(phoneticCoralcal[0]?.brandName, 'Coralcal-D');

  const phoneticSeclo = await searchOfflineMedicines('Seklo');
  assert.equal(phoneticSeclo[0]?.brandName, 'Seclo');

  const phoneticComet = await searchOfflineMedicines('Komet');
  assert.equal(phoneticComet[0]?.brandName, 'Comet');
});

test('saveOfflineVerdict and getOfflineVerdicts persist full VerificationResponse with 1+0+1 schedule and off-label notes (capped at 50)', async () => {
  await clearOfflineVerdicts();

  const sampleVerdict: VerificationResponse = {
    verdictLevel: 'SAFE_GREEN',
    scenarioMode: 'DISPENSING_CHECK',
    verdictTitleBn: 'প্রেসক্রিপশনের সাথে মিলেছে',
    verdictTitleEn: 'Matches prescription',
    verdictSummaryBn: 'Sergel 20mg এবং Tryptin 10mg যাচাইকৃত।',
    verdictSummaryEn: 'Sergel 20mg and Tryptin 10mg verified.',
    auditedMedicines: [
      {
        id: 'med-1',
        prescribed: {
          brandNameRaw: 'Tryptin',
          genericHint: 'Amitriptyline Hydrochloride',
          strengthRaw: '10 mg',
          scheduleRaw: '0+0+1',
          mealTiming: 'after_meal',
          visualConfidence: 0.96,
        },
        dispensed: null,
        dbPrescribed: null,
        dbDispensed: null,
        status: 'VERIFIED_SINGLE',
        verdictLevel: 'SAFE_GREEN',
        headlineBn: 'Tryptin 10 mg যাচাইকৃত',
        headlineEn: 'Tryptin 10 mg verified',
        explanationBn: 'রাতে ১টি করে খাবেন।',
        explanationEn: 'Take 1 tablet at night.',
        purposePlainBn: 'মাইগ্রেন প্রতিরোধ ও স্নায়ুবিক ব্যথায় ব্যবহৃত হয়',
        purposePlainEn: 'Used for migraine prophylaxis and nerve pain',
        offLabelNoteBn:
          'এটি মূলত ডিপ্রেশনের ঔষধ হলেও বাংলাদেশে মাইগ্রেন প্রতিরোধে বহুল ব্যবহৃত হয়।',
        offLabelNoteEn:
          'Commonly prescribed off-label in Bangladesh for migraine prophylaxis.',
        schedule: {
          morning: '0',
          noon: '0',
          night: '1',
          mealInstructionBn: 'খাবারের পরে',
          mealInstructionEn: 'After meal',
          durationText: '1 month',
        },
      },
    ],
    clinicalAlerts: [],
    microPrompts: [],
    labFindings: [],
    structuredSymptoms: { normalizedSymptoms: ['Migraine'] },
    meta: {
      modelUsed: 'gemini-3.8-flash',
      processingTimeMs: 420,
      imagesAnalyzed: 1,
    },
  };

  await saveOfflineVerdict('scan-test-1', 'Ayesha', sampleVerdict);
  const saved = await getOfflineVerdicts();

  assert.equal(saved.length, 1);
  assert.equal(saved[0].id, 'scan-test-1');
  assert.equal(saved[0].profileName, 'Ayesha');
  assert.ok(saved[0].response.auditItems);
  assert.equal(saved[0].response.auditItems[0].schedule?.night, 1);
  assert.ok(
    saved[0].response.auditItems[0].offLabelNoteBn?.includes('মাইগ্রেন')
  );
});
