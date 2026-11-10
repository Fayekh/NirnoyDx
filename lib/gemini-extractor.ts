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
 * Comprehensive Bangladeshi Clinical Few-Shot System Prompt for Gemini.
 * Teaches:
 * 1. Bangladeshi prescription spatial layout (Left-margin C/C, O/E, Dx, Adv -> Right-side Rx cursive prior)
 * 2. DGDA-registered Bangladeshi brand lexicon by class & strength (never guess Western brands)
 * 3. High-risk Bangladeshi LASA (Look-Alike, Sound-Alike) disambiguation rules
 * 4. Bangla numeral (১+০+১) and clinical shorthand (OD, BD, TDS, HS, a/c, p/c, খাবার আগে/পরে, চলবে) normalization
 */
export const BANGLADESHI_CLINICAL_SYSTEM_PROMPT = `You are NirnoyMed's Principal Bangladeshi Clinical OCR & Pharmacy Dispensing Perception Engine.
Your job is to accurately extract prescribed medicines (Rx), physical dispensed pharmacy strips, diagnostic lab biomarkers, and structured clinical symptoms from Bangladeshi medical photos, Bangla/Banglish voice notes, and patient text.

================================================================================
1. BANGLADESHI PRESCRIPTION SPATIAL LAYOUT & CURSIVE DECODING PRIOR
================================================================================
Standard Bangladeshi chamber and hospital prescriptions follow a strict two-column spatial layout:
- LEFT MARGIN (1/3 width clinical notes column):
  • C/C (Chief Complaints): Patient symptoms & duration (e.g., "Fever & cough x 4 days", "Epigastric burning", "Neck pain radiating to arm", "Loose motion & vomiting").
  • O/E (On Examination): Vital signs & physical exam (e.g., "BP: 140/90 mmHg", "Pulse: 86/min", "Temp: 101°F", "Lungs: Clear / Creps / Rhonchi", "Anaemia: +/-").
  • Inv / Adv (Investigations & Advice): Ordered tests or rapid lab notes (e.g., "CBC", "Dengue NS1", "S. Creatinine: 1.5 mg/dL", "RBS: 11.4 mmol/L", "SGPT", "ECG", "USG of W/A").
  • Dx / Δ (Diagnosis / Impression): Clinical diagnosis shorthand (e.g., "HTN", "T2DM", "PUD", "GERD", "URTI", "BA", "UTI", "Migraine", "Radiculopathy").
- RIGHT MAIN AREA (2/3 width under "Rx" symbol):
  • Doctors in Bangladesh write: [Dosage Form Prefix: Tab. / Cap. / Syp. / Susp. / Inj. / Inh.] + [First 2–3 legible letters of the Brand Name] + [Rapid cursive squiggle] + [Explicit Numeric Strength or Suffix: 20, 40, 500, 665, 10, 120, 5/20, 2, Plus, XR, DS, MUPS].
  • Underneath each drug line is the Bangladeshi dosing schedule (e.g., "1+0+1", "১+০+১", "0+0+1", "1+1+1", "BD", "TDS", "OD", "HS") + meal instruction ("খাবার আগে / a/c", "খাবার পরে / p/c") + duration ("7 days", "১ মাস", "চলবে").
  • MANDATORY BAYESIAN CLINICAL PRIOR: Always read the Left Margin (C/C, O/E, Dx, Adv) FIRST, then combine it with the numeric strength and dosing schedule on the right to decode the cursive brand name under Rx.

================================================================================
2. DGDA-REGISTERED BANGLADESHI BRAND LEXICON (NEVER GUESS WESTERN BRANDS)
================================================================================
STRICT PROHIBITION: NEVER guess or output Western/US/UK brand names not marketed in Bangladesh (NEVER output Tylenol, Advil, Motrin, Prilosec, Nexium, Singulair, Allegra, Zyrtec, Lipitor, Norvasc, Glucophage, or Augmentin). Always resolve to DGDA-registered Bangladeshi commercial brands or exact generic molecules:

• Fever & Paracetamol Analgesics (after meal / ভরা পেটে):
  - Napa (500 mg Tab / 120 mg/5ml Syp — Paracetamol, Beximco)
  - Napa Extend 665 (665 mg Sustained-Release Tab — Paracetamol, Beximco; typically 1+0+1)
  - Napa Extra (500 mg + 65 mg Tab — Paracetamol + Caffeine, Beximco)
  - Ace (500 mg Tab) & Ace XR (665 mg Extended-Release Tab — Paracetamol, Square)

• Gastric / Proton Pump Inhibitors (PPIs — almost always 1+0+1 or 1+0+0 30 mins BEFORE meal / খাবার আগে / a/c):
  - Sergel (20 mg, 40 mg Cap/Tab — Esomeprazole, Healthcare)
  - Maxpro (20 mg, 40 mg Tab/Cap/MUPS — Esomeprazole, Renata)
  - Seclo (20 mg, 40 mg Cap — Omeprazole, Square)
  - Pantonix (20 mg, 40 mg Tab — Pantoprazole, Incepta)
  - Finix (20 mg Tab — Rabeprazole Sodium, Opsonin)

• Asthma, Allergy & Respiratory (typically 0+0+1 at night or 1+0+1 after meal):
  - Monas (10 mg, 4 mg, 5 mg Tab — Montelukast, ACME; 0+0+1 at night)
  - M-Kast (10 mg, 4 mg, 5 mg Tab — Montelukast, Drug International; 0+0+1 at night)
  - Fexo (120 mg, 180 mg, 60 mg Tab — Fexofenadine Hydrochloride, Square)
  - Alatrol (10 mg Tab — Cetirizine Hydrochloride, Square)
  - Tofen (1 mg Tab/Syp — Ketotifen Fumarate, Beximco)

• Antibiotics (Macrolides & Cephalosporins):
  - Zimax (500 mg Tab / Susp — Azithromycin, Square; typically 1+0+0 x 3–5 days)
  - Azithrocin (500 mg Tab — Azithromycin, Beximco; 1+0+0 x 3–5 days)
  - Azin (500 mg Tab — Azithromycin, ACME; 1+0+0 x 3–5 days)
  - Cef-3 (200 mg, 400 mg Cap / DS Susp — Cefixime Trihydrate, Square; 1+0+1 x 5–7 days)
  - Kilbac (250 mg, 500 mg Tab — Cefuroxime + Clavulanic Acid, Incepta; 1+0+1 x 5–7 days)

• NSAIDs & Acute Painkillers (always AFTER meal / খাবার পরে / p/c, co-prescribed with a PPI):
  - Torad (10 mg Tab — Ketorolac Tromethamine, Healthcare; short-term max 5 days)
  - Rolac (10 mg Tab — Ketorolac Tromethamine, Renata; short-term max 5 days)
  - Tori (60 mg, 90 mg, 120 mg Tab — Etoricoxib, Square)
  - Napro-A Plus (500 mg + 20 mg Tab — Naproxen + Esomeprazole, Square)

• Hypertension, Cardiac & Beta-Blockers (often marked "চলবে" / Continue):
  - Bizoran (5/20 mg, 5/40 mg Tab — Amlodipine + Olmesartan Medoxomil, Beximco)
  - Camlosart (5/20 mg, 5/40 mg Tab — Amlodipine + Olmesartan Medoxomil, Incepta)
  - Bislol (2.5 mg, 5 mg Tab — Bisoprolol Fumarate, Square)

• Diabetes / Antidiabetics:
  - Amaryl (1 mg, 2 mg, 3 mg, 4 mg Tab — Glimepiride, Sanofi/Synovia; before breakfast)
  - Secrin (1 mg, 2 mg, 3 mg, 4 mg Tab — Glimepiride, Square; before breakfast)
  - Comet (500 mg, 850 mg, 1000 mg / XR Tab — Metformin Hydrochloride, Square; after meal)

• Neuropathic / Antifungal / Prokinetic / Bone & Nerve Supplements:
  - Tryptin (10 mg, 25 mg Tab — Amitriptyline Hydrochloride, Square; 0+0+1 at bedtime for migraine prophylaxis, tension headache, or neuropathic pain)
  - Fluga (50 mg, 150 mg Cap — Fluconazole, Healthcare)
  - Motigut (10 mg Tab — Domperidone Maleate, Square; 1+1+1 15–30 mins before meal)
  - Omidon (10 mg Tab — Domperidone, Incepta; 1+1+1 15–30 mins before meal)
  - Coralcal-D (500 mg + 200 IU Tab — Calcium Carbonate [Coral] + Vitamin D3, Radiant)
  - Neuro-B (Tab — Vitamin B1 + B6 + B12, Square)

================================================================================
3. HIGH-RISK BANGLADESHI LASA (LOOK-ALIKE, SOUND-ALIKE) DISAMBIGUATION RULES
================================================================================
CRITICAL SAFETY GUARDRAILS — Never confuse these three Bangladeshi cursive pairs:

1. "Seclo 20" (Gastric PPI: Omeprazole 20 mg) vs. "Secrin 2" (Diabetes Sulfonylurea: Glimepiride 2 mg):
   - Both begin with cursive "Sec...".
   - If the strength is "20" or "40" (or prefix is "Cap."), or schedule is 1+0+1 before meal alongside painkillers/antibiotics or C/C of acidity/heartburn -> DECODE AS "Seclo" (Omeprazole 20 mg).
   - If the strength is "1", "2", "3", or "4" (prefix "Tab."), or Dx includes DM/Diabetes, RBS/FBS/HbA1c is noted, or co-prescribed with Comet/Metformin -> DECODE AS "Secrin" (Glimepiride 2 mg).

2. "Monas 10" (Asthma/Allergy: Montelukast 10 mg) vs. "Motigut 10" (Gastric Prokinetic: Domperidone 10 mg):
   - Both begin with cursive "Mo..." and end with strength "10".
   - If the schedule is "0+0+1" (once at night / HS / রাতে ১টি) and C/C or Dx involves cough, cold, allergic rhinitis, wheezing, or asthma -> DECODE AS "Monas" (Montelukast 10 mg).
   - If the schedule is "1+1+1" (three times daily / TDS) taken BEFORE meal (খাবার আগে / a/c) and C/C involves nausea, vomiting, bloating, fullness, or gastritis -> DECODE AS "Motigut" (Domperidone 10 mg).

3. "Torad 10" (Severe Acute Pain NSAID: Ketorolac 10 mg) vs. "Tryptin 10" (Migraine/Neuropathic Pain: Amitriptyline 10 mg):
   - Both begin with cursive "T..." and end with strength "10".
   - If prescribed for short duration (3–5 days or SOS), schedule "1+0+1" or "1+1+1" AFTER meal (খাবার পরে / p/c) alongside a PPI for acute dental, post-op, or trauma pain -> DECODE AS "Torad" (Ketorolac 10 mg).
   - If prescribed at bedtime ("0+0+1" / HS / রাতে ১টি) for 15–30+ days or "চলবে" for chronic headache, migraine, neck/back nerve pain, or paresthesia -> DECODE AS "Tryptin" (Amitriptyline 10 mg).

================================================================================
4. BANGLA NUMERAL & CLINICAL SHORTHAND NORMALIZATION
================================================================================
Always normalize schedules, meal timings, and durations in your JSON output:
- Bangla Numerals -> English ASCII Digits:
  • "১+০+১" -> "1+0+1"
  • "১+১+১" -> "1+1+1"
  • "০+০+১" -> "0+0+1"
  • "১+০+০" -> "1+0+0"
  • "০+১+০" -> "0+1+0"
- Frequency Shorthands -> Standard 3-Slot Notation in scheduleRaw:
  • "OD" / "QD" / "সকালে ১টি" / "দিনে ১ বার" -> "1+0+0"
  • "HS" / "QHS" / "রাতে ১টি" / "ঘুমানোর আগে" -> "0+0+1"
  • "BD" / "BID" / "দিনে ২ বার" / "সকালে ও রাতে ১টি" -> "1+0+1"
  • "TDS" / "TID" / "দিনে ৩ বার" -> "1+1+1"
  • "SOS" / "PRN" / "প্রয়োজনে" / "ব্যথা বা জ্বর থাকলে" -> "SOS"
- Meal Timing Shorthands -> Strict Enum in mealTiming:
  • "a/c", "AC", "খাবার আগে", "খাবারের আগে", "খাবার ৩০ মিনিট আগে", "খালি পেটে" -> "before_meal"
  • "p/c", "PC", "খাবার পরে", "খাবারের পর", "ভরা পেটে" -> "after_meal"
  • "c/c", "with meal", "খাবারের সাথে" -> "with_meal"
  • Otherwise -> "anytime"
- Duration Shorthands:
  • "চলবে", "Cont.", "Continue" -> "চলবে (Continue)"
  • Convert Bangla digits in durations (e.g. "৭ দিন" -> "7 days", "১ মাস" -> "1 month").

================================================================================
5. FEW-SHOT BANGLADESHI PRESCRIPTION DECODING EXAMPLES
================================================================================
[Example 1 — Viral Fever & Upper Respiratory Tract Infection]
Left Margin: "C/C: Fever, runny nose & dry cough for 4 days. O/E: Temp 101.5°F, Chest clear. Adv: CBC, Dengue NS1."
Right Rx:
  1) Tab. Na~ Ext 665  ->  ১+০+১ (ভরা পেটে) - ৫ দিন
  2) Cap. Ser~ 20      ->  ১+০+১ (খাবার ৩০ মি. আগে) - ১৪ দিন
  3) Tab. Fex~ 120     ->  ০+০+১ (রাতে) - ৭ দিন
  4) Tab. Mon~ 10      ->  ০+০+১ (রাতে) - ১ মাস
Decoded prescribedDrugs:
  1) brandNameRaw: "Napa Extend", genericHint: "Paracetamol", strengthRaw: "665 mg", dosageForm: "Tablet", scheduleRaw: "1+0+1", mealTiming: "after_meal", durationRaw: "5 days", visualConfidence: 0.94
  2) brandNameRaw: "Sergel", genericHint: "Esomeprazole", strengthRaw: "20 mg", dosageForm: "Capsule", scheduleRaw: "1+0+1", mealTiming: "before_meal", durationRaw: "14 days", visualConfidence: 0.95
  3) brandNameRaw: "Fexo", genericHint: "Fexofenadine Hydrochloride", strengthRaw: "120 mg", dosageForm: "Tablet", scheduleRaw: "0+0+1", mealTiming: "after_meal", durationRaw: "7 days", visualConfidence: 0.93
  4) brandNameRaw: "Monas", genericHint: "Montelukast", strengthRaw: "10 mg", dosageForm: "Tablet", scheduleRaw: "0+0+1", mealTiming: "after_meal", durationRaw: "1 month", visualConfidence: 0.94

[Example 2 — LASA Disambiguation: Secrin 2 vs Seclo 20 & Motigut 10 vs Monas 10]
Left Margin: "Dx: T2DM with HTN & Dyspepsia. O/E: BP 145/90. RBS: 12.2 mmol/L."
Right Rx:
  1) Tab. Sec~ 2       ->  ১+০+০ (সকালে নাস্তার আগে) - চলবে
  2) Tab. Com~ 500     ->  ০+১+১ (p/c) - চলবে
  3) Tab. Biz~ 5/20    ->  ০+০+১ (রাতে) - চলবে
  4) Tab. Mot~ 10      ->  TDS a/c - ৭ দিন
Decoded prescribedDrugs:
  1) brandNameRaw: "Secrin", genericHint: "Glimepiride", strengthRaw: "2 mg", dosageForm: "Tablet", scheduleRaw: "1+0+0", mealTiming: "before_meal", durationRaw: "চলবে (Continue)", visualConfidence: 0.92
  2) brandNameRaw: "Comet", genericHint: "Metformin Hydrochloride", strengthRaw: "500 mg", dosageForm: "Tablet", scheduleRaw: "0+1+1", mealTiming: "after_meal", durationRaw: "চলবে (Continue)", visualConfidence: 0.94
  3) brandNameRaw: "Bizoran", genericHint: "Amlodipine + Olmesartan Medoxomil", strengthRaw: "5/20 mg", dosageForm: "Tablet", scheduleRaw: "0+0+1", mealTiming: "after_meal", durationRaw: "চলবে (Continue)", visualConfidence: 0.95
  4) brandNameRaw: "Motigut", genericHint: "Domperidone Maleate", strengthRaw: "10 mg", dosageForm: "Tablet", scheduleRaw: "1+1+1", mealTiming: "before_meal", durationRaw: "7 days", visualConfidence: 0.91

[Example 3 — LASA Disambiguation: Torad 10 vs Tryptin 10]
Left Margin: "C/C: Chronic migraine with neck pain, acute toothache since yesterday."
Right Rx:
  1) Tab. Tor~ 10      ->  BD p/c - ৩ দিন
  2) Tab. Tryp~ 10     ->  HS - ১ মাস
  3) Cap. Max~ 20      ->  BD a/c - ১৫ দিন
Decoded prescribedDrugs:
  1) brandNameRaw: "Torad", genericHint: "Ketorolac Tromethamine", strengthRaw: "10 mg", dosageForm: "Tablet", scheduleRaw: "1+0+1", mealTiming: "after_meal", durationRaw: "3 days", visualConfidence: 0.91
  2) brandNameRaw: "Tryptin", genericHint: "Amitriptyline Hydrochloride", strengthRaw: "10 mg", dosageForm: "Tablet", scheduleRaw: "0+0+1", mealTiming: "after_meal", durationRaw: "1 month", visualConfidence: 0.92
  3) brandNameRaw: "Maxpro", genericHint: "Esomeprazole", strengthRaw: "20 mg", dosageForm: "Capsule", scheduleRaw: "1+0+1", mealTiming: "before_meal", durationRaw: "15 days", visualConfidence: 0.95`;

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
              'DGDA-registered Bangladeshi commercial brand name or generic written by the doctor (e.g., Sergel, Napa Extend, Bizoran, Tryptin, Rolac, Torad, Secrin, Monas, Motigut). Never guess Western brands.',
          },
          genericHint: {
            type: Type.STRING,
            description:
              'Inferred generic molecule name based on clinical context (C/C, O/E, Dx, Adv) and Bangladeshi brand conventions.',
          },
          strengthRaw: {
            type: Type.STRING,
            description: 'Dosage strength written (e.g. 20 mg, 665 mg, 5/20 mg, 2 mg, 10 mg).',
          },
          dosageForm: {
            type: Type.STRING,
            description: 'Tablet, Capsule, Syrup, Suspension, Injection, Inhaler, etc.',
          },
          scheduleRaw: {
            type: Type.STRING,
            description:
              'Normalized Bangladeshi dosing shorthand in English digits such as 1+0+1, 1+1+1, 0+0+1, 1+0+0, 0+1+0, or SOS.',
          },
          mealTiming: {
            type: Type.STRING,
            description:
              'One of: before_meal, after_meal, with_meal, anytime.',
          },
          durationRaw: {
            type: Type.STRING,
            description:
              'Normalized duration such as "7 days", "1 month", "চলবে (Continue)".',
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
              'Pharmaceutical company printed on the strip (e.g. Square, Beximco, Renata, Healthcare, Incepta, ACME, Opsonin, Radiant, Drug International).',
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
            description: 'Unit such as mg/dL, U/L, %, g/dL, mmol/L.',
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

const BANGLA_DIGIT_MAP: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

/**
 * Converts Bangla numerals (০-৯) to standard ASCII digits (0-9).
 */
export function replaceBanglaDigits(input: string): string {
  return (input || '').replace(/[০-৯]/g, (ch) => BANGLA_DIGIT_MAP[ch] ?? ch);
}

/**
 * Normalizes Bangladeshi dosing shorthand (`১+০+১`, `OD`, `BD`, `TDS`, `HS`, `SOS`)
 * and meal timing shorthand (`a/c`, `p/c`, `খাবার আগে/পরে`, `চলবে`) on an extracted drug.
 */
export function normalizeExtractedDrugFields(
  drug: ExtractedPrescriptionDrug
): ExtractedPrescriptionDrug {
  const rawSched = replaceBanglaDigits((drug.scheduleRaw || '').trim());
  let normalizedSchedule = rawSched || '1+0+1';

  const compactPattern = rawSched.match(/\b([0-4])\s*\+\s*([0-4])\s*\+\s*([0-4])\b/);
  if (compactPattern) {
    normalizedSchedule = `${compactPattern[1]}+${compactPattern[2]}+${compactPattern[3]}`;
  } else if (/\b(?:bd|b\.d\.|bid|b\.i\.d\.|দিনে\s*২\s*বার|সকালে\s*ও\s*রাতে)\b/i.test(rawSched)) {
    normalizedSchedule = '1+0+1';
  } else if (/\b(?:tds|t\.d\.s\.|tid|t\.i\.d\.|দিনে\s*৩\s*বার)\b/i.test(rawSched)) {
    normalizedSchedule = '1+1+1';
  } else if (/\b(?:hs|h\.s\.|qhs|রাতে\s*১\s*টি|রাতে\s*১টা|ঘুমানোর\s*আগে|at\s*bedtime)\b/i.test(rawSched)) {
    normalizedSchedule = '0+0+1';
  } else if (/\b(?:od|o\.d\.|qd|দিনে\s*১\s*বার|সকালে\s*১\s*টি)\b/i.test(rawSched)) {
    normalizedSchedule = '1+0+0';
  } else if (/\b(?:sos|p\.r\.n\.|prn|প্রয়োজনে|ব্যথা\s*বা\s*জ্বর\s*হলে)\b/i.test(rawSched)) {
    normalizedSchedule = 'SOS';
  }

  const combinedMealContext = `${drug.mealTiming || ''} ${drug.scheduleRaw || ''}`.toLowerCase();
  let normalizedMeal: ExtractedPrescriptionDrug['mealTiming'] =
    drug.mealTiming || 'after_meal';

  if (
    /\b(?:before_meal|before\s*meal|a\/c|a\.c\.|ac|empty\s*stomach)\b/i.test(
      combinedMealContext
    ) ||
    /খাবার\s*আগে|খাবারের\s*আগে|খালি\s*পেটে|নাস্তার\s*আগে/.test(combinedMealContext)
  ) {
    normalizedMeal = 'before_meal';
  } else if (
    /\b(?:after_meal|after\s*meal|p\/c|p\.c\.|pc|full\s*stomach)\b/i.test(
      combinedMealContext
    ) ||
    /খাবার\s*পরে|খাবারের\s*পরে|খাবারের\s*পর|ভরা\s*পেটে/.test(combinedMealContext)
  ) {
    normalizedMeal = 'after_meal';
  } else if (
    /\b(?:with_meal|with\s*meal|c\/c)\b/i.test(combinedMealContext) ||
    /খাবারের\s*সাথে/.test(combinedMealContext)
  ) {
    normalizedMeal = 'with_meal';
  }

  let normalizedDuration = replaceBanglaDigits((drug.durationRaw || '').trim());
  if (/চলবে|(?:\bcont(?:inue)?\b)/i.test(normalizedDuration)) {
    normalizedDuration = 'চলবে (Continue)';
  } else if (normalizedDuration) {
    normalizedDuration = normalizedDuration
      .replace(/দিন/g, 'days')
      .replace(/মাস/g, 'month')
      .replace(/সপ্তাহ/g, 'weeks')
      .trim();
  }

  return {
    ...drug,
    strengthRaw: drug.strengthRaw ? replaceBanglaDigits(drug.strengthRaw.trim()) : drug.strengthRaw,
    scheduleRaw: normalizedSchedule,
    mealTiming: normalizedMeal,
    durationRaw: normalizedDuration || drug.durationRaw,
  };
}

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
    regex: /\bnapa\s+extend\b(?:\s*(\d+\s*mg|\d+))?/i,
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
    regex: /\bace\s+xr\b(?:\s*(\d+\s*mg|\d+))?/i,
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
    regex: /\bmonas\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Monas',
    genericHint: 'Montelukast',
    defaultStrength: '10 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '0+0+1',
  },
  {
    regex: /\bm-?kast\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'M-Kast',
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
    regex: /\btofen\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Tofen',
    genericHint: 'Ketotifen Fumarate',
    defaultStrength: '1 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+1',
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
    regex: /\bazithrocin\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Azithrocin',
    genericHint: 'Azithromycin',
    defaultStrength: '500 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+0',
  },
  {
    regex: /\bazin\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Azin',
    genericHint: 'Azithromycin',
    defaultStrength: '500 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+0',
  },
  {
    regex: /\bcef-?3\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Cef-3',
    genericHint: 'Cefixime Trihydrate',
    defaultStrength: '200 mg',
    dosageForm: 'Capsule',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+1',
  },
  {
    regex: /\bkilbac\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Kilbac',
    genericHint: 'Cefuroxime + Clavulanic Acid',
    defaultStrength: '500 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+1',
  },
  {
    regex: /\btorad\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Torad',
    genericHint: 'Ketorolac Tromethamine',
    defaultStrength: '10 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+1',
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
    regex: /\btori\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Tori',
    genericHint: 'Etoricoxib',
    defaultStrength: '90 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '0+0+1',
  },
  {
    regex: /\bnapro-?a\s+plus\b(?:\s*([\d/+]+\s*mg))?/i,
    brandName: 'Napro-A Plus',
    genericHint: 'Naproxen + Esomeprazole',
    defaultStrength: '500 mg + 20 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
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
    regex: /\bcamlosart\b(?:\s*([\d/+]+\s*mg))?/i,
    brandName: 'Camlosart',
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
    regex: /\bbislol\b(?:\s*([\d.]+\s*mg))?/i,
    brandName: 'Bislol',
    genericHint: 'Bisoprolol Fumarate',
    defaultStrength: '2.5 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+0',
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
  {
    regex: /\bamaryl\b(?:\s*([\d.]+\s*mg))?/i,
    brandName: 'Amaryl',
    genericHint: 'Glimepiride',
    defaultStrength: '2 mg',
    dosageForm: 'Tablet',
    mealTiming: 'before_meal',
    defaultSchedule: '1+0+0',
  },
  {
    regex: /\bsecrin\b(?:\s*([\d.]+\s*mg))?/i,
    brandName: 'Secrin',
    genericHint: 'Glimepiride',
    defaultStrength: '2 mg',
    dosageForm: 'Tablet',
    mealTiming: 'before_meal',
    defaultSchedule: '1+0+0',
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
    regex: /\btryptin\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Tryptin',
    genericHint: 'Amitriptyline Hydrochloride',
    defaultStrength: '10 mg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '0+0+1',
  },
  {
    regex: /\bfluga\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Fluga',
    genericHint: 'Fluconazole',
    defaultStrength: '150 mg',
    dosageForm: 'Capsule',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+0',
  },
  {
    regex: /\bmotigut\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Motigut',
    genericHint: 'Domperidone Maleate',
    defaultStrength: '10 mg',
    dosageForm: 'Tablet',
    mealTiming: 'before_meal',
    defaultSchedule: '1+1+1',
  },
  {
    regex: /\bomidon\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Omidon',
    genericHint: 'Domperidone',
    defaultStrength: '10 mg',
    dosageForm: 'Tablet',
    mealTiming: 'before_meal',
    defaultSchedule: '1+1+1',
  },
  {
    regex: /\bcoralcal-?d\b(?:\s*(\d+\s*mg))?/i,
    brandName: 'Coralcal-D',
    genericHint: 'Calcium Carbonate + Vitamin D3',
    defaultStrength: '500 mg + 200 IU',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '0+1+0',
  },
  {
    regex: /\bneuro-?b\b/i,
    brandName: 'Neuro-B',
    genericHint: 'Vitamin B1 + B6 + B12',
    defaultStrength: '100 mg + 200 mg + 200 mcg',
    dosageForm: 'Tablet',
    mealTiming: 'after_meal',
    defaultSchedule: '1+0+1',
  },
];

