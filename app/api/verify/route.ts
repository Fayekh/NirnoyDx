import { NextRequest, NextResponse } from 'next/server';
import { extractMultimodalMedicalData } from '@/lib/gemini-extractor';
import { runDeterministicClinicalAudit } from '@/lib/clinical-audit-engine';
import { sanitizeClinicalText } from '@/lib/medex-normalizer';
import {
  validateCombinedPayloadSize,
  FILE_TOO_LARGE_MESSAGE_EN,
} from '@/lib/media-preprocessor';
import type { VerificationRequestPayload } from '@/types/kurenix';
import type {
  ClinicalAuditResponse,
  DispensingAuditItem,
  VerificationStatus,
} from '@/types/medical';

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

    if (rawImages.length === 0 && !voiceAudio?.base64Data && !symptomText) {
      return NextResponse.json(
        {
          error:
            'যাচাই করার জন্য অন্তত একটি ছবি, ভয়েস নোট অথবা লক্ষণ লিখুন (Please provide at least one image, voice note, or symptom description).',
        },
        { status: 400 }
      );
    }

    const payload: VerificationRequestPayload = {
      profile,
      images: rawImages.map((img: any) => ({
        base64Data: img.base64Data || '',
        mimeType: img.mimeType || 'image/webp',
      })),
      voiceAudio,
      symptomText: symptomText || undefined,
      language: body.language === 'en' ? 'en' : 'bn',
    };

    const extraction = await extractMultimodalMedicalData(payload, 'medium');
    const auditResponse = await runDeterministicClinicalAudit(
      extraction,
      payload.profile
    );

    auditResponse.meta.processingTimeMs = Math.max(
      auditResponse.meta.processingTimeMs,
      Date.now() - requestStart
    );

    // Map to ClinicalAuditResponse shape as well so all UI components work seamlessly
    const auditItems: DispensingAuditItem[] = auditResponse.auditedMedicines.map(
      (item) => {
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
          estimatedUnitPriceBdt: unitPriceNum,
        };
      }
    );

    const defaultQuestionsBn = [
      'এই ঔষধগুলো কি খাবারের আগে না পরে খাবো?',
      'আমার শারীরিক অবস্থার সাথে এই ঔষধের মাত্রা কি সম্পূর্ণ নিরাপদ?',
      'কত দিন পর ফলো-আপ চেকআপে আসবো?',
    ];
    const defaultQuestionsEn = [
      'Should I take these medicines before or after meals?',
      'Is this dosage safe given my clinical history?',
      'When should I return for a follow-up check?',
    ];

    const unifiedResponse: ClinicalAuditResponse = {
      ...auditResponse,
      isIrrelevantPhoto: auditResponse.isIrrelevantPhoto,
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
      overallTitleBn: sanitizeClinicalText(auditResponse.verdictTitleBn),
      overallTitleEn: sanitizeClinicalText(auditResponse.verdictTitleEn),
      overallSummaryBn: sanitizeClinicalText(auditResponse.verdictSummaryBn),
      overallSummaryEn: sanitizeClinicalText(auditResponse.verdictSummaryEn),
      patientSummaryBn: sanitizeClinicalText(auditResponse.verdictSummaryBn),
      patientSummaryEn: sanitizeClinicalText(auditResponse.verdictSummaryEn),
      patientContextUsed: payload.profile,
      auditItems,
      auditedMedicines: auditItems,
      labSummary: auditResponse.labFindings.map((l) => ({
        testName: sanitizeClinicalText(l.testName),
        valueText: `${l.value} ${l.unit}`.trim(),
        status: l.flag,
        noteBn: sanitizeClinicalText(l.clinicalNoteBn),
        noteEn: sanitizeClinicalText(l.clinicalNoteEn),
      })),
      questionsForDoctor: (
        (payload.language === 'bn'
          ? auditResponse.triage?.questionsForDoctorBn
          : auditResponse.triage?.questionsForDoctorEn) ||
        auditResponse.triage?.questionsForDoctorBn ||
        (payload.language === 'bn' ? defaultQuestionsBn : defaultQuestionsEn)
      ).map((q) => sanitizeClinicalText(q)),
      questionsForDoctorBn: (
        auditResponse.triage?.questionsForDoctorBn || defaultQuestionsBn
      ).map((q) => sanitizeClinicalText(q)),
      questionsForDoctorEn: (
        auditResponse.triage?.questionsForDoctorEn || defaultQuestionsEn
      ).map((q) => sanitizeClinicalText(q)),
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
          }
        : undefined,
      disclaimerBn:
        'সতর্কীকরণ: NirnoyMed ডিরেক্টরেট জেনারেল অব ড্রাগ অ্যাডমিনিস্ট্রেশন (DGDA) ও MedEx জেনেরিক তথ্যের ভিত্তিতে ঔষধ যাচাই করে। এটি রেজিস্টার্ড চিকিৎসকের বিকল্প নয়।',
      modelUsed: auditResponse.meta.modelUsed,
      timestamp: new Date().toISOString(),
    };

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
