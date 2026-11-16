import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeStrength,
  deriveSafetyRules,
  transformGenericRow,
  transformMedicineRow,
  computeTrigramSimilarity,
  sanitizeClinicalText,
  formatBanglaClinicalText,
  scoreMedicineSearchRelevance,
  rankAndFilterMedicinesByRelevance,
  generateMedicineSearchVariants,
} from './medex-normalizer.ts';

test('normalizeStrength standardizes spacing, casing, and compound dosages', () => {
  assert.deepEqual(normalizeStrength('500mg'), {
    display: '500 mg',
    normalized: '500mg',
  });
  assert.deepEqual(normalizeStrength('  500   MG '), {
    display: '500 mg',
    normalized: '500mg',
  });
  assert.deepEqual(normalizeStrength('500 mg + 65 mg'), {
    display: '500 mg + 65 mg',
    normalized: '500mg+65mg',
  });
  assert.deepEqual(normalizeStrength('20mg+160mg'), {
    display: '20 mg + 160 mg',
    normalized: '20mg+160mg',
  });
  assert.deepEqual(normalizeStrength('100 MG / 5 ML'), {
    display: '100 mg/5 ml',
    normalized: '100mg/5ml',
  });
  assert.deepEqual(normalizeStrength(''), {
    display: null,
    normalized: null,
  });
});

test('deriveSafetyRules detects renal, hepatic, asthma, and max daily dose flags', () => {
  const paracetamolRules = deriveSafetyRules({
    'generic name': 'Paracetamol',
    'contraindications description': 'Severe hepatic impairment or active liver disease.',
    'dosage & administration description': 'Adults: 500-1000 mg every 4-6 hours. Maximum daily dose: 4000 mg.',
  });

  assert.equal(paracetamolRules.hepaticCaution, true);
  assert.equal(paracetamolRules.maxDailyDoseMg, 4000);

  const nsaidRules = deriveSafetyRules({
    'generic name': 'Naproxen',
    'drug class': 'Non-steroidal Anti-inflammatory Drugs (NSAIDs)',
    'contraindications description': 'Patients with asthma, bronchospasm, or severe renal impairment (creatinine clearance < 30 mL/min).',
  });

  assert.equal(nsaidRules.renalCaution, true);
  assert.equal(nsaidRules.asthmaCaution, true);
});

test('transformGenericRow and transformMedicineRow map Kaggle CSV columns accurately', () => {
  const genericRecord = transformGenericRow({
    'generic id': '101',
    'generic name': 'Esomeprazole',
    slug: 'esomeprazole',
    'drug class': 'Proton Pump Inhibitor',
    indication: 'GERD, Peptic Ulcer',
    'contraindications description': 'Hypersensitivity to proton pump inhibitors; caution in severe liver impairment.',
  });

  assert.ok(genericRecord);
  assert.equal(genericRecord.id, 101);
  assert.equal(genericRecord.generic_name, 'Esomeprazole');
  assert.equal(genericRecord.safety_rules.hepaticCaution, true);

  const genericMap = new Map<string, number>([['esomeprazole', 101]]);
  const brandRecord = transformMedicineRow(
    {
      'brand id': '5001',
      'brand name': 'Sergel',
      type: 'Allopathic',
      'dosage form': 'Capsule',
      generic: 'Esomeprazole',
      strength: '20MG',
      manufacturer: 'Healthcare Pharmaceuticals Ltd.',
      'package container': 'Unit Price: ৳ 7.00',
      'Package Size': '10x10: ৳ 700.00',
    },
    genericMap
  );

  assert.ok(brandRecord);
  assert.equal(brandRecord.brand_id_external, 5001);
  assert.equal(brandRecord.brand_name, 'Sergel');
  assert.equal(brandRecord.generic_id, 101);
  assert.equal(brandRecord.strength, '20 mg');
  assert.equal(brandRecord.strength_normalized, '20mg');
  assert.equal(brandRecord.package_container, 'Unit Price: ৳ 7.00 (10x10: ৳ 700.00)');
});

test('computeTrigramSimilarity scores messy doctor OCR close to target Bangladeshi brand', () => {
  const exactScore = computeTrigramSimilarity('Sergel', 'Sergel');
  const typoScore = computeTrigramSimilarity('Sergl', 'Sergel');
  const unrelatedScore = computeTrigramSimilarity('Napa', 'Sergel');

  assert.equal(exactScore, 1);
  assert.ok(typoScore >= 0.44, `Expected typo similarity >= 0.44, got ${typoScore}`);
  assert.ok(unrelatedScore < 0.15, `Expected unrelated similarity < 0.15, got ${unrelatedScore}`);
});

