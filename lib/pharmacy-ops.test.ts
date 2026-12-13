import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPartnerSessionToken,
  verifyPartnerSessionToken,
} from './partner-auth';
import {
  computeAutoAvailabilityPreset,
  computeExpiryAnnotation,
  escapeCsvCell,
  generateAntibioticRegisterCsv,
  groupBatchesForMpoReturnSheet,
  isLikelyAntibioticMedicine,
  isPrescriptionRequiredMedicine,
  normalizeExpiryDateIso,
  normalizeStrengthKey,
  type AnnotatedPharmacyBatch,
} from './pharmacy-ops-helpers';

test('partner HMAC session token signs, verifies, rejects tampering and expiry', () => {
  const now = 1_770_000_000_000;
  const token = createPartnerSessionToken(
    {
      pharmacyId: '11111111-1111-4111-8111-111111112026',
      partnerCode: 'ndx-demo',
      shopName: 'Nirnoy Model Pharmacy (Demo)',
      division: 'Rajshahi',
      areaName: 'Shaheb Bazar',
    },
    now
  );

  const verified = verifyPartnerSessionToken(token, now + 1000);
  assert.ok(verified);
  assert.equal(verified.partnerCode, 'NDX-DEMO');
  assert.equal(verified.pharmacyId, '11111111-1111-4111-8111-111111112026');

  // Tampered signature rejected
  const [payloadPart, sigPart] = token.split('.');
  const badSig =
    sigPart.slice(0, -1) + (sigPart.endsWith('a') ? 'b' : 'a');
  assert.equal(verifyPartnerSessionToken(`${payloadPart}.${badSig}`, now), null);

  // Expired token rejected
  assert.equal(
    verifyPartnerSessionToken(token, now + 8 * 24 * 60 * 60 * 1000),
    null
  );
});

test('normalizeStrengthKey normalizes whitespace and casing', () => {
  assert.equal(normalizeStrengthKey('20 mg'), '20mg');
  assert.equal(normalizeStrengthKey('20mg'), '20mg');
  assert.equal(normalizeStrengthKey('  500   MG '), '500mg');
});

test('normalizeExpiryDateIso converts MM/YY, month-year, and leap years to last day of month', () => {
  assert.equal(normalizeExpiryDateIso('08/27'), '2027-08-31');
  assert.equal(normalizeExpiryDateIso('02/28'), '2028-02-29');
  assert.equal(normalizeExpiryDateIso('02/27'), '2027-02-28');
  assert.equal(normalizeExpiryDateIso('AUG-2027'), '2027-08-31');
  assert.equal(normalizeExpiryDateIso('2027-08-15'), '2027-08-15');
  assert.equal(normalizeExpiryDateIso('invalid-date'), null);
});

test('computeExpiryAnnotation classifies all 5 expiry buckets accurately', () => {
  const ref = new Date('2026-06-01T00:00:00Z');

  assert.equal(
    computeExpiryAnnotation('2026-05-30', 'ACTIVE', ref).expiryBucket,
    'EXPIRED'
  );
  assert.equal(
    computeExpiryAnnotation('2026-07-15', 'ACTIVE', ref).expiryBucket,
    'CLEARANCE_UNDER_60'
  );
  assert.equal(
    computeExpiryAnnotation('2026-08-10', 'ACTIVE', ref).expiryBucket,
    'URGENT_60_90'
  );
  assert.equal(
    computeExpiryAnnotation('2026-09-10', 'ACTIVE', ref).expiryBucket,
    'RETURN_WINDOW_90_120'
  );
  assert.equal(
    computeExpiryAnnotation('2027-01-01', 'ACTIVE', ref).expiryBucket,
    'HEALTHY'
  );
  assert.equal(
    computeExpiryAnnotation('2027-01-01', 'EXPIRED', ref).expiryBucket,
    'EXPIRED'
  );
});

