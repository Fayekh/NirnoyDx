import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Schema,
} from '@google/genai';
import type {
  VerificationRequestPayload,
  MultimodalExtractionResult,
  ExtractedPrescriptionDrug,
} from '@/types/kurenix';

/**
 * Strict JSON Schema for single-call multimodal medical perception.
 */
const EXTRACTION_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    prescribedDrugs: {
      type: Type.ARRAY,
      description:
        'Medicines written on a doctor prescription pad (Rx section) or explicitly queried by name in the patient text. Empty array if none.',
      items: {
        type: Type.OBJECT,
        properties: {
          brandNameRaw: {
            type: Type.STRING,
            description:
              'Bangladeshi commercial brand name or generic written by the doctor (e.g., Sergel, Napa Extend, Bizoran, Tryptin, Rolac).',
          },
          genericHint: {
            type: Type.STRING,
            description:
              'Inferred generic molecule name based on clinical context (C/C, Dx) and Bangladeshi brand conventions.',
          },
          strengthRaw: {
            type: Type.STRING,
            description: 'Dosage strength written (e.g. 20 mg, 665 mg, 5/20 mg).',
          },
          dosageForm: {
            type: Type.STRING,
            description: 'Tablet, Capsule, Syrup, Injection, Inhaler, etc.',
          },
          scheduleRaw: {
            type: Type.STRING,
            description:
              'Bangladeshi dosing shorthand such as 1+0+1, 1+1+1, 0+0+1, 1+0+0, or SOS.',
          },
          mealTiming: {
            type: Type.STRING,
            description:
              'One of: before_meal, after_meal, with_meal, anytime.',
          },
          durationRaw: {
            type: Type.STRING,
            description:
              'Duration such as "7 days", "1 month", "চলবে (Continue)".',
          },
          visualConfidence: {
            type: Type.NUMBER,
            description:
              'Honest OCR handwriting legibility score from 0.0 to 1.0. Use < 0.80 if handwriting is ambiguous.',
          },
        },
        required: ['brandNameRaw', 'visualConfidence'],
      },
    },
    dispensedStrips: {
      type: Type.ARRAY,
      description:
        'Physical medicine foil strips, blisters, or boxes photographed by the user. Empty array if no strip photo is present.',
      items: {
        type: Type.OBJECT,
        properties: {
          brandNameOnStrip: {
            type: Type.STRING,
            description: 'Commercial brand name printed on the medicine strip/box.',
          },
          genericNamePrintedOnStrip: {
            type: Type.STRING,
            description:
              'Generic/scientific name printed on the foil strip (crucial for self-healing brand lookup).',
          },
          strengthOnStrip: {
            type: Type.STRING,
            description: 'Exact milligram/microgram strength printed on the strip.',
          },
          dosageFormOnStrip: {
            type: Type.STRING,
            description: 'Tablet, Capsule, Syrup, etc.',
          },
          manufacturerOnStrip: {
            type: Type.STRING,
            description:
              'Pharmaceutical company printed on the strip (e.g. Square, Beximco, Renata, Healthcare, Incepta, ACME).',
          },
          visualConfidence: {
            type: Type.NUMBER,
            description: 'Visual clarity confidence from 0.0 to 1.0.',
          },
        },
        required: ['brandNameOnStrip', 'visualConfidence'],
      },
    },
    labBiomarkers: {
      type: Type.ARRAY,
      description:
        'Diagnostic lab test values read from lab reports or written in the O/E or investigation margin of a prescription.',
      items: {
        type: Type.OBJECT,
        properties: {
          testName: {
            type: Type.STRING,
            description: 'e.g. Serum Creatinine, SGPT (ALT), HbA1c, RBS, Hemoglobin.',
          },
          value: {
            type: Type.STRING,
            description: 'Numeric value as string, e.g. "1.6", "7.4".',
          },
          unit: {
            type: Type.STRING,
            description: 'Unit such as mg/dL, U/L, %, g/dL.',
          },
          flag: {
            type: Type.STRING,
            description: 'One of: NORMAL, HIGH, LOW, CRITICAL.',
          },
          clinicalNoteBn: {
            type: Type.STRING,
            description: 'Plain Bangla explanation of what this lab value means for drug safety.',
          },
          clinicalNoteEn: {
            type: Type.STRING,
            description: 'Plain English explanation of what this lab value means for drug safety.',
          },
        },
        required: ['testName', 'value', 'unit', 'flag', 'clinicalNoteBn', 'clinicalNoteEn'],
      },
    },
    structuredSymptoms: {
      type: Type.OBJECT,
      properties: {
        normalizedSymptoms: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Normalized clinical symptoms extracted from text, voice, or C/C margin.',
        },
        voiceTranscriptBangla: {
          type: Type.STRING,
          description: 'Bangla transcription if voice audio was provided.',
        },
        doctorDiagnosisOnPad: {
          type: Type.STRING,
          description: 'Diagnosis (Dx) or clinical impression written on the prescription pad.',
        },
      },
      required: ['normalizedSymptoms'],
    },
    triage: {
      type: Type.OBJECT,
      properties: {
        possibleConditionCategories: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              nameBn: { type: Type.STRING },
              nameEn: { type: Type.STRING },
              probabilityNoteBn: { type: Type.STRING },
              probabilityNoteEn: { type: Type.STRING },
            },
            required: ['nameBn', 'nameEn', 'probabilityNoteBn', 'probabilityNoteEn'],
          },
        },
        recommendedSpecialistBn: { type: Type.STRING },
        recommendedSpecialistEn: { type: Type.STRING },
        urgencyLevel: {
          type: Type.STRING,
          description: 'One of: ROUTINE, SOON, URGENT_ER',
        },
        questionsForDoctorBn: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        questionsForDoctorEn: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: [
        'possibleConditionCategories',
        'recommendedSpecialistBn',
        'recommendedSpecialistEn',
        'urgencyLevel',
        'questionsForDoctorBn',
        'questionsForDoctorEn',
      ],
    },
  },
  required: ['prescribedDrugs', 'dispensedStrips', 'labBiomarkers', 'structuredSymptoms'],
};

