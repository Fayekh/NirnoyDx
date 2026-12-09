import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHaversineDistanceMeters,
  formatDistanceLabel,
  computeMinutesAgo,
  computeTtlExpiryIso,
  sanitizePatientPharmacyRow,
  filterNearbyPharmaciesWithFallback,
  evaluateAntiSpamPing,
  buildMedicineBasketKey,
  matchStockRowToMedicine,
  buildPharmacyMedicineStatuses,
  rankBatchPharmacies,
  computeSplitTripHint,
  groupIncomingPartnerRequests,
  type PublicPharmacy,
  type PharmacyStockStatusRow,
  type BatchMedicineInput,
  type BatchRadarPharmacyItem,
} from './pharmacy-radar-engine.ts';

describe('Pharmacy Radar Engine — Haversine, Security, Anti-Spam TTL & Fallback', () => {
  it('computes accurate Haversine distance in meters and formats labels cleanly', () => {
    const d0 = computeHaversineDistanceMeters(24.3636, 88.6241, 24.3636, 88.6241);
    assert.equal(d0, 0);

    const dNear = computeHaversineDistanceMeters(24.3636, 88.6241, 24.3652, 88.6258);
    assert.ok(dNear >= 200 && dNear <= 350, `Expected ~248m, got ${dNear}`);
    assert.equal(formatDistanceLabel(dNear, 'en'), `${dNear} m`);
    assert.equal(formatDistanceLabel(dNear, 'bn'), `${dNear} মি.`);
    assert.equal(formatDistanceLabel(1450, 'en'), '1.4 km');
  });

  it('strictly strips secret_pin from patient pharmacy rows', () => {
    const raw = {
      id: 'pharm-1',
      partner_code: 'NDX-1001',
      secret_pin: '111222',
      name: 'Lazz Pharma',
      owner_name: 'Tariqul',
      phone: '+8801711001001',
      address: 'Shaheb Bazar',
      lat: 24.3652,
      lng: 88.6258,
      is_claimed: true,
      is_open: true,
    };
    const safe = sanitizePatientPharmacyRow(raw);
    assert.equal((safe as any).secret_pin, undefined);
    assert.equal(safe.partner_code, 'NDX-1001');
    assert.equal(safe.name, 'Lazz Pharma');
  });

  it('computes exact TTL expirations for ENOUGH (6h), LOW (25m), OUT (8h), ALT_AVAILABLE (6h), and PENDING (15m)', () => {
    const baseMs = Date.parse('2026-11-11T12:00:00.000Z');

    const enoughExp = Date.parse(computeTtlExpiryIso('ENOUGH', baseMs));
    assert.equal(enoughExp - baseMs, 6 * 60 * 60 * 1000);

    const altExp = Date.parse(computeTtlExpiryIso('ALT_AVAILABLE', baseMs));
    assert.equal(altExp - baseMs, 6 * 60 * 60 * 1000);

    const lowExp = Date.parse(computeTtlExpiryIso('LOW', baseMs));
    assert.equal(lowExp - baseMs, 25 * 60 * 1000);

    const outExp = Date.parse(computeTtlExpiryIso('OUT', baseMs));
    assert.equal(outExp - baseMs, 8 * 60 * 60 * 1000);

    const pendingExp = Date.parse(computeTtlExpiryIso('PENDING', baseMs));
    assert.equal(pendingExp - baseMs, 15 * 60 * 1000);
  });

  it('enforces Adaptive Anti-Spam TTL Cache without resetting active non-pending status', () => {
    const nowMs = Date.parse('2026-11-11T12:00:00.000Z');
    const activeCachedRow: PharmacyStockStatusRow = {
      id: 'stock-1',
      pharmacy_id: 'pharm-1',
      brand_id: 101,
      brand_name_snapshot: 'Sergel',
      generic_name_snapshot: 'Esomeprazole',
      strength_snapshot: '20 mg',
      dosage_form_snapshot: 'Capsule',
      status: 'ENOUGH',
      patient_lat: 24.3636,
      patient_lng: 88.6241,
      updated_at: new Date(nowMs - 10 * 60 * 1000).toISOString(),
      expires_at: new Date(nowMs + 5 * 60 * 60 * 1000).toISOString(),
    };

    const hitResult = evaluateAntiSpamPing(
      activeCachedRow,
      {
        pharmacyId: 'pharm-1',
        brandId: 101,
        brandName: 'Sergel',
        genericName: 'Esomeprazole',
        strength: '20 mg',
        dosageForm: 'Capsule',
        patientLat: 24.364,
        patientLng: 88.625,
      },
      nowMs
    );

    assert.equal(hitResult.cacheHit, true);
    assert.equal(hitResult.row.status, 'ENOUGH');
    assert.equal(computeMinutesAgo(hitResult.row.updated_at, nowMs), 10);

    // Expired row should create a fresh PENDING request with 15m expiry
    const expiredRow: PharmacyStockStatusRow = {
      ...activeCachedRow,
      expires_at: new Date(nowMs - 1000).toISOString(),
    };
    const missResult = evaluateAntiSpamPing(
      expiredRow,
      {
        pharmacyId: 'pharm-1',
        brandId: 101,
        brandName: 'Sergel',
        genericName: 'Esomeprazole',
        strength: '20 mg',
        dosageForm: 'Capsule',
        patientLat: 24.364,
        patientLng: 88.625,
        batchId: 'batch-xyz',
      },
      nowMs
    );

    assert.equal(missResult.cacheHit, false);
    assert.equal(missResult.row.status, 'PENDING');
    assert.equal(missResult.row.batch_id, 'batch-xyz');
  });

  it('returns closest 5 pharmacies with outsideRadiusFallback=true when user GPS is far away', () => {
    const samplePharmacies: PublicPharmacy[] = [
      {
        id: 'p1',
        partner_code: 'NDX-1001',
        name: 'Shop 1',
        owner_name: null,
        phone: null,
        address: null,
        lat: 24.3652,
        lng: 88.6258,
        is_claimed: true,
        is_open: true,
      },
      {
        id: 'p2',
        partner_code: 'NDX-1002',
        name: 'Shop 2',
        owner_name: null,
        phone: null,
        address: null,
        lat: 24.3688,
        lng: 88.6184,
        is_claimed: true,
        is_open: true,
      },
    ];

    // Near coordinates -> within 1.5km radius
    const nearRes = filterNearbyPharmaciesWithFallback(
      samplePharmacies,
      24.3636,
      88.6241,
      1.5
    );
    assert.equal(nearRes.outsideRadiusFallback, false);
    assert.equal(nearRes.pharmacies.length, 2);

    // Far coordinates (e.g., Chittagong) -> outside 1.5km radius, fallback returns closest 5
    const farRes = filterNearbyPharmaciesWithFallback(
      samplePharmacies,
      22.3569,
      91.7832,
      1.5
    );
    assert.equal(farRes.outsideRadiusFallback, true);
    assert.equal(farRes.pharmacies.length, 2);

    // Auto-expanding 1km -> 3km when pharmacy is ~2.2km away
    const mediumDistPharmacies: PublicPharmacy[] = [
      {
        id: 'p-3km',
        partner_code: 'NDX-3001',
        name: '3km Pharmacy',
        owner_name: null,
        phone: '+8801711003001',
        address: 'Laxmipur',
        lat: 24.382,
        lng: 88.6241,
        is_claimed: true,
        is_open: true,
      },
    ];
    const autoExpanded = filterNearbyPharmaciesWithFallback(
      mediumDistPharmacies,
      24.3636,
      88.6241,
      1
    );
    assert.equal(autoExpanded.outsideRadiusFallback, false);
    assert.equal(autoExpanded.autoExpandedRadius, true);
    assert.equal(autoExpanded.effectiveRadiusKm, 3);
    assert.equal(formatDistanceLabel(Number.NaN, 'en'), '');
  });
});

