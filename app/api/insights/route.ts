import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { z } from 'zod';
import {
  verifyInsightsSession,
  verifySameOriginOrAjax,
} from '@/lib/insights-auth';
import {
  getAnalyticsSupabaseAdmin,
  normalizeAnalyticsDivision,
} from '@/lib/analytics-ingest';
import {
  buildDeterministicExecutiveBrief,
  isValidDivisionFilter,
  normalizeInsightsSnapshot,
  type DivisionFilter,
  type ExecutiveBriefResult,
  type InsightsSnapshot,
} from '@/lib/insights-data';
import { generateValidatedJsonWithFallback } from '@/lib/ai-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, private',
};

const AdaptiveBriefZodSchema = z.object({
  style: z.enum(['sentences', 'bullets']).catch('bullets'),
  summaryText: z.string().trim().max(480).optional().catch(undefined),
  bullets: z
    .array(z.string().trim().min(8).max(360))
    .max(10)
    .catch([]),
});

const CompactBriefRequestSchema = z.object({
  mode: z.enum(['LIVE', 'SIMULATED']).catch('LIVE'),
  division: z.string().max(40).catch('ALL'),
  minGroupSize: z.number().int().min(1).max(1000).catch(20),
  kpis: z.object({
    rxVerifications30d: z.number().nonnegative().catch(0),
    symptomCheckups30d: z.number().nonnegative().catch(0),
    stockChecks14d: z.number().nonnegative().catch(0),
    suppressedCells: z.number().nonnegative().catch(0),
  }),
  topSubstitutions: z
    .array(
      z.object({
        generic: z.string().max(100),
        brand: z.string().max(100),
        division: z.string().max(40),
        ratePct: z.number(),
        safetyFlags: z.number(),
        totalRx: z.number(),
      })
    )
    .max(8)
    .catch([]),
  topStockouts: z
    .array(
      z.object({
        division: z.string().max(40),
        area: z.string().max(80),
        brand: z.string().max(100),
        strength: z.string().max(40),
        shortagePct: z.number(),
        outCount: z.number(),
      })
    )
    .max(8)
    .catch([]),
  syndromicSummary: z.object({
    urgentRedPct: z.number().catch(0),
    otcSelfMedPct: z.number().catch(0),
    topCategories: z
      .array(
        z.object({
          category: z.string().max(60),
          sharePct: z.number(),
          count: z.number(),
        })
      )
      .max(6)
      .catch([]),
  }),
  conditionTiming: z
    .array(
      z.object({
        condition: z.string().max(80),
        cases: z.number(),
        peakTime: z.string().max(40),
        onset: z.string().max(24),
      })
    )
    .max(6)
    .optional()
    .catch([]),
  peakAppTrafficSlot: z.string().max(40).nullable().optional().catch(null),
  topTravelGaps: z
    .array(
      z.object({
        from: z.string().max(40),
        to: z.string().max(40),
        specialty: z.string().max(80),
        searches: z.number(),
        outSharePct: z.number(),
      })
    )
    .max(8)
    .catch([]),
});

const DisableNoticeRequestSchema = z.object({
  division: z.string().trim().min(2).max(40),
  symptomCategory: z.string().trim().min(1).max(80),
  filterDivision: z.string().max(40).optional(),
  demoThreshold: z.boolean().optional(),
});

