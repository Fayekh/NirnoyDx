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
  ClinicalTriageStepZodSchema,
  generateValidatedJsonWithFallback,
  getModelRotationQueue,
  type AdaptiveThinkingLevel,
} from '@/lib/ai-client';
import {
  validateCombinedPayloadSize,
  FILE_TOO_LARGE_MESSAGE_EN,
} from '@/lib/media-preprocessor';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const GEMINI_CLINICAL_STEP_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    isComplete: { type: Type.BOOLEAN },
    redFlagShortCircuit: { type: Type.BOOLEAN },
    isIrrelevantPhoto: { type: Type.BOOLEAN },
    extractedPrescriptionMedicines: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    doctorDiagnosisOnPad: { type: Type.STRING },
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
1. Read all uploaded test report values (blood tests, USG, X-ray), visible physical signs from photos (skin rash, wound, swelling, eye, nail), prescription pads/medicine strips, or silent video check (facial droop/weakness, hand tremor, breathing effort), and written/spoken symptoms together in one unified pass.
2. IRRELEVANT / WRONG PHOTO CHECK & PRESCRIPTION IN CHECK-UP:
   - Verify whether any uploaded image actually shows a physical symptom, medical test report, prescription, or medicine strip.
   - If the uploaded photo(s) are completely unrelated (e.g., selfie with no visible symptom, scenery, random object, blank page), set isIrrelevantPhoto = true.
   - If the user uploaded a prescription pad or medicine strip inside Check-Up, extract the prescribed medicine names + strengths into extractedPrescriptionMedicines (e.g., ["Sergel 20mg", "Napa Extend 665mg"]) and any diagnosis/complaints written on the prescription into doctorDiagnosisOnPad and chiefComplaints.
3. SYMPTOM REPHRASING & TOP 2–3 FOCUS (CRITICAL): Patients often describe their problems in a cluttered, informal, or conversational way (in English, Bangla, or Banglish) or via voice audio. Rephrase their issues into clear, well-structured, patient-friendly symptom items in chiefComplaints focused on the top 2 or 3 main issues in the order they started, with no extra brag.
4. REQUIRED FLOW CHECKS:
   - Who is Answering: Record whether the check-up is for the user themselves or for a child, elderly parent, or family member.
   - Clarify Vague Words: If the user mentions "dizziness", "indigestion", "allergy", or "fits/blackouts", ask a single tap question to clarify what happened (e.g., room spinning vs. feeling faint; chest burning vs. upper stomach pain; visible rash/swelling vs. nausea).
   - Daily Activity Impact: Ask how much the problem limits daily life (normal routine, trouble walking/working, or resting in bed).
   - Complete Medicine & Allergy Check (Saved to Profile): Ask about regular medicines—explicitly reminding the user to include inhalers, drops, and skin creams alongside tablets—and whether they ever miss doses. Ask about any over-the-counter, herbal, homeopathic, or vitamin remedies taken for this illness. When recording allergies, clarify whether it caused a skin rash/swelling or stomach upset.
5. OPTIONAL QUESTIONS (ASKED ONLY WHEN TRIGGERED — MAX 3 ROUNDS TOTAL):
   - Pain Details (Only if pain, tightness, or burning is present): Location, sudden vs. gradual start, feeling (sharp, dull, burning, crushing), spreading to neck/shoulder/back/leg, constant vs. coming and going, what worsens or eases it, and severity (1–10).
   - Targeted Body-System Check (Only for the matching complaint): Chest/Heart, Breathing/Cough, Stomach/Bowel, Urinary, Joints/Muscles, Hormones/Sugar, Nerves/Brain.
   - Weight Loss & Tiredness (Only if >1 week, repeated infections, or chest/stomach issues).
   - Work & Dust/Chemical Exposure (Only on breathing issues, hand rashes, hearing loss, or joint/back strain).
   - Tobacco & Alcohol (Smoking/paan/jorda/secondhand smoke only on lung/heart/stomach/mouth; alcohol only on liver/stomach/nerve/injury).
   - Recent Travel (Only on unexplained fever, diarrhea, or jaundice).
   - Home Support & Stairs (Only for elderly patients, severe illness, or breathing/walking limits).
   - Family & Household Illness (Only for chronic family conditions or when someone else at home is sick).
   - Female Period & Pregnancy Check (Only for females aged 12–50 with stomach/pelvic pain, weakness, urinary symptoms, or before medicine guidance).
   - Personal / Intimate Questions (Only when urinary/genital symptoms directly require it; ask permission first and provide a Skip option).
