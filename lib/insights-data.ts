export const BANGLADESH_DIVISIONS = [
  'Dhaka',
  'Chattogram',
  'Rajshahi',
  'Khulna',
  'Sylhet',
  'Rangpur',
  'Barishal',
  'Mymensingh',
] as const;

export type DivisionFilter = 'ALL' | (typeof BANGLADESH_DIVISIONS)[number];

export interface InsightsKpis {
  rxVerifications30d: number;
  symptomCheckups30d: number;
  stockChecks14d: number;
  suppressedCells: number;
}

export interface SubstitutionRadarRow {
  genericName: string;
  prescribedBrand: string;
  division: string;
  totalRx: number;
  substitutedCount: number;
  substitutionRatePct: number;
  safetyFlagCount: number;
  topDispensedBrand?: string;
}

export interface StockoutHeatmapRow {
  division: string;
  areaName: string;
  brandName: string;
  strength: string;
  genericName: string;
  totalChecks: number;
  outCount: number;
  lowCount: number;
  altCount: number;
  enoughCount: number;
  shortageRatePct: number;
}

export interface SyndromicDailyPoint {
  date: string;
  label: string;
  feverInfection: number;
  giAbdominal: number;
  respiratory: number;
  dermatology: number;
  other: number;
  urgentRedCount: number;
  otcSelfMedCount: number;
  total: number;
}

export interface SyndromicCategorySummary {
  category: string;
  count: number;
  sharePct: number;
  urgentRatePct: number;
  otcRatePct: number;
}

export interface SyndromicPulseData {
  dailySeries: SyndromicDailyPoint[];
  categoryTotals: SyndromicCategorySummary[];
  overallUrgentRedPct: number;
  overallOtcSelfMedPct: number;
}

export interface SpecialistTravelGapRow {
  homeDivision: string;
  searchedDivision: string;
  specialty: string;
  searchCount: number;
  outOfDivisionSharePct: number;
  isOutOfDivision: boolean;
}

export interface ConditionSymptomTimingRow {
  conditionGroup: string;
  division: string;
  totalCases: number;
  dominantPeakTime: string;
  dominantOnsetBucket: string;
  peakCounts: {
    morning: number;
    afternoon: number;
    evening: number;
    night: number;
    continuous: number;
    unspecified: number;
  };
  onsetCounts: {
    under24h: number;
    days1to3: number;
    days4to7: number;
    over7d: number;
    unknown: number;
  };
  urgentSharePct: number;
}

export interface SearchTrafficSlotRow {
  slotLabel: string;
  slotOrder: number;
  checkupCount: number;
  sharePct: number;
}

export interface ActiveHealthNoticeRow {
  id: string;
  division: string;
  symptomCategory: string;
  status: 'APPROVED' | 'SUPPRESSED' | 'ADMIN_DISABLED';
  confidence: 'HIGH' | 'MODERATE' | 'LOW';
  headlineEn: string;
  headlineBn: string;
  precautionEn: string;
  precautionBn: string;
  reasoning: string;
  zScore: number;
  recent7dTotal: number;
  activeDays7d: number;
  distinctAreas7d: number;
  updatedAt: string;
  expiresAt?: string;
  isAdminOverride: boolean;
}

export interface InsightsSnapshot {
  kpis: InsightsKpis;
  substitutionRadar: SubstitutionRadarRow[];
  stockoutHeatmap: StockoutHeatmapRow[];
  syndromicPulse: SyndromicPulseData;
  specialistTravelGap: SpecialistTravelGapRow[];
  conditionSymptomTiming: ConditionSymptomTimingRow[];
  searchTrafficSlots: SearchTrafficSlotRow[];
  activeHealthNotices: ActiveHealthNoticeRow[];
  meta: {
    mode: 'LIVE' | 'SIMULATED';
    division: DivisionFilter;
    minGroupSize: number;
    suppressedCells: number;
    lastRefreshedAt: string;
    totalEventsRepresented: number;
  };
}