async function fetchLiveSnapshotFromRpc(
  division: DivisionFilter,
  demoThreshold: boolean
): Promise<{
  snapshot: InsightsSnapshot;
  liveConnected: boolean;
  rpcWarning?: string;
}> {
  const minGroupSize = demoThreshold ? 1 : 20;
  const nowIso = new Date().toISOString();
  const supabaseAdmin = getAnalyticsSupabaseAdmin();

  if (!supabaseAdmin) {
    return {
      snapshot: normalizeInsightsSnapshot(
        {},
        { division, minGroupSize, lastRefreshedAt: nowIso }
      ),
      liveConnected: false,
      rpcWarning: 'Service-role analytics connection is not configured.',
    };
  }

  try {
    const { data, error } = await supabaseAdmin.rpc('get_insights_snapshot', {
      p_min_group_size: minGroupSize,
      p_division: division === 'ALL' ? null : division,
    });

    if (error) {
      return {
        snapshot: normalizeInsightsSnapshot(
          {},
          { division, minGroupSize, lastRefreshedAt: nowIso }
        ),
        liveConnected: false,
        rpcWarning: error.message || 'Unable to read live analytics snapshot.',
      };
    }

    const payload = Array.isArray(data) ? data[0] ?? {} : data ?? {};
    return {
      snapshot: normalizeInsightsSnapshot(payload, {
        division,
        minGroupSize,
        lastRefreshedAt: nowIso,
      }),
      liveConnected: true,
    };
  } catch (err: unknown) {
    return {
      snapshot: normalizeInsightsSnapshot(
        {},
        { division, minGroupSize, lastRefreshedAt: nowIso }
      ),
      liveConnected: false,
      rpcWarning:
        err instanceof Error
          ? err.message
          : 'Unable to reach live analytics views.',
    };
  }
}

