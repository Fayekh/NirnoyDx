import { NextRequest, NextResponse } from 'next/server';
import { Type, Schema } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import type {
  ClinicalCaseSheet,
  ClinicalTriageRequestPayload,
  ClinicalTriageResponsePayload,
} from '@/types/clinical-case-sheet';
import {
  normalizeToMemberProfile,
  runDeterministicAdaptiveTriageStep,
  generateClinicalProseHPI,
  generateShareCode,
} from '@/lib/clinical-triage-engine';
import {
  generateWithFallback,
  getModelRotationQueue,
  type AdaptiveThinkingLevel,
} from '@/lib/gemini-client';

const GEMINI_CLINICAL_STEP_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    isComplete: { type: Type.BOOLEAN },
    redFlagShortCircuit: { type: Type.BOOLEAN },
    chiefComplaints: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          symptom: { type: Type.STRING },
          duration: { type: Type.STRING },
        },
        required: ['symptom', 'duration'],
      },
    },
    nextQuestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          questionEn: { type: Type.STRING },
          questionBn: { type: Type.STRING },
          targetField: { type: Type.STRING },
          targetTier: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                labelEn: { type: Type.STRING },
                labelBn: { type: Type.STRING },
                value: { type: Type.STRING },
              },
              required: ['labelEn', 'labelBn', 'value'],
            },
          },
          allowCustomText: { type: Type.BOOLEAN },
        },
        required: [
          'id',
          'questionEn',
          'questionBn',
          'targetField',
          'targetTier',
          'options',
          'allowCustomText',
        ],
      },
    },
    hpiClinicalProseOverride: { type: Type.STRING },
  },
  required: ['isComplete', 'redFlagShortCircuit', 'chiefComplaints'],
};

function buildAdaptiveClinicalSystemPrompt(): string {
  return `You are an elite Bangladeshi Clinical History, Triage & Doctor Case Sheet Engine ("Speak First, Tap to Finish") trained on standard Bangladeshi MBBS clinical history-taking protocols (Rajshahi Medical College / DMCH / BSMMU format).

YOUR MISSION:
1. Extract structured Chief Complaints (C/C) and History of Present Illness (HPI) from the patient's natural Bangla, Banglish, or English narrative + answered tap-chip rounds.
2. NEVER re-ask anything already present in the patient's initial statement, answered rounds, or persistent MemberProfile (age, sex, conditions, allergies, regularMedications, baselineLabNotes, backgroundVault).
3. CRITICAL NON-ASSUMPTION RULE: NEVER fabricate or assume any clinical detail, symptom duration, or pertinent negative (e.g., do NOT claim "no fever", "no hematemesis/melena", "normal bowel/bladder habits", or "no drug allergy" unless the patient explicitly stated or confirmed it). If duration was not stated, set duration to "Not specified (assumed recent onset)".
4. RED-FLAG SHORT-CIRCUIT (ROUND 0):
   If the patient reports life-threatening red flags (crushing central chest pain radiating to left arm/jaw, acute severe shortness of breath, stroke/hemiparesis, massive hematemesis/melena, eclampsia/pregnancy bleeding, or altered consciousness), set isComplete = true and redFlagShortCircuit = true on Round 0.
5. When isComplete is true, provide hpiClinicalProseOverride in standard MBBS clinical English prose reporting ONLY facts explicitly provided by the patient.`;
}