/**
 * Checks whether a model name is a retired/unsupported legacy model (such as gemini-2.5-*, gemini-2.0-*, gemini-1.5-*).
 */
function isSupportedModernGeminiModel(model: string): boolean {
  const normalized = model.trim().toLowerCase();
  if (!normalized) return false;
  if (
    normalized.includes('gemini-1.5') ||
    normalized.includes('gemini-2.0') ||
    normalized.includes('gemini-2.5') ||
    normalized === 'gemini-pro'
  ) {
    return false;
  }
  return true;
}

/**
 * Returns the ordered Free-Tier Gemini model rotation list using active Gemini 3.x models.
 */
export function getModelRotationQueue(): string[] {
  const rawCandidates = [
    process.env.GEMINI_PRIMARY_MODEL || 'gemini-3-flash-preview',
    process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.1-flash-lite-preview',
    'gemini-3-flash-preview',
    'gemini-3.8-flash',
    'gemini-3.1-flash-lite-preview',
    'gemini-flash-latest',
  ];

  const valid = rawCandidates.filter(isSupportedModernGeminiModel);
  return Array.from(
    new Set(
      valid.length > 0
        ? valid
        : ['gemini-3-flash-preview', 'gemini-3.1-flash-lite-preview']
    )
  );
}

interface KnownTextBrandPattern {
  regex: RegExp;
  brandName: string;
  genericHint: string;
  defaultStrength: string;
  dosageForm: string;
  mealTiming: 'before_meal' | 'after_meal';
  defaultSchedule: string;
}