export interface ExecutiveBriefResult {
  style: 'sentences' | 'bullets';
  summaryText?: string;
  bullets: string[];
  generatedAt: string;
  source: 'ai' | 'deterministic';
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function asArray(val: unknown): Record<string, unknown>[] {
  if (!Array.isArray(val)) return [];
  return val.map((item) => asRecord(item));
}

function pickNumber(obj: Record<string, unknown>, keys: string[], fallback = 0): number {
  for (const key of keys) {
    const raw = obj[key];
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string' && raw.trim() !== '') {
      const parsed = Number.parseFloat(raw);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return fallback;
}

function pickString(obj: Record<string, unknown>, keys: string[], fallback = ''): string {
  for (const key of keys) {
    const raw = obj[key];
    if (typeof raw === 'string' && raw.trim().length > 0) {
      return raw.trim();
    }
  }
  return fallback;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function isValidDivisionFilter(input: string): input is DivisionFilter {
  if (input === 'ALL') return true;
  return (BANGLADESH_DIVISIONS as readonly string[]).includes(input);
}

/**
 * Normalizes any live Supabase `get_insights_snapshot` JSON payload (whether
 * snake_case or camelCase) into the canonical InsightsSnapshot UI model.
 */
export function normalizeInsightsSnapshot(
  rawData: unknown,
  options: {
    division: DivisionFilter;
    minGroupSize: number;
    lastRefreshedAt?: string;
  }
): InsightsSnapshot {
  const root = asRecord(rawData);
  const kpiRaw = asRecord(root.kpis ?? root.summary ?? root.totals ?? root);

  // 1. Counter Substitution
  const rawSubList = asArray(
    root.substitution_radar ??
      root.substitutionRadar ??
      root.counter_substitution ??
      root.rx_substitution ??
      root.brand_substitution
  );

  const substitutionRadar: SubstitutionRadarRow[] = rawSubList
    .map((row) => {
      const totalRx = pickNumber(row, [
        'total_rx',
        'total_events',
        'total_verifications',
        'rx_count',
        'event_count',
        'totalRx',
      ]);
      const substitutedCount = pickNumber(row, [
        'substituted_count',
        'substitution_count',
        'substitutedCount',
      ]);
      const explicitRate = pickNumber(
        row,
        ['substitution_rate_pct', 'substitution_rate', 'substitutionRatePct'],
        -1
      );
      const substitutionRatePct =
        explicitRate >= 0
          ? round1(explicitRate <= 1 && explicitRate > 0 ? explicitRate * 100 : explicitRate)
          : totalRx > 0
            ? round1((substitutedCount / totalRx) * 100)
            : 0;

      return {
        genericName: pickString(row, ['generic_name', 'genericName'], 'Unknown Generic'),
        prescribedBrand: pickString(
          row,
          ['prescribed_brand', 'prescribedBrand', 'brand_name'],
          'Unknown Brand'
        ),
        division: pickString(
          row,
          ['division'],
          options.division === 'ALL' ? 'Dhaka' : options.division
        ),
        totalRx,
        substitutedCount,
        substitutionRatePct,
        safetyFlagCount: pickNumber(row, [
          'safety_flag_count',
          'safety_flags',
          'safetyFlagCount',
        ]),
        topDispensedBrand:
          pickString(row, ['top_dispensed_brand', 'topDispensedBrand', 'dispensed_brand']) ||
          undefined,
      };
    })
    .sort((a, b) => b.substitutionRatePct - a.substitutionRatePct || b.totalRx - a.totalRx);

  // 2. Medicine Shortages
  const rawStockList = asArray(
    root.stockout_heatmap ??
      root.stockoutHeatmap ??
      root.stock_shortages ??
      root.stock_heatmap ??
      root.pharmacy_shortages
  );

  const stockoutHeatmap: StockoutHeatmapRow[] = rawStockList
    .map((row) => {
      const outCount = pickNumber(row, ['out_count', 'outCount', 'out_of_stock_count']);
      const lowCount = pickNumber(row, ['low_count', 'lowCount', 'low_stock_count']);
      const altCount = pickNumber(row, ['alt_count', 'altCount', 'alt_available_count']);
      const enoughCount = pickNumber(row, ['enough_count', 'enoughCount', 'in_stock_count']);
      const totalChecks =
        pickNumber(row, ['total_checks', 'total_events', 'check_count', 'totalChecks']) ||
        outCount + lowCount + altCount + enoughCount;
      const explicitRate = pickNumber(
        row,
        ['shortage_rate_pct', 'shortage_rate', 'shortageRatePct'],
        -1
      );
      const shortageRatePct =
        explicitRate >= 0
          ? round1(explicitRate <= 1 && explicitRate > 0 ? explicitRate * 100 : explicitRate)
          : totalChecks > 0
            ? round1(((outCount + lowCount + altCount) / totalChecks) * 100)
            : 0;

      return {
        division: pickString(row, ['division'], 'Dhaka'),
        areaName: pickString(row, ['area_name', 'areaName', 'area'], 'Urban Center'),
        brandName: pickString(row, ['brand_name', 'brandName'], 'Unknown Brand'),
        strength: pickString(row, ['strength'], ''),
        genericName: pickString(row, ['generic_name', 'genericName'], ''),
        totalChecks,
        outCount,
        lowCount,
        altCount,
        enoughCount,
        shortageRatePct,
      };
    })
    .sort((a, b) => b.shortageRatePct - a.shortageRatePct || b.outCount - a.outCount);

  // 3. Symptom Trends
  const rawSyndromic =
    root.syndromic_pulse ?? root.syndromicPulse ?? root.symptom_pulse ?? root.symptom_trends;
  const dailyMap = new Map<string, SyndromicDailyPoint>();
  const categoryCounts = new Map<
    string,
    { count: number; urgent: number; otc: number }
  >();

  const ingestSyndromicRow = (row: Record<string, unknown>) => {
    const rawDate = pickString(
      row,
      ['event_date', 'day', 'date', 'bucket_date'],
      new Date().toISOString().slice(0, 10)
    ).slice(0, 10);
    const category = pickString(
      row,
      ['symptom_category', 'symptomCategory', 'category'],
      'General Medicine'
    );
    const total = pickNumber(
      row,
      ['total_checkups', 'checkup_count', 'event_count', 'total', 'count'],
      0
    );
    const urgentRed = pickNumber(row, [
      'urgent_red_count',
      'red_count',
      'urgentRedCount',
      'urgent_count',
    ]);
    const otcCount = pickNumber(row, [
      'otc_self_med_count',
      'otc_count',
      'otcSelfMedCount',
    ]);

    const hasPivotedCategories =
      row.fever_infection !== undefined ||
      row.feverInfection !== undefined ||
      row.gi_abdominal !== undefined ||
      row.giAbdominal !== undefined;

    const existing = dailyMap.get(rawDate) ?? {
      date: rawDate,
      label: rawDate.slice(5),
      feverInfection: 0,
      giAbdominal: 0,
      respiratory: 0,
      dermatology: 0,
      other: 0,
      urgentRedCount: 0,
      otcSelfMedCount: 0,
      total: 0,
    };

    if (hasPivotedCategories) {
      const f = pickNumber(row, ['fever_infection', 'feverInfection']);
      const g = pickNumber(row, ['gi_abdominal', 'giAbdominal']);
      const r = pickNumber(row, ['respiratory']);
      const d = pickNumber(row, ['dermatology']);
      const o = pickNumber(row, ['other']);
      existing.feverInfection += f;
      existing.giAbdominal += g;
      existing.respiratory += r;
      existing.dermatology += d;
      existing.other += o;
      existing.urgentRedCount += urgentRed;
      existing.otcSelfMedCount += otcCount;
      existing.total += total || f + g + r + d + o;
      dailyMap.set(rawDate, existing);

      const addCat = (cat: string, cnt: number) => {
        if (cnt <= 0) return;
        const c = categoryCounts.get(cat) ?? { count: 0, urgent: 0, otc: 0 };
        c.count += cnt;
        categoryCounts.set(cat, c);
      };
      addCat('Fever/Infection', f);
      addCat('GI/Abdominal', g);
      addCat('Respiratory', r);
      addCat('Dermatology', d);
      addCat('Other', o);
      return;
    }

    const catLower = category.toLowerCase();
    if (catLower.includes('fever') || catLower.includes('infection')) {
      existing.feverInfection += total;
    } else if (catLower.includes('gi') || catLower.includes('abdom')) {
      existing.giAbdominal += total;
    } else if (catLower.includes('respir')) {
      existing.respiratory += total;
    } else if (catLower.includes('dermat') || catLower.includes('skin')) {
      existing.dermatology += total;
    } else {
      existing.other += total;
    }
    existing.urgentRedCount += urgentRed;
    existing.otcSelfMedCount += otcCount;
    existing.total += total;
    dailyMap.set(rawDate, existing);

    const bucketKey = catLower.includes('fever')
      ? 'Fever/Infection'
      : catLower.includes('gi') || catLower.includes('abdom')
        ? 'GI/Abdominal'
        : catLower.includes('respir')
          ? 'Respiratory'
          : catLower.includes('dermat') || catLower.includes('skin')
            ? 'Dermatology'
            : category;
    const catAcc = categoryCounts.get(bucketKey) ?? {
      count: 0,
      urgent: 0,
      otc: 0,
    };
    catAcc.count += total;
    catAcc.urgent += urgentRed;
    catAcc.otc += otcCount;
    categoryCounts.set(bucketKey, catAcc);
  };

  if (Array.isArray(rawSyndromic)) {
    for (const row of asArray(rawSyndromic)) {
      ingestSyndromicRow(row);
    }
  } else if (rawSyndromic && typeof rawSyndromic === 'object') {
    const synObj = asRecord(rawSyndromic);
    for (const row of asArray(synObj.daily_series ?? synObj.dailySeries ?? synObj.rows)) {
      ingestSyndromicRow(row);
    }
  }

  const dailySeries = Array.from(dailyMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const totalSyndromicEvents = dailySeries.reduce((sum, d) => sum + d.total, 0);
  const totalUrgent = dailySeries.reduce((sum, d) => sum + d.urgentRedCount, 0);
  const totalOtc = dailySeries.reduce((sum, d) => sum + d.otcSelfMedCount, 0);

  const categoryTotals: SyndromicCategorySummary[] = Array.from(
    categoryCounts.entries()
  )
    .map(([category, stats]) => ({
      category,
      count: stats.count,
      sharePct:
        totalSyndromicEvents > 0
          ? round1((stats.count / totalSyndromicEvents) * 100)
          : 0,
      urgentRatePct:
        stats.count > 0 ? round1((stats.urgent / stats.count) * 100) : 0,
      otcRatePct: stats.count > 0 ? round1((stats.otc / stats.count) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // 4. Doctor Travel Demand
  const rawTravelList = asArray(
    root.specialist_travel_gap ??
      root.specialistTravelGap ??
      root.travel_gap ??
      root.specialist_migration
  );

  const specialistTravelGap: SpecialistTravelGapRow[] = rawTravelList
    .map((row) => {
      const homeDivision = pickString(
        row,
        ['home_division', 'homeDivision'],
        'Dhaka'
      );
      const searchedDivision = pickString(
        row,
        ['searched_division', 'searchedDivision'],
        homeDivision
      );
      const isOutOfDivision =
        homeDivision.toLowerCase() !== searchedDivision.toLowerCase();
      const searchCount = pickNumber(row, [
        'search_count',
        'searchCount',
        'event_count',
        'total_searches',
        'count',
      ]);
      const explicitShare = pickNumber(
        row,
        ['out_of_division_share_pct', 'travel_share_pct', 'outOfDivisionSharePct'],
        isOutOfDivision ? 100 : 0
      );

      return {
        homeDivision,
        searchedDivision,
        specialty: pickString(
          row,
          ['recommended_specialty', 'specialty'],
          'Medicine'
        ),
        searchCount,
        outOfDivisionSharePct: round1(
          explicitShare <= 1 && explicitShare > 0
            ? explicitShare * 100
            : explicitShare
        ),
        isOutOfDivision,
      };
    })
    .sort((a, b) => b.searchCount - a.searchCount);

  // 5A. Condition Patterns & Symptom Timing (condition_symptom_timing)
  const rawConditionTiming = asArray(
    root.condition_symptom_timing ??
      root.conditionSymptomTiming ??
      root.symptom_timing
  );

  const conditionTimingMap = new Map<string, ConditionSymptomTimingRow>();
  for (const row of rawConditionTiming) {
    const conditionGroup = pickString(
      row,
      ['suspected_condition_group', 'condition_group', 'conditionGroup'],
      'Other'
    );
    const div = pickString(
      row,
      ['division', 'home_division'],
      options.division === 'ALL' ? 'All Divisions' : options.division
    );
    const key = `${conditionGroup}::${div}`;
    const totalCases = pickNumber(
      row,
      ['total_cases', 'case_count', 'event_count', 'total', 'count'],
      0
    );

    const existing = conditionTimingMap.get(key) ?? {
      conditionGroup,
      division: div,
      totalCases: 0,
      dominantPeakTime: pickString(
        row,
        ['dominant_symptom_time', 'dominant_peak_time', 'symptom_peak_time', 'dominantPeakTime'],
        'Unspecified'
      ),
      dominantOnsetBucket: pickString(
        row,
        ['dominant_onset_bucket', 'onset_bucket', 'dominantOnsetBucket'],
        'Unknown'
      ),
      peakCounts: {
        morning: 0,
        afternoon: 0,
        evening: 0,
        night: 0,
        continuous: 0,
        unspecified: 0,
      },
      onsetCounts: {
        under24h: 0,
        days1to3: 0,
        days4to7: 0,
        over7d: 0,
        unknown: 0,
      },
      urgentSharePct: pickNumber(row, ['urgent_share_pct', 'urgent_rate_pct', 'urgentSharePct']),
    };

    const morning = pickNumber(row, ['morning_count', 'morning']);
    const afternoon = pickNumber(row, ['afternoon_count', 'afternoon']);
    const evening = pickNumber(row, ['evening_count', 'evening']);
    const night = pickNumber(row, ['night_count', 'night']);
    const continuous = pickNumber(row, ['continuous_count', 'continuous']);
    const unspecified = pickNumber(row, ['unspecified_count', 'unspecified']);

    const hasPivotedPeak =
      morning + afternoon + evening + night + continuous + unspecified > 0;

    if (hasPivotedPeak) {
      existing.peakCounts.morning += morning;
      existing.peakCounts.afternoon += afternoon;
      existing.peakCounts.evening += evening;
      existing.peakCounts.night += night;
      existing.peakCounts.continuous += continuous;
      existing.peakCounts.unspecified += unspecified;
    } else {
      const peakLabel = pickString(row, ['symptom_peak_time', 'peak_time'], 'Unspecified').toLowerCase();
      if (peakLabel === 'morning') existing.peakCounts.morning += totalCases;
      else if (peakLabel === 'afternoon') existing.peakCounts.afternoon += totalCases;
      else if (peakLabel === 'evening') existing.peakCounts.evening += totalCases;
      else if (peakLabel === 'night') existing.peakCounts.night += totalCases;
      else if (peakLabel === 'continuous') existing.peakCounts.continuous += totalCases;
      else existing.peakCounts.unspecified += totalCases;
    }

    const u24 = pickNumber(row, ['under_24h_count', 'onset_lt24h', 'under24h']);
    const d13 = pickNumber(row, ['days_1_3_count', 'onset_1_3d', 'days1to3']);
    const d47 = pickNumber(row, ['days_4_7_count', 'onset_4_7d', 'days4to7']);
    const o7 = pickNumber(row, ['over_7d_count', 'onset_gt7d', 'over7d']);
    const unk = pickNumber(row, ['onset_unknown_count', 'unknown']);
    const hasPivotedOnset = u24 + d13 + d47 + o7 + unk > 0;

    if (hasPivotedOnset) {
      existing.onsetCounts.under24h += u24;
      existing.onsetCounts.days1to3 += d13;
      existing.onsetCounts.days4to7 += d47;
      existing.onsetCounts.over7d += o7;
      existing.onsetCounts.unknown += unk;
    } else {
      const onsetLabel = pickString(row, ['onset_bucket', 'onsetBucket'], 'Unknown');
      if (onsetLabel === '<24h') existing.onsetCounts.under24h += totalCases;
      else if (onsetLabel === '1-3d') existing.onsetCounts.days1to3 += totalCases;
      else if (onsetLabel === '4-7d') existing.onsetCounts.days4to7 += totalCases;
      else if (onsetLabel === '>7d') existing.onsetCounts.over7d += totalCases;
      else existing.onsetCounts.unknown += totalCases;
    }

    existing.totalCases += totalCases;
    conditionTimingMap.set(key, existing);
  }

  const conditionSymptomTiming: ConditionSymptomTimingRow[] = Array.from(
    conditionTimingMap.values()
  )
    .map((item) => {
      const peaks: Array<[string, number]> = [
        ['Morning', item.peakCounts.morning],
        ['Afternoon', item.peakCounts.afternoon],
        ['Evening', item.peakCounts.evening],
        ['Night', item.peakCounts.night],
        ['Continuous', item.peakCounts.continuous],
      ];
      peaks.sort((a, b) => b[1] - a[1]);
      const dominantPeakTime =
        peaks[0][1] > 0 ? peaks[0][0] : item.dominantPeakTime || 'Unspecified';

      const onsets: Array<[string, number]> = [
        ['<24h', item.onsetCounts.under24h],
        ['1-3d', item.onsetCounts.days1to3],
        ['4-7d', item.onsetCounts.days4to7],
        ['>7d', item.onsetCounts.over7d],
      ];
      onsets.sort((a, b) => b[1] - a[1]);
      const dominantOnsetBucket =
        onsets[0][1] > 0 ? onsets[0][0] : item.dominantOnsetBucket || 'Unknown';

      return {
        ...item,
        dominantPeakTime,
        dominantOnsetBucket,
      };
    })
    .sort((a, b) => b.totalCases - a.totalCases);

  // 5B. App Check-Up Traffic Hours (search_traffic_slots)
  const rawTrafficSlots = asArray(
    root.search_traffic_slots ?? root.searchTrafficSlots ?? root.app_traffic_hours
  );
  const trafficRawTotal = rawTrafficSlots.reduce(
    (sum, r) =>
      sum + pickNumber(r, ['checkup_count', 'event_count', 'search_count', 'count', 'total']),
    0
  );
  const searchTrafficSlots: SearchTrafficSlotRow[] = rawTrafficSlots
    .map((row, idx) => {
      const count = pickNumber(row, [
        'checkup_count',
        'event_count',
        'search_count',
        'count',
        'total',
      ]);
      const explicitShare = pickNumber(row, ['share_pct', 'sharePct'], -1);
      return {
        slotLabel: pickString(
          row,
          ['time_slot', 'slot_label', 'slotLabel', 'hour_bucket', 'slot'],
          `Slot ${idx + 1}`
        ),
        slotOrder: pickNumber(row, ['slot_order', 'slotOrder', 'hour_start'], idx),
        checkupCount: count,
        sharePct:
          explicitShare >= 0
            ? round1(explicitShare <= 1 && explicitShare > 0 ? explicitShare * 100 : explicitShare)
            : trafficRawTotal > 0
              ? round1((count / trafficRawTotal) * 100)
              : 0,
      };
    })
    .sort((a, b) => a.slotOrder - b.slotOrder);

  // 6. AI-Verified Regional Notices (active_health_notices)
  const rawHealthNotices = asArray(
    root.active_health_notices ?? root.activeHealthNotices ?? root.health_notices
  );
  const activeHealthNotices: ActiveHealthNoticeRow[] = rawHealthNotices
    .filter((row) => pickString(row, ['symptom_category', 'symptomCategory']) !== '__NONE__')
    .map((row, idx) => {
      const statusRaw = pickString(row, ['status', 'notice_status'], 'APPROVED').toUpperCase();
      const status: 'APPROVED' | 'SUPPRESSED' | 'ADMIN_DISABLED' =
        statusRaw === 'ADMIN_DISABLED'
          ? 'ADMIN_DISABLED'
          : statusRaw === 'SUPPRESSED'
            ? 'SUPPRESSED'
            : 'APPROVED';
      const confRaw = pickString(row, ['confidence', 'ai_confidence'], 'MODERATE').toUpperCase();
      const confidence: 'HIGH' | 'MODERATE' | 'LOW' =
        confRaw === 'HIGH' ? 'HIGH' : confRaw === 'LOW' ? 'LOW' : 'MODERATE';

      return {
        id:
          pickString(row, ['id', 'notice_id']) ||
          `notice-${idx}-${pickString(row, ['division'], 'bd')}`,
        division: pickString(row, ['division'], 'Dhaka'),
        symptomCategory: pickString(
          row,
          ['symptom_category', 'symptomCategory'],
          'General'
        ),
        status,
        confidence,
        headlineEn: pickString(row, ['headline_en', 'headlineEn'], ''),
        headlineBn: pickString(row, ['headline_bn', 'headlineBn'], ''),
        precautionEn: pickString(row, ['precaution_en', 'precautionEn'], ''),
        precautionBn: pickString(row, ['precaution_bn', 'precautionBn'], ''),
        reasoning: pickString(
          row,
          ['reasoning', 'ai_reasoning', 'review_reasoning'],
          'Passed multi-day area spread and statistical lift review.'
        ),
        zScore: round1(pickNumber(row, ['z_score', 'zScore'])),
        recent7dTotal: pickNumber(row, ['recent_7d_total', 'recent7dTotal']),
        activeDays7d: pickNumber(row, ['active_days_7d', 'activeDays7d']),
        distinctAreas7d: pickNumber(row, [
          'distinct_known_areas_7d',
          'distinct_areas_7d',
          'distinctAreas7d',
        ]),
        updatedAt:
          pickString(row, ['updated_at', 'updatedAt', 'created_at']) ||
          new Date().toISOString(),
        expiresAt: pickString(row, ['expires_at', 'expiresAt']) || undefined,
        isAdminOverride: Boolean(
          row.is_admin_override ?? row.isAdminOverride ?? status === 'ADMIN_DISABLED'
        ),
      };
    });

  const rxVerifications30d =
    pickNumber(kpiRaw, [
      'rx_verifications_30d',
      'rxVerifications30d',
      'total_rx_30d',
      'rx_count_30d',
    ]) || substitutionRadar.reduce((sum, r) => sum + r.totalRx, 0);

  const symptomCheckups30d =
    pickNumber(kpiRaw, [
      'symptom_checkups_30d',
      'symptomCheckups30d',
      'total_symptoms_30d',
      'symptom_count_30d',
    ]) || totalSyndromicEvents;

  const stockChecks14d =
    pickNumber(kpiRaw, [
      'stock_checks_14d',
      'stockChecks14d',
      'total_stock_14d',
      'stock_count_14d',
    ]) || stockoutHeatmap.reduce((sum, r) => sum + r.totalChecks, 0);

  const suppressedCells = pickNumber(kpiRaw, [
    'suppressed_cells',
    'suppressedCells',
    'suppressed_cell_count',
    'privacy_suppressed_cells',
  ]);

  const lastRefreshedAt =
    pickString(root, ['last_refreshed_at', 'refreshed_at', 'generated_at']) ||
    pickString(kpiRaw, ['last_refreshed_at', 'refreshed_at']) ||
    options.lastRefreshedAt ||
    new Date().toISOString();

  return {
    kpis: {
      rxVerifications30d,
      symptomCheckups30d,
      stockChecks14d,
      suppressedCells,
    },
    substitutionRadar,
    stockoutHeatmap,
    syndromicPulse: {
      dailySeries,
      categoryTotals,
      overallUrgentRedPct:
        totalSyndromicEvents > 0
          ? round1((totalUrgent / totalSyndromicEvents) * 100)
          : 0,
      overallOtcSelfMedPct:
        totalSyndromicEvents > 0
          ? round1((totalOtc / totalSyndromicEvents) * 100)
          : 0,
    },
    specialistTravelGap,
    conditionSymptomTiming,
    searchTrafficSlots,
    activeHealthNotices,
    meta: {
      mode: 'LIVE',
      division: options.division,
      minGroupSize: options.minGroupSize,
      suppressedCells,
      lastRefreshedAt,
      totalEventsRepresented:
        rxVerifications30d + symptomCheckups30d + stockChecks14d,
    },
  };
}

// ============================================================================
// SIMULATED 30-DAY SCALE PREVIEW DATASET (25,000+ MONTHLY EVENTS, 8 DIVISIONS)
// ============================================================================

const SIMULATED_SUBSTITUTION_DATA: SubstitutionRadarRow[] = [
  {
    genericName: 'Esomeprazole',
    prescribedBrand: 'Sergel 20mg',
    division: 'Dhaka',
    totalRx: 2140,
    substitutedCount: 599,
    substitutionRatePct: 28.0,
    safetyFlagCount: 19,
    topDispensedBrand: 'Maxpro 20mg',
  },
  {
    genericName: 'Azithromycin',
    prescribedBrand: 'Zimax 500mg',
    division: 'Chattogram',
    totalRx: 1480,
    substitutedCount: 548,
    substitutionRatePct: 37.0,
    safetyFlagCount: 64,
    topDispensedBrand: 'Azithrocin 500mg',
  },
  {
    genericName: 'Cefixime',
    prescribedBrand: 'Cef-3 200mg',
    division: 'Rajshahi',
    totalRx: 1120,
    substitutedCount: 448,
    substitutionRatePct: 40.0,
    safetyFlagCount: 52,
    topDispensedBrand: 'Denvar 200mg',
  },
  {
    genericName: 'Montelukast',
    prescribedBrand: 'Monas 10mg',
    division: 'Sylhet',
    totalRx: 940,
    substitutedCount: 320,
    substitutionRatePct: 34.0,
    safetyFlagCount: 14,
    topDispensedBrand: 'Montair 10mg',
  },
  {
    genericName: 'Amlodipine + Olmesartan',
    prescribedBrand: 'Bizoran 5/20',
    division: 'Khulna',
    totalRx: 890,
    substitutedCount: 285,
    substitutionRatePct: 32.0,
    safetyFlagCount: 41,
    topDispensedBrand: 'Camlo-O 5/20',
  },
  {
    genericName: 'Omeprazole',
    prescribedBrand: 'Seclo 20mg',
    division: 'Rangpur',
    totalRx: 1050,
    substitutedCount: 452,
    substitutionRatePct: 43.0,
    safetyFlagCount: 23,
    topDispensedBrand: 'Losectil 20mg',
  },
  {
    genericName: 'Paracetamol (Extended)',
    prescribedBrand: 'Napa Extend 665mg',
    division: 'Barishal',
    totalRx: 780,
    substitutedCount: 172,
    substitutionRatePct: 22.1,
    safetyFlagCount: 31,
    topDispensedBrand: 'Ace XR 665mg',
  },
  {
    genericName: 'Fexofenadine',
    prescribedBrand: 'Fexo 120mg',
    division: 'Mymensingh',
    totalRx: 860,
    substitutedCount: 301,
    substitutionRatePct: 35.0,
    safetyFlagCount: 11,
    topDispensedBrand: 'Alatrol 10mg (Class Swap)',
  },
  {
    genericName: 'Metformin',
    prescribedBrand: 'Comet 500mg',
    division: 'Dhaka',
    totalRx: 1320,
    substitutedCount: 251,
    substitutionRatePct: 19.0,
    safetyFlagCount: 28,
    topDispensedBrand: 'Informet 500mg',
  },
  {
    genericName: 'Pantoprazole',
    prescribedBrand: 'Pantonix 20mg',
    division: 'Chattogram',
    totalRx: 980,
    substitutedCount: 274,
    substitutionRatePct: 28.0,
    safetyFlagCount: 12,
    topDispensedBrand: 'Trupan 20mg',
  },
];

const SIMULATED_STOCKOUT_DATA: StockoutHeatmapRow[] = [
  {
    division: 'Sylhet',
    areaName: 'Subhanighat',
    brandName: 'Zimax',
    strength: '500mg',
    genericName: 'Azithromycin',
    totalChecks: 460,
    outCount: 166,
    lowCount: 83,
    altCount: 64,
    enoughCount: 147,
    shortageRatePct: 68.0,
  },
  {
    division: 'Dhaka',
    areaName: 'Mirpur 10',
    brandName: 'Sergel',
    strength: '20mg',
    genericName: 'Esomeprazole',
    totalChecks: 1240,
    outCount: 248,
    lowCount: 198,
    altCount: 174,
    enoughCount: 620,
    shortageRatePct: 50.0,
  },
  {
    division: 'Chattogram',
    areaName: 'Panchlaish',
    brandName: 'Bizoran',
    strength: '5/20mg',
    genericName: 'Amlodipine + Olmesartan',
    totalChecks: 680,
    outCount: 197,
    lowCount: 109,
    altCount: 88,
    enoughCount: 286,
    shortageRatePct: 57.9,
  },
  {
    division: 'Rajshahi',
    areaName: 'Laxmipur',
    brandName: 'Cef-3',
    strength: '200mg',
    genericName: 'Cefixime',
    totalChecks: 520,
    outCount: 146,
    lowCount: 88,
    altCount: 62,
    enoughCount: 224,
    shortageRatePct: 56.9,
  },
  {
    division: 'Rangpur',
    areaName: 'Dhap Medical Mor',
    brandName: 'Monas',
    strength: '10mg',
    genericName: 'Montelukast',
    totalChecks: 410,
    outCount: 139,
    lowCount: 74,
    altCount: 49,
    enoughCount: 148,
    shortageRatePct: 63.9,
  },
  {
    division: 'Khulna',
    areaName: 'Royal Mor',
    brandName: 'Napa Extend',
    strength: '665mg',
    genericName: 'Paracetamol',
    totalChecks: 590,
    outCount: 118,
    lowCount: 106,
    altCount: 77,
    enoughCount: 289,
    shortageRatePct: 51.0,
  },
  {
    division: 'Barishal',
    areaName: 'Sadar Road',
    brandName: 'Seclo',
    strength: '20mg',
    genericName: 'Omeprazole',
    totalChecks: 340,
    outCount: 95,
    lowCount: 61,
    altCount: 48,
    enoughCount: 136,
    shortageRatePct: 60.0,
  },
  {
    division: 'Mymensingh',
    areaName: 'Charpara Mor',
    brandName: 'Comet',
    strength: '500mg',
    genericName: 'Metformin',
    totalChecks: 450,
    outCount: 122,
    lowCount: 86,
    altCount: 54,
    enoughCount: 188,
    shortageRatePct: 58.2,
  },
  {
    division: 'Dhaka',
    areaName: 'Dhanmondi 27',
    brandName: 'Monas',
    strength: '10mg',
    genericName: 'Montelukast',
    totalChecks: 890,
    outCount: 151,
    lowCount: 142,
    altCount: 116,
    enoughCount: 481,
    shortageRatePct: 46.0,
  },
];

const SIMULATED_TRAVEL_GAP_DATA: SpecialistTravelGapRow[] = [
  {
    homeDivision: 'Mymensingh',
    searchedDivision: 'Dhaka',
    specialty: 'Cardiology',
    searchCount: 642,
    outOfDivisionSharePct: 68.4,
    isOutOfDivision: true,
  },
  {
    homeDivision: 'Barishal',
    searchedDivision: 'Dhaka',
    specialty: 'Neurology',
    searchCount: 518,
    outOfDivisionSharePct: 74.2,
    isOutOfDivision: true,
  },
  {
    homeDivision: 'Rangpur',
    searchedDivision: 'Dhaka',
    specialty: 'Endocrinology',
    searchCount: 476,
    outOfDivisionSharePct: 61.8,
    isOutOfDivision: true,
  },
  {
    homeDivision: 'Sylhet',
    searchedDivision: 'Dhaka',
    specialty: 'Gastroenterology',
    searchCount: 438,
    outOfDivisionSharePct: 49.5,
    isOutOfDivision: true,
  },
  {
    homeDivision: 'Khulna',
    searchedDivision: 'Dhaka',
    specialty: 'Nephrology',
    searchCount: 392,
    outOfDivisionSharePct: 56.1,
    isOutOfDivision: true,
  },
  {
    homeDivision: 'Rajshahi',
    searchedDivision: 'Dhaka',
    specialty: 'Pulmonology',
    searchCount: 344,
    outOfDivisionSharePct: 44.3,
    isOutOfDivision: true,
  },
  {
    homeDivision: 'Chattogram',
    searchedDivision: 'Dhaka',
    specialty: 'Cardiology',
    searchCount: 318,
    outOfDivisionSharePct: 26.8,
    isOutOfDivision: true,
  },
  {
    homeDivision: 'Dhaka',
    searchedDivision: 'Dhaka',
    specialty: 'Medicine',
    searchCount: 2840,
    outOfDivisionSharePct: 4.1,
    isOutOfDivision: false,
  },
];

const SIMULATED_CONDITION_TIMING_BASE: Array<
  Omit<ConditionSymptomTimingRow, 'division'>
> = [
  {
    conditionGroup: 'Viral Fever / Infection',
    totalCases: 3420,
    dominantPeakTime: 'Evening',
    dominantOnsetBucket: '1-3d',
    peakCounts: {
      morning: 310,
      afternoon: 420,
      evening: 1410,
      night: 690,
      continuous: 430,
      unspecified: 160,
    },
    onsetCounts: {
      under24h: 640,
      days1to3: 1740,
      days4to7: 780,
      over7d: 180,
      unknown: 80,
    },
    urgentSharePct: 16.2,
  },
  {
    conditionGroup: 'Respiratory / Asthma',
    totalCases: 2290,
    dominantPeakTime: 'Night',
    dominantOnsetBucket: '4-7d',
    peakCounts: {
      morning: 410,
      afternoon: 140,
      evening: 360,
      night: 1090,
      continuous: 190,
      unspecified: 100,
    },
    onsetCounts: {
      under24h: 210,
      days1to3: 640,
      days4to7: 920,
      over7d: 440,
      unknown: 80,
    },
    urgentSharePct: 14.5,
  },
  {
    conditionGroup: 'Gastric / Acid Reflux',
    totalCases: 2180,
    dominantPeakTime: 'Night',
    dominantOnsetBucket: '>7d',
    peakCounts: {
      morning: 340,
      afternoon: 290,
      evening: 460,
      night: 760,
      continuous: 210,
      unspecified: 120,
    },
    onsetCounts: {
      under24h: 190,
      days1to3: 480,
      days4to7: 620,
      over7d: 810,
      unknown: 80,
    },
    urgentSharePct: 7.4,
  },
  {
    conditionGroup: 'Skin Allergy / Infection',
    totalCases: 1140,
    dominantPeakTime: 'Continuous',
    dominantOnsetBucket: '4-7d',
    peakCounts: {
      morning: 110,
      afternoon: 90,
      evening: 180,
      night: 260,
      continuous: 420,
      unspecified: 80,
    },
    onsetCounts: {
      under24h: 120,
      days1to3: 290,
      days4to7: 440,
      over7d: 250,
      unknown: 40,
    },
    urgentSharePct: 2.9,
  },
  {
    conditionGroup: 'Heart / BP Related',
    totalCases: 810,
    dominantPeakTime: 'Morning',
    dominantOnsetBucket: '<24h',
    peakCounts: {
      morning: 290,
      afternoon: 130,
      evening: 160,
      night: 110,
      continuous: 80,
      unspecified: 40,
    },
    onsetCounts: {
      under24h: 350,
      days1to3: 220,
      days4to7: 130,
      over7d: 80,
      unknown: 30,
    },
    urgentSharePct: 24.8,
  },
];

const SIMULATED_TRAFFIC_SLOTS_BASE: Array<{
  slotLabel: string;
  slotOrder: number;
  baseCount: number;
}> = [
  { slotLabel: '6 AM – 10 AM', slotOrder: 1, baseCount: 1180 },
  { slotLabel: '10 AM – 2 PM', slotOrder: 2, baseCount: 1620 },
  { slotLabel: '2 PM – 6 PM', slotOrder: 3, baseCount: 1940 },
  { slotLabel: '6 PM – 10 PM', slotOrder: 4, baseCount: 3290 },
  { slotLabel: '10 PM – 2 AM', slotOrder: 5, baseCount: 1410 },
  { slotLabel: '2 AM – 6 AM', slotOrder: 6, baseCount: 400 },
];

const SIMULATED_HEALTH_NOTICES: ActiveHealthNoticeRow[] = [
  {
    id: 'sim-dhaka-fever',
    division: 'Dhaka',
    symptomCategory: 'Fever/Infection',
    status: 'APPROVED',
    confidence: 'HIGH',
    headlineEn: 'More evening fever check-ups noted across Dhaka areas',
    headlineBn: 'ঢাকার বিভিন্ন এলাকায় সন্ধ্যার পর জ্বরজনিত চেক-আপ কিছুটা বেড়েছে',
    precautionEn:
      'Drink plenty of safe water, sleep under a mosquito net, and consult a doctor if fever lasts more than 2 days.',
    precautionBn:
      'পর্যাপ্ত নিরাপদ পানি পান করুন, ঘুমানোর সময় মশারি ব্যবহার করুন এবং ২ দিনের বেশি জ্বর থাকলে চিকিৎসকের পরামর্শ নিন।',
    reasoning:
      '6 consecutive active days across 7 distinct Dhaka areas (z-score 2.7) with matching paracetamol pharmacy check volume.',
    zScore: 2.7,
    recent7dTotal: 412,
    activeDays7d: 6,
    distinctAreas7d: 7,
    updatedAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 11 * 60 * 60 * 1000).toISOString(),
    isAdminOverride: false,
  },
  {
    id: 'sim-chattogram-respiratory',
    division: 'Chattogram',
    symptomCategory: 'Respiratory',
    status: 'APPROVED',
    confidence: 'MODERATE',
    headlineEn: 'Higher night-time cough and throat irritation reports in Chattogram',
    headlineBn: 'চট্টগ্রামে রাতের বেলা কাশি ও গলা ব্যথার চেক-আপ কিছুটা বেড়েছে',
    precautionEn:
      'Wear a clean mask in dusty roads, drink warm fluids, and seek medical care if breathing feels tight.',
    precautionBn:
      'ধুলাবালির রাস্তায় মাস্ক ব্যবহার করুন, হালকা গরম পানি পান করুন এবং শ্বাসকষ্ট হলে দ্রুত চিকিৎসকের কাছে যান।',
    reasoning:
      '5 active days across 4 Chattogram areas (z-score 2.2), predominantly nocturnal cough/wheeze onset (4–7d) with Montelukast counter inquiries.',
    zScore: 2.2,
    recent7dTotal: 168,
    activeDays7d: 5,
    distinctAreas7d: 4,
    updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 10 * 60 * 60 * 1000).toISOString(),
    isAdminOverride: false,
  },
];

const DIVISION_WEIGHTS: Record<string, number> = {
  Dhaka: 0.34,
  Chattogram: 0.16,
  Rajshahi: 0.11,
  Khulna: 0.09,
  Sylhet: 0.08,
  Rangpur: 0.08,
  Barishal: 0.06,
  Mymensingh: 0.08,
};

/**
 * Generates an internally consistent 30-day simulated scale dataset representing
 * 25,000+ monthly events across all 8 Bangladesh divisions.
 */
export function buildSimulatedInsightsSnapshot(
  division: DivisionFilter = 'ALL'
): InsightsSnapshot {
  const factor = division === 'ALL' ? 1 : DIVISION_WEIGHTS[division] ?? 0.1;

  const substitutionRadar =
    division === 'ALL'
      ? SIMULATED_SUBSTITUTION_DATA
      : SIMULATED_SUBSTITUTION_DATA.filter((r) => r.division === division);

  const stockoutHeatmap =
    division === 'ALL'
      ? SIMULATED_STOCKOUT_DATA
      : SIMULATED_STOCKOUT_DATA.filter((r) => r.division === division);

  const specialistTravelGap =
    division === 'ALL'
      ? SIMULATED_TRAVEL_GAP_DATA
      : SIMULATED_TRAVEL_GAP_DATA.filter(
          (r) =>
            r.homeDivision === division || r.searchedDivision === division
        );

  const conditionSymptomTiming: ConditionSymptomTimingRow[] =
    SIMULATED_CONDITION_TIMING_BASE.map((item) => ({
      ...item,
      division: division === 'ALL' ? 'All Divisions' : division,
      totalCases: Math.max(22, Math.round(item.totalCases * factor)),
      peakCounts: {
        morning: Math.round(item.peakCounts.morning * factor),
        afternoon: Math.round(item.peakCounts.afternoon * factor),
        evening: Math.round(item.peakCounts.evening * factor),
        night: Math.round(item.peakCounts.night * factor),
        continuous: Math.round(item.peakCounts.continuous * factor),
        unspecified: Math.round(item.peakCounts.unspecified * factor),
      },
      onsetCounts: {
        under24h: Math.round(item.onsetCounts.under24h * factor),
        days1to3: Math.round(item.onsetCounts.days1to3 * factor),
        days4to7: Math.round(item.onsetCounts.days4to7 * factor),
        over7d: Math.round(item.onsetCounts.over7d * factor),
        unknown: Math.round(item.onsetCounts.unknown * factor),
      },
    }));

  const trafficCounts = SIMULATED_TRAFFIC_SLOTS_BASE.map((s) => ({
    ...s,
    checkupCount: Math.max(20, Math.round(s.baseCount * factor)),
  }));
  const trafficSum = trafficCounts.reduce((acc, s) => acc + s.checkupCount, 0);
  const searchTrafficSlots: SearchTrafficSlotRow[] = trafficCounts.map((s) => ({
    slotLabel: s.slotLabel,
    slotOrder: s.slotOrder,
    checkupCount: s.checkupCount,
    sharePct: round1((s.checkupCount / Math.max(1, trafficSum)) * 100),
  }));

  const activeHealthNotices =
    division === 'ALL'
      ? SIMULATED_HEALTH_NOTICES
      : SIMULATED_HEALTH_NOTICES.filter((n) => n.division === division);

  const baseAnchor = new Date();
  baseAnchor.setHours(0, 0, 0, 0);

  const dailyPattern = [
    { f: 215, g: 168, r: 142, d: 96, o: 68, red: 72, otc: 294 },
    { f: 228, g: 174, r: 149, d: 92, o: 64, red: 76, otc: 308 },
    { f: 242, g: 166, r: 158, d: 88, o: 71, red: 81, otc: 318 },
    { f: 256, g: 180, r: 154, d: 95, o: 66, red: 85, otc: 329 },
    { f: 268, g: 172, r: 162, d: 101, o: 70, red: 89, otc: 342 },
    { f: 249, g: 185, r: 155, d: 94, o: 65, red: 79, otc: 326 },
    { f: 238, g: 179, r: 148, d: 90, o: 62, red: 74, otc: 312 },
    { f: 274, g: 188, r: 169, d: 98, o: 72, red: 93, otc: 358 },
    { f: 292, g: 194, r: 176, d: 102, o: 74, red: 98, otc: 374 },
    { f: 306, g: 191, r: 182, d: 99, o: 76, red: 104, otc: 386 },
    { f: 318, g: 198, r: 189, d: 105, o: 79, red: 109, otc: 402 },
    { f: 302, g: 186, r: 184, d: 100, o: 73, red: 99, otc: 381 },
    { f: 326, g: 204, r: 196, d: 108, o: 78, red: 112, otc: 416 },
    { f: 341, g: 212, r: 205, d: 112, o: 82, red: 118, otc: 434 },
  ];

  const dailySeries: SyndromicDailyPoint[] = dailyPattern.map((p, idx) => {
    const dt = new Date(baseAnchor);
    dt.setDate(dt.getDate() - (dailyPattern.length - 1 - idx));
    const dateStr = dt.toISOString().slice(0, 10);
    const label = dt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });

    const feverInfection = Math.max(4, Math.round(p.f * factor));
    const giAbdominal = Math.max(3, Math.round(p.g * factor));
    const respiratory = Math.max(3, Math.round(p.r * factor));
    const dermatology = Math.max(2, Math.round(p.d * factor));
    const other = Math.max(2, Math.round(p.o * factor));
    const total =
      feverInfection + giAbdominal + respiratory + dermatology + other;
    const urgentRedCount = Math.max(1, Math.round(p.red * factor));
    const otcSelfMedCount = Math.max(2, Math.round(p.otc * factor));

    return {
      date: dateStr,
      label,
      feverInfection,
      giAbdominal,
      respiratory,
      dermatology,
      other,
      urgentRedCount,
      otcSelfMedCount,
      total,
    };
  });

  const sumF = dailySeries.reduce((s, d) => s + d.feverInfection, 0);
  const sumG = dailySeries.reduce((s, d) => s + d.giAbdominal, 0);
  const sumR = dailySeries.reduce((s, d) => s + d.respiratory, 0);
  const sumD = dailySeries.reduce((s, d) => s + d.dermatology, 0);
  const sumO = dailySeries.reduce((s, d) => s + d.other, 0);
  const sumTotal = sumF + sumG + sumR + sumD + sumO;
  const sumRed = dailySeries.reduce((s, d) => s + d.urgentRedCount, 0);
  const sumOtc = dailySeries.reduce((s, d) => s + d.otcSelfMedCount, 0);

  const categoryTotals: SyndromicCategorySummary[] = [
    {
      category: 'Fever/Infection',
      count: sumF,
      sharePct: round1((sumF / sumTotal) * 100),
      urgentRatePct: 16.4,
      otcRatePct: 48.2,
    },
    {
      category: 'GI/Abdominal',
      count: sumG,
      sharePct: round1((sumG / sumTotal) * 100),
      urgentRatePct: 8.9,
      otcRatePct: 54.6,
    },
    {
      category: 'Respiratory',
      count: sumR,
      sharePct: round1((sumR / sumTotal) * 100),
      urgentRatePct: 14.2,
      otcRatePct: 42.1,
    },
    {
      category: 'Dermatology',
      count: sumD,
      sharePct: round1((sumD / sumTotal) * 100),
      urgentRatePct: 3.1,
      otcRatePct: 39.4,
    },
    {
      category: 'Other',
      count: sumO,
      sharePct: round1((sumO / sumTotal) * 100),
      urgentRatePct: 11.2,
      otcRatePct: 31.8,
    },
  ];

  const rxVerifications30d =
    division === 'ALL'
      ? 11560
      : substitutionRadar.reduce((sum, r) => sum + r.totalRx, 0);
  const symptomCheckups30d = Math.round(9840 * factor);
  const stockChecks14d =
    division === 'ALL'
      ? 5580
      : stockoutHeatmap.reduce((sum, r) => sum + r.totalChecks, 0);
  const suppressedCells = division === 'ALL' ? 14 : 3;

  return {
    kpis: {
      rxVerifications30d,
      symptomCheckups30d,
      stockChecks14d,
      suppressedCells,
    },
    substitutionRadar,
    stockoutHeatmap,
    syndromicPulse: {
      dailySeries,
      categoryTotals,
      overallUrgentRedPct: round1((sumRed / Math.max(1, sumTotal)) * 100),
      overallOtcSelfMedPct: round1((sumOtc / Math.max(1, sumTotal)) * 100),
    },
    specialistTravelGap,
    conditionSymptomTiming,
    searchTrafficSlots,
    activeHealthNotices,
    meta: {
      mode: 'SIMULATED',
      division,
      minGroupSize: 20,
      suppressedCells,
      lastRefreshedAt: new Date().toISOString(),
      totalEventsRepresented:
        rxVerifications30d + symptomCheckups30d + stockChecks14d,
    },
  };
}

/**
 * Compacts an InsightsSnapshot into a strictly < 3 KB aggregated payload
 * (zero raw rows or PII) safe to pass to the adaptive executive brief endpoint.
 */
export function buildExecutiveBriefPayload(snapshot: InsightsSnapshot) {
  return {
    mode: snapshot.meta.mode,
    division: snapshot.meta.division,
    minGroupSize: snapshot.meta.minGroupSize,
    kpis: snapshot.kpis,
    topSubstitutions: snapshot.substitutionRadar.slice(0, 4).map((r) => ({
      generic: r.genericName,
      brand: r.prescribedBrand,
      division: r.division,
      ratePct: r.substitutionRatePct,
      safetyFlags: r.safetyFlagCount,
      totalRx: r.totalRx,
    })),
    topStockouts: snapshot.stockoutHeatmap.slice(0, 4).map((r) => ({
      division: r.division,
      area: r.areaName,
      brand: r.brandName,
      strength: r.strength,
      shortagePct: r.shortageRatePct,
      outCount: r.outCount,
    })),
    syndromicSummary: {
      urgentRedPct: snapshot.syndromicPulse.overallUrgentRedPct,
      otcSelfMedPct: snapshot.syndromicPulse.overallOtcSelfMedPct,
      topCategories: snapshot.syndromicPulse.categoryTotals
        .slice(0, 4)
        .map((c) => ({
          category: c.category,
          sharePct: c.sharePct,
          count: c.count,
        })),
    },
    conditionTiming: snapshot.conditionSymptomTiming.slice(0, 4).map((c) => ({
      condition: c.conditionGroup,
      cases: c.totalCases,
      peakTime: c.dominantPeakTime,
      onset: c.dominantOnsetBucket,
    })),
    peakAppTrafficSlot:
      [...snapshot.searchTrafficSlots].sort(
        (a, b) => b.checkupCount - a.checkupCount
      )[0]?.slotLabel || null,
    topTravelGaps: snapshot.specialistTravelGap
      .filter((t) => t.isOutOfDivision)
      .slice(0, 4)
      .map((t) => ({
        from: t.homeDivision,
        to: t.searchedDivision,
        specialty: t.specialty,
        searches: t.searchCount,
        outSharePct: t.outOfDivisionSharePct,
      })),
  };
}

/**
 * Adaptive-length deterministic fallback summary:
 * - Sparse data -> 1 to 2 crisp sentences stating what is visible without padding.
 * - Rich multi-signal data -> concise bullets covering each genuine signal found.
 */
export function buildDeterministicExecutiveBrief(
  snapshot: InsightsSnapshot
): ExecutiveBriefResult {
  const bullets: string[] = [];

  const topSub = snapshot.substitutionRadar[0];
  if (topSub && topSub.totalRx > 0) {
    bullets.push(
      `Counter substitution is highest on ${topSub.prescribedBrand} (${topSub.genericName}) in ${topSub.division} at ${topSub.substitutionRatePct}% across ${topSub.totalRx.toLocaleString()} checks, with ${topSub.safetyFlagCount} safety flags.`
    );
  }

  const topStock = snapshot.stockoutHeatmap[0];
  if (topStock && topStock.totalChecks > 0) {
    bullets.push(
      `Pharmacy shortage pressure peaks on ${topStock.brandName} ${topStock.strength} in ${topStock.areaName}, ${topStock.division} (${topStock.shortageRatePct}% shortage rate; ${topStock.outCount} out-of-stock reports).`
    );
  }

  const topTiming = snapshot.conditionSymptomTiming[0];
  if (topTiming && topTiming.totalCases > 0) {
    bullets.push(
      `${topTiming.conditionGroup} leads symptom reports (${topTiming.totalCases.toLocaleString()} cases), most often flaring in the ${topTiming.dominantPeakTime.toLowerCase()} with patients checking after ${topTiming.dominantOnsetBucket}.`
    );
  }

  const topTravel = snapshot.specialistTravelGap.find((t) => t.isOutOfDivision);
  if (topTravel && topTravel.searchCount > 0) {
    bullets.push(
      `${topTravel.homeDivision} shows the largest specialist travel demand for ${topTravel.specialty}, with ${topTravel.searchCount.toLocaleString()} searches directed toward ${topTravel.searchedDivision} (${topTravel.outOfDivisionSharePct}% outbound).`
    );
  }

  if (bullets.length === 0) {
    const scopeLabel =
      snapshot.meta.division === 'ALL'
        ? 'all divisions'
        : `${snapshot.meta.division} division`;
    const total = snapshot.meta.totalEventsRepresented;
    const summaryText =
      total === 0
        ? `No aggregated groups currently appear for ${scopeLabel} under the active privacy filter (minimum ${snapshot.meta.minGroupSize} cases per row).`
        : `Current volume for ${scopeLabel} totals ${total.toLocaleString()} anonymized events, with no individual groups yet crossing the reporting threshold.`;
    return {
      style: 'sentences',
      summaryText,
      bullets: [],
      generatedAt: new Date().toISOString(),
      source: 'deterministic',
    };
  }

  if (bullets.length === 1) {
    return {
      style: 'sentences',
      summaryText: bullets[0],
      bullets: [],
      generatedAt: new Date().toISOString(),
      source: 'deterministic',
    };
  }

  return {
    style: 'bullets',
    bullets,
    generatedAt: new Date().toISOString(),
    source: 'deterministic',
  };
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Serializes the full aggregated InsightsSnapshot into an RFC-4180 CSV report.
 */
export function generateInsightsCsv(snapshot: InsightsSnapshot): string {
  const lines: string[] = [];

  lines.push('SECTION,FIELD_1,FIELD_2,FIELD_3,METRIC_1,METRIC_2,METRIC_3,METRIC_4');
  lines.push(
    [
      'META',
      snapshot.meta.mode,
      snapshot.meta.division,
      `min_group_${snapshot.meta.minGroupSize}`,
      snapshot.kpis.rxVerifications30d,
      snapshot.kpis.symptomCheckups30d,
      snapshot.kpis.stockChecks14d,
      snapshot.kpis.suppressedCells,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  for (const row of snapshot.substitutionRadar) {
    lines.push(
      [
        'COUNTER_SUBSTITUTION',
        row.genericName,
        row.prescribedBrand,
        row.division,
        row.totalRx,
        row.substitutedCount,
        `${row.substitutionRatePct}%`,
        row.safetyFlagCount,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const row of snapshot.stockoutHeatmap) {
    lines.push(
      [
        'MEDICINE_SHORTAGES',
        `${row.division} / ${row.areaName}`,
        `${row.brandName} ${row.strength}`.trim(),
        row.genericName,
        row.outCount,
        row.lowCount,
        row.altCount,
        `${row.shortageRatePct}%`,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const point of snapshot.syndromicPulse.dailySeries) {
    lines.push(
      [
        'SYMPTOM_TRENDS',
        point.date,
        `Fever:${point.feverInfection}|GI:${point.giAbdominal}`,
        `Resp:${point.respiratory}|Derm:${point.dermatology}`,
        point.total,
        point.urgentRedCount,
        point.otcSelfMedCount,
        '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const row of snapshot.specialistTravelGap) {
    lines.push(
      [
        'DOCTOR_TRAVEL_DEMAND',
        row.homeDivision,
        row.searchedDivision,
        row.specialty,
        row.searchCount,
        `${row.outOfDivisionSharePct}%`,
        row.isOutOfDivision ? 'OUT_OF_DIVISION' : 'LOCAL',
        '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const row of snapshot.conditionSymptomTiming) {
    lines.push(
      [
        'CONDITION_SYMPTOM_TIMING',
        row.conditionGroup,
        row.division,
        row.dominantPeakTime,
        row.totalCases,
        row.dominantOnsetBucket,
        `${row.urgentSharePct}%`,
        '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const slot of snapshot.searchTrafficSlots) {
    lines.push(
      [
        'APP_TRAFFIC_HOURS',
        slot.slotLabel,
        snapshot.meta.division,
        '',
        slot.checkupCount,
        `${slot.sharePct}%`,
        '',
        '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return lines.join('\n');
}
