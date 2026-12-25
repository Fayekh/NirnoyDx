import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { extractMultimodalMedicalData } from '@/lib/gemini-extractor';
import { runDeterministicClinicalAudit } from '@/lib/clinical-audit-engine';
import { resolveBangladeshiMedicine } from '@/lib/supabase-medicine-resolver';
import { sanitizeClinicalText } from '@/lib/medex-normalizer';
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

    if (rawImages.length === 0 && !voiceAudio?.base64Data && !symptomText) {
      return NextResponse.json(
        {
          error:
            'যাচাই করার জন্য অন্তত একটি ছবি, ভয়েস নোট অথবা লক্ষণ লিখুন (Please provide at least one image, voice note, or symptom description).',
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
          usedProfileContext: Array.from(
            new Set([
              ...auditResponse.clinicalAlerts
                .map((a) => a.matchedProfileFact)
                .filter((f): f is string => Boolean(f)),
              ...(auditResponse.usedProfileContext || []),
            ])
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
      usedProfileContext: auditResponse.usedProfileContext,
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

    if (
      !auditResponse.isIrrelevantPhoto &&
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
