import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  extractMultimodalMedicalData,
  normalizeExtractedDrugFields,
} from '@/lib/gemini-extractor';
import { runDeterministicClinicalAudit } from '@/lib/clinical-audit-engine';
import {
  resolveBangladeshiMedicine,
  fetchSameGenericAlternatives,
} from '@/lib/supabase-medicine-resolver';
import { sanitizeClinicalText } from '@/lib/medex-normalizer';
import {
  extractTextMedicineCandidates,
  determineVerificationMode,
  buildVerifierHardStopPayload,
  ensureBilingualDoctorQuestions,
  buildContextualVerifierDoctorQuestions,
  type InputRelevanceStatus,
} from '@/lib/verification-guard';
import {
  validateCombinedPayloadSize,
  FILE_TOO_LARGE_MESSAGE_EN,
} from '@/lib/media-preprocessor';
import { PRE_SEEDED_BD_MEDICINES } from '@/lib/offline-cache';
import type { VerificationRequestPayload } from '@/types/kurenix';
import type {
  ClinicalAuditResponse,
  DispensingAuditItem,
  VerificationStatus,
} from '@/types/medical';
import {
  isAnalyticsConsentAllowed,
  trackRxEvent,
} from '@/lib/analytics-ingest';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

function mapAuditedStatus(status: string): VerificationStatus {
  switch (status) {
    case 'MATCH_EXACT':
      return 'EXACT_MATCH';
    case 'SAFE_BRAND_SWAP':
      return 'SAFE_BRAND_SWAP';
    case 'DOSAGE_MISMATCH':
      return 'DOSAGE_MISMATCH';
    case 'WRONG_DRUG_LASA':
      return 'WRONG_GENERIC';
    case 'CLINICAL_CONTRAINDICATION':
    case 'DUPLICATE_GENERIC':
      return 'PATIENT_CONTRAINDICATION';
    case 'VERIFIED_SINGLE':
      return 'PRESCRIPTION_ONLY_VERIFIED';
    case 'UNCLEAR_HANDWRITING':
      return 'UNCLEAR_NEED_CONFIRMATION';
    default:
      return 'UNVERIFIED_DB_MISS';
  }
}

