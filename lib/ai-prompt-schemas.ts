import { Type, type Schema } from '@google/genai';

export type UiLanguage = 'en' | 'bn';

export function resolveUiLanguage(
  uiLang?: string | null,
  fallbackLanguage?: string | null
): UiLanguage {
  if (uiLang === 'bn') return 'bn';
  if (uiLang === 'en') return 'en';
  return fallbackLanguage === 'bn' ? 'bn' : 'en';
}

/**
 * Builds a single-language structured JSON schema for `/api/clinical-triage`.
 * Patient-facing strings (`question`, `label`, `finding`, `summary`) are generated
 * ONLY in `uiLang` to cut output tokens roughly in half, while Doctor Case Sheet
 * fields (`chiefComplaints`, `clinicalObservationEn`, `doctorDiagnosisOnPad`,
 * `hpiClinicalProseOverride`) remain in standard clinical English.
 */
export function buildClinicalStepSchema(uiLang: UiLanguage): Schema {
  const langName =
    uiLang === 'bn'
      ? 'natural patient-friendly Bangla (বাংলা)'
      : 'plain patient-friendly English';

  return {
    type: Type.OBJECT,
    properties: {
      isComplete: { type: Type.BOOLEAN },
      redFlagShortCircuit: { type: Type.BOOLEAN },
      isIrrelevantPhoto: { type: Type.BOOLEAN },
      inputStatus: {
        type: Type.STRING,
        description:
          'Strictly one of: "VALID" (contains a medical symptom, affected body part, test report, prescription, or valid text/voice symptom input) or "IRRELEVANT" (ALL uploaded photos are non-medical such as selfies, group photos, scenery, random objects, or blank pages AND no medical text/voice was given).',
      },
      skippedPhotoCount: {
        type: Type.INTEGER,
        description:
          'Number of uploaded non-medical photos ignored when at least one valid medical photo or symptom input was also provided. 0 if all photos were relevant or none were uploaded.',
      },
      userMessageEn: {
        type: Type.STRING,
        description:
          'Short plain English message explaining what to upload if inputStatus is IRRELEVANT. Empty string if VALID.',
      },
      userMessageBn: {
        type: Type.STRING,
        description:
          'Short natural Bangla (বাংলা) message explaining what to upload if inputStatus is IRRELEVANT. Empty string if VALID.',
      },
      extractedPrescriptionMedicines: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      doctorDiagnosisOnPad: {
        type: Type.STRING,
        description: 'Diagnosis written on prescription pad in standard clinical English.',
      },
      chiefComplaints: {
        type: Type.ARRAY,
        description: 'Top 2-3 main complaints in standard clinical English for the Doctor Case Sheet.',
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
            finding: {
              type: Type.STRING,
              description: `Patient-facing visual finding written ONLY in ${langName}.`,
            },
            clinicalObservationEn: {
              type: Type.STRING,
              description: 'Objective clinical observation in standard medical English for the Doctor Case Sheet.',
            },
          },
          required: ['source', 'finding', 'clinicalObservationEn'],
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
            summary: {
              type: Type.STRING,
              description: `Short patient-facing lab summary written ONLY in ${langName}.`,
            },
          },
          required: ['testName', 'value', 'unit', 'flag', 'summary'],
        },
      },
      nextQuestions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            question: {
              type: Type.STRING,
              description: `Short patient-facing follow-up question written ONLY in ${langName}.`,
            },
            targetField: { type: Type.STRING },
            targetTier: { type: Type.STRING },
            options: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: {
                    type: Type.STRING,
                    description: `Tap-chip option label written ONLY in ${langName}.`,
                  },
                  value: {
                    type: Type.STRING,
                    description: 'Concise canonical English value for clinical tracking.',
                  },
                },
                required: ['label', 'value'],
              },
            },
            allowCustomText: { type: Type.BOOLEAN },
          },
          required: [
            'id',
            'question',
            'targetField',
            'targetTier',
            'options',
            'allowCustomText',
          ],
        },
      },
      hpiClinicalProseOverride: {
        type: Type.STRING,
        description: 'Optional HPI clinical prose in standard medical English for the printable Doctor Case Sheet.',
      },
      suspectedConditionGroup: {
        type: Type.STRING,
        description:
          'Coarse clinical bucket for anonymized trends. Choose strictly one of: "Viral Fever / Infection", "Gastric / Acid Reflux", "Respiratory / Asthma", "Skin Allergy / Infection", "Heart / BP Related", "Urinary / Kidney", "Other".',
      },
      symptomPeakTime: {
        type: Type.STRING,
        description:
          'When the patient explicitly stated symptoms occur or worsen. Choose strictly one of: "Morning", "Afternoon", "Evening", "Night", "Continuous", "Unspecified". NEVER guess from current clock time; use "Unspecified" if not mentioned.',
      },
      onsetBucket: {
        type: Type.STRING,
        description:
          'How long the patient stated symptoms have lasted. Choose strictly one of: "<24h", "1-3d", "4-7d", ">7d", "Unknown".',
      },
      usedProfileContext: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          'Exact saved profile items from PATIENT CONTEXT (chronic conditions, allergies, daily medicines, saved lab notes, or pregnancy) that directly informed your safety warnings, triage urgency, or personalized guidance. Leave empty if none applied.',
      },
      questionsForDoctorEn: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          '2-4 practical, patient-specific questions to ask the doctor in plain English. MUST be empty array [] if inputStatus is IRRELEVANT.',
      },
      questionsForDoctorBn: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          'Same 2-4 practical, patient-specific questions to ask the doctor translated into natural, clear Bangla (বাংলা script, Nikosh-friendly — NEVER English). MUST be empty array [] if inputStatus is IRRELEVANT.',
      },
    },
    required: ['isComplete', 'redFlagShortCircuit', 'chiefComplaints'],
  };
}