export async function GET(req: NextRequest) {
  const isAuthed = await verifyInsightsSession();
  if (!isAuthed) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rawDivision = (
    req.nextUrl.searchParams.get('division') || 'ALL'
  ).trim();
  const division: DivisionFilter = isValidDivisionFilter(rawDivision)
    ? rawDivision
    : 'ALL';
  const demoThreshold =
    req.nextUrl.searchParams.get('demoThreshold') === 'true';

  const result = await fetchLiveSnapshotFromRpc(division, demoThreshold);

  return NextResponse.json(
    {
      snapshot: result.snapshot,
      liveConnected: result.liveConnected,
      rpcWarning: result.rpcWarning,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  const isAuthed = await verifyInsightsSession();
  if (!isAuthed) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  if (!verifySameOriginOrAjax(req)) {
    return NextResponse.json(
      { error: 'Invalid request origin.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON body.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const action = String(body.action || '').trim().toUpperCase();

  // =========================================================================
  // 1. action: "REFRESH" -> refresh_insights_views() then get_insights_snapshot()
  // =========================================================================
  if (action === 'REFRESH') {
    const rawDivision = String(body.division || 'ALL').trim();
    const division: DivisionFilter = isValidDivisionFilter(rawDivision)
      ? rawDivision
      : 'ALL';
    const demoThreshold = body.demoThreshold === true;

    const supabaseAdmin = getAnalyticsSupabaseAdmin();
    let refreshWarning: string | undefined;

    if (supabaseAdmin) {
      try {
        const { error: refreshErr } = await supabaseAdmin.rpc(
          'refresh_insights_views'
        );
        if (refreshErr) {
          refreshWarning = refreshErr.message;
        }
      } catch (err: unknown) {
        refreshWarning =
          err instanceof Error ? err.message : 'Refresh failed.';
      }
    } else {
      refreshWarning = 'Service-role analytics connection is not configured.';
    }

    const refreshedAt = new Date().toISOString();
    const result = await fetchLiveSnapshotFromRpc(division, demoThreshold);
    result.snapshot.meta.lastRefreshedAt = refreshedAt;

    return NextResponse.json(
      {
        snapshot: result.snapshot,
        liveConnected: result.liveConnected,
        refreshedAt,
        rpcWarning: refreshWarning || result.rpcWarning,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  // =========================================================================
  // 2. action: "DISABLE_NOTICE" -> Admin immediate notice takedown (48h TTL)
  // =========================================================================
  if (action === 'DISABLE_NOTICE') {
    const parsedDisable = DisableNoticeRequestSchema.safeParse(body);
    if (!parsedDisable.success) {
      return NextResponse.json(
        { error: 'Invalid notice parameters.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const noticeDivision = normalizeAnalyticsDivision(parsedDisable.data.division);
    const symptomCategory = parsedDisable.data.symptomCategory;
    const filterDivRaw = (parsedDisable.data.filterDivision || 'ALL').trim();
    const filterDivision: DivisionFilter = isValidDivisionFilter(filterDivRaw)
      ? filterDivRaw
      : 'ALL';
    const demoThreshold = Boolean(parsedDisable.data.demoThreshold);

    const supabaseAdmin = getAnalyticsSupabaseAdmin();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: 'Service-role analytics connection is not configured.' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const { error: disableErr } = await supabaseAdmin.rpc(
      'upsert_verified_health_notice',
      {
        p_division: noticeDivision,
        p_symptom_category: symptomCategory,
        p_status: 'ADMIN_DISABLED',
        p_ttl_hours: 48,
        p_is_admin_override: true,
        p_reasoning: 'Disabled manually by portal admin.',
      }
    );

    if (disableErr) {
      return NextResponse.json(
        { error: disableErr.message || 'Unable to disable notice.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const refreshed = await fetchLiveSnapshotFromRpc(
      filterDivision,
      demoThreshold
    );
    return NextResponse.json(
      {
        ok: true,
        disabled: { division: noticeDivision, symptomCategory },
        snapshot: refreshed.snapshot,
        liveConnected: refreshed.liveConnected,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  // =========================================================================
  // 3. action: "EXECUTIVE_BRIEF" -> Adaptive-length summary from compact (<3 KB) snapshot
  // =========================================================================
  if (action === 'EXECUTIVE_BRIEF') {
    const rawCompact = body.compactSnapshot;
    const serialized = JSON.stringify(rawCompact ?? {});
    if (Buffer.byteLength(serialized, 'utf8') > 3072) {
      return NextResponse.json(
        { error: 'Aggregated brief payload exceeds 3 KB limit.' },
        { status: 413, headers: NO_STORE_HEADERS }
      );
    }

    const parsedInput = CompactBriefRequestSchema.safeParse(rawCompact);
    if (!parsedInput.success) {
      return NextResponse.json(
        { error: 'Invalid compact snapshot structure.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const compact = parsedInput.data;

    const fallbackSnapshot: InsightsSnapshot = {
      kpis: compact.kpis,
      substitutionRadar: compact.topSubstitutions.map((s) => ({
        genericName: s.generic,
        prescribedBrand: s.brand,
        division: s.division,
        totalRx: s.totalRx,
        substitutedCount: Math.round((s.totalRx * s.ratePct) / 100),
        substitutionRatePct: s.ratePct,
        safetyFlagCount: s.safetyFlags,
      })),
      stockoutHeatmap: compact.topStockouts.map((s) => ({
        division: s.division,
        areaName: s.area,
        brandName: s.brand,
        strength: s.strength,
        genericName: '',
        totalChecks: Math.max(s.outCount, 1),
        outCount: s.outCount,
        lowCount: 0,
        altCount: 0,
        enoughCount: 0,
        shortageRatePct: s.shortagePct,
      })),
      syndromicPulse: {
        dailySeries: [],
        categoryTotals: compact.syndromicSummary.topCategories.map((c) => ({
          category: c.category,
          count: c.count,
          sharePct: c.sharePct,
          urgentRatePct: compact.syndromicSummary.urgentRedPct,
          otcRatePct: compact.syndromicSummary.otcSelfMedPct,
        })),
        overallUrgentRedPct: compact.syndromicSummary.urgentRedPct,
        overallOtcSelfMedPct: compact.syndromicSummary.otcSelfMedPct,
      },
      specialistTravelGap: compact.topTravelGaps.map((t) => ({
        homeDivision: t.from,
        searchedDivision: t.to,
        specialty: t.specialty,
        searchCount: t.searches,
        outOfDivisionSharePct: t.outSharePct,
        isOutOfDivision: t.from.toLowerCase() !== t.to.toLowerCase(),
      })),
      conditionSymptomTiming: (compact.conditionTiming || []).map((c) => ({
        conditionGroup: c.condition,
        division: compact.division,
        totalCases: c.cases,
        dominantPeakTime: c.peakTime,
        dominantOnsetBucket: c.onset,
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
        urgentSharePct: 0,
      })),
      searchTrafficSlots: [],
      activeHealthNotices: [],
      meta: {
        mode: compact.mode,
        division: isValidDivisionFilter(compact.division)
          ? compact.division
          : 'ALL',
        minGroupSize: compact.minGroupSize,
        suppressedCells: compact.kpis.suppressedCells,
        lastRefreshedAt: new Date().toISOString(),
        totalEventsRepresented:
          compact.kpis.rxVerifications30d +
          compact.kpis.symptomCheckups30d +
          compact.kpis.stockChecks14d,
      },
    };

    const deterministicBrief = buildDeterministicExecutiveBrief(fallbackSnapshot);
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return NextResponse.json(deterministicBrief, {
        status: 200,
        headers: NO_STORE_HEADERS,
      });
    }

    try {
      const prompt = [
        'You are a healthcare market analyst for Bangladesh.',
        'Review the anonymized pre-aggregated snapshot JSON below and write a plain, factual summary whose length strictly matches what the data actually shows.',
        'ADAPTIVE LENGTH RULES:',
        '- If data volume is small or no meaningful trends stand out, set style to "sentences", write 1 to 2 crisp sentences in summaryText stating what is currently visible without padding or inventing takeaways, and leave bullets empty.',
        '- If multiple real signals exist across counter substitution, medicine shortages, symptom timing/onset, app check-up hours, or specialist travel demand, set style to "bullets" and write as many concise bullets as needed (no fixed 3-bullet cap) to cover each genuine signal—then stop once real findings are covered.',
        '- Never mention AI, models, algorithms, or software engineering. Keep every point numeric and grounded strictly in the JSON.',
        '',
        `AGGREGATED_SNAPSHOT_JSON=${JSON.stringify(compact)}`,
      ].join('\n');

      const aiPromise = generateValidatedJsonWithFallback({
        contents: prompt,
        schema: AdaptiveBriefZodSchema,
        thinkingLevel: 'low',
        timeoutMs: 5500,
        modelsOverride: [
          process.env.GEMINI_PRIMARY_MODEL || 'gemini-4-hydrogen',
          process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.8-flash',
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              style: {
                type: Type.STRING,
                description: '"sentences" for sparse data, or "bullets" for multiple real signals.',
              },
              summaryText: {
                type: Type.STRING,
                description: '1-2 concise sentences when style is "sentences".',
              },
              bullets: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Concise factual bullets when style is "bullets".',
              },
            },
            required: ['style', 'bullets'],
          },
        },
      });

      const aiRes = await Promise.race([
        aiPromise.catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
      ]);

      if (aiRes) {
        const cleanBullets = aiRes.data.bullets.filter(Boolean);
        if (aiRes.data.style === 'sentences' && aiRes.data.summaryText) {
          const result: ExecutiveBriefResult = {
            style: 'sentences',
            summaryText: aiRes.data.summaryText,
            bullets: [],
            generatedAt: new Date().toISOString(),
            source: 'ai',
          };
          return NextResponse.json(result, {
            status: 200,
            headers: NO_STORE_HEADERS,
          });
        }
        if (cleanBullets.length >= 1) {
          const result: ExecutiveBriefResult = {
            style: cleanBullets.length === 1 ? 'sentences' : 'bullets',
            summaryText: cleanBullets.length === 1 ? cleanBullets[0] : undefined,
            bullets: cleanBullets.length === 1 ? [] : cleanBullets,
            generatedAt: new Date().toISOString(),
            source: 'ai',
          };
          return NextResponse.json(result, {
            status: 200,
            headers: NO_STORE_HEADERS,
          });
        }
      }
    } catch {
      // Fall back cleanly to deterministic adaptive summary
    }

    return NextResponse.json(deterministicBrief, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  }

  return NextResponse.json(
    { error: 'Unsupported action.' },
    { status: 400, headers: NO_STORE_HEADERS }
  );
}
