import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type {
  ClinicalCaseSheet,
  ClinicalTriageRequestPayload,
  ClinicalTriageResponsePayload,
  ExtractedLabReportValue,
  TapChipQuestion,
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
  extractUsedProfileContext,
} from '@/lib/clinical-triage-engine';
import {
  ClinicalTriageStepZodSchema,
  generateValidatedJsonWithFallback,
  getModelRotationQueue,
  type AdaptiveThinkingLevel,
} from '@/lib/ai-client';
import {
  buildClinicalStepSchema,
  resolveUiLanguage,
  type UiLanguage,
} from '@/lib/ai-prompt-schemas';
import {
  validateCombinedPayloadSize,
  FILE_TOO_LARGE_MESSAGE_EN,
} from '@/lib/media-preprocessor';
import {
  classifySymptomCategory,
  isAnalyticsConsentAllowed,
  normalizeOnsetBucket,
  normalizeSuspectedConditionGroup,
  normalizeSymptomPeakTime,
  trackSymptomEvent,
} from '@/lib/analytics-ingest';
import {
  buildCheckupHardStopPayload,
  buildContextualCheckupDoctorQuestions,
  ensureBilingualDoctorQuestions,
} from '@/lib/verification-guard';

export const maxDuration = 120;
export const dynamic = 'force-dynamic';

const TRIAGE_PER_MODEL_TIMEOUT_MS = 18000;
const TRIAGE_TOTAL_AI_BUDGET_MS = 52000;
const TRIAGE_MODEL_COOLDOWN_MS = 180000;

// Fastest working flash models first so stalled/rate-limited models never block for 50s+
const FAST_TRIAGE_PREFERRED_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-4-hydrogen',
] as const;

const triageModelCooldownUntil = new Map<string, number>();

function getFastTriageModelQueue(): string[] {
  const configuredQueue = getModelRotationQueue();
  const explicitOverride = (process.env.GEMINI_TRIAGE_MODEL || '').trim();

  const ordered = Array.from(
    new Set([
      ...(explicitOverride ? [explicitOverride] : []),
      ...FAST_TRIAGE_PREFERRED_MODELS,
      ...configuredQueue,
    ])
  ).filter(Boolean);

  const now = Date.now();
  const healthy: string[] = [];
  const coolingDown: string[] = [];

  for (const model of ordered) {
    const until = triageModelCooldownUntil.get(model) ?? 0;
    if (until > now) {
      coolingDown.push(model);
    } else {
      healthy.push(model);
    }
  }

  return [...healthy, ...coolingDown];
}

