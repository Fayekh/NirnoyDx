import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { z } from 'zod';
import {
  getAnalyticsSupabaseAdmin,
  normalizeAnalyticsDivision,
} from '@/lib/analytics-ingest';
import { generateValidatedJsonWithFallback } from '@/lib/ai-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const PUBLIC_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=300',
};

export interface PublicHealthNotice {
  id: string;
  division: string;
  symptomCategory: string;
  confidence: 'HIGH' | 'MODERATE';
  headlineEn: string;
  headlineBn: string;
  precautionEn: string;
  precautionBn: string;
  updatedAt: string;
  expiresAt?: string;
}

const AiNoticeReviewZodSchema = z.object({
  shouldPublish: z.boolean().catch(false),
  confidence: z.enum(['HIGH', 'MODERATE', 'LOW']).catch('LOW'),
  headlineEn: z.string().trim().max(140).catch(''),
  headlineBn: z.string().trim().max(180).catch(''),
  precautionEn: z.string().trim().max(260).catch(''),
  precautionBn: z.string().trim().max(320).catch(''),
  reasoning: z.string().trim().max(320).catch('Insufficient multi-signal support.'),
});

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function pickStr(rec: Record<string, unknown>, keys: string[], fallback = ''): string {
  for (const k of keys) {
    const val = rec[k];
    if (typeof val === 'string' && val.trim().length > 0) return val.trim();
  }
  return fallback;
}

function pickNum(rec: Record<string, unknown>, keys: string[], fallback = 0): number {
  for (const k of keys) {
    const val = rec[k];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '') {
      const n = Number.parseFloat(val);
      if (Number.isFinite(n)) return n;
    }
  }
  return fallback;
}