export async function POST(req: NextRequest) {
  const requestStart = Date.now();

  try {
    const body = await req.json();
    if (Array.isArray(body.images) && body.images.length > 12) {
      return NextResponse.json(
        { error: FILE_TOO_LARGE_MESSAGE_EN },
        { status: 413 }
      );
    }
    const rawImages = Array.isArray(body.images) ? body.images.slice(0, 12) : [];
    const voiceAudio =
      body.voiceAudio ||
      (body.voiceAudioBase64
        ? {
            base64Data: body.voiceAudioBase64,
            mimeType: body.voiceAudioMimeType || 'audio/webm',
          }
        : undefined);
    const symptomText = (body.symptomText || body.symptomsText || '').trim();

    const sizeCheck = validateCombinedPayloadSize({
      photos: rawImages,
      voiceAudio,
    });
    if (!sizeCheck.valid) {
      return NextResponse.json(
        { error: sizeCheck.errorEn || FILE_TOO_LARGE_MESSAGE_EN },
        { status: 413 }
      );
    }

    const profile = body?.profile ||
      body?.patientProfile || {
        id: 'prescription_only',
        name: 'Prescription Check',
        relation: 'Self',
        age: 30,
        gender: 'Female',
        pregnancyOrLactation: false,
        chronicConditions: [],
        allergies: [],
      };

    if (
      rawImages.length === 0 &&
      !voiceAudio?.base64Data &&
      symptomText.length < 3
    ) {
      return NextResponse.json(
        {
          error:
            'যাচাই করার জন্য অন্তত একটি ছবি, ভয়েস নোট অথবা কমপক্ষে ৩ অক্ষরের ঔষধের নাম বা লক্ষণ লিখুন (Please upload a photo, record audio, or type at least 3 characters of medicine names or symptoms).',
        },
        { status: 400 }
      );
    }

    const uiLang: 'en' | 'bn' =
      body.uiLang === 'bn'
        ? 'bn'
        : body.uiLang === 'en'
          ? 'en'
          : body.language === 'en'
            ? 'en'
            : 'bn';

    const payload: VerificationRequestPayload = {
      profile,
      images: rawImages.map((img: any) => ({
        base64Data: img.base64Data || '',
        mimeType: img.mimeType || 'image/webp',
      })),
      voiceAudio,
      symptomText: symptomText || undefined,
      language: uiLang,
      uiLang,
    };

    const extraction = await extractMultimodalMedicalData(payload, 'medium', {
      extractOnly: body?.extractOnly === true,
    });

    // Lightweight Prescription-to-Medicine-List extraction mode (reused by Medicines tab)
    if (body?.extractOnly === true) {
      const rawPrescribed = extraction.prescribedDrugs || [];
      const rawStrips = extraction.dispensedStrips || [];

      const candidates: Array<{
        brandNameRaw: string;
        genericHint?: string;
        strengthRaw: string;
        dosageForm: string;
        isCutOrUnclear: boolean;
      }> = [];

      for (const d of rawPrescribed) {
        if (d.brandNameRaw && !d.isCutOrUnclear) {
          candidates.push({
            brandNameRaw: d.brandNameRaw,
            genericHint: d.genericHint,
            strengthRaw: d.strengthRaw || '',
            dosageForm: d.dosageForm || 'Tablet',
            isCutOrUnclear: Boolean(d.isCutOrUnclear),
          });
        }
      }
      for (const s of rawStrips) {
        if (s.brandNameOnStrip && !s.isCutOrUnclear) {
          candidates.push({
            brandNameRaw: s.brandNameOnStrip,
            genericHint: s.genericNamePrintedOnStrip,
            strengthRaw: s.strengthOnStrip || '',
            dosageForm: s.dosageFormOnStrip || 'Tablet',
            isCutOrUnclear: Boolean(s.isCutOrUnclear),
          });
        }
      }

      if (extraction.isIrrelevantPhoto || candidates.length === 0) {
        return NextResponse.json(
          {
            extractOnly: true,
            isIrrelevantPhoto: true,
            extractedMedicines: [],
            messageEn:
              "We couldn't find any readable medicines in this photo. Please upload a clear photo of your prescription or medicine strips.",
            messageBn:
              'এই ছবিতে কোনো পাঠযোগ্য ঔষধ পাওয়া যায়নি। অনুগ্রহ করে আপনার প্রেসক্রিপশন বা ঔষধের পাতার স্পষ্ট ছবি আপলোড করুন।',
          },
          { status: 200 }
        );
      }

      // Deduplicate extracted items by normalized brand + strength
      const seenKeys = new Set<string>();
      const deduped = candidates.filter((c) => {
        const k = `${c.brandNameRaw.trim().toLowerCase()}::${c.strengthRaw
          .trim()
          .toLowerCase()
          .replace(/\s+/g, '')}`;
        if (seenKeys.has(k)) return false;
        seenKeys.add(k);
        return true;
      });

      const supabaseUrl =
        process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
      const supabaseKey =
        process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        '';
      const sbClient =
        supabaseUrl &&
        supabaseKey &&
        !supabaseUrl.includes('your-project.supabase.co')
          ? createClient(supabaseUrl, supabaseKey, {
              auth: { persistSession: false, autoRefreshToken: false },
            })
          : null;

      const resolvedItems = await Promise.all(
        deduped.slice(0, 15).map(async (item, idx) => {
          const matched = await resolveBangladeshiMedicine(
            item.brandNameRaw,
            item.strengthRaw,
            item.genericHint
          );

          const brandId = matched?.brandId ?? null;
          const brandName = sanitizeClinicalText(
            matched?.brandName || item.brandNameRaw,
            80
          );
          const genericName = sanitizeClinicalText(
            matched?.genericName || item.genericHint || 'Verified Generic',
            100
          );
          const strength = sanitizeClinicalText(
            matched?.strength || item.strengthRaw || '',
            40
          );
          const dosageForm = sanitizeClinicalText(
            matched?.dosageForm || item.dosageForm || 'Tablet',
            40
          );
          const manufacturer = sanitizeClinicalText(
            matched?.manufacturer || 'Bangladesh Pharma',
            80
          );
          const parsedUnitPrice = matched?.unitPrice
            ? Number.parseFloat(
                String(matched.unitPrice).replace(/[^0-9.]/g, '')
              )
            : Number.NaN;
          const unitPrice = Number.isFinite(parsedUnitPrice)
            ? parsedUnitPrice
            : null;

          // Fetch same-generic alternatives (Supabase first, local catalog fallback)
          let alternatives: Array<{
            brandId: number;
            brandName: string;
            strength: string;
            dosageForm: string;
            manufacturer: string;
            unitPrice: number;
          }> = [];

          if (sbClient && matched?.genericId && matched.genericId < 900000) {
            try {
              const { data: altRows } = await sbClient
                .from('brands')
                .select(
                  'id, brand_name, strength, dosage_form, manufacturer, package_container'
                )
                .eq('generic_id', matched.genericId)
                .neq('brand_name', brandName)
                .limit(6);

              if (Array.isArray(altRows) && altRows.length > 0) {
                alternatives = altRows.slice(0, 4).map((row) => {
                  const p = Number.parseFloat(
                    String(row.package_container || '').replace(/[^0-9.]/g, '')
                  );
                  return {
                    brandId: Number(row.id),
                    brandName: sanitizeClinicalText(row.brand_name, 70),
                    strength: sanitizeClinicalText(row.strength || '', 40),
                    dosageForm: sanitizeClinicalText(
                      row.dosage_form || dosageForm,
                      40
                    ),
                    manufacturer: sanitizeClinicalText(
                      row.manufacturer || 'Bangladesh Pharma',
                      70
                    ),
                    unitPrice: Number.isFinite(p) ? p : unitPrice ?? 5.0,
                  };
                });
              }
            } catch {
              // Fall back to local catalog alternatives
            }
          }

          if (alternatives.length === 0 && genericName) {
            const lowerGen = genericName.toLowerCase();
            alternatives = PRE_SEEDED_BD_MEDICINES.filter(
              (m) =>
                m.genericName.toLowerCase() === lowerGen &&
                m.brandName.toLowerCase() !== brandName.toLowerCase()
            )
              .slice(0, 4)
              .map((m) => ({
                brandId: m.brandId,
                brandName: m.brandName,
                strength: m.strength,
                dosageForm: m.dosageForm,
                manufacturer: m.manufacturer,
                unitPrice: m.unitPrice,
              }));
          }

          return {
            id: `rx-med-${idx}-${brandId ?? idx}`,
            brandId,
            brandName,
            genericId: matched?.genericId ?? null,
            genericName,
            strength,
            dosageForm,
            manufacturer,
            unitPrice,
            alternatives,
          };
        })
      );

      return NextResponse.json(
        {
          extractOnly: true,
          isIrrelevantPhoto: false,
          extractedMedicines: resolvedItems,
          modelUsed: extraction.modelUsed,
          processingTimeMs: Date.now() - requestStart,
        },
        { status: 200 }
      );
    }

    // For TEXT_ONLY (zero images, typed text >= 3 chars), deterministically resolve any typed
    // medicine names against Supabase brands + generics if Gemini missed or omitted them.
    if (
      rawImages.length === 0 &&
      symptomText.length >= 3 &&
      extraction.inputStatus !== 'IRRELEVANT' &&
      extraction.inputStatus !== 'WRONG_TAB_SYMPTOM'
    ) {
      const existingLower = new Set(
        extraction.prescribedDrugs.map((d) =>
          d.brandNameRaw.trim().toLowerCase()
        )
      );
      const candidates = extractTextMedicineCandidates(symptomText);
      const missingCandidates = candidates.filter(
        (c) => !existingLower.has(c.brandName.toLowerCase())
      );

      if (missingCandidates.length > 0) {
        const resolvedCandidates = await Promise.all(
          missingCandidates.slice(0, 8).map(async (cand) => {
            const dbHit = await resolveBangladeshiMedicine(
              cand.brandName,
              cand.strength
            );
            // Require strong deterministic match so plain symptom words never false-match a medicine
            if (dbHit && dbHit.similarityScore >= 0.72) {
              return { cand, dbHit };
            }
            return null;
          })
        );

        for (const entry of resolvedCandidates) {
          if (!entry) continue;
          const key = entry.dbHit.brandName.toLowerCase();
          if (existingLower.has(key)) continue;
          existingLower.add(key);
          extraction.prescribedDrugs.push(
            normalizeExtractedDrugFields({
              brandNameRaw: entry.dbHit.brandName,
              genericHint: entry.dbHit.genericName,
              strengthRaw: entry.cand.strength || entry.dbHit.strength || '',
              dosageForm: entry.dbHit.dosageForm || 'Tablet',
              scheduleRaw: '1+0+1',
              mealTiming: 'after_meal',
              durationRaw: 'চিকিৎসকের পরামর্শ অনুযায়ী',
              visualConfidence: 0.95,
            })
          );
        }
      }
    }

    // Early server-side relevance gate BEFORE audit if model explicitly classified IRRELEVANT or WRONG_TAB_SYMPTOM
    // and no valid medicines/labs were extracted
    const preAuditHasMedicalItems =
      extraction.prescribedDrugs.length > 0 ||
      extraction.dispensedStrips.length > 0 ||
      extraction.labBiomarkers.length > 0;

    if (
      !preAuditHasMedicalItems &&
      (extraction.inputStatus === 'IRRELEVANT' ||
        extraction.inputStatus === 'WRONG_TAB_SYMPTOM')
    ) {
      const blockedResponse = buildVerifierHardStopPayload(
        {
          detectedMode: extraction.inputStatus,
          skippedPhotoCount:
            extraction.skippedPhotoCount ?? rawImages.length,
          modelUsed: extraction.modelUsed,
          timestamp: new Date().toISOString(),
        },
        extraction.inputStatus,
        extraction.userMessageEn,
        extraction.userMessageBn
      );
      return NextResponse.json(blockedResponse, { status: 200 });
    }

    const auditResponse = await runDeterministicClinicalAudit(
      extraction,
      payload.profile
    );

    auditResponse.meta.processingTimeMs = Math.max(
      auditResponse.meta.processingTimeMs,
      Date.now() - requestStart
    );

    // Secondary server-side relevance gate AFTER deterministic audit
    const resolvedInputStatus: InputRelevanceStatus =
      auditResponse.auditedMedicines.length === 0 &&
      auditResponse.labFindings.length === 0 &&
      (extraction.inputStatus === 'WRONG_TAB_SYMPTOM' ||
        extraction.inputStatus === 'IRRELEVANT' ||
        auditResponse.isIrrelevantPhoto ||
        (rawImages.length > 0 &&
          !symptomText &&
          !voiceAudio?.base64Data &&
          !auditResponse.triage))
        ? extraction.inputStatus === 'WRONG_TAB_SYMPTOM'
          ? 'WRONG_TAB_SYMPTOM'
          : 'IRRELEVANT'
        : 'VALID';

    if (resolvedInputStatus !== 'VALID') {
      const blockedResponse = buildVerifierHardStopPayload(
        {
          detectedMode: resolvedInputStatus,
          skippedPhotoCount:
            extraction.skippedPhotoCount ?? rawImages.length,
          modelUsed: auditResponse.meta.modelUsed,
          timestamp: new Date().toISOString(),
        },
        resolvedInputStatus,
        extraction.userMessageEn,
        extraction.userMessageBn
      );
      return NextResponse.json(blockedResponse, { status: 200 });
    }

    const verificationMode = determineVerificationMode({
      inputStatus: 'VALID',
      imagesCount: rawImages.length,
      hasRxItems: extraction.prescribedDrugs.length > 0,
      hasStripItems: extraction.dispensedStrips.length > 0,
      hasTextInput: symptomText.length >= 3 || Boolean(voiceAudio?.base64Data),
      hasLabBiomarkers: extraction.labBiomarkers.length > 0,
      hasTriage: Boolean(auditResponse.triage),
    });

    // Fetch same-generic Bangladeshi brand alternatives in parallel (fast & non-blocking)
    const alternativesPerItem = await Promise.all(
      auditResponse.auditedMedicines.map(async (item) => {
        const dbMatch = item.dbDispensed || item.dbPrescribed;
        if (!dbMatch) return [];
        try {
          return await fetchSameGenericAlternatives({
            genericId: dbMatch.genericId,
            genericName: dbMatch.genericName,
            excludeBrandName: dbMatch.brandName,
            strengthNormalized: dbMatch.strengthNormalized,
            limit: 4,
          });
        } catch {
          return [];
        }
      })
    );

    // Map to ClinicalAuditResponse shape as well so all UI components work seamlessly
    const auditItems: DispensingAuditItem[] = auditResponse.auditedMedicines.map(
      (item, idx) => {
        const dbMatch = item.dbDispensed || item.dbPrescribed;
        const unitPriceNum = dbMatch?.unitPrice
          ? Number.parseFloat(
              String(dbMatch.unitPrice).replace(/[^0-9.]/g, '')
            ) || undefined
          : undefined;

        const morningNum = Number.parseInt(item.schedule.morning, 10) || 0;
        const noonNum = Number.parseInt(item.schedule.noon, 10) || 0;
        const nightNum = Number.parseInt(item.schedule.night, 10) || 0;
        const isNeedsConfirmation = item.status === 'UNCLEAR_HANDWRITING';

        return {
          id: item.id,
          status: mapAuditedStatus(item.status),
          needsConfirmation: isNeedsConfirmation,
          verdictTitleBn: item.headlineBn,
          verdictTitleEn: item.headlineEn,
          explanationBn: item.explanationBn,
          explanationEn: item.explanationEn,
          prescribed: item.prescribed
            ? {
                brandName:
                  item.dbPrescribed?.brandName || item.prescribed.brandNameRaw,
                genericName:
                  item.dbPrescribed?.genericName ||
                  item.prescribed.genericHint ||
                  'Generic',
                strength:
                  item.dbPrescribed?.strength || item.prescribed.strengthRaw,
                dosageForm:
                  item.dbPrescribed?.dosageForm || item.prescribed.dosageForm,
                manufacturer: item.dbPrescribed?.manufacturer,
              }
            : null,
          dispensed: item.dispensed
            ? {
                brandName:
                  item.dbDispensed?.brandName ||
                  item.dispensed.brandNameOnStrip,
                genericName:
                  item.dbDispensed?.genericName ||
                  item.dispensed.genericNamePrintedOnStrip ||
                  'Generic',
                strength:
                  item.dbDispensed?.strength || item.dispensed.strengthOnStrip,
                dosageForm:
                  item.dbDispensed?.dosageForm ||
                  item.dispensed.dosageFormOnStrip,
                manufacturer:
                  item.dbDispensed?.manufacturer ||
                  item.dispensed.manufacturerOnStrip,
              }
            : null,
          canonicalGenericName: dbMatch?.genericName || 'Active Generic',
          schedule: {
            morning: morningNum,
            noon: noonNum,
            night: nightNum,
            rawNotation: `${morningNum}+${noonNum}+${nightNum}`,
            mealTiming: item.schedule.mealInstructionEn
              .toLowerCase()
              .includes('before')
              ? 'BEFORE_MEAL'
              : item.schedule.mealInstructionEn.toLowerCase().includes('after')
              ? 'AFTER_MEAL'
              : 'ANYTIME',
            durationText: item.schedule.durationText,
            instructionsBn: item.schedule.mealInstructionBn,
          },
          offLabelNoteBn: item.offLabelNoteBn
            ? sanitizeClinicalText(item.offLabelNoteBn)
            : undefined,
          offLabelNoteEn: item.offLabelNoteEn
            ? sanitizeClinicalText(item.offLabelNoteEn)
            : undefined,
          contraindicationAlerts: auditResponse.clinicalAlerts.map((a) =>
            sanitizeClinicalText(
              payload.language === 'bn' ? a.detailBn : a.detailEn
            )
          ),
          contraindicationAlertsBn: auditResponse.clinicalAlerts.map((a) =>
            sanitizeClinicalText(a.detailBn)
          ),
          contraindicationAlertsEn: auditResponse.clinicalAlerts.map((a) =>
            sanitizeClinicalText(a.detailEn)
          ),
          usedProfileContext: Array.from(
            new Set([
              ...auditResponse.clinicalAlerts
                .map((a) => a.matchedProfileFact)
                .filter((f): f is string => Boolean(f)),
              ...(auditResponse.usedProfileContext || []),
            ])
          ),
          estimatedUnitPriceBdt: unitPriceNum,
          sameGenericAlternatives: alternativesPerItem[idx] || [],
        };
      }
    );

    const medicineNames = auditItems
      .map(
        (m) =>
          m.dispensed?.brandName ||
          m.prescribed?.brandName ||
          m.canonicalGenericName
      )
      .filter((name): name is string => Boolean(name));

    const hasMismatch = auditResponse.auditedMedicines.some(
      (m) => m.status === 'DOSAGE_MISMATCH' || m.status === 'WRONG_DRUG_LASA'
    );
    const hasProfileConflict =
      auditResponse.clinicalAlerts.length > 0 ||
      Boolean(
        auditResponse.usedProfileContext &&
          auditResponse.usedProfileContext.length > 0
      );

    const contextualFallbackQ = buildContextualVerifierDoctorQuestions({
      medicineNames,
      hasDangerAlert: auditResponse.verdictLevel === 'DANGER_ROSE',
      hasMismatch,
      hasProfileConflict,
      usedProfileContext: auditResponse.usedProfileContext,
      verificationMode,
    });

    const bilingualQuestions = ensureBilingualDoctorQuestions({
      modelQuestionsEn: [
        ...(extraction.questionsForDoctorEn || []),
        ...(auditResponse.triage?.questionsForDoctorEn || []),
      ],
      modelQuestionsBn: [
        ...(extraction.questionsForDoctorBn || []),
        ...(auditResponse.triage?.questionsForDoctorBn || []),
      ],
      fallbackEn: contextualFallbackQ.en,
      fallbackBn: contextualFallbackQ.bn,
    });

    const finalQuestionsEn = bilingualQuestions.questionsForDoctorEn.map((q) =>
      sanitizeClinicalText(q)
    );
    const finalQuestionsBn = bilingualQuestions.questionsForDoctorBn.map((q) =>
      sanitizeClinicalText(q)
    );

    // Adjust safe top-level title so partial/text-only inputs don't falsely claim prescription-strip matching
    let finalTitleEn = sanitizeClinicalText(auditResponse.verdictTitleEn);
    let finalTitleBn = sanitizeClinicalText(auditResponse.verdictTitleBn);
    if (auditResponse.verdictLevel === 'SAFE_GREEN') {
      if (verificationMode === 'TEXT_ONLY') {
        finalTitleEn = 'Medicine Check Complete';
        finalTitleBn = 'ঔষধ যাচাই সম্পন্ন হয়েছে';
      } else if (verificationMode === 'RX_ONLY') {
        finalTitleEn = 'Prescription Checked';
        finalTitleBn = 'প্রেসক্রিপশন যাচাই সম্পন্ন হয়েছে';
      } else if (verificationMode === 'STRIPS_ONLY') {
        finalTitleEn = 'Medicine Strip Checked';
        finalTitleBn = 'ঔষধের পাতা যাচাই সম্পন্ন হয়েছে';
      }
    }

    const interactionsList = auditResponse.clinicalAlerts
      .map((a) => sanitizeClinicalText(a.titleEn))
      .filter(Boolean);

    const unifiedResponse: ClinicalAuditResponse = {
      ...auditResponse,
      verificationMode,
      inputStatus: 'VALID',
      isIrrelevant: false,
      isIrrelevantPhoto: false,
      skippedPhotoCount: extraction.skippedPhotoCount || 0,
      overallStatus:
        auditResponse.verdictLevel === 'SAFE_GREEN'
          ? 'ALL_SAFE'
          : auditResponse.verdictLevel === 'CAUTION_AMBER'
          ? 'CAUTION_NEEDED'
          : 'DANGER_ALERT',
      overallSafetyVerdict:
        auditResponse.verdictLevel === 'SAFE_GREEN'
          ? 'ALL_CLEAR'
          : auditResponse.verdictLevel === 'CAUTION_AMBER'
          ? 'NEEDS_DOCTOR_REVIEW'
          : 'HIGH_RISK_ALERT',
      overallTitleBn: finalTitleBn,
      overallTitleEn: finalTitleEn,
      overallSummaryBn: sanitizeClinicalText(auditResponse.verdictSummaryBn),
      overallSummaryEn: sanitizeClinicalText(auditResponse.verdictSummaryEn),
      patientSummaryBn: sanitizeClinicalText(auditResponse.verdictSummaryBn),
      patientSummaryEn: sanitizeClinicalText(auditResponse.verdictSummaryEn),
      patientContextUsed: payload.profile,
      usedProfileContext: auditResponse.usedProfileContext,
      medicines: auditItems,
      auditItems,
      auditedMedicines: auditItems,
      warnings: auditResponse.clinicalAlerts,
      clinicalAlerts: auditResponse.clinicalAlerts,
      interactions: interactionsList,
      labSummary: auditResponse.labFindings.map((l) => ({
        testName: sanitizeClinicalText(l.testName),
        valueText: `${l.value} ${l.unit}`.trim(),
        status: l.flag,
        noteBn: sanitizeClinicalText(l.clinicalNoteBn),
        noteEn: sanitizeClinicalText(l.clinicalNoteEn),
      })),
      questionsForDoctor:
        payload.language === 'bn' ? finalQuestionsBn : finalQuestionsEn,
      questionsForDoctorBn: finalQuestionsBn,
      questionsForDoctorEn: finalQuestionsEn,
      triage: auditResponse.triage
        ? {
            ...auditResponse.triage,
            urgency:
              auditResponse.triage.urgencyLevel === 'URGENT_ER'
                ? 'EMERGENCY'
                : auditResponse.triage.urgencyLevel,
            recommendedDepartmentBn:
              auditResponse.triage.recommendedSpecialistBn,
            recommendedDepartmentEn:
              auditResponse.triage.recommendedSpecialistEn,
            reasoningBn: auditResponse.verdictSummaryBn,
            reasoningEn: auditResponse.verdictSummaryEn,
            questionsForDoctorBn: finalQuestionsBn,
            questionsForDoctorEn: finalQuestionsEn,
          }
        : undefined,
      disclaimerBn:
        'সতর্কীকরণ: NirnoyDx ডিরেক্টরেট জেনারেল অব ড্রাগ অ্যাডমিনিস্ট্রেশন (DGDA) ও MedEx জেনেরিক তথ্যের ভিত্তিতে ঔষধ যাচাই করে। এটি রেজিস্টার্ড চিকিৎসকের বিকল্প নয়।',
      modelUsed: auditResponse.meta.modelUsed,
      timestamp: new Date().toISOString(),
    };

    if (
      !unifiedResponse.isIrrelevant &&
      isAnalyticsConsentAllowed(req, body as Record<string, unknown>)
    ) {
      const profileRec = (payload.profile || {}) as unknown as Record<
        string,
        unknown
      >;
      const division =
        typeof body.division === 'string'
          ? body.division
          : typeof profileRec.division === 'string'
            ? profileRec.division
            : typeof profileRec.city === 'string'
              ? profileRec.city
              : 'Dhaka';
      const areaName =
        typeof body.areaName === 'string'
          ? body.areaName
          : typeof profileRec.areaName === 'string'
            ? profileRec.areaName
            : division;
      const patientAge =
        typeof payload.profile?.age === 'number'
          ? payload.profile.age
          : undefined;
      const patientSex =
        typeof payload.profile?.gender === 'string'
          ? payload.profile.gender
          : undefined;

      const globalSafetyFlag =
        auditResponse.clinicalAlerts.length > 0
          ? auditResponse.clinicalAlerts[0]?.severity || 'CLINICAL_ALERT'
          : null;

      for (const item of auditResponse.auditedMedicines) {
        const prescribedBrand =
          item.dbPrescribed?.brandName ||
          item.prescribed?.brandNameRaw ||
          '';
        const dispensedBrand =
          item.dbDispensed?.brandName ||
          item.dispensed?.brandNameOnStrip ||
          prescribedBrand;
        const genericName =
          item.dbDispensed?.genericName ||
          item.dbPrescribed?.genericName ||
          item.prescribed?.genericHint ||
          item.dispensed?.genericNamePrintedOnStrip ||
          '';

        if (!prescribedBrand && !dispensedBrand && !genericName) {
          continue;
        }

        const itemFlagged =
          item.status === 'DOSAGE_MISMATCH' ||
          item.status === 'WRONG_DRUG_LASA' ||
          item.status === 'CLINICAL_CONTRAINDICATION' ||
          item.status === 'DUPLICATE_GENERIC';

        trackRxEvent({
          division,
          areaName,
          age: patientAge,
          sex: patientSex,
          genericName,
          prescribedBrand,
          dispensedBrand,
          hadSafetyFlag: itemFlagged || Boolean(globalSafetyFlag),
          safetyFlagType: itemFlagged ? item.status : globalSafetyFlag,
        });
      }
    }

    return NextResponse.json(unifiedResponse, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : 'Internal server error during medical verification.';

    return NextResponse.json(
      {
        error: `যাচাইকরণ প্রক্রিয়ায় ত্রুটি হয়েছে: ${message}`,
      },
      { status: 500 }
    );
  }
}
