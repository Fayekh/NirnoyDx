import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRxAnalyticsRpcParams,
  buildStockAnalyticsRpcParams,
  buildSymptomAnalyticsRpcParams,
  isAnalyticsConsentAllowed,
  toAdultAgeBand,
} from './analytics-ingest';
import {
  buildExecutiveBriefPayload,
  buildSimulatedInsightsSnapshot,
  generateInsightsCsv,
  normalizeInsightsSnapshot,
} from './insights-data';

test('toAdultAgeBand returns null for under-18 and maps adult age bands accurately', () => {
  assert.equal(toAdultAgeBand(0), null);
  assert.equal(toAdultAgeBand(5), null);
  assert.equal(toAdultAgeBand(17), null);
  assert.equal(toAdultAgeBand(17.9), null);

  assert.equal(toAdultAgeBand(18), '18-29');
  assert.equal(toAdultAgeBand(29), '18-29');
  assert.equal(toAdultAgeBand(30), '30-44');
  assert.equal(toAdultAgeBand(44), '30-44');
  assert.equal(toAdultAgeBand(45), '45-59');
  assert.equal(toAdultAgeBand(59), '45-59');
  assert.equal(toAdultAgeBand(60), '60+');
  assert.equal(toAdultAgeBand(84), '60+');
  assert.equal(toAdultAgeBand(undefined), 'Unknown');
  assert.equal(toAdultAgeBand(null), 'Unknown');
});

test('buildRxAnalyticsRpcParams skips under-18 and computes wasSubstituted accurately', () => {
  const minor = buildRxAnalyticsRpcParams({
    division: 'Dhaka',
    age: 14,
    sex: 'Male',
    genericName: 'Paracetamol',
    prescribedBrand: 'Napa',
    dispensedBrand: 'Ace',
  });
  assert.equal(minor, null);

  const substituted = buildRxAnalyticsRpcParams({
    division: 'chittagong',
    areaName: 'Panchlaish, House #14, +8801711000000',
    age: 34,
    sex: 'female',
    genericName: 'Esomeprazole',
    prescribedBrand: 'Sergel 20mg',
    dispensedBrand: 'Maxpro 20mg',
    hadSafetyFlag: true,
    safetyFlagType: 'DOSAGE_MISMATCH',
  });
  assert.ok(substituted);
  assert.equal(substituted.p_division, 'Chattogram');
  assert.equal(substituted.p_age_band, '30-44');
  assert.equal(substituted.p_sex, 'Female');
  assert.equal(substituted.p_was_substituted, true);
  assert.equal(substituted.p_had_safety_flag, true);
  assert.equal(substituted.p_safety_flag_type, 'DOSAGE_MISMATCH');
  assert.ok(!String(substituted.p_area_name).includes('01711000000'));

  const exactMatch = buildRxAnalyticsRpcParams({
    division: 'Dhaka',
    age: 52,
    sex: 'Male',
    genericName: 'Esomeprazole',
    prescribedBrand: 'Sergel 20mg',
    dispensedBrand: '  sergel 20mg ',
    hadSafetyFlag: false,
  });
  assert.ok(exactMatch);
  assert.equal(exactMatch.p_was_substituted, false);
  assert.equal(exactMatch.p_age_band, '45-59');
});

test('buildSymptomAnalyticsRpcParams skips under-18 and normalizes fields', () => {
  assert.equal(
    buildSymptomAnalyticsRpcParams({
      homeDivision: 'Sylhet',
      age: 16,
      symptomCategory: 'Fever/Infection',
      triageUrgency: 'AMBER',
    }),
    null
  );

  const adult = buildSymptomAnalyticsRpcParams({
    homeDivision: 'barisal',
    searchedDivision: 'dhaka',
    age: 64,
    sex: 'Male',
    symptomCategory: 'Fever/Infection',
    triageUrgency: 'URGENT_ER',
    recommendedSpecialty: 'Cardiology',
    hadOtcSelfMed: true,
    otcClass: 'Antipyretic/Analgesic',
  });
  assert.ok(adult);
  assert.equal(adult.p_home_division, 'Barishal');
  assert.equal(adult.p_searched_division, 'Dhaka');
  assert.equal(adult.p_age_band, '60+');
  assert.equal(adult.p_triage_urgency, 'RED');
  assert.equal(adult.p_had_otc_self_med, true);
});

test('buildStockAnalyticsRpcParams and consent checker work cleanly', () => {
  const stock = buildStockAnalyticsRpcParams({
    division: 'Sylhet',
    areaName: 'Subhanighat',
    brandName: 'Zimax',
    genericName: 'Azithromycin',
    strength: '500mg',
    stockStatus: 'out',
  });
  assert.ok(stock);
  assert.equal(stock.p_division, 'Sylhet');
  assert.equal(stock.p_stock_status, 'OUT');

  assert.equal(isAnalyticsConsentAllowed(undefined, {}), true);
  assert.equal(
    isAnalyticsConsentAllowed(undefined, { analyticsConsent: false }),
    false
  );
  assert.equal(
    isAnalyticsConsentAllowed(
      { headers: { get: (k: string) => (k === 'x-analytics-consent' ? 'false' : null) } },
      {}
    ),
    false
  );
});

test('simulated snapshot represents 25,000+ monthly events and brief payload stays under 3 KB', () => {
  const allSnapshot = buildSimulatedInsightsSnapshot('ALL');
  assert.ok(allSnapshot.meta.totalEventsRepresented >= 25000);
  assert.equal(allSnapshot.meta.mode, 'SIMULATED');
  assert.ok(allSnapshot.substitutionRadar.length >= 8);
  assert.ok(allSnapshot.stockoutHeatmap.length >= 8);
  assert.ok(allSnapshot.syndromicPulse.dailySeries.length === 14);
  assert.ok(allSnapshot.specialistTravelGap.length >= 6);

  const briefPayload = buildExecutiveBriefPayload(allSnapshot);
  const byteSize = Buffer.byteLength(JSON.stringify(briefPayload), 'utf8');
  assert.ok(byteSize < 3072, `Expected brief payload < 3072 bytes, got ${byteSize}`);

  const sylhetSnapshot = buildSimulatedInsightsSnapshot('Sylhet');
  assert.ok(
    sylhetSnapshot.substitutionRadar.every((r) => r.division === 'Sylhet')
  );
  assert.ok(
    sylhetSnapshot.stockoutHeatmap.every((r) => r.division === 'Sylhet')
  );
});

test('normalizeInsightsSnapshot handles snake_case RPC output and CSV neutralizes formulas', () => {
  const normalized = normalizeInsightsSnapshot(
    {
      kpis: {
        rx_verifications_30d: 420,
        symptom_checkups_30d: 310,
        stock_checks_14d: 185,
        suppressed_cells: 7,
      },
      substitution_radar: [
        {
          generic_name: '=CMD|calc',
          prescribed_brand: 'Sergel 20mg',
          division: 'Dhaka',
          total_rx: 100,
          substituted_count: 35,
          safety_flag_count: 4,
        },
      ],
    },
    { division: 'Dhaka', minGroupSize: 20 }
  );

  assert.equal(normalized.kpis.rxVerifications30d, 420);
  assert.equal(normalized.kpis.suppressedCells, 7);
  assert.equal(normalized.substitutionRadar[0].substitutionRatePct, 35);

  const csv = generateInsightsCsv(normalized);
  assert.ok(csv.includes("'=CMD|calc"), 'CSV formula injection must be neutralized');
});