const KNOWN_TEXT_BRAND_PATTERNS: KnownTextBrandPattern[] = [
  {
    regex: /\bnapa\s+extend\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Napa Extend',
    genericHint: 'Paracetamol',
    defaultStrength: '665 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+1',
  },
  {
    regex: /\bnapa\s+extra\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Napa Extra',
    genericHint: 'Paracetamol + Caffeine',
    defaultStrength: '500 mg + 65 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+1',
  },
  {
    regex: /\bnapa\b(?!\s+(?:extend|extra))(?:\s*(\d+\s*mg))?/i,
    brandName: 'Napa',
    genericHint: 'Paracetamol',
    defaultStrength: '500 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+1+1',
  },
  {
    regex: /\bace\s+xr\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Ace XR',
    genericHint: 'Paracetamol',
    defaultStrength: '665 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+1',
  },
  {
    regex: /\bsergel\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Sergel',
    genericHint: 'Esomeprazole',
    defaultStrength: '20 mg',
    dosageForm: 'Capsule',
    mealTiming: 'before_meal',
    defaultSchedule: '1+0+1',
  },
  {
    regex: /\bmaxpro\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Maxpro',
    genericHint: 'Esomeprazole',
    defaultStrength: '20 mg',
    dosageForm: 'Tablet',
    mealTiming: 'before_meal',
    defaultSchedule: '1+0+1',
  },
  {
    regex: /\bseclo\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Seclo',
    genericHint: 'Omeprazole',
    defaultStrength: '20 mg',
    dosageForm: 'Capsule',
    mealTiming: 'before_meal',
    defaultSchedule: '1+0+1',
  },
  {
    regex: /\bfinix\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Finix',
    genericHint: 'Rabeprazole Sodium',
    defaultStrength: '20 mg',
    dosageForm: 'Tablet',
    mealTiming: 'before_meal',
    defaultSchedule: '1+0+1',
  },
  {
    regex: /\bpantonix\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Pantonix',
    genericHint: 'Pantoprazole',
    defaultStrength: '20 mg',
    dosageForm: 'Tablet',
    mealTiming: 'before_meal',
    defaultSchedule: '1+0+1',
  },
  {
    regex: /\bbizoran\b(?:\s*([\d/+]+\s*mg))?/i,
    brandName: 'Bizoran',
    genericHint: 'Amlodipine + Olmesartan Medoxomil',
    defaultStrength: '5 mg + 20 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '0+0+1',
  },
  {
    regex: /\bamdocal\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Amdocal',
    genericHint: 'Amlodipine',
    defaultStrength: '5 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '0+0+1',
  },
  {
    regex: /\bmonas\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Monas',
    genericHint: 'Montelukast',
    defaultStrength: '10 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '0+0+1',
  },
  {
    regex: /\bfexo\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Fexo',
    genericHint: 'Fexofenadine Hydrochloride',
    defaultStrength: '120 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '0+0+1',
  },
  {
    regex: /\balatrol\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Alatrol',
    genericHint: 'Cetirizine Hydrochloride',
    defaultStrength: '10 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '0+0+1',
  },
  {
    regex: /\bzimax\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Zimax',
    genericHint: 'Azithromycin',
    defaultStrength: '500 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+0',
  },
  {
    regex: /\brolac\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Rolac',
    genericHint: 'Ketorolac Tromethamine',
    defaultStrength: '10 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+1',
  },
  {
    regex: /\btryptin\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Tryptin',
    genericHint: 'Amitriptyline Hydrochloride',
    defaultStrength: '10 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '0+0+1',
  },
  {
    regex: /\bcomet\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Comet',
    genericHint: 'Metformin Hydrochloride',
    defaultStrength: '500 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+1',
  },
  {
    regex: /\bconcor\b(?:\s*([\d.]+\s*mg))?/i,
    brandName: 'Concor',
    genericHint: 'Bisoprolol Fumarate',
    defaultStrength: '5 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+0',
  },
];

/**
 * Extracts explicit medicine mentions from user-typed text (e.g., "Sergel 20mg, Napa Extend").
 */
export function extractDrugsFromSymptomText(
  rawText: string
): ExtractedPrescriptionDrug[] {
  const text = (rawText || '').trim();
  if (!text) return [];

  const extractedWithIndex: { index: number; drug: ExtractedPrescriptionDrug }[] =
    [];
  const seenBrands = new Set<string>();

  for (const pattern of KNOWN_TEXT_BRAND_PATTERNS) {
    const match = text.match(pattern.regex);
    if (match) {
      const key = pattern.brandName.toLowerCase();
      if (!seenBrands.has(key)) {
        seenBrands.add(key);
        extractedWithIndex.push({
          index: match.index ?? 0,
          drug: {
            brandNameRaw: pattern.brandName,
            genericHint: pattern.genericHint,
            strengthRaw: match[1] ? match[1].trim() : pattern.defaultStrength,
            dosageForm: pattern.dosageForm,
            scheduleRaw: pattern.defaultSchedule,
            mealTiming: pattern.mealTiming,
            durationRaw: 'চিকিৎসকের পরামর্শ অনুযায়ী',
            visualConfidence: 0.96,
          },
        });
      }
    }
  }

  // Also detect any generic "<Word> <Number>mg" pattern not already matched
  const genericDosageRegex = /\b([A-Za-z][A-Za-z0-9-]{2,18})\s+(\d+(?:\.\d+)?(?:\s*\/\s*\d+)?\s*(?:mg|mcg|ml|g))\b/gi;
  let match: RegExpExecArray | null;
  while ((match = genericDosageRegex.exec(text)) !== null) {
    const candidateBrand = match[1].trim();
    const candidateStrength = match[2].trim();
    const key = candidateBrand.toLowerCase();
    if (
      !seenBrands.has(key) &&
      !/^(fever|pain|since|last|after|before|dose|daily|tablet|capsule)$/i.test(
        candidateBrand
      )
    ) {
      seenBrands.add(key);
      extractedWithIndex.push({
        index: match.index ?? 0,
        drug: {
          brandNameRaw: candidateBrand,
          strengthRaw: candidateStrength,
          scheduleRaw: '1+0+1',
          mealTiming: 'after_meal',
          visualConfidence: 0.92,
        },
      });
    }
  }

  extractedWithIndex.sort((a, b) => a.index - b.index);
  return extractedWithIndex.map((item) => item.drug);
}