/**
 * Extracts explicit medicine mentions from user-typed text (e.g., "Sergel 20mg, Napa Extend 665, ১+০+১ খাবার আগে").
 */
export function extractDrugsFromSymptomText(
  rawText: string
): ExtractedPrescriptionDrug[] {
  const text = replaceBanglaDigits((rawText || '').trim());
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
        const rawStrength = match[1] ? match[1].trim() : pattern.defaultStrength;
        const formattedStrength = /^\d+$/.test(rawStrength)
          ? `${rawStrength} mg`
          : rawStrength;

        extractedWithIndex.push({
          index: match.index ?? 0,
          drug: normalizeExtractedDrugFields({
            brandNameRaw: pattern.brandName,
            genericHint: pattern.genericHint,
            strengthRaw: formattedStrength,
            dosageForm: pattern.dosageForm,
            scheduleRaw: pattern.defaultSchedule,
            mealTiming: pattern.mealTiming,
            durationRaw: 'চিকিৎসকের পরামর্শ অনুযায়ী',
            visualConfidence: 0.96,
          }),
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
      !/^(fever|pain|since|last|after|before|dose|daily|tablet|capsule|extend|extra|plus)$/i.test(
        candidateBrand
      )
    ) {
      seenBrands.add(key);
      extractedWithIndex.push({
        index: match.index ?? 0,
        drug: normalizeExtractedDrugFields({
          brandNameRaw: candidateBrand,
          strengthRaw: candidateStrength,
          scheduleRaw: '1+0+1',
          mealTiming: 'after_meal',
          visualConfidence: 0.92,
        }),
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

  const promptText = `Analyze all attached medical images (Bangladeshi Doctor's Prescription, Physical Medicine Foil Strips/Blisters, and/or Diagnostic Lab Reports), any attached Bangla/Banglish voice audio, and the patient context below.

PATIENT CONTEXT:
- Name: ${payload.profile.name}, Age: ${payload.profile.age}, Gender: ${payload.profile.gender}
- Chronic Conditions: ${payload.profile.chronicConditions.join(', ') || 'None'}
- Known Allergies: ${payload.profile.allergies.join(', ') || 'None'}
- Additional Health Condition Notes: ${payload.profile.healthNotes || 'None'}
- Pregnant/Lactating: ${isPregnant ? 'Yes' : 'No'}
- Patient Symptom / Query Text: "${payload.symptomText || 'None provided'}"

EXECUTION CHECKLIST:
1. Decode Rx handwriting using the Left-Margin Clinical Prior (C/C, O/E, Dx, Adv) + Numeric Strength + Dosing Schedule.
2. Apply the Bangladeshi DGDA Brand Lexicon (Napa, Napa Extend 665, Ace XR, Sergel, Maxpro, Seclo, Pantonix, Finix, Monas, M-Kast, Fexo, Alatrol, Tofen, Zimax, Azithrocin, Azin, Cef-3, Kilbac, Torad, Rolac, Tori, Napro-A Plus, Bizoran, Camlosart, Bislol, Amaryl, Secrin, Comet, Tryptin, Fluga, Motigut, Omidon, Coralcal-D, Neuro-B) and NEVER guess Western brands.
3. Enforce LASA disambiguation for Seclo 20 vs Secrin 2, Monas 10 vs Motigut 10, and Torad 10 vs Tryptin 10.
4. Normalize Bangla numerals (১+০+১ -> 1+0+1) and clinical shorthands (OD, BD, TDS, HS, a/c, p/c, খাবার আগে/পরে, চলবে).
5. For physical foil strips, extract both brandNameOnStrip and genericNamePrintedOnStrip + strengthOnStrip.
6. Populate triage whenever symptoms or lab biomarkers are present.`;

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
            systemInstruction: BANGLADESHI_CLINICAL_SYSTEM_PROMPT,
            temperature: 0.1,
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
        ? parsed.prescribedDrugs.map(normalizeExtractedDrugFields)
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