test('computeAutoAvailabilityPreset applies dosage-form thresholds', () => {
  assert.equal(computeAutoAvailabilityPreset('Tablet', 0, 'strip'), 'OUT');
  assert.equal(computeAutoAvailabilityPreset('Tablet', 3, 'strip'), 'LOW');
  assert.equal(computeAutoAvailabilityPreset('Tablet', 5, 'strip'), 'ENOUGH');
  assert.equal(computeAutoAvailabilityPreset('Capsule', 1, 'box'), 'ENOUGH');
  assert.equal(computeAutoAvailabilityPreset('Syrup', 2, 'bottle'), 'LOW');
  assert.equal(computeAutoAvailabilityPreset('Syrup', 3, 'bottle'), 'ENOUGH');
  assert.equal(computeAutoAvailabilityPreset('Tablet', 10, 'unit'), 'LOW');
  assert.equal(computeAutoAvailabilityPreset('Tablet', 20, 'unit'), 'ENOUGH');
});

test('antibiotic & prescription detection identifies BD antibiotics and leaves OTC clear', () => {
  assert.equal(isLikelyAntibioticMedicine('Azin', 'Azithromycin'), true);
  assert.equal(isLikelyAntibioticMedicine('Cef-3', 'Cefixime'), true);
  assert.equal(isLikelyAntibioticMedicine('Napa Extend', 'Paracetamol'), false);
  assert.equal(isPrescriptionRequiredMedicine('Azin', 'Azithromycin'), true);
  assert.equal(isPrescriptionRequiredMedicine('Napa', 'Paracetamol'), false);
});

test('groupBatchesForMpoReturnSheet groups only active 60-120d batches by manufacturer', () => {
  const mk = (
    id: string,
    manufacturer: string,
    expiryBucket: AnnotatedPharmacyBatch['expiryBucket'],
    daysToExpiry: number,
    return_status = 'ACTIVE'
  ): AnnotatedPharmacyBatch => ({
    id,
    pharmacy_id: 'p1',
    brand_name: `Med-${id}`,
    manufacturer,
    quantity: 5,
    unit_type: 'strip',
    is_antibiotic: false,
    return_status,
    created_at: '2026-01-01T00:00:00Z',
    daysToExpiry,
    expiryBucket,
  });

  const groups = groupBatchesForMpoReturnSheet([
    mk('1', 'Square', 'URGENT_60_90', 70),
    mk('2', 'Square', 'RETURN_WINDOW_90_120', 105),
    mk('3', 'Renata', 'RETURN_WINDOW_90_120', 110),
    mk('4', 'Renata', 'RETURN_WINDOW_90_120', 100, 'RETURN_CLAIMED'),
    mk('5', 'Beximco', 'CLEARANCE_UNDER_60', 40),
    mk('6', 'ACI', 'HEALTHY', 200),
  ]);

  assert.equal(groups.length, 2);
  assert.equal(groups[0].manufacturer, 'Square');
  assert.equal(groups[0].items.length, 2);
  assert.equal(groups[0].urgentCount, 1);
  assert.equal(groups[1].manufacturer, 'Renata');
  assert.equal(groups[1].items.length, 1);
});

test('generateAntibioticRegisterCsv neutralizes CSV formula injection', () => {
  assert.equal(escapeCsvCell('=CMD()'), "'=CMD()");
  assert.equal(escapeCsvCell('+123'), "'+123");
  assert.equal(escapeCsvCell('@SUM(A1)'), "'@SUM(A1)");

  const csv = generateAntibioticRegisterCsv('Demo Shop', 'NDX-DEMO', [
    {
      id: 's1',
      pharmacy_id: 'p1',
      brand_name: 'Azin',
      strength: '500 mg',
      generic_name: 'Azithromycin',
      batch_no: 'AC-1',
      quantity_sold: 2,
      unit_type: 'strip',
      prescriber_name: '=Dr Evil',
      prescriber_bmdc: 'A-1234',
      patient_ref: 'P1',
      cash_memo_no: 'CM-1',
      red_label_verified: true,
      sold_at: '2026-06-01T10:00:00Z',
    },
  ]);

  assert.ok(csv.includes("'=Dr Evil"));
  assert.ok(csv.includes('A-1234'));
  assert.ok(csv.includes('YES'));
});
