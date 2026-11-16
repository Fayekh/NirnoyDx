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
  type PublicPharmacy,
  type PharmacyStockStatusRow,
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
      },
      nowMs
    );

    assert.equal(missResult.cacheHit, false);
    assert.equal(missResult.row.status, 'PENDING');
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


