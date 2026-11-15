import { NextRequest, NextResponse } from 'next/server';
import { Type, Schema } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import type {
  ClinicalCaseSheet,
  ClinicalTriageRequestPayload,
  ClinicalTriageResponsePayload,
  ExtractedLabReportValue,
  VisualClinicalFinding,
} from '@/types/clinical-case-sheet';
import {
  normalizeToMemberProfile,
  runDeterministicAdaptiveTriageStep,
  generateTriageAndCaseSheet,
  generateShareCode,
  formatLabValuesForProfileNote,
  evaluateMedicineReactionRisk,
  detectRedFlagShortCircuit,
  mergeProfileAutoUpdates,
  rephraseAndEnsureChiefComplaints,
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
    visualFindings: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          source: { type: Type.STRING },
          findingEn: { type: Type.STRING },
          findingBn: { type: Type.STRING },
          clinicalObservationEn: { type: Type.STRING },
        },
        required: [
          'source',
          'findingEn',
          'findingBn',
          'clinicalObservationEn',
        ],
      },
    },
    extractedLabValues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          testName: { type: Type.STRING },
          value: { type: Type.STRING },
          unit: { type: Type.STRING },
          flag: { type: Type.STRING },
          summaryEn: { type: Type.STRING },
          summaryBn: { type: Type.STRING },
        },
        required: [
          'testName',
          'value',
          'unit',
          'flag',
          'summaryEn',
          'summaryBn',
        ],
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
  return `You are an elite Bangladeshi Clinical History, Triage & Doctor Case Sheet Engine trained on standard Bangladeshi MBBS clinical history-taking protocols (Rajshahi Medical College / DMCH / BSMMU format).

YOUR MISSION:
1. Read all uploaded test report values (blood tests, USG, X-ray), visible physical signs from photos (skin rash, wound, swelling, eye, nail) or silent video check (facial droop/weakness, hand tremor, breathing effort), and written/spoken symptoms together in one unified pass.
2. SYMPTOM REPHRASING (CRITICAL): Patients often describe their problems in a cluttered, informal, or conversational way (in English, Bangla, or Banglish) or via voice audio. You MUST rephrase their issues into clear, well-structured, patient-friendly symptom items in chiefComplaints (e.g., turning "amar 2 din dhore pet জ্বালাপোড়া আর বমি ভাব" into [{ symptom: "Burning pain and gas in upper stomach", duration: "2 days" }, { symptom: "Nausea and vomiting", duration: "2 days" }]). Never return an empty chiefComplaints array or blank symptom strings.
3. Populate visualFindings for any visible physical signs in photos or video (plain patient-friendly findingEn/findingBn + standard medical English clinicalObservationEn).
4. Populate extractedLabValues for any printed medical test report numbers in the uploaded photos (testName, value, unit, flag: NORMAL | HIGH | LOW | CRITICAL, and simple summaryEn/summaryBn).
5. NEVER re-ask anything already present in the patient's statement, uploaded reports/photos, answered rounds, or persistent MemberProfile (age, sex, conditions, allergies, regularMedications, baselineLabNotes, backgroundVault).
6. CRITICAL NON-ASSUMPTION RULE: NEVER fabricate or assume any clinical detail, symptom duration, or pertinent negative. If duration was not stated, set duration to "Not specified (assumed recent onset)".
7. EMERGENCY SHORT-CIRCUIT: If emergency warning signs are detected (such as sudden facial droop + arm weakness, severe breathing trouble, lip/eyelid/airway swelling, crushing chest pain, or blood vomiting), skip follow-up questions by setting isComplete = true and redFlagShortCircuit = true immediately.
8. Otherwise, ask at most 2–3 simple tap-based follow-up questions (max 3 rounds) only when critical clinical details are missing.`;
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
    const statementText = (
      body.symptomsText ??
      body.initialStatement ??
      ''
    ).trim();
    const normalizedBody: ClinicalTriageRequestPayload = {
      ...body,
      initialStatement: statementText,
      symptomsText: statementText,
    };

    const memberProfile = normalizeToMemberProfile(body.memberProfile);
    const primaryDefaultModel = getModelRotationQueue()[0] || 'gemini-4-hydrogen';

    // 1. Run deterministic clinical matrix baseline (0ms safety guarantees, Red-Flag Short-Circuit, and complete fallback)
    const deterministicResult = runDeterministicAdaptiveTriageStep({
      ...normalizedBody,
      memberProfile,
    });

    const hasMultimodalInputs =
      Boolean(body.voiceAudio?.base64Data) ||
      Boolean(body.photos && body.photos.length > 0) ||
      Boolean(body.silentVideo?.base64Data);

    // If Red-Flag Short-Circuit triggered on Round 0 and there are no photos/video/audio to inspect, return immediately
    if (deterministicResult.redFlagShortCircuit && !hasMultimodalInputs) {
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
    // and "medium" thinking level when analyzing photos/video or synthesizing final Case Sheet.
    const isFinalSynthesis = Boolean(
      body.forceComplete ||
        deterministicResult.isComplete ||
        hasMultimodalInputs ||
        (typeof body.currentRound === 'number' && body.currentRound >= 3)
    );
    const thinkingLevel: AdaptiveThinkingLevel = isFinalSynthesis
      ? 'medium'
      : 'low';

    const promptText = `PATIENT PERSISTENT PROFILE:
${JSON.stringify(memberProfile, null, 2)}

RECENTLY VERIFIED PRESCRIPTION MEDICINES:
${JSON.stringify(body.recentlyVerifiedMedicines || [], null, 2)}

CURRENT CHECK-UP STATE:
- Current Round: ${body.currentRound}
- Force Complete Now: ${Boolean(body.forceComplete)}
- Symptoms Text: "${statementText || '(Photo / Test Report Upload)'}"
- Attached Photos Count: ${body.photos?.length || 0}
- Attached 8s Silent Video Check: ${body.silentVideo ? `${body.silentVideo.checkType} (${body.silentVideo.fps} fps)` : 'None'}
- Round Answers: ${JSON.stringify(body.roundAnswers || [], null, 2)}
- Baseline Extracted HPI: ${JSON.stringify(deterministicResult.hpiStructured, null, 2)}

Analyze any attached photos (affected body area + medical test reports) and silent video together with the symptoms and patient profile.`;

    const contentsParts: Array<Record<string, unknown>> = [{ text: promptText }];

    if (body.voiceAudio?.base64Data) {
      contentsParts.push({
        inlineData: {
          data: body.voiceAudio.base64Data,
          mimeType: body.voiceAudio.mimeType || 'audio/webm',
        },
      });
    }

    if (Array.isArray(body.photos) && body.photos.length > 0) {
      for (const photo of body.photos.slice(0, 5)) {
        if (!photo?.base64Data) continue;
        contentsParts.push({
          inlineData: {
            data: photo.base64Data,
            mimeType: photo.mimeType || 'image/webp',
          },
          mediaResolution: {
            level: 'MEDIA_RESOLUTION_HIGH',
          },
        });
      }
    }

    if (body.silentVideo?.base64Data) {
      const fps =
        body.silentVideo.fps ||
        (body.silentVideo.checkType === 'HAND_TREMOR' ? 3 : 1);
      contentsParts.push({
        inlineData: {
          data: body.silentVideo.base64Data,
          mimeType: body.silentVideo.mimeType || 'video/webm',
        },
        mediaResolution: {
          level: 'MEDIA_RESOLUTION_LOW',
        },
        videoMetadata: {
          fps,
        },
      });
    }

    try {
      const { text: rawText, modelUsed } = await generateWithFallback({
        contents: { parts: contentsParts },
        thinkingLevel,
        timeoutMs: hasMultimodalInputs || isFinalSynthesis ? 14000 : 5000,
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
        visualFindings?: VisualClinicalFinding[];
        extractedLabValues?: ExtractedLabReportValue[];
        nextQuestions?: ClinicalTriageResponsePayload['nextQuestions'];
        hpiClinicalProseOverride?: string;
      };

      const deterministicHadAssumedDuration =
        deterministicResult.chiefComplaints.some((c) => c.durationAssumed);

      const validParsedChiefComplaints = (
        Array.isArray(parsed.chiefComplaints) ? parsed.chiefComplaints : []
      ).filter(
        (c) => c && typeof c.symptom === 'string' && c.symptom.trim().length > 0
      );

      const mergedVisualFindings: VisualClinicalFinding[] = [
        ...(body.accumulatedState?.visualFindings || []),
        ...(Array.isArray(parsed.visualFindings)
          ? parsed.visualFindings.map((v) => ({
              source: (v.source === 'SILENT_VIDEO'
                ? 'SILENT_VIDEO'
                : 'PHOTO') as 'PHOTO' | 'SILENT_VIDEO',
              findingEn: v.findingEn,
              findingBn: v.findingBn,
              clinicalObservationEn: v.clinicalObservationEn,
            }))
          : []),
      ];

      const mergedLabValues: ExtractedLabReportValue[] = [
        ...(body.accumulatedState?.extractedLabValues || []),
        ...(Array.isArray(parsed.extractedLabValues)
          ? parsed.extractedLabValues.map((l) => ({
              testName: l.testName,
              value: l.value,
              unit: l.unit || '',
              flag: (['NORMAL', 'HIGH', 'LOW', 'CRITICAL'].includes(
                String(l.flag).toUpperCase()
              )
                ? String(l.flag).toUpperCase()
                : 'NORMAL') as 'NORMAL' | 'HIGH' | 'LOW' | 'CRITICAL',
              summaryEn: l.summaryEn,
              summaryBn: l.summaryBn,
            }))
          : []),
      ];

      const rawMergedChiefComplaints =
        validParsedChiefComplaints.length > 0
          ? validParsedChiefComplaints.map((c) => ({
              symptom: c.symptom.trim(),
              duration: deterministicHadAssumedDuration
                ? 'Not specified (assumed recent onset)'
                : c.duration || 'Not specified (assumed recent onset)',
              durationAssumed: deterministicHadAssumedDuration,
            }))
          : deterministicResult.chiefComplaints;

      const mergedChiefComplaints = rephraseAndEnsureChiefComplaints({
        statement: statementText,
        chiefComplaints: rawMergedChiefComplaints,
        hpi: deterministicResult.hpiStructured,
        visualFindings: mergedVisualFindings,
        extractedLabValues: mergedLabValues,
        hasVoiceAudio: Boolean(body.voiceAudio?.base64Data),
        hasPhotos: Boolean(body.photos && body.photos.length > 0),
      });

      // Auto-save newly read lab report values into member's saved lab notes
      const mergedProfileUpdates = {
        ...deterministicResult.profileAutoUpdates,
      };
      const formattedLabNotes = formatLabValuesForProfileNote(mergedLabValues);
      if (formattedLabNotes) {
        mergedProfileUpdates.baselineLabNotesToAppend = formattedLabNotes;
      }

      const workingProfile = mergeProfileAutoUpdates(
        memberProfile,
        mergedProfileUpdates
      ).updatedProfile;

      // Cross-check medicine reaction against daily meds, episode meds, and recently verified prescriptions
      const medicineReactionAlert = evaluateMedicineReactionRisk({
        statement: statementText,
        visualFindings: mergedVisualFindings,
        memberProfile: workingProfile,
        episodeMedications:
          deterministicResult.hpiStructured.episodeSelfMedication,
        recentlyVerifiedMedicines: body.recentlyVerifiedMedicines,
      });

      const isEmergencyRedFlag =
        Boolean(parsed.redFlagShortCircuit) ||
        deterministicResult.redFlagShortCircuit ||
        detectRedFlagShortCircuit(
          statementText,
          deterministicResult.hpiStructured,
          workingProfile,
          mergedVisualFindings,
          medicineReactionAlert
        );

      const finalIsComplete =
        isEmergencyRedFlag ||
        Boolean(body.forceComplete) ||
        Boolean(parsed.isComplete) ||
        deterministicResult.isComplete;

      const photoThumbnails = (body.photos || [])
        .slice(0, 5)
        .map(
          (p) =>
            p.previewDataUrl ||
            `data:${p.mimeType || 'image/webp'};base64,${p.base64Data}`
        );

      let mergedCaseSheet: ClinicalCaseSheet | null = null;
      if (finalIsComplete) {
        mergedCaseSheet = generateTriageAndCaseSheet(
          workingProfile,
          statementText,
          mergedChiefComplaints,
          deterministicResult.hpiStructured,
          isEmergencyRedFlag,
          deterministicResult.answeredFields || [],
          {
            uploadedPhotoThumbnails:
              photoThumbnails.length > 0 ? photoThumbnails : undefined,
            visualFindings: mergedVisualFindings,
            extractedLabValues: mergedLabValues,
            medicineReactionAlert,
          }
        );
      }

      const finalResult: ClinicalTriageResponsePayload = {
        ...deterministicResult,
        isComplete: finalIsComplete,
        redFlagShortCircuit: isEmergencyRedFlag,
        chiefComplaints: mergedChiefComplaints,
        nextQuestions: finalIsComplete
          ? []
          : parsed.nextQuestions && parsed.nextQuestions.length > 0
            ? parsed.nextQuestions.slice(0, 3)
            : deterministicResult.nextQuestions,
        profileAutoUpdates: mergedProfileUpdates,
        caseSheet: mergedCaseSheet,
        visualFindings:
          mergedVisualFindings.length > 0 ? mergedVisualFindings : undefined,
        extractedLabValues:
          mergedLabValues.length > 0 ? mergedLabValues : undefined,
        medicineReactionAlert: medicineReactionAlert || null,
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
