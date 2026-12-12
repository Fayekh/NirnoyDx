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

export interface InsightsSnapshot {
  kpis: InsightsKpis;
  substitutionRadar: SubstitutionRadarRow[];
  stockoutHeatmap: StockoutHeatmapRow[];
  syndromicPulse: SyndromicPulseData;
  specialistTravelGap: SpecialistTravelGapRow[];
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

  // 1. Counter Substitution Radar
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
        division: pickString(row, ['division'], options.division === 'ALL' ? 'Dhaka' : options.division),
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

  // 2. Hyperlocal Stock-Out & Shortage Heatmap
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

  // 3. Syndromic Early-Warning Pulse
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

    // Check if row is already pivoted by category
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

  // 4. Inter-Division Specialist Travel Gap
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

  // Build deterministic 14-day syndromic pulse series scaled to the selected division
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
 * (zero raw rows or PII) safe to pass to the executive brief endpoint.
 */
export function buildExecutiveBriefPayload(snapshot: InsightsSnapshot): {
  mode: 'LIVE' | 'SIMULATED';
  division: string;
  minGroupSize: number;
  kpis: InsightsKpis;
  topSubstitutions: Array<{
    generic: string;
    brand: string;
    division: string;
    ratePct: number;
    safetyFlags: number;
    totalRx: number;
  }>;
  topStockouts: Array<{
    division: string;
    area: string;
    brand: string;
    strength: string;
    shortagePct: number;
    outCount: number;
  }>;
  syndromicSummary: {
    urgentRedPct: number;
    otcSelfMedPct: number;
    topCategories: Array<{ category: string; sharePct: number; count: number }>;
  };
  topTravelGaps: Array<{
    from: string;
    to: string;
    specialty: string;
    searches: number;
    outSharePct: number;
  }>;
} {
  return {
    mode: snapshot.meta.mode,
    division: snapshot.meta.division,
    minGroupSize: snapshot.meta.minGroupSize,
    kpis: snapshot.kpis,
    topSubstitutions: snapshot.substitutionRadar.slice(0, 5).map((r) => ({
      generic: r.genericName,
      brand: r.prescribedBrand,
      division: r.division,
      ratePct: r.substitutionRatePct,
      safetyFlags: r.safetyFlagCount,
      totalRx: r.totalRx,
    })),
    topStockouts: snapshot.stockoutHeatmap.slice(0, 5).map((r) => ({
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
    topTravelGaps: snapshot.specialistTravelGap
      .filter((t) => t.isOutOfDivision)
      .slice(0, 5)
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
 * Deterministic fallback 3-bullet executive summary when AI is unavailable
 * or returns empty output.
 */
export function buildDeterministicExecutiveBrief(
  snapshot: InsightsSnapshot
): ExecutiveBriefResult {
  const topSub = snapshot.substitutionRadar[0];
  const topStock = snapshot.stockoutHeatmap[0];
  const topTravel =
    snapshot.specialistTravelGap.find((t) => t.isOutOfDivision) ||
    snapshot.specialistTravelGap[0];

  const bullet1 = topSub
    ? `Counter substitution risk is highest on ${topSub.prescribedBrand} (${topSub.genericName}) in ${topSub.division} at ${topSub.substitutionRatePct}% across ${topSub.totalRx.toLocaleString()} verifications, with ${topSub.safetyFlagCount} associated safety flags.`
    : `No counter substitution cells currently exceed the active privacy threshold (k >= ${snapshot.meta.minGroupSize}) for ${snapshot.meta.division}.`;

  const bullet2 = topStock
    ? `Acute pharmacy shortage pressure centers on ${topStock.brandName} ${topStock.strength} in ${topStock.areaName}, ${topStock.division} (${topStock.shortageRatePct}% shortage rate; ${topStock.outCount} out-of-stock reports).`
    : `No pharmacy stock-out cells currently exceed the active privacy threshold (k >= ${snapshot.meta.minGroupSize}) for ${snapshot.meta.division}.`;

  const bullet3 = topTravel
    ? `${topTravel.homeDivision} shows the sharpest specialist travel gap for ${topTravel.specialty}, directing ${topTravel.searchCount.toLocaleString()} searches toward ${topTravel.searchedDivision} (${topTravel.outOfDivisionSharePct}% out-of-division demand).`
    : `Specialist search demand currently remains within local divisional hubs or below the k >= ${snapshot.meta.minGroupSize} privacy threshold.`;

  return {
    bullets: [bullet1, bullet2, bullet3],
    generatedAt: new Date().toISOString(),
    source: 'deterministic',
  };
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  // Neutralize spreadsheet formula injection characters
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
      `k>=${snapshot.meta.minGroupSize}`,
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
        'STOCKOUT_HEATMAP',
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
        'SYNDROMIC_PULSE',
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
        'SPECIALIST_TRAVEL_GAP',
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

  return lines.join('\n');
}