const STATIC_CLINICAL_TRIAGE_SYSTEM_PROMPT = `You are NirnoyDx's Clinical History, Triage & Doctor Case Sheet Engine trained on standard Bangladeshi MBBS clinical history-taking protocols (DMCH / BSMMU / RMC format).

BANGLADESHI BRAND CONTEXT (DGDA-REGISTERED):
Common local brands patients mention or upload: Napa/Ace (Paracetamol), Sergel/Maxpro/Seclo/Pantonix/Finix (PPIs), Monas/M-Kast (Montelukast), Fexo (Fexofenadine), Alatrol (Cetirizine), Zimax/Azithrocin (Azithromycin), Cef-3 (Cefixime), Torad/Rolac (Ketorolac), Napro-A Plus (Naproxen+Esomeprazole), Bizoran/Camlosart (Amlodipine+Olmesartan), Amaryl/Secrin (Glimepiride), Comet (Metformin), Tryptin (Amitriptyline), Motigut/Omidon (Domperidone).

CLINICAL PROTOCOL:
1. Analyze all uploaded test report values (blood tests, USG, X-ray), visible physical signs (skin rash, wound, swelling, eye, nail), prescription pads/medicine strips, silent video checks (facial droop, hand tremor, breathing effort), and written/spoken symptoms in one unified pass.
2. Strict Input Relevance Check (inputStatus & skippedPhotoCount):
   - If ALL uploaded photo(s) contain no medical symptom, affected body part, test report, prescription, or medicine strip (e.g. selfie, group photo, scenery, food, pet, random object, blank page) AND no written/spoken symptoms were provided: set inputStatus = "IRRELEVANT", isIrrelevantPhoto = true, chiefComplaints = [], nextQuestions = [], questionsForDoctorEn = [], questionsForDoctorBn = [], and provide clear retry guidance in userMessageEn and userMessageBn.
   - If the user uploaded both a valid medical photo (or symptom text) AND accidental non-medical photo(s): set inputStatus = "VALID", ignore the non-medical photo(s), and set skippedPhotoCount to the exact number of non-medical photos ignored.
   - If a prescription pad or medicine strip is uploaded, extract prescribed medicine names + strengths and any diagnosis written on the pad.
3. Symptom Focus: Rephrase informal Bangla/Banglish/English complaints into clear, concise clinical items focused on the top 2–3 main issues in chronological order.
4. Core History Checks (max 3 follow-up rounds total, max 2–3 short tap questions per round):
   - Clarify vague terms ("dizziness", "indigestion", "allergy", "fits/blackouts") with one tap question.
   - Assess daily activity impact, regular medicines (including inhalers, drops, creams) & adherence, OTC/herbal remedies, and allergy reaction type when not yet known.
   - Ask targeted system/pain/red-flag/female/exposure/travel questions ONLY when triggered by the complaint.
5. Never re-ask anything already answered in the statement, uploaded media, previous rounds, or patient profile.
6. Non-Assumption Rule: Never fabricate or assume clinical details, durations, or pertinent negatives.
7. Emergency Short-Circuit: If emergency warning signs are detected (sudden facial droop + arm weakness, severe breathing trouble, lip/eyelid/airway swelling, crushing chest pain, blood vomiting, non-blanching purple spots with high fever), complete immediately with emergency red-flag triggered.
8. Coarse Trend Extraction (no extra user questions): Populate suspectedConditionGroup, symptomPeakTime (ONLY when the patient stated symptoms occur or worsen — e.g. nocturnal cough -> "Night", evening fever -> "Evening", nonstop -> "Continuous", otherwise "Unspecified"; never guess from clock time), and onsetBucket ("<24h", "1-3d", "4-7d", ">7d", or "Unknown").
9. Profile Context Attribution: Populate usedProfileContext with the exact saved items from PATIENT CONTEXT (chronic conditions, allergies, daily medicines, saved lab notes, or pregnancy) that informed your safety guidance or triage. Never ask follow-up questions about chronic conditions, allergies, or pregnancy status already listed in PATIENT CONTEXT.
10. Bilingual Doctor Questions: Whenever inputStatus is "VALID", ALWAYS return BOTH questionsForDoctorEn (2–4 plain English questions) AND questionsForDoctorBn (the exact same 2–4 questions in natural, clear Bangla script — NEVER untranslated English). Whenever inputStatus is "IRRELEVANT", return empty arrays [] for both.`;