function getSupabaseServerClient() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false },
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ClinicalTriageRequestPayload;
    const memberProfile = normalizeToMemberProfile(body.memberProfile);
    const primaryDefaultModel = getModelRotationQueue()[0] || 'gemini-4-hydrogen';

    // 1. Run deterministic clinical matrix baseline (0ms safety guarantees, Red-Flag Short-Circuit, and complete fallback)
    const deterministicResult = runDeterministicAdaptiveTriageStep({
      ...body,
      memberProfile,
    });

    // If Red-Flag Short-Circuit triggered on Round 0, return immediately with modelUsed metadata
    if (
      deterministicResult.redFlagShortCircuit &&
      !body.voiceAudio?.base64Data
    ) {
      return NextResponse.json({
        ...deterministicResult,
        modelUsed: deterministicResult.modelUsed || primaryDefaultModel,
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return NextResponse.json({
        ...deterministicResult,
        modelUsed: deterministicResult.modelUsed || primaryDefaultModel,
      });
    }

    // Use "low" thinking level on Rounds 1-3 tap-chip generation for instant sub-second responses,
    // and "medium" thinking level on final Triage + MBBS Case Sheet synthesis (Output A & Output B).
    const isFinalSynthesis = Boolean(
      body.forceComplete ||
        deterministicResult.isComplete ||
        (typeof body.currentRound === 'number' && body.currentRound >= 3)
    );
    const thinkingLevel: AdaptiveThinkingLevel = isFinalSynthesis
      ? 'medium'
      : 'low';

    const promptText = `PATIENT TIER-1 PERSISTENT PROFILE:
${JSON.stringify(memberProfile, null, 2)}

CURRENT INTERVIEW STATE:
- Current Round: ${body.currentRound}
- Force Complete Now: ${Boolean(body.forceComplete)}
- Initial Statement: "${body.initialStatement}"
- Round Answers: ${JSON.stringify(body.roundAnswers || [], null, 2)}
- Baseline Extracted HPI: ${JSON.stringify(deterministicResult.hpiStructured, null, 2)}

Enhance the clinical extraction or refine nextQuestions if needed.`;

    const contentsParts: Array<Record<string, unknown>> = [{ text: promptText }];
    if (body.voiceAudio?.base64Data) {
      contentsParts.push({
        inlineData: {
          data: body.voiceAudio.base64Data,
          mimeType: body.voiceAudio.mimeType || 'audio/webm',
        },
      });
    }

    try {
      const { text: rawText, modelUsed } = await generateWithFallback({
        contents: { parts: contentsParts },
        thinkingLevel,
        timeoutMs: isFinalSynthesis ? 8000 : 4500,
        config: {
          systemInstruction: buildAdaptiveClinicalSystemPrompt(),
          responseMimeType: 'application/json',
          responseSchema: GEMINI_CLINICAL_STEP_SCHEMA,
        },
      });

      const parsed = JSON.parse(rawText) as {
        isComplete?: boolean;
        redFlagShortCircuit?: boolean;
        chiefComplaints?: { symptom: string; duration: string }[];
        nextQuestions?: ClinicalTriageResponsePayload['nextQuestions'];
        hpiClinicalProseOverride?: string;
      };

      const deterministicHadAssumedDuration =
        deterministicResult.chiefComplaints.some((c) => c.durationAssumed);

      const mergedChiefComplaints =
        Array.isArray(parsed.chiefComplaints) &&
        parsed.chiefComplaints.length > 0
          ? parsed.chiefComplaints.map((c) => ({
              symptom: c.symptom,
              duration: deterministicHadAssumedDuration
                ? 'Not specified (assumed recent onset)'
                : c.duration,
              durationAssumed: deterministicHadAssumedDuration,
            }))
          : deterministicResult.chiefComplaints;

      let mergedCaseSheet = deterministicResult.caseSheet;
      if (mergedCaseSheet) {
        mergedCaseSheet = {
          ...mergedCaseSheet,
          chiefComplaints: mergedChiefComplaints,
          hpiClinicalProse: generateClinicalProseHPI(
            memberProfile,
            mergedChiefComplaints,
            deterministicResult.hpiStructured,
            mergedCaseSheet.answeredFields || []
          ),
        };
      }

      const finalResult: ClinicalTriageResponsePayload = {
        ...deterministicResult,
        chiefComplaints: mergedChiefComplaints,
        caseSheet: mergedCaseSheet,
        modelUsed,
      };

      return NextResponse.json(finalResult);
    } catch {
      return NextResponse.json({
        ...deterministicResult,
        modelUsed: deterministicResult.modelUsed || primaryDefaultModel,
      });
    }
  } catch {
    return NextResponse.json(
      { error: 'Failed to process clinical triage request' },
      { status: 400 }
    );
  }
}

/**
 * PUT /api/clinical-triage
 * Saves a completed ClinicalCaseSheet (and optional MemberProfile snapshot) to Supabase
 * `public.clinical_case_sheets` and returns the verified shareCode (e.g. `CS-8492A`).
 */
export async function PUT(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      caseSheet: ClinicalCaseSheet;
      memberProfile?: unknown;
    };

    if (!body?.caseSheet) {
      return NextResponse.json(
        { error: 'Missing caseSheet payload' },
        { status: 400 }
      );
    }

    const shareCode = body.caseSheet.shareCode || generateShareCode();
    const sheetToSave: ClinicalCaseSheet = {
      ...body.caseSheet,
      shareCode,
    };

    const supabase = getSupabaseServerClient();
    let syncedToSupabase = false;

    if (supabase) {
      try {
        const { error } = await supabase.from('clinical_case_sheets').upsert(
          {
            id: sheetToSave.id,
            share_code: sheetToSave.shareCode,
            member_id: sheetToSave.memberId,
            examined_at: sheetToSave.examinedAt,
            chief_complaints: sheetToSave.chiefComplaints,
            hpi_structured: sheetToSave.hpiStructured,
            hpi_clinical_prose: sheetToSave.hpiClinicalProse,
            triage_output: sheetToSave.triageOutput,
            member_profile_snapshot: body.memberProfile || null,
          },
          { onConflict: 'share_code' }
        );
        if (!error) {
          syncedToSupabase = true;
        }
      } catch {
        syncedToSupabase = false;
      }
    }

    return NextResponse.json({
      ok: true,
      shareCode,
      syncedToSupabase,
      caseSheet: sheetToSave,
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to save clinical case sheet' },
      { status: 400 }
    );
  }
}