test('phonetic and typo-tolerant medicine search handles K/C, S/C, G/J/Z, X/KS, PH/F, and vowel confusions', () => {
  const catalog = [
    { brandName: 'Seclo', genericName: 'Omeprazole', strength: '20 mg' },
    { brandName: 'Comet', genericName: 'Metformin Hydrochloride', strength: '500 mg' },
    { brandName: 'Sergel', genericName: 'Esomeprazole', strength: '20 mg' },
    { brandName: 'Maxpro', genericName: 'Esomeprazole', strength: '20 mg' },
    { brandName: 'Cef-3', genericName: 'Cefixime Trihydrate', strength: '200 mg' },
    { brandName: 'Zimax', genericName: 'Azithromycin', strength: '500 mg' },
    { brandName: 'Ace', genericName: 'Paracetamol', strength: '500 mg' },
    { brandName: 'Fexo', genericName: 'Fexofenadine Hydrochloride', strength: '120 mg' },
  ];

  // K and C confusion: "Seklo" -> "Seclo", "Komet" -> "Comet"
  assert.equal(rankAndFilterMedicinesByRelevance('Seklo', catalog)[0]?.brandName, 'Seclo');
  assert.equal(rankAndFilterMedicinesByRelevance('Komet', catalog)[0]?.brandName, 'Comet');

  // C and S / C and K confusion: "Sef-3" and "Kef 3" -> "Cef-3", "Ase" -> "Ace"
  assert.equal(rankAndFilterMedicinesByRelevance('Sef-3', catalog)[0]?.brandName, 'Cef-3');
  assert.equal(rankAndFilterMedicinesByRelevance('Kef 3', catalog)[0]?.brandName, 'Cef-3');
  assert.equal(rankAndFilterMedicinesByRelevance('Ase', catalog)[0]?.brandName, 'Ace');

  // G/J/Z and vowel confusion: "Serjel" and "Sargel" -> "Sergel", "Jimax" -> "Zimax"
  assert.equal(rankAndFilterMedicinesByRelevance('Serjel', catalog)[0]?.brandName, 'Sergel');
  assert.equal(rankAndFilterMedicinesByRelevance('Sargel', catalog)[0]?.brandName, 'Sergel');
  assert.equal(rankAndFilterMedicinesByRelevance('Jimax', catalog)[0]?.brandName, 'Zimax');

  // X and KS / PH and F confusion: "Makspro" -> "Maxpro", "Phexo" -> "Fexo"
  assert.equal(rankAndFilterMedicinesByRelevance('Makspro', catalog)[0]?.brandName, 'Maxpro');
  assert.equal(rankAndFilterMedicinesByRelevance('Phexo', catalog)[0]?.brandName, 'Fexo');

  // Generic spelling confusion: "Parasitamol" -> "Ace" (Paracetamol)
  assert.equal(rankAndFilterMedicinesByRelevance('Parasitamol', catalog)[0]?.brandName, 'Ace');
  assert.ok(scoreMedicineSearchRelevance('Seklo', catalog[0]) >= 0.9);
  assert.ok(generateMedicineSearchVariants('Seklo').includes('seclo'));
  assert.ok(generateMedicineSearchVariants('Komet').includes('comet'));
});

test('sanitizeClinicalText strips raw HTML, double-encoded entities, and broken attributes', () => {
  const rawMedexHtml =
    '<div class="ac-body"><p>Indicated for <strong>GERD &amp; Peptic Ulcer</strong>.<br/>Take before meals.</p><ul><li>20 mg daily</li></ul></div>';
  const cleaned = sanitizeClinicalText(rawMedexHtml);
  assert.equal(cleaned.includes('<div'), false);
  assert.equal(cleaned.includes('<strong>'), false);
  assert.equal(cleaned.includes('&amp;'), false);
  assert.ok(cleaned.includes('Indicated for GERD & Peptic Ulcer.'));

  const doubleEncoded =
    '&amp;lt;div class=&amp;quot;ac-body&amp;quot;&amp;gt;গ্যাস্ট্রিক ও আলসার&amp;lt;/div&amp;gt;';
  assert.equal(sanitizeClinicalText(doubleEncoded), 'গ্যাস্ট্রিক ও আলসার.');

  const formattedBn = formatBanglaClinicalText(
    '<div class="ac-body">Acute bacterial sinusitis</div>',
    'ডাক্তারের পরামর্শ অনুযায়ী সেব্য',
    'ব্যাকটেরিয়াল সংক্রমণে ব্যবহৃত'
  );
  assert.equal(formattedBn.includes('<div'), false);
  assert.ok(formattedBn.includes('ব্যাকটেরিয়াল সংক্রমণে ব্যবহৃত'));
});

