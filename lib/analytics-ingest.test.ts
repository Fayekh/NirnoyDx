import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRxAnalyticsRpcParams,
  buildStockAnalyticsRpcParams,
  buildSymptomAnalyticsRpcParams,
  isAnalyticsConsentAllowed,
  normalizeOnsetBucket,
  normalizeSuspectedConditionGroup,
  normalizeSymptomPeakTime,
  toAdultAgeBand,
} from './analytics-ingest';
import {
  buildDeterministicExecutiveBrief,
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

test('normalizeSymptomPeakTime extracts patient-stated timing only and never guesses from clock time', () => {
  assert.equal(normalizeSymptomPeakTime('Night'), 'Night');
  assert.equal(
    normalizeSymptomPeakTime(undefined, 'Nocturnal cough and wheezing worsens at night'),
    'Night'
  );
  assert.equal(
    normalizeSymptomPeakTime(undefined, 'Evening rise of temperature with chills'),
    'Evening'
  );
  assert.equal(
    normalizeSymptomPeakTime(undefined, 'Early morning stiffness and headache on waking'),
    'Morning'
  );
  assert.equal(
    normalizeSymptomPeakTime(undefined, 'Constant nonstop abdominal pain all day'),
    'Continuous'
  );
  assert.equal(
    normalizeSymptomPeakTime(undefined, 'Mild sore throat and fatigue'),
    'Unspecified'
  );
  assert.equal(normalizeSymptomPeakTime('', ''), 'Unspecified');
});

test('normalizeOnsetBucket and normalizeSuspectedConditionGroup map cleanly', () => {
  assert.equal(normalizeOnsetBucket('<24h'), '<24h');
  assert.equal(normalizeOnsetBucket('started 6 hours ago'), '<24h');
  assert.equal(normalizeOnsetBucket('since today'), '<24h');
  assert.equal(normalizeOnsetBucket('2 days'), '1-3d');
  assert.equal(normalizeOnsetBucket('5 days'), '4-7d');
  assert.equal(normalizeOnsetBucket('2 weeks'), '>7d');
  assert.equal(normalizeOnsetBucket('Not specified'), 'Unknown');

  assert.equal(
    normalizeSuspectedConditionGroup('Viral Fever / Infection'),
    'Viral Fever / Infection'
  );
  assert.equal(
    normalizeSuspectedConditionGroup(undefined, 'GERD and acid reflux burning'),
    'Gastric / Acid Reflux'
  );
  assert.equal(
    normalizeSuspectedConditionGroup(undefined, 'Bronchial asthma and wheeze'),
    'Respiratory / Asthma'
  );
  assert.equal(
    normalizeSuspectedConditionGroup(undefined, 'Unexplained joint soreness'),
    'Other'
  );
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

test('buildSymptomAnalyticsRpcParams skips under-18 and includes condition timing fields', () => {
  assert.equal(
    buildSymptomAnalyticsRpcParams({
      homeDivision: 'Sylhet',
      age: 16,
      symptomCategory: 'Fever/Infection',
      triageUrgency: 'AMBER',
      suspectedConditionGroup: 'Viral Fever / Infection',
      symptomPeakTime: 'Evening',
      onsetBucket: '1-3d',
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
    suspectedConditionGroup: 'Viral Fever / Infection',
    symptomPeakTime: 'Evening',
    onsetBucket: '1-3d',
  });
  assert.ok(adult);
  assert.equal(adult.p_home_division, 'Barishal');
  assert.equal(adult.p_searched_division, 'Dhaka');
  assert.equal(adult.p_age_band, '60+');
  assert.equal(adult.p_triage_urgency, 'RED');
  assert.equal(adult.p_had_otc_self_med, true);
  assert.equal(adult.p_suspected_condition_group, 'Viral Fever / Infection');
  assert.equal(adult.p_symptom_peak_time, 'Evening');
  assert.equal(adult.p_onset_bucket, '1-3d');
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

test('simulated snapshot populates all 6 panels, brief payload stays under 3 KB, and adaptive summary scales cleanly', () => {
  const allSnapshot = buildSimulatedInsightsSnapshot('ALL');
  assert.ok(allSnapshot.meta.totalEventsRepresented >= 25000);
  assert.equal(allSnapshot.meta.mode, 'SIMULATED');
  assert.ok(allSnapshot.substitutionRadar.length >= 8);
  assert.ok(allSnapshot.stockoutHeatmap.length >= 8);
  assert.ok(allSnapshot.syndromicPulse.dailySeries.length === 14);
  assert.ok(allSnapshot.specialistTravelGap.length >= 6);
  assert.ok(allSnapshot.conditionSymptomTiming.length >= 5);
  assert.ok(allSnapshot.searchTrafficSlots.length === 6);
  assert.ok(allSnapshot.activeHealthNotices.length >= 2);

  const briefPayload = buildExecutiveBriefPayload(allSnapshot);
  const byteSize = Buffer.byteLength(JSON.stringify(briefPayload), 'utf8');
  assert.ok(byteSize < 3072, `Expected brief payload < 3072 bytes, got ${byteSize}`);

  const richBrief = buildDeterministicExecutiveBrief(allSnapshot);
  assert.equal(richBrief.style, 'bullets');
  assert.ok(richBrief.bullets.length >= 4, 'Multi-signal snapshot should produce >3 adaptive bullets');

  const emptySnapshot = normalizeInsightsSnapshot({}, { division: 'Dhaka', minGroupSize: 20 });
  const sparseBrief = buildDeterministicExecutiveBrief(emptySnapshot);
  assert.equal(sparseBrief.style, 'sentences');
  assert.ok(sparseBrief.summaryText && sparseBrief.summaryText.length > 20);
  assert.equal(sparseBrief.bullets.length, 0);

  const sylhetSnapshot = buildSimulatedInsightsSnapshot('Sylhet');
  assert.ok(
    sylhetSnapshot.substitutionRadar.every((r) => r.division === 'Sylhet')
  );
  assert.ok(
    sylhetSnapshot.stockoutHeatmap.every((r) => r.division === 'Sylhet')
  );
});

test('normalizeInsightsSnapshot handles Panel 5/6 RPC payloads and CSV neutralizes formulas', () => {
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
      condition_symptom_timing: [
        {
          suspected_condition_group: 'Respiratory / Asthma',
          division: 'Dhaka',
          total_cases: 84,
          night_count: 48,
          morning_count: 20,
          evening_count: 16,
          days_4_7_count: 50,
          days_1_3_count: 34,
        },
      ],
      search_traffic_slots: [
        { time_slot: '6 PM – 10 PM', slot_order: 4, checkup_count: 120 },
        { time_slot: '6 AM – 10 AM', slot_order: 1, checkup_count: 40 },
      ],
      active_health_notices: [
        {
          id: 'n-1',
          division: 'Dhaka',
          symptom_category: 'Fever/Infection',
          status: 'APPROVED',
          confidence: 'HIGH',
          headline_en: 'Evening fever checks increased',
          headline_bn: 'সন্ধ্যার জ্বর চেক-আপ বেড়েছে',
          precaution_en: 'Stay hydrated.',
          precaution_bn: 'পর্যাপ্ত পানি পান করুন।',
          reasoning: 'Sustained 6-day lift across 5 areas.',
          z_score: 2.5,
          recent_7d_total: 120,
          active_days_7d: 6,
          distinct_known_areas_7d: 5,
        },
        {
          division: 'Dhaka',
          symptom_category: '__NONE__',
          status: 'SUPPRESSED',
        },
      ],
    },
    { division: 'Dhaka', minGroupSize: 20 }
  );

  assert.equal(normalized.kpis.rxVerifications30d, 420);
  assert.equal(normalized.kpis.suppressedCells, 7);
  assert.equal(normalized.substitutionRadar[0].substitutionRatePct, 35);

  assert.equal(normalized.conditionSymptomTiming.length, 1);
  assert.equal(normalized.conditionSymptomTiming[0].dominantPeakTime, 'Night');
  assert.equal(normalized.conditionSymptomTiming[0].dominantOnsetBucket, '4-7d');

  assert.equal(normalized.searchTrafficSlots.length, 2);
  assert.equal(normalized.searchTrafficSlots[0].slotLabel, '6 AM – 10 AM');
  assert.equal(normalized.searchTrafficSlots[1].sharePct, 75);

  // __NONE__ sentinel row must be filtered out
  assert.equal(normalized.activeHealthNotices.length, 1);
  assert.equal(normalized.activeHealthNotices[0].status, 'APPROVED');
  assert.equal(normalized.activeHealthNotices[0].distinctAreas7d, 5);

  const csv = generateInsightsCsv(normalized);
  assert.ok(csv.includes("'=CMD|calc"), 'CSV formula injection must be neutralized');
  assert.ok(csv.includes('CONDITION_SYMPTOM_TIMING'));
  assert.ok(csv.includes('APP_TRAFFIC_HOURS'));
});