describe('Pharmacy Radar Engine — Batch Prescription Lookup, Ranking, Split-Trip & Partner Grouping', () => {
  const basket: BatchMedicineInput[] = [
    { brandName: 'Sergel', strength: '20 mg', genericName: 'Esomeprazole' },
    { brandName: 'Napa Extend', strength: '665 mg', genericName: 'Paracetamol' },
    { brandName: 'Monas', strength: '10 mg', genericName: 'Montelukast' },
  ];

  const keySergel = buildMedicineBasketKey('Sergel', '20 mg');
  const keyNapa = buildMedicineBasketKey('Napa Extend', '665 mg');
  const keyMonas = buildMedicineBasketKey('Monas', '10 mg');

  it('matches brand and strength case-insensitively across spacing variations and ignores expired rows', () => {
    assert.equal(
      matchStockRowToMedicine(
        { brand_name_snapshot: '  SERGEL ', strength_snapshot: '20MG' },
        { brandName: 'sergel', strength: '20 mg' }
      ),
      true
    );
    assert.equal(
      matchStockRowToMedicine(
        { brand_name_snapshot: 'Sergel', strength_snapshot: '40 mg' },
        { brandName: 'Sergel', strength: '20 mg' }
      ),
      false
    );

    const nowMs = Date.parse('2026-12-09T10:00:00.000Z');
    const rows: PharmacyStockStatusRow[] = [
      {
        id: 'r-expired',
        pharmacy_id: 'p1',
        brand_id: 1,
        brand_name_snapshot: 'Sergel',
        generic_name_snapshot: 'Esomeprazole',
        strength_snapshot: '20 mg',
        dosage_form_snapshot: 'Capsule',
        status: 'OUT',
        patient_lat: 24.36,
        patient_lng: 88.62,
        updated_at: new Date(nowMs - 9 * 3600 * 1000).toISOString(),
        expires_at: new Date(nowMs - 1000).toISOString(),
      },
      {
        id: 'r-active',
        pharmacy_id: 'p1',
        brand_id: 2,
        brand_name_snapshot: 'napa extend',
        generic_name_snapshot: 'Paracetamol',
        strength_snapshot: '665mg',
        dosage_form_snapshot: 'Tablet',
        status: 'ENOUGH',
        patient_lat: 24.36,
        patient_lng: 88.62,
        updated_at: new Date(nowMs - 5 * 60 * 1000).toISOString(),
        expires_at: new Date(nowMs + 5 * 3600 * 1000).toISOString(),
      },
    ];

    const map = buildPharmacyMedicineStatuses('p1', basket, rows, nowMs);
    assert.equal(map[keySergel].status, 'UNKNOWN');
    assert.equal(map[keyNapa].status, 'ENOUGH');
    assert.equal(map[keyNapa].requestId, 'r-active');
    assert.equal(map[keyMonas].status, 'UNKNOWN');
  });

  it('ranks pharmacies by exact available (ENOUGH+LOW), then ALT_AVAILABLE, then closest distance', () => {
    const mkEntry = (status: 'ENOUGH' | 'LOW' | 'ALT_AVAILABLE' | 'OUT' | 'UNKNOWN') => ({
      status,
      requestId: status === 'UNKNOWN' ? null : 'req-1',
      updatedAt: null,
      expiresAt: null,
    });

    const base: Omit<BatchRadarPharmacyItem, 'id' | 'name' | 'distance_meters' | 'medicineStatuses'> = {
      partner_code: 'NDX-1',
      owner_name: null,
      phone: null,
      address: null,
      lat: 24.36,
      lng: 88.62,
      is_claimed: true,
      is_open: true,
    };

    const pharmacies: BatchRadarPharmacyItem[] = [
      {
        ...base,
        id: 'closest-none',
        name: 'Closest None',
        distance_meters: 120,
        medicineStatuses: {
          [keySergel]: mkEntry('OUT'),
          [keyNapa]: mkEntry('UNKNOWN'),
          [keyMonas]: mkEntry('UNKNOWN'),
        },
      },
      {
        ...base,
        id: 'two-exact-far',
        name: 'Two Exact Far',
        distance_meters: 900,
        medicineStatuses: {
          [keySergel]: mkEntry('ENOUGH'),
          [keyNapa]: mkEntry('LOW'),
          [keyMonas]: mkEntry('OUT'),
        },
      },
      {
        ...base,
        id: 'two-exact-with-alt',
        name: 'Two Exact + Alt',
        distance_meters: 1200,
        medicineStatuses: {
          [keySergel]: mkEntry('ENOUGH'),
          [keyNapa]: mkEntry('LOW'),
          [keyMonas]: mkEntry('ALT_AVAILABLE'),
        },
      },
      {
        ...base,
        id: 'all-three-exact',
        name: 'All Three Exact',
        distance_meters: 1500,
        medicineStatuses: {
          [keySergel]: mkEntry('ENOUGH'),
          [keyNapa]: mkEntry('ENOUGH'),
          [keyMonas]: mkEntry('LOW'),
        },
      },
    ];

    const ranked = rankBatchPharmacies(pharmacies, basket);
    assert.deepEqual(
      ranked.map((p) => p.id),
      ['all-three-exact', 'two-exact-with-alt', 'two-exact-far', 'closest-none']
    );
  });

  it('computes a 2-pharmacy Split-Trip Hint only when no single shop covers all medicines', () => {
    const mkEntry = (status: 'ENOUGH' | 'LOW' | 'ALT_AVAILABLE' | 'OUT' | 'UNKNOWN') => ({
      status,
      requestId: null,
      updatedAt: null,
      expiresAt: null,
    });
    const base = {
      partner_code: 'NDX',
      owner_name: null,
      phone: null,
      address: null,
      lat: 24.36,
      lng: 88.62,
      is_claimed: true,
      is_open: true,
    };

    const splitPharmacies: BatchRadarPharmacyItem[] = [
      {
        ...base,
        id: 'p-lazz',
        name: 'Lazz Pharma',
        distance_meters: 250,
        medicineStatuses: {
          [keySergel]: mkEntry('ENOUGH'),
          [keyNapa]: mkEntry('LOW'),
          [keyMonas]: mkEntry('OUT'),
        },
      },
      {
        ...base,
        id: 'p-tamanna',
        name: 'Tamanna Pharmacy',
        distance_meters: 480,
        medicineStatuses: {
          [keySergel]: mkEntry('OUT'),
          [keyNapa]: mkEntry('OUT'),
          [keyMonas]: mkEntry('ENOUGH'),
        },
      },
    ];

    const hint = computeSplitTripHint(splitPharmacies, basket);
    assert.ok(hint !== null);
    assert.equal(hint.primaryPharmacy.name, 'Lazz Pharma');
    assert.equal(hint.primaryPharmacy.count, 2);
    assert.equal(hint.secondaryPharmacy.name, 'Tamanna Pharmacy');
    assert.equal(hint.secondaryPharmacy.count, 1);
    assert.equal(hint.totalCovered, 3);

    // If one pharmacy already covers all 3, split hint must be null
    const fullCoverage: BatchRadarPharmacyItem[] = [
      ...splitPharmacies,
      {
        ...base,
        id: 'p-full',
        name: 'Full Pharmacy',
        distance_meters: 700,
        medicineStatuses: {
          [keySergel]: mkEntry('ENOUGH'),
          [keyNapa]: mkEntry('ENOUGH'),
          [keyMonas]: mkEntry('ALT_AVAILABLE'),
        },
      },
    ];
    assert.equal(computeSplitTripHint(fullCoverage, basket), null);
  });

  it('groups 2+ incoming PENDING rows sharing a non-null batch_id into one BATCH card and preserves SINGLE cards', () => {
    const mkPending = (
      id: string,
      brand: string,
      batchId: string | null,
      expiresAt: string
    ): PharmacyStockStatusRow => ({
      id,
      pharmacy_id: 'p1',
      brand_id: null,
      brand_name_snapshot: brand,
      generic_name_snapshot: null,
      strength_snapshot: '20 mg',
      dosage_form_snapshot: 'Tablet',
      status: 'PENDING',
      batch_id: batchId,
      patient_lat: 24.3636,
      patient_lng: 88.6241,
      updated_at: '2026-12-09T10:00:00.000Z',
      expires_at: expiresAt,
    });

    const rows: PharmacyStockStatusRow[] = [
      mkPending('r1', 'Sergel', 'batch-1', '2026-12-09T10:15:00.000Z'),
      mkPending('r2', 'Napa', null, '2026-12-09T10:14:00.000Z'),
      mkPending('r3', 'Monas', 'batch-1', '2026-12-09T10:12:00.000Z'),
      mkPending('r4', 'Fexo', 'batch-single', '2026-12-09T10:15:00.000Z'),
    ];

    const grouped = groupIncomingPartnerRequests(rows);
    assert.equal(grouped.length, 3);
    assert.equal(grouped[0].kind, 'BATCH');
    if (grouped[0].kind === 'BATCH') {
      assert.equal(grouped[0].batchId, 'batch-1');
      assert.equal(grouped[0].rows.length, 2);
      assert.equal(grouped[0].earliestExpiresAt, '2026-12-09T10:12:00.000Z');
    }
    assert.equal(grouped[1].kind, 'SINGLE');
    assert.equal(grouped[2].kind, 'SINGLE');
  });
});