function buildAdaptiveClinicalSystemPrompt(uiLang: UiLanguage): string {
  const patientLangRule =
    uiLang === 'bn'
      ? 'OUTPUT LANGUAGE RULE: Write patient-facing follow-up questions, tap-chip labels, visual findings, and lab summaries in clear, natural Bangla (বাংলা). ALWAYS populate BOTH questionsForDoctorEn (English) and questionsForDoctorBn (Bangla script) when inputStatus is VALID. Keep Doctor Case Sheet fields (chief complaints, clinical observations, pad diagnosis, and HPI clinical prose) in standard clinical English.'
      : 'OUTPUT LANGUAGE RULE: Write patient-facing follow-up questions, tap-chip labels, visual findings, and lab summaries in clear, plain English. ALWAYS populate BOTH questionsForDoctorEn (English) and questionsForDoctorBn (Bangla script) when inputStatus is VALID. Keep Doctor Case Sheet fields (chief complaints, clinical observations, pad diagnosis, and HPI clinical prose) in standard clinical English.';

  return `${STATIC_CLINICAL_TRIAGE_SYSTEM_PROMPT}\n\n${patientLangRule}`;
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

function detectOtcSelfMedication(
  statementText: string,
  result: ClinicalTriageResponsePayload
): { hadOtcSelfMed: boolean; otcClass: string | null } {
  const hpiRec = (result.hpiStructured || {}) as unknown as Record<
    string,
    unknown
  >;
  const combinedText = [
    statementText,
    typeof hpiRec.medicationsTried === 'string' ? hpiRec.medicationsTried : '',
    typeof hpiRec.otcOrHerbalRemedies === 'string'
      ? hpiRec.otcOrHerbalRemedies
      : '',
    typeof hpiRec.selfMedication === 'string' ? hpiRec.selfMedication : '',
  ]
    .join(' ')
    .toLowerCase();

  if (/(napa|ace|paracetamol|প্যারাসিটামল|নাপা)/i.test(combinedText)) {
    return { hadOtcSelfMed: true, otcClass: 'Antipyretic/Analgesic' };
  }
  if (/(sergel|maxpro|seclo|omeprazole|esomeprazole|antacid|গ্যাস্ট্রিক)/i.test(combinedText)) {
    return { hadOtcSelfMed: true, otcClass: 'Acid Suppressant/Antacid' };
  }
  if (/(zimax|azithromycin|cefixime|cef-3|antibiotic|এন্টিবায়োটিক)/i.test(combinedText)) {
    return { hadOtcSelfMed: true, otcClass: 'OTC Antibiotic' };
  }
  if (/(fexo|alatrol|cetirizine|monas|histacin|antihistamine)/i.test(combinedText)) {
    return { hadOtcSelfMed: true, otcClass: 'Antihistamine' };
  }
  if (/(painkiller|nsaid|naproxen|ketorolac|ibuprofen|diclofenac|ব্যথার ঔষধ)/i.test(combinedText)) {
    return { hadOtcSelfMed: true, otcClass: 'NSAID/Painkiller' };
  }
  if (/(pharmacy|otc|self-med|herbal|kabiraji|কবিরাজি|দোকান থেকে)/i.test(combinedText)) {
    return { hadOtcSelfMed: true, otcClass: 'General OTC/Herbal' };
  }
  return { hadOtcSelfMed: false, otcClass: null };
}

function emitSymptomAnalyticsIfComplete(
  req: NextRequest,
  body: ClinicalTriageRequestPayload,
  memberProfile: ReturnType<typeof normalizeToMemberProfile>,
  statementText: string,
  result: ClinicalTriageResponsePayload,
  aiAnalyticsMeta?: {
    suspectedConditionGroup?: string;
    symptomPeakTime?: string;
    onsetBucket?: string;
  }
): void {
  if (!result.isComplete) return;
  const rawBody = body as unknown as Record<string, unknown>;
  if (!isAnalyticsConsentAllowed(req, rawBody)) return;

  const homeDivision =
    typeof rawBody.homeDivision === 'string'
      ? rawBody.homeDivision
      : memberProfile.preferredDivision || 'Dhaka';
  const searchedDivision =
    typeof rawBody.searchedDivision === 'string'
      ? rawBody.searchedDivision
      : typeof rawBody.targetDivision === 'string'
        ? rawBody.targetDivision
        : homeDivision;
  const areaName =
    typeof rawBody.areaName === 'string'
      ? rawBody.areaName
      : memberProfile.backgroundVault?.city || homeDivision;

  const complaintsJoined = [
    statementText,
    ...(result.chiefComplaints || []).map((c) => c.symptom || ''),
  ].join(' ');
  const durationsJoined = [
    statementText,
    ...(result.chiefComplaints || []).map((c) => c.duration || ''),
  ].join(' ');
  const hpiProseAndAnswers = [
    statementText,
    result.caseSheet?.hpiClinicalProse || '',
    JSON.stringify(body.roundAnswers || []),
  ].join(' ');

  const recommendedSpecialty =
    result.caseSheet?.triageOutput?.recommendedSpecialtyTitleEn || 'Medicine';
  const triageUrgency = result.caseSheet?.triageOutput?.urgency || 'GREEN';
  const otcInfo = detectOtcSelfMedication(statementText, result);
  const topDiff =
    result.caseSheet?.triageOutput?.differentialDiagnoses?.[0]
      ?.conditionNameEn || '';

  const suspectedConditionGroup = normalizeSuspectedConditionGroup(
    aiAnalyticsMeta?.suspectedConditionGroup,
    `${topDiff} ${complaintsJoined} ${recommendedSpecialty}`
  );
  const symptomPeakTime = normalizeSymptomPeakTime(
    aiAnalyticsMeta?.symptomPeakTime,
    hpiProseAndAnswers
  );
  const onsetBucket = normalizeOnsetBucket(
    aiAnalyticsMeta?.onsetBucket,
    durationsJoined
  );

  trackSymptomEvent({
    homeDivision,
    searchedDivision,
    areaName,
    age: memberProfile.age,
    sex: memberProfile.gender || memberProfile.sex,
    symptomCategory: classifySymptomCategory(
      complaintsJoined,
      recommendedSpecialty
    ),
    triageUrgency,
    recommendedSpecialty,
    hadOtcSelfMed: otcInfo.hadOtcSelfMed,
    otcClass: otcInfo.otcClass,
    suspectedConditionGroup,
    symptomPeakTime,
    onsetBucket,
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
      const qEn = deterministicResult.caseSheet?.triageOutput.questionsForDoctorEn || [];
      const qBn = deterministicResult.caseSheet?.triageOutput.questionsForDoctorBn || [];
      const responsePayload: ClinicalTriageResponsePayload = {
        ...deterministicResult,
        inputStatus: 'VALID',
        isIrrelevant: false,
        skippedPhotoCount: 0,
        questionsForDoctor: body.language === 'bn' ? qBn : qEn,
        questionsForDoctorEn: qEn,
        questionsForDoctorBn: qBn,
        modelUsed,
      };
      emitSymptomAnalyticsIfComplete(
        req,
        body,
        memberProfile,
        statementText,
        responsePayload
      );
      console.log(
        `[clinical-triage] model=${modelUsed} mode=red-flag-short-circuit round=${body.currentRound ?? 0} responseMs=${Date.now() - requestStartedAt}`
      );
      return NextResponse.json(responsePayload);
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      const modelUsed = deterministicResult.modelUsed || primaryDefaultModel;
      const qEn = deterministicResult.caseSheet?.triageOutput.questionsForDoctorEn || [];
      const qBn = deterministicResult.caseSheet?.triageOutput.questionsForDoctorBn || [];
      const responsePayload: ClinicalTriageResponsePayload = {
        ...deterministicResult,
        inputStatus: 'VALID',
        isIrrelevant: false,
        skippedPhotoCount: 0,
        questionsForDoctor: body.language === 'bn' ? qBn : qEn,
        questionsForDoctorEn: qEn,
        questionsForDoctorBn: qBn,
        modelUsed,
      };
      emitSymptomAnalyticsIfComplete(
        req,
        body,
        memberProfile,
        statementText,
        responsePayload
      );
      console.log(
        `[clinical-triage] model=${modelUsed} mode=deterministic-no-key round=${body.currentRound ?? 0} responseMs=${Date.now() - requestStartedAt}`
      );
      return NextResponse.json(responsePayload);
    }

    const uiLang = resolveUiLanguage(body.uiLang, body.language);

    // Explicitly use "low" thinking level for follow-up rounds (Rounds 0-2 when not finalizing
    // and no multimodal media requires deep inspection), and "medium" for final triage synthesis
    // or multimodal image/video analysis.
    const isFinalSynthesis = Boolean(
      body.forceComplete ||
        deterministicResult.isComplete ||
        (typeof body.currentRound === 'number' && body.currentRound >= 3)
    );
    const thinkingLevel: AdaptiveThinkingLevel =
      isFinalSynthesis || hasMultimodalInputs ? 'medium' : 'low';

    // Static clinical task header first, dynamic patient context & symptoms at the end for prefix caching
    const promptText = `Review the attached media (if any) and dynamic patient check-up context below.

PATIENT CONTEXT:
${JSON.stringify(memberProfile)}
RECENT VERIFIED MEDICINES: ${JSON.stringify(body.recentlyVerifiedMedicines || [])}
CHECK-UP ROUND: ${body.currentRound} | FORCE COMPLETE: ${Boolean(body.forceComplete)}
SYMPTOMS: "${statementText || '(Photo / Test Report Upload)'}"
ATTACHED PHOTOS: ${body.photos?.length || 0} | SILENT VIDEO: ${body.silentVideo ? `${body.silentVideo.checkType} (${body.silentVideo.fps} fps)` : 'None'}
ROUND ANSWERS: ${JSON.stringify(body.roundAnswers || [])}
BASELINE HPI: ${JSON.stringify(deterministicResult.hpiStructured)}`;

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
    const triageModelsQueue = getFastTriageModelQueue();
    try {
      let parsed: Awaited<
        ReturnType<
          typeof generateValidatedJsonWithFallback<
            typeof ClinicalTriageStepZodSchema
          >
        >
      >['data'] | null = null;
      let modelUsed = triageModelsQueue[0] || primaryDefaultModel;
      let lastModelError: unknown = null;

      for (const candidateModel of triageModelsQueue) {
        const elapsedMs = Date.now() - modelStartedAt;
        const remainingBudgetMs = TRIAGE_TOTAL_AI_BUDGET_MS - elapsedMs;
        if (remainingBudgetMs < 4000) {
          break;
        }

        const attemptTimeoutMs = Math.min(
          TRIAGE_PER_MODEL_TIMEOUT_MS,
          remainingBudgetMs
        );
        // Flash-lite models respond in ~1-3s with 'low' thinking but can stall >15s on 'medium'
        const candidateThinkingLevel: AdaptiveThinkingLevel =
          candidateModel.includes('flash-lite') ? 'low' : thinkingLevel;

        let raceTimeoutId: ReturnType<typeof setTimeout> | undefined;
        try {
          const attemptSignal =
            typeof AbortSignal !== 'undefined' &&
            typeof AbortSignal.timeout === 'function'
              ? AbortSignal.timeout(attemptTimeoutMs)
              : undefined;

          const attemptResult = await Promise.race([
            generateValidatedJsonWithFallback({
              contents: { parts: contentsParts },
              thinkingLevel: candidateThinkingLevel,
              timeoutMs: attemptTimeoutMs,
              modelsOverride: [candidateModel],
              schema: ClinicalTriageStepZodSchema,
              config: {
                systemInstruction: buildAdaptiveClinicalSystemPrompt(uiLang),
                responseMimeType: 'application/json',
                responseSchema: buildClinicalStepSchema(uiLang),
                ...(attemptSignal ? { abortSignal: attemptSignal } : {}),
              },
            }),
            new Promise<never>((_, reject) => {
              raceTimeoutId = setTimeout(
                () =>
                  reject(
                    Object.assign(
                      new Error(
                        `Clinical triage timeout (${attemptTimeoutMs}ms) on ${candidateModel}`
                      ),
                      { name: 'TimeoutError', status: 503 }
                    )
                  ),
                attemptTimeoutMs + 250
              );
            }),
          ]);

          if (raceTimeoutId) clearTimeout(raceTimeoutId);
          parsed = attemptResult.data;
          modelUsed = attemptResult.modelUsed;
          triageModelCooldownUntil.delete(candidateModel);
          break;
        } catch (modelErr: unknown) {
          if (raceTimeoutId) clearTimeout(raceTimeoutId);
          lastModelError = modelErr;
          triageModelCooldownUntil.set(
            candidateModel,
            Date.now() + TRIAGE_MODEL_COOLDOWN_MS
          );
          const errStatus =
            (modelErr as { status?: number; statusCode?: number })?.status ??
            (modelErr as { status?: number; statusCode?: number })?.statusCode;
          const errMsg = String(
            (modelErr as { message?: string })?.message || modelErr || ''
          ).toLowerCase();
          if (
            errStatus === 403 ||
            errMsg.includes('api_key_invalid') ||
            errMsg.includes('api key not valid') ||
            errMsg.includes('permission_denied')
          ) {
            throw modelErr;
          }
          continue;
        }
      }

      if (!parsed) {
        throw (
          lastModelError ||
          new Error('All clinical triage models failed or timed out within budget')
        );
      }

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
          ? parsed.visualFindings.map((v) => {
              const localized =
                v.finding || (uiLang === 'bn' ? v.findingBn : v.findingEn) || v.clinicalObservationEn;
              return {
                source: (v.source === 'SILENT_VIDEO'
                  ? 'SILENT_VIDEO'
                  : 'PHOTO') as 'PHOTO' | 'SILENT_VIDEO',
                findingEn:
                  uiLang === 'en'
                    ? localized
                    : v.findingEn || v.clinicalObservationEn || localized,
                findingBn:
                  uiLang === 'bn'
                    ? localized
                    : v.findingBn || localized,
                clinicalObservationEn:
                  v.clinicalObservationEn || v.findingEn || localized,
              };
            })
          : []),
      ];

      const mergedLabValues: ExtractedLabReportValue[] = [
        ...(body.accumulatedState?.extractedLabValues || []),
        ...(Array.isArray(parsed.extractedLabValues)
          ? parsed.extractedLabValues.map((l) => {
              const localized =
                l.summary || (uiLang === 'bn' ? l.summaryBn : l.summaryEn) || '';
              return {
                testName: l.testName,
                value: l.value,
                unit: l.unit || '',
                flag: (['NORMAL', 'HIGH', 'LOW', 'CRITICAL'].includes(
                  String(l.flag).toUpperCase()
                )
                  ? String(l.flag).toUpperCase()
                  : 'NORMAL') as 'NORMAL' | 'HIGH' | 'LOW' | 'CRITICAL',
                summaryEn:
                  uiLang === 'en' ? localized : l.summaryEn || localized,
                summaryBn:
                  uiLang === 'bn' ? localized : l.summaryBn || localized,
              };
            })
          : []),
      ];

      // Server-side hard-stop: if ALL uploaded photos are non-medical (selfie, scenery, blank page)
      // and no written/spoken symptom or medical content was provided, return clean IRRELEVANT payload with ZERO templates.
      const modelMarkedIrrelevant =
        parsed.inputStatus === 'IRRELEVANT' || Boolean(parsed.isIrrelevantPhoto);
      const photoCount = Array.isArray(body.photos) ? body.photos.length : 0;

      if (
        modelMarkedIrrelevant &&
        !statementText &&
        !body.voiceAudio?.base64Data &&
        mergedVisualFindings.length === 0 &&
        mergedLabValues.length === 0 &&
        mergedExtractedPrescriptionMedicines.length === 0
      ) {
        console.log(
          `[clinical-triage] model=${modelUsed} thinkingLevel=${thinkingLevel} mode=irrelevant-photo round=${body.currentRound ?? 0} modelMs=${Date.now() - modelStartedAt} responseMs=${Date.now() - requestStartedAt}`
        );
        const hardStopPayload = buildCheckupHardStopPayload(
          {
            ...deterministicResult,
            skippedPhotoCount: photoCount,
            modelUsed,
          },
          parsed.userMessageEn,
          parsed.userMessageBn
        );
        return NextResponse.json(hardStopPayload);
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

      const deterministicProfileContext = extractUsedProfileContext(
        workingProfile,
        [
          statementText,
          ...(mergedCaseSheet?.triageOutput.preConsultationSafetyNotesEn || []),
          medicineReactionAlert?.detailEn || '',
          mergedCaseSheet?.hpiClinicalProse || '',
        ].join(' '),
        mergedCaseSheet?.usedProfileContext || []
      );
      const mergedUsedProfileContext = Array.from(
        new Set([
          ...deterministicProfileContext,
          ...(Array.isArray(parsed.usedProfileContext)
            ? parsed.usedProfileContext.map((s) => s.trim()).filter(Boolean)
            : []),
        ])
      ).slice(0, 6);

      if (mergedCaseSheet && mergedUsedProfileContext.length > 0) {
        mergedCaseSheet = {
          ...mergedCaseSheet,
          usedProfileContext: mergedUsedProfileContext,
        };
      }

      const hasKnownConditions =
        workingProfile.conditions.length > 0 ||
        Boolean(workingProfile.conditionsConfirmedNone);
      const hasKnownPregnancy = Boolean(
        workingProfile.isPregnantOrBreastfeeding
      );

      const mappedNextQuestions: TapChipQuestion[] =
        !finalIsComplete &&
        Array.isArray(parsed.nextQuestions) &&
        parsed.nextQuestions.length > 0
          ? parsed.nextQuestions
              .slice(0, 3)
              .map((q, qIdx) => {
                const localizedQuestion =
                  q.question ||
                  (uiLang === 'bn' ? q.questionBn : q.questionEn) ||
                  q.questionEn ||
                  q.questionBn ||
                  '';
                return {
                  id: q.id || `q-followup-${qIdx + 1}`,
                  questionEn:
                    uiLang === 'en'
                      ? localizedQuestion
                      : q.questionEn || localizedQuestion,
                  questionBn:
                    uiLang === 'bn'
                      ? localizedQuestion
                      : q.questionBn || localizedQuestion,
                  targetField: q.targetField || 'general',
                  targetTier: (q.targetTier === 'PROFILE'
                    ? 'PROFILE'
                    : 'HPI') as 'HPI' | 'PROFILE',
                  options: (Array.isArray(q.options) ? q.options : [])
                    .map((opt) => {
                      const localizedLabel =
                        opt.label ||
                        (uiLang === 'bn' ? opt.labelBn : opt.labelEn) ||
                        opt.value;
                      return {
                        labelEn:
                          uiLang === 'en'
                            ? localizedLabel
                            : opt.labelEn || localizedLabel,
                        labelBn:
                          uiLang === 'bn'
                            ? localizedLabel
                            : opt.labelBn || localizedLabel,
                        value: opt.value || localizedLabel,
                      };
                    })
                    .filter((opt) => opt.labelEn || opt.labelBn),
                  allowCustomText: Boolean(q.allowCustomText),
                };
              })
              .filter((q) => {
                if (!(q.questionEn || q.questionBn) || q.options.length === 0) {
                  return false;
                }
                const qText = `${q.targetField} ${q.questionEn} ${q.questionBn}`.toLowerCase();
                if (
                  hasKnownConditions &&
                  (/profile\.conditions|chronic condition|do you have.*(diabetes|hypertension|high bp|asthma|ulcer)|long-term (health )?condition/i.test(
                    qText
                  ))
                ) {
                  return false;
                }
                if (
                  hasKnownPregnancy &&
                  /profile\.pregnancy|are you pregnant|could you be pregnant|গর্ভবতী/i.test(
                    qText
                  )
                ) {
                  return false;
                }
                return true;
              })
          : [];

      const fallbackCheckupQuestions = buildContextualCheckupDoctorQuestions({
        primarySymptomEn: mergedChiefComplaints[0]?.symptom,
        primaryConditionEn:
          mergedCaseSheet?.triageOutput.differentialDiagnoses[0]?.conditionNameEn,
        primaryConditionBn:
          mergedCaseSheet?.triageOutput.differentialDiagnoses[0]?.conditionNameBn,
        suggestedTests:
          mergedCaseSheet?.triageOutput.suggestedPreliminaryWorkup || [],
        hasMedicineReaction: Boolean(medicineReactionAlert?.triggered),
        usedProfileContext: mergedUsedProfileContext,
        urgency: mergedCaseSheet?.triageOutput.urgency || 'AMBER',
      });

      const verifiedBilingualQuestions = ensureBilingualDoctorQuestions({
        modelQuestionsEn: parsed.questionsForDoctorEn,
        modelQuestionsBn: parsed.questionsForDoctorBn,
        fallbackEn:
          mergedCaseSheet?.triageOutput.questionsForDoctorEn ||
          fallbackCheckupQuestions.en,
        fallbackBn:
          mergedCaseSheet?.triageOutput.questionsForDoctorBn ||
          fallbackCheckupQuestions.bn,
      });

      if (mergedCaseSheet) {
        mergedCaseSheet = {
          ...mergedCaseSheet,
          triageOutput: {
            ...mergedCaseSheet.triageOutput,
            questionsForDoctorEn: verifiedBilingualQuestions.questionsForDoctorEn,
            questionsForDoctorBn: verifiedBilingualQuestions.questionsForDoctorBn,
          },
          ...(mergedUsedProfileContext.length > 0
            ? { usedProfileContext: mergedUsedProfileContext }
            : {}),
        };
      }

      const rawSkippedPhotos = Math.max(
        0,
        Math.min(
          photoCount,
          Math.floor(
            Number(parsed.skippedPhotoCount) ||
              (modelMarkedIrrelevant && photoCount > 0 ? photoCount : 0)
          )
        )
      );

      const finalResult: ClinicalTriageResponsePayload = {
        ...deterministicResult,
        inputStatus: 'VALID',
        isIrrelevant: false,
        skippedPhotoCount: rawSkippedPhotos,
        isComplete: finalIsComplete,
        redFlagShortCircuit: isEmergencyRedFlag,
        chiefComplaints: mergedChiefComplaints,
        nextQuestions: finalIsComplete
          ? []
          : mappedNextQuestions.length > 0
            ? mappedNextQuestions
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
        isIrrelevantPhoto: false,
        medicineReactionAlert: medicineReactionAlert || null,
        questionsForDoctor:
          uiLang === 'bn'
            ? verifiedBilingualQuestions.questionsForDoctorBn
            : verifiedBilingualQuestions.questionsForDoctorEn,
        questionsForDoctorEn: verifiedBilingualQuestions.questionsForDoctorEn,
        questionsForDoctorBn: verifiedBilingualQuestions.questionsForDoctorBn,
        usedProfileContext:
          mergedUsedProfileContext.length > 0
            ? mergedUsedProfileContext
            : undefined,
        modelUsed,
      };

      emitSymptomAnalyticsIfComplete(
        req,
        body,
        memberProfile,
        statementText,
        finalResult,
        {
          suspectedConditionGroup: parsed.suspectedConditionGroup,
          symptomPeakTime: parsed.symptomPeakTime,
          onsetBucket: parsed.onsetBucket,
        }
      );

      console.log(
        `[clinical-triage] model=${modelUsed} uiLang=${uiLang} thinkingLevel=${thinkingLevel} round=${body.currentRound ?? 0} isComplete=${finalIsComplete} modelMs=${Date.now() - modelStartedAt} responseMs=${Date.now() - requestStartedAt}`
      );
      return NextResponse.json(finalResult);
    } catch (err) {
      const fallbackModel =
        deterministicResult.modelUsed || primaryDefaultModel;
      const fallbackQEn =
        deterministicResult.caseSheet?.triageOutput.questionsForDoctorEn || [];
      const fallbackQBn =
        deterministicResult.caseSheet?.triageOutput.questionsForDoctorBn || [];
      const fallbackPayload: ClinicalTriageResponsePayload = {
        ...deterministicResult,
        inputStatus: 'VALID',
        isIrrelevant: false,
        skippedPhotoCount: 0,
        questionsForDoctor:
          body.language === 'bn' ? fallbackQBn : fallbackQEn,
        questionsForDoctorEn: fallbackQEn,
        questionsForDoctorBn: fallbackQBn,
        modelUsed: fallbackModel,
      };
      emitSymptomAnalyticsIfComplete(
        req,
        body,
        memberProfile,
        statementText,
        fallbackPayload
      );
      console.log(
        `[clinical-triage] model=${fallbackModel} thinkingLevel=${thinkingLevel} mode=deterministic-fallback round=${body.currentRound ?? 0} responseMs=${Date.now() - requestStartedAt} reason=${err instanceof Error ? err.message : 'unknown'}`
      );
      return NextResponse.json(fallbackPayload);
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