/**
 * Builds a single-language structured JSON schema for `/api/verify` (`lib/gemini-extractor.ts`).
 * Generates patient-facing notes (`clinicalNote`, `name`, `probabilityNote`,
 * `recommendedSpecialist`, `questionsForDoctor`) ONLY in `uiLang`.
 * When `extractOnly` is true (Medicines tab prescription-to-list), omits `labBiomarkers`
 * and `triage` for even faster responses.
 */
export function buildExtractionResponseSchema(
  uiLang: UiLanguage,
  extractOnly = false
): Schema {
  const langName =
    uiLang === 'bn'
      ? 'natural patient-friendly Bangla (বাংলা)'
      : 'plain patient-friendly English';

  const baseProperties: Record<string, Schema> = {
    prescribedDrugs: {
      type: Type.ARRAY,
      description:
        'Medicines written on a doctor prescription pad (Rx section) or explicitly named in patient text. Empty array if none.',
      items: {
        type: Type.OBJECT,
        properties: {
          brandNameRaw: {
            type: Type.STRING,
            description:
              'DGDA-registered Bangladeshi commercial brand name or generic written by the doctor. Never guess Western brands.',
          },
          genericHint: {
            type: Type.STRING,
            description:
              'Inferred generic molecule name from clinical context and Bangladeshi brand conventions.',
          },
          strengthRaw: {
            type: Type.STRING,
            description: 'Dosage strength written (e.g. 20 mg, 665 mg, 5/20 mg).',
          },
          dosageForm: {
            type: Type.STRING,
            description: 'Tablet, Capsule, Syrup, Suspension, Injection, Inhaler, etc.',
          },
          scheduleRaw: {
            type: Type.STRING,
            description:
              'Normalized Bangladeshi dosing shorthand in ASCII digits (1+0+1, 1+1+1, 0+0+1, 1+0+0, 0+1+0, SOS).',
          },
          mealTiming: {
            type: Type.STRING,
            description: 'One of: before_meal, after_meal, with_meal, anytime.',
          },
          durationRaw: {
            type: Type.STRING,
            description: 'Normalized duration (e.g. 7 days, 1 month, চলবে (Continue)).',
          },
          visualConfidence: {
            type: Type.NUMBER,
            description: 'Honest legibility score 0.0 to 1.0 (< 0.80 if ambiguous).',
          },
          isCutOrUnclear: {
            type: Type.BOOLEAN,
            description: 'True if medicine name or strength is cut off, smudged, or illegible.',
          },
        },
        required: ['brandNameRaw', 'visualConfidence'],
      },
    },
    dispensedStrips: {
      type: Type.ARRAY,
      description:
        'Physical medicine foil strips, blisters, or boxes photographed. Empty array if none.',
      items: {
        type: Type.OBJECT,
        properties: {
          brandNameOnStrip: {
            type: Type.STRING,
            description: 'Commercial brand name printed on the strip/box.',
          },
          genericNamePrintedOnStrip: {
            type: Type.STRING,
            description: 'Generic/scientific name printed on the foil strip.',
          },
          strengthOnStrip: {
            type: Type.STRING,
            description: 'Exact strength printed on the strip.',
          },
          dosageFormOnStrip: {
            type: Type.STRING,
            description: 'Tablet, Capsule, Syrup, etc.',
          },
          manufacturerOnStrip: {
            type: Type.STRING,
            description: 'Pharmaceutical company printed on the strip.',
          },
          visualConfidence: {
            type: Type.NUMBER,
            description: 'Visual clarity confidence 0.0 to 1.0 (< 0.80 if half-cut or blurry).',
          },
          isCutOrUnclear: {
            type: Type.BOOLEAN,
            description: 'True if foil strip is cut in half or obscured by glare.',
          },
        },
        required: ['brandNameOnStrip', 'visualConfidence'],
      },
    },
    isIrrelevantPhoto: {
      type: Type.BOOLEAN,
      description:
        'True ONLY if uploaded image(s) contain no prescription, medicine strip, medical report, or physical symptom AND no valid medicine/symptom text was provided.',
    },
    inputStatus: {
      type: Type.STRING,
      description:
        'Strictly one of: "VALID" (prescription, medicine strip/box, lab report, or typed/spoken medicine names), "WRONG_TAB_SYMPTOM" (uploaded photo shows ONLY a physical symptom like rash, wound, swelling, or redness with NO prescription/medicine strip/medicine names), or "IRRELEVANT" (ALL uploaded photos are non-medical like selfies, group photos, scenery, random objects, or blank pages AND no valid medicine/symptom text was provided).',
    },
    skippedPhotoCount: {
      type: Type.INTEGER,
      description:
        'Number of accidental non-medical photos ignored when another valid medical photo or text was also present. 0 if none skipped.',
    },
    userMessageEn: {
      type: Type.STRING,
      description:
        'Short plain English guidance message when inputStatus is IRRELEVANT or WRONG_TAB_SYMPTOM. Empty string when VALID.',
    },
    userMessageBn: {
      type: Type.STRING,
      description:
        'Short natural Bangla (বাংলা script) guidance message when inputStatus is IRRELEVANT or WRONG_TAB_SYMPTOM. Empty string when VALID.',
    },
    structuredSymptoms: {
      type: Type.OBJECT,
      properties: {
        normalizedSymptoms: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        voiceTranscriptBangla: { type: Type.STRING },
        doctorDiagnosisOnPad: { type: Type.STRING },
      },
      required: ['normalizedSymptoms'],
    },
  };

  if (extractOnly) {
    return {
      type: Type.OBJECT,
      properties: baseProperties,
      required: ['prescribedDrugs', 'dispensedStrips', 'structuredSymptoms'],
    };
  }

  return {
    type: Type.OBJECT,
    properties: {
      ...baseProperties,
      labBiomarkers: {
        type: Type.ARRAY,
        description:
          'Diagnostic lab test values read from lab reports or prescription margin.',
        items: {
          type: Type.OBJECT,
          properties: {
            testName: { type: Type.STRING },
            value: { type: Type.STRING },
            unit: { type: Type.STRING },
            flag: {
              type: Type.STRING,
              description: 'One of: NORMAL, HIGH, LOW, CRITICAL.',
            },
            clinicalNote: {
              type: Type.STRING,
              description: `Plain drug-safety explanation written ONLY in ${langName}.`,
            },
          },
          required: ['testName', 'value', 'unit', 'flag', 'clinicalNote'],
        },
      },
      triage: {
        type: Type.OBJECT,
        properties: {
          possibleConditionCategories: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: {
                  type: Type.STRING,
                  description: `Condition category written ONLY in ${langName}.`,
                },
                probabilityNote: {
                  type: Type.STRING,
                  description: `Short explanation written ONLY in ${langName}.`,
                },
              },
              required: ['name', 'probabilityNote'],
            },
          },
          recommendedSpecialist: {
            type: Type.STRING,
            description: `Recommended specialist written ONLY in ${langName}.`,
          },
          urgencyLevel: {
            type: Type.STRING,
            description: 'One of: ROUTINE, SOON, URGENT_ER.',
          },
          questionsForDoctor: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: `2-3 practical questions for the doctor written ONLY in ${langName}. Empty array if inputStatus is not VALID.`,
          },
          questionsForDoctorEn: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              '2-4 practical questions for the doctor in plain English. Empty array if inputStatus is not VALID.',
          },
          questionsForDoctorBn: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              'Same 2-4 practical questions for the doctor in natural Bangla (বাংলা script — NEVER English). Empty array if inputStatus is not VALID.',
          },
        },
        required: [
          'possibleConditionCategories',
          'recommendedSpecialist',
          'urgencyLevel',
          'questionsForDoctor',
        ],
      },
      questionsForDoctorEn: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          '2-4 practical medicine/safety questions for the doctor in plain English whenever inputStatus is VALID (even when checking prescriptions, strips, or typed medicine names without symptoms). MUST be empty array [] if inputStatus is IRRELEVANT or WRONG_TAB_SYMPTOM.',
      },
      questionsForDoctorBn: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          'Same 2-4 practical medicine/safety questions for the doctor in natural, clear Bangla (বাংলা script, Nikosh-friendly — NEVER untranslated English). MUST be empty array [] if inputStatus is IRRELEVANT or WRONG_TAB_SYMPTOM.',
      },
      usedProfileContext: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          'Exact saved profile items (chronic conditions, allergies, daily medicines, saved lab notes, or pregnancy) that directly informed any safety flag or clinical note. Empty array if none.',
      },
    },
    required: [
      'prescribedDrugs',
      'dispensedStrips',
      'labBiomarkers',
      'structuredSymptoms',
    ],
  };
}