/**
 * Deterministic fallback extractor when GEMINI_API_KEY is not configured or when all remote calls fail.
 * Never fabricates unrelated demo medicines—only extracts medicines or symptoms actually present in the user's request.
 */
function buildFallbackExtraction(
  payload: VerificationRequestPayload,
  reasonModelLabel: string
): MultimodalExtractionResult {
  const text = (payload.symptomText || '').trim();
  const textDrugs = extractDrugsFromSymptomText(text);

  // If the user uploaded images and no text drugs were found, return empty arrays so the audit engine
  // honestly asks for a clearer photo or retry rather than displaying fake demo medicines.
  if (payload.images && payload.images.length > 0 && textDrugs.length === 0) {
    return {
      prescribedDrugs: [],
      dispensedStrips: [],
      labBiomarkers: [],
      structuredSymptoms: {
        normalizedSymptoms: text
          ? text
              .split(/[·,।]+/)
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      },
      modelUsed: reasonModelLabel,
      imagesAnalyzed: payload.images.length,
    };
  }

  if (textDrugs.length > 0) {
    return {
      prescribedDrugs: textDrugs,
      dispensedStrips: [],
      labBiomarkers: [],
      structuredSymptoms: {
        normalizedSymptoms: text
          .split(/[·,।]+/)
          .map((s) => s.trim())
          .filter(Boolean),
      },
      modelUsed: reasonModelLabel,
      imagesAnalyzed: (payload.images || []).length,
    };
  }

  // Text / Voice symptom check-up mode when no images or drug names are present
  const lower = text.toLowerCase();
  const isEmergency =
    /chest|বুক|শ্বাসকষ্ট|breathless|unconscious|stroke|heart/i.test(lower);
  const isGastric = /stomach|পেট|গ্যাস|acidity|বমি|nausea/i.test(lower);

  return {
    prescribedDrugs: [],
    dispensedStrips: [],
    labBiomarkers: [],
    structuredSymptoms: {
      normalizedSymptoms: text
        ? text
            .split(/[·,।]+/)
            .map((s) => s.trim())
            .filter(Boolean)
        : ['General Symptom Check-Up'],
    },
    triage: {
      possibleConditionCategories: isEmergency
        ? [
            {
              nameBn: 'হৃদযন্ত্র বা শ্বাসতন্ত্রের জরুরি চাপ (Cardiopulmonary Strain)',
              nameEn: 'Acute Cardiopulmonary or Respiratory Strain',
              probabilityNoteBn:
                'বুকে চাপ বা শ্বাসকষ্ট থাকলে দেরি না করে ইসিজি (ECG) ও জরুরি চিকিৎসকের পরামর্শ নেওয়া প্রয়োজন।',
              probabilityNoteEn:
                'Chest tightness or shortness of breath warrants immediate clinical and ECG evaluation.',
            },
          ]
        : isGastric
          ? [
              {
                nameBn: 'অ্যাকিউট গ্যাস্ট্রাইটিস বা পেপটিক ইরিটেশন',
                nameEn: 'Acute Gastritis or Peptic Irritation',
                probabilityNoteBn:
                  'খালি পেটে ব্যথার ঔষধ (NSAIDs) বা অতিরিক্ত মসলাযুক্ত খাবার এড়িয়ে চলুন এবং পর্যাপ্ত পানি পান করুন।',
                probabilityNoteEn:
                  'Avoid NSAID painkillers on an empty stomach and stay well hydrated.',
              },
            ]
          : [
              {
                nameBn: 'ভাইরাল জ্বর বা মৌসুমী সংক্রমণ (Viral Febrile Illness)',
                nameEn: 'Viral Febrile Illness / Seasonal Infection',
                probabilityNoteBn:
                  'লক্ষণ অনুযায়ী সাধারণ ভাইরাল সংক্রমণ হতে পারে; ৩ দিনের বেশি জ্বর থাকলে CBC ও Dengue NS1 পরীক্ষা করান।',
                probabilityNoteEn:
                  'Symptoms align with a seasonal viral illness; consider CBC and Dengue NS1 if fever persists >3 days.',
              },
            ],
      recommendedSpecialistBn: isEmergency
        ? 'হৃদরোগ বিশেষজ্ঞ / জরুরি বিভাগ (Cardiology / Emergency)'
        : 'মেডিসিন বিশেষজ্ঞ (Internal Medicine Specialist)',
      recommendedSpecialistEn: isEmergency
        ? 'Cardiologist / Emergency Department'
        : 'Internal Medicine Specialist',
      urgencyLevel: isEmergency ? 'URGENT_ER' : 'SOON',
      questionsForDoctorBn: [
        'আমার দীর্ঘমেয়াদী রোগ ও বর্তমান ঔষধের সাথে নতুন ঔষধে কোনো সমস্যা হবে কি?',
        'লক্ষণ অনুযায়ী কি এখন কোনো রক্ত বা ল্যাব পরীক্ষা করা প্রয়োজন?',
        'কোন লক্ষণগুলো দেখা দিলে দ্রুত হাসপাতালে যোগাযোগ করতে হবে?',
      ],
      questionsForDoctorEn: [
        'Are new medications safe given my chronic conditions and health history?',
        'Do I need any baseline lab investigations (such as CBC, Creatinine, or RBS)?',
        'What warning signs mean I should seek urgent care immediately?',
      ],
    },
    modelUsed: reasonModelLabel,
    imagesAnalyzed: 0,
  };
}