function normalizeApprovedPublicNotice(
  raw: Record<string, unknown>,
  fallbackDivision: string
): PublicHealthNotice | null {
  const status = pickStr(raw, ['status', 'notice_status'], 'APPROVED').toUpperCase();
  const symptomCategory = pickStr(raw, ['symptom_category', 'symptomCategory']);
  if (status !== 'APPROVED' || symptomCategory === '__NONE__') {
    return null;
  }

  const headlineEn = pickStr(raw, ['headline_en', 'headlineEn']);
  const headlineBn = pickStr(raw, ['headline_bn', 'headlineBn']);
  const precautionEn = pickStr(raw, ['precaution_en', 'precautionEn']);
  const precautionBn = pickStr(raw, ['precaution_bn', 'precautionBn']);

  if (!headlineEn && !headlineBn) {
    return null;
  }

  const confRaw = pickStr(raw, ['confidence', 'ai_confidence'], 'MODERATE').toUpperCase();
  const confidence: 'HIGH' | 'MODERATE' =
    confRaw === 'HIGH' ? 'HIGH' : 'MODERATE';

  const division = pickStr(raw, ['division'], fallbackDivision);

  return {
    id:
      pickStr(raw, ['id', 'notice_id']) ||
      `${division.toLowerCase()}-${symptomCategory.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    division,
    symptomCategory: symptomCategory || 'General',
    confidence,
    headlineEn: headlineEn || headlineBn,
    headlineBn: headlineBn || headlineEn,
    precautionEn: precautionEn || precautionBn,
    precautionBn: precautionBn || precautionEn,
    updatedAt:
      pickStr(raw, ['updated_at', 'updatedAt', 'created_at']) ||
      new Date().toISOString(),
    expiresAt: pickStr(raw, ['expires_at', 'expiresAt']) || undefined,
  };
}

export async function GET(req: NextRequest) {
  const rawDivision = (req.nextUrl.searchParams.get('division') || 'Dhaka').trim();
  const division = normalizeAnalyticsDivision(rawDivision);

  const supabaseAdmin = getAnalyticsSupabaseAdmin();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { division, notices: [], cacheFresh: true },
      { status: 200, headers: PUBLIC_CACHE_HEADERS }
    );
  }

  try {
    // 1. Fast Cache Check First (zero LLM cost when fresh)
    const { data: cacheData, error: cacheErr } = await supabaseAdmin.rpc(
      'get_cached_health_notices',
      { p_division: division }
    );

    if (!cacheErr && cacheData) {
      const cacheRoot = Array.isArray(cacheData)
        ? asRecord(cacheData[0])
        : asRecord(cacheData);
      const cacheFresh = Boolean(
        cacheRoot.cache_fresh ?? cacheRoot.cacheFresh ?? false
      );
      const rawNotices = Array.isArray(cacheRoot.notices)
        ? cacheRoot.notices
        : Array.isArray(cacheData) && cacheRoot.cache_fresh === undefined
          ? cacheData
          : [];

      if (cacheFresh) {
        const notices = rawNotices
          .map((item) => normalizeApprovedPublicNotice(asRecord(item), division))
          .filter((item): item is PublicHealthNotice => Boolean(item));
        return NextResponse.json(
          { division, notices, cacheFresh: true },
          { status: 200, headers: PUBLIC_CACHE_HEADERS }
        );
      }
    }

    // 2. Statistical Gate Second (multi-day spread & lift >= 30 cases)
    const { data: candidatesRaw, error: evalErr } = await supabaseAdmin.rpc(
      'evaluate_health_signal_candidates',
      {
        p_division: division,
        p_min_cases: 30,
      }
    );

    const candidates = Array.isArray(candidatesRaw)
      ? candidatesRaw.map((c) => asRecord(c)).filter((c) => Object.keys(c).length > 0)
      : [];

    if (evalErr || candidates.length === 0) {
      // Cache negative result for 6 hours so repeat calls stay zero-cost
      try {
        await supabaseAdmin.rpc('upsert_verified_health_notice', {
          p_division: division,
          p_symptom_category: '__NONE__',
          p_status: 'SUPPRESSED',
          p_ttl_hours: 6,
          p_confidence: 'LOW',
          p_reasoning: 'No symptom signal met statistical spread and volume gates.',
        });
      } catch {
        // Ignore cache write errors safely
      }

      return NextResponse.json(
        { division, notices: [], cacheFresh: false },
        { status: 200, headers: PUBLIC_CACHE_HEADERS }
      );
    }

    // 3. AI Evidence Review Gate Third (only when statistical gate passes)
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return NextResponse.json(
        { division, notices: [], cacheFresh: false },
        { status: 200, headers: PUBLIC_CACHE_HEADERS }
      );
    }

    const approvedNotices: PublicHealthNotice[] = [];

    for (const cand of candidates.slice(0, 3)) {
      const symptomCategory =
        pickStr(cand, ['symptom_category', 'symptomCategory'], 'General');
      const compactCandidate = {
        division,
        symptom_category: symptomCategory,
        recent_7d_total: pickNum(cand, ['recent_7d_total', 'recent7dTotal']),
        active_days_7d: pickNum(cand, ['active_days_7d', 'activeDays7d']),
        distinct_known_areas_7d: pickNum(cand, [
          'distinct_known_areas_7d',
          'distinctKnownAreas7d',
        ]),
        baseline_daily_mean: pickNum(cand, [
          'baseline_daily_mean',
          'baselineDailyMean',
        ]),
        recent_3d_daily_avg: pickNum(cand, [
          'recent_3d_daily_avg',
          'recent3dDailyAvg',
        ]),
        z_score: pickNum(cand, ['z_score', 'zScore']),
        top_condition_group: pickStr(
          cand,
          ['top_condition_group', 'topConditionGroup'],
          'Other'
        ),
        dominant_symptom_time: pickStr(
          cand,
          ['dominant_symptom_time', 'dominantSymptomTime'],
          'Unspecified'
        ),
        pharmacy_corroboration:
          cand.pharmacy_corroboration ?? cand.pharmacyCorroboration ?? null,
      };

      const reviewPrompt = [
        'You are a cautious public-health data reviewer for Bangladesh.',
        'Evaluate the anonymized regional statistical candidate JSON below and decide whether to publish a calm everyday community precaution notice.',
        'STRICT RULES:',
        '1. Reject (shouldPublish: false) if the evidence looks noisy, overly concentrated in 1 area, lacks multi-day persistence, or lacks meaningful clinical coherence.',
        '2. Approve (shouldPublish: true, confidence: "HIGH" or "MODERATE") ONLY when multi-day spread, statistical lift (z_score), and symptom/pharmacy context coherently support a calm local precaution.',
        '3. NEVER declare a confirmed disease outbreak, epidemic, or lab diagnosis (do not claim confirmed dengue/cholera/COVID outbreak).',
        '4. Write short, calm, non-alarming Bangla (headlineBn, precautionBn) and English (headlineEn, precautionEn) describing the observed symptom trend and practical everyday precautions (hydration, boiled water, mosquito nets, wearing a mask in dust, or seeing a doctor if symptoms persist).',
        '5. Provide concise plain-English reasoning for the internal dashboard explaining why you approved or rejected the signal.',
        '',
        `CANDIDATE_JSON=${JSON.stringify(compactCandidate)}`,
      ].join('\n');

      try {
        const aiResult = await generateValidatedJsonWithFallback({
          contents: reviewPrompt,
          schema: AiNoticeReviewZodSchema,
          thinkingLevel: 'medium',
          timeoutMs: 18000,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                shouldPublish: { type: Type.BOOLEAN },
                confidence: {
                  type: Type.STRING,
                  description: 'One of: HIGH, MODERATE, LOW',
                },
                headlineEn: { type: Type.STRING },
                headlineBn: { type: Type.STRING },
                precautionEn: { type: Type.STRING },
                precautionBn: { type: Type.STRING },
                reasoning: { type: Type.STRING },
              },
              required: [
                'shouldPublish',
                'confidence',
                'headlineEn',
                'headlineBn',
                'precautionEn',
                'precautionBn',
                'reasoning',
              ],
            },
          },
        });

        const decision = aiResult.data;
        const isApproved =
          decision.shouldPublish &&
          decision.confidence !== 'LOW' &&
          Boolean(decision.headlineEn || decision.headlineBn);
        const statusToPersist = isApproved ? 'APPROVED' : 'SUPPRESSED';

        try {
          await supabaseAdmin.rpc('upsert_verified_health_notice', {
            p_division: division,
            p_symptom_category: symptomCategory,
            p_status: statusToPersist,
            p_confidence: decision.confidence,
            p_headline_en: decision.headlineEn,
            p_headline_bn: decision.headlineBn,
            p_precaution_en: decision.precautionEn,
            p_precaution_bn: decision.precautionBn,
            p_reasoning: decision.reasoning,
            p_ttl_hours: 12,
            p_z_score: compactCandidate.z_score,
            p_recent_7d_total: compactCandidate.recent_7d_total,
            p_active_days_7d: compactCandidate.active_days_7d,
            p_distinct_known_areas_7d: compactCandidate.distinct_known_areas_7d,
          });
        } catch {
          // Persist fallback with minimal params if SQL signature uses fewer optional params
          try {
            await supabaseAdmin.rpc('upsert_verified_health_notice', {
              p_division: division,
              p_symptom_category: symptomCategory,
              p_status: statusToPersist,
              p_confidence: decision.confidence,
              p_headline_en: decision.headlineEn,
              p_headline_bn: decision.headlineBn,
              p_precaution_en: decision.precautionEn,
              p_precaution_bn: decision.precautionBn,
              p_reasoning: decision.reasoning,
              p_ttl_hours: 12,
            });
          } catch {
            // Never crash patient endpoint on persist error
          }
        }

        if (isApproved) {
          approvedNotices.push({
            id: `${division.toLowerCase()}-${symptomCategory.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            division,
            symptomCategory,
            confidence: decision.confidence === 'HIGH' ? 'HIGH' : 'MODERATE',
            headlineEn: decision.headlineEn,
            headlineBn: decision.headlineBn,
            precautionEn: decision.precautionEn,
            precautionBn: decision.precautionBn,
            updatedAt: new Date().toISOString(),
          });
        }
      } catch {
        // Skip candidate safely on AI review error
      }
    }

    return NextResponse.json(
      { division, notices: approvedNotices, cacheFresh: false },
      { status: 200, headers: PUBLIC_CACHE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { division, notices: [], cacheFresh: false },
      { status: 200, headers: PUBLIC_CACHE_HEADERS }
    );
  }
}