6. Populate visualFindings for any visible physical signs in photos or video and extractedLabValues for any printed medical test report numbers.
7. NEVER re-ask anything already present in the patient's statement, uploaded reports/photos, answered rounds, or persistent MemberProfile.
8. CRITICAL NON-ASSUMPTION RULE: NEVER fabricate or assume any clinical detail, symptom duration, or pertinent negative.
9. EMERGENCY SHORT-CIRCUIT: If emergency warning signs are detected (such as sudden facial droop + arm weakness, severe breathing trouble, lip/eyelid/airway swelling, crushing chest pain, or blood vomiting), skip follow-up questions by setting isComplete = true and redFlagShortCircuit = true immediately.`;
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
  const requestStartedAt = Date.now();
  try {
    const body = (await req.json()) as ClinicalTriageRequestPayload;
    const sizeCheck = validateCombinedPayloadSize({
      photos: body.photos,
      silentVideo: body.silentVideo,
      voiceAudio: body.voiceAudio,
    });
    if (!sizeCheck.valid) {
      return NextResponse.json(
        { error: sizeCheck.errorEn || FILE_TOO_LARGE_MESSAGE_EN },
        { status: 413 }
      );
    }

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
      const modelUsed = deterministicResult.modelUsed || primaryDefaultModel;
      console.log(
        `[clinical-triage] model=${modelUsed} mode=red-flag-short-circuit round=${body.currentRound ?? 0} responseMs=${Date.now() - requestStartedAt}`
      );
      return NextResponse.json({
        ...deterministicResult,
        modelUsed,
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      const modelUsed = deterministicResult.modelUsed || primaryDefaultModel;
      console.log(
        `[clinical-triage] model=${modelUsed} mode=deterministic-no-key round=${body.currentRound ?? 0} responseMs=${Date.now() - requestStartedAt}`
      );
      return NextResponse.json({
        ...deterministicResult,
        modelUsed,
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

Analyze any attached photos (affected body area + medical test reports + prescriptions) and silent video together with the symptoms and patient profile.`;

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

    const modelStartedAt = Date.now();
    try {
      const { data: parsed, modelUsed } =
        await generateValidatedJsonWithFallback({
          contents: { parts: contentsParts },
          thinkingLevel,
          timeoutMs: 25000,
          schema: ClinicalTriageStepZodSchema,
          config: {
            systemInstruction: buildAdaptiveClinicalSystemPrompt(),
            responseMimeType: 'application/json',
            responseSchema: GEMINI_CLINICAL_STEP_SCHEMA,
          },
        });

      const mergedExtractedPrescriptionMedicines = Array.from(
        new Set([
          ...(body.accumulatedState?.extractedPrescriptionMedicines || []),
          ...(Array.isArray(parsed.extractedPrescriptionMedicines)
            ? parsed.extractedPrescriptionMedicines
                .map((m) => String(m || '').trim())
                .filter(Boolean)
            : []),
        ])
      );
      const mergedDoctorDiagnosisOnPad =
        (parsed.doctorDiagnosisOnPad || '').trim() ||
        body.accumulatedState?.doctorDiagnosisOnPad ||
        undefined;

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

      // If user uploaded an unrelated photo (selfie, scenery, blank page) with no medical content
      if (
        parsed.isIrrelevantPhoto &&
        !statementText &&
        mergedVisualFindings.length === 0 &&
        mergedLabValues.length === 0 &&
        mergedExtractedPrescriptionMedicines.length === 0
      ) {
        console.log(
          `[clinical-triage] model=${modelUsed} thinkingLevel=${thinkingLevel} mode=irrelevant-photo round=${body.currentRound ?? 0} modelMs=${Date.now() - modelStartedAt} responseMs=${Date.now() - requestStartedAt}`
        );
        return NextResponse.json({
          ...deterministicResult,
          isComplete: false,
          isIrrelevantPhoto: true,
          irrelevantPhotoWarningEn:
            "We couldn't find any medicine, report, or symptom in this photo. Please upload a clear photo of your prescription, medicine strip, or affected area.",
          irrelevantPhotoWarningBn:
            'আমরা এই ছবিতে কোনো ঔষধ, টেস্ট রিপোর্ট বা শারীরিক লক্ষণ খুঁজে পাইনি। অনুগ্রহ করে আপনার প্রেসক্রিপশন, ঔষধের পাতা বা আক্রান্ত স্থানের স্পষ্ট ছবি আপলোড করুন।',
          modelUsed,
        });
      }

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
        statement:
          statementText ||
          mergedDoctorDiagnosisOnPad ||
          (mergedExtractedPrescriptionMedicines.length > 0
            ? `Uploaded prescription (${mergedExtractedPrescriptionMedicines.slice(0, 3).join(', ')})`
            : ''),
        chiefComplaints: rawMergedChiefComplaints,
        hpi: deterministicResult.hpiStructured,
        visualFindings: mergedVisualFindings,
        extractedLabValues: mergedLabValues,
        hasVoiceAudio: Boolean(body.voiceAudio?.base64Data),
        hasPhotos: Boolean(body.photos && body.photos.length > 0),
      });

      // If prescription medicines were found on an uploaded prescription in Check-Up, add them to episode medications
      if (mergedExtractedPrescriptionMedicines.length > 0) {
        deterministicResult.hpiStructured.episodeSelfMedication = Array.from(
          new Set([
            ...deterministicResult.hpiStructured.episodeSelfMedication.filter(
              (m) => !/none/i.test(m)
            ),
            ...mergedExtractedPrescriptionMedicines,
          ])
        );
      }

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
        recentlyVerifiedMedicines: [
          ...(body.recentlyVerifiedMedicines || []),
          ...mergedExtractedPrescriptionMedicines,
        ],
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
            extractedPrescriptionMedicines:
              mergedExtractedPrescriptionMedicines.length > 0
                ? mergedExtractedPrescriptionMedicines
                : undefined,
            doctorDiagnosisOnPad: mergedDoctorDiagnosisOnPad,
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
            ? (parsed.nextQuestions.slice(
                0,
                3
              ) as ClinicalTriageResponsePayload['nextQuestions'])
            : deterministicResult.nextQuestions,
        profileAutoUpdates: mergedProfileUpdates,
        caseSheet: mergedCaseSheet,
        visualFindings:
          mergedVisualFindings.length > 0 ? mergedVisualFindings : undefined,
        extractedLabValues:
          mergedLabValues.length > 0 ? mergedLabValues : undefined,
        extractedPrescriptionMedicines:
          mergedExtractedPrescriptionMedicines.length > 0
            ? mergedExtractedPrescriptionMedicines
            : undefined,
        doctorDiagnosisOnPad: mergedDoctorDiagnosisOnPad,
        isIrrelevantPhoto: Boolean(parsed.isIrrelevantPhoto),
        irrelevantPhotoWarningEn: parsed.isIrrelevantPhoto
          ? "We couldn't find any medicine, report, or symptom in this photo. Please upload a clear photo of your prescription, medicine strip, or affected area."
          : undefined,
        irrelevantPhotoWarningBn: parsed.isIrrelevantPhoto
          ? 'আমরা এই ছবিতে কোনো ঔষধ, টেস্ট রিপোর্ট বা শারীরিক লক্ষণ খুঁজে পাইনি। অনুগ্রহ করে আপনার প্রেসক্রিপশন, ঔষধের পাতা বা আক্রান্ত স্থানের স্পষ্ট ছবি আপলোড করুন।'
          : undefined,
        medicineReactionAlert: medicineReactionAlert || null,
        modelUsed,
      };

      console.log(
        `[clinical-triage] model=${modelUsed} thinkingLevel=${thinkingLevel} round=${body.currentRound ?? 0} isComplete=${finalIsComplete} modelMs=${Date.now() - modelStartedAt} responseMs=${Date.now() - requestStartedAt}`
      );
      return NextResponse.json(finalResult);
    } catch (err) {
      const fallbackModel =
        deterministicResult.modelUsed || primaryDefaultModel;
      console.log(
        `[clinical-triage] model=${fallbackModel} thinkingLevel=${thinkingLevel} mode=deterministic-fallback round=${body.currentRound ?? 0} responseMs=${Date.now() - requestStartedAt} reason=${err instanceof Error ? err.message : 'unknown'}`
      );
      return NextResponse.json({
        ...deterministicResult,
        modelUsed: fallbackModel,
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