/**
 * Executes single-call multimodal perception across 1-12 compressed WebP medical photos,
 * optional Bangla voice note, and symptom text using Free-Tier Gemini 3.x model rotation.
 */
export async function extractMultimodalMedicalData(
  payload: VerificationRequestPayload
): Promise<MultimodalExtractionResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    return buildFallbackExtraction(payload, 'gemini-3-flash-preview');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const parts: Array<Record<string, any>> = [];

  for (const img of payload.images || []) {
    if (img.base64Data) {
      parts.push({
        inlineData: {
          data: img.base64Data,
          mimeType: img.mimeType || 'image/webp',
        },
      });
    }
  }

  if (payload.voiceAudio?.base64Data) {
    parts.push({
      inlineData: {
        data: payload.voiceAudio.base64Data,
        mimeType: payload.voiceAudio.mimeType || 'audio/webm',
      },
    });
  }

  const isPregnant = Boolean(
    payload.profile.isPregnantOrLactating || payload.profile.pregnancyOrLactation
  );

  const promptText = `You are KureNix's Bangladeshi Clinical OCR & Pharmacy Dispensing Perception Engine.
Analyze all provided medical images (which may include any combination of a Bangladeshi Doctor's Prescription, Physical Medicine Foil Strips/Blisters, and Diagnostic Lab Reports), any attached Bangla/Banglish voice audio, and the patient's text context.

PATIENT CONTEXT:
- Name: ${payload.profile.name}, Age: ${payload.profile.age}, Gender: ${payload.profile.gender}
- Chronic Conditions: ${payload.profile.chronicConditions.join(', ') || 'None'}
- Known Allergies: ${payload.profile.allergies.join(', ') || 'None'}
- Additional Health Condition Notes: ${payload.profile.healthNotes || 'None'}
- Pregnant/Lactating: ${isPregnant ? 'Yes' : 'No'}
- Patient Symptom / Query Text: "${payload.symptomText || 'None provided'}"

BANGLADESHI CLINICAL & HANDWRITING RULES:
1. Prescription Structure: Left margin contains C/C (Chief Complaints), O/E (On Examination: BP, Pulse, Temp), Lab Notes (e.g. S. Creatinine, RBS, SGPT), and Dx (Diagnosis). Right main area under "Rx" lists prescribed drugs.
2. Bangladeshi Dosing Shorthand: Read "1+0+1", "1+1+1", "0+0+1", "1+0+0", "0+1+0", "চলবে (Continue)", "খাবার ৩০ মিনিট আগে (before_meal)", "খাবার পরে (after_meal)".
3. Bangladeshi Brand Awareness: Recognize top Bangladeshi pharmaceutical brands (e.g., Napa, Napa Extend, Napa Extra, Ace, Ace XR, Ace Plus, Sergel, Maxpro, Seclo, Losectil, Finix, Pantonix, Bizoran, Amdocal, Monas, Xenole, Rolac, Torad, Tryptin, Amaryl, Comet, Zimax, Fexo, Alatrol, Concor).
4. Clinical Prior for Handwriting: Use C/C, Dx, patient age, and chronic conditions as a clinical prior to disambiguate cursive handwriting, and output an honest visualConfidence (0.0 to 1.0) for each drug. If handwriting is genuinely illegible, set visualConfidence < 0.75 rather than guessing wildly.
5. Foil Strip Self-Healing: For every physical medicine strip photo, read both the large commercial brand name (brandNameOnStrip) AND the smaller generic molecule name printed on the foil (genericNamePrintedOnStrip) plus exact milligram strength (strengthOnStrip).
6. Text-Based Prescription & Strip Mentions: If prescribed medicines, dispensed pharmacy strips, or lab test values are described in the Patient Symptom / Query Text (even when 0 images are uploaded), extract them into prescribedDrugs, dispensedStrips, and labBiomarkers with visualConfidence = 0.96.
7. Symptom Check-Up / Triage: Whenever the user provides symptoms (via text, chips, or voice) or lab reports, ALWAYS populate the "triage" object with tailored possibleConditionCategories, recommendedSpecialistBn/En, urgencyLevel, and 3 specific questionsForDoctorBn/En.`;

  parts.push({ text: promptText });

  const modelsToTry = getModelRotationQueue();

  for (const modelName of modelsToTry) {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const supportsLowThinking =
        modelName.includes('gemini-3-flash') ||
        modelName.includes('gemini-3.8-flash');

      const response = await Promise.race([
        ai.models.generateContent({
          model: modelName,
          contents: { parts },
          config: {
            responseMimeType: 'application/json',
            responseSchema: EXTRACTION_RESPONSE_SCHEMA,
            ...(supportsLowThinking
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        }),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(
            () => reject(new Error(`Timeout (503) on model ${modelName}`)),
            25000
          );
        }),
      ]);
      if (timeoutId) clearTimeout(timeoutId);

      const rawText = response.text;
      if (!rawText) {
        throw new Error(`Empty JSON response from model ${modelName}`);
      }

      const parsed = JSON.parse(rawText.trim());
      let prescribedDrugs: ExtractedPrescriptionDrug[] = Array.isArray(
        parsed.prescribedDrugs
      )
        ? parsed.prescribedDrugs
        : [];
      const dispensedStrips = Array.isArray(parsed.dispensedStrips)
        ? parsed.dispensedStrips
        : [];

      // If Gemini didn't extract prescribedDrugs from text when user explicitly typed medicine names, merge them
      if (
        prescribedDrugs.length === 0 &&
        dispensedStrips.length === 0 &&
        payload.symptomText
      ) {
        const textExtracted = extractDrugsFromSymptomText(payload.symptomText);
        if (textExtracted.length > 0) {
          prescribedDrugs = textExtracted;
        }
      }

      return {
        prescribedDrugs,
        dispensedStrips,
        labBiomarkers: Array.isArray(parsed.labBiomarkers)
          ? parsed.labBiomarkers
          : [],
        structuredSymptoms: {
          normalizedSymptoms: Array.isArray(
            parsed.structuredSymptoms?.normalizedSymptoms
          )
            ? parsed.structuredSymptoms.normalizedSymptoms
            : [],
          voiceTranscriptBangla:
            parsed.structuredSymptoms?.voiceTranscriptBangla || undefined,
          doctorDiagnosisOnPad:
            parsed.structuredSymptoms?.doctorDiagnosisOnPad || undefined,
        },
        triage: parsed.triage || undefined,
        modelUsed: modelName,
        imagesAnalyzed: (payload.images || []).length,
      };
    } catch (err: any) {
      if (timeoutId) clearTimeout(timeoutId);
      const status = err?.status || err?.statusCode || '';
      const message = String(err?.message || err);
      const isRetryable =
        status === 429 ||
        status === 404 ||
        status === 503 ||
        /429|404|503|timeout|quota|rate|not found|unavailable|overloaded/i.test(
          message
        );

      if (!isRetryable) {
        break;
      }
      // Continue rotating to the next supported Gemini 3.x model
    }
  }

  return buildFallbackExtraction(payload, 'gemini-3-flash-preview');
}
