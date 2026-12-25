import {
  DEFAULT_FREE_TIER_CASCADE,
  MultimodalExtractionZodSchema,
  buildHydrogenCompatibleConfig,
  createServerGeminiClient,
  generateValidatedJsonWithFallback,
  generateWithFallback,
  getModelRotationQueue,
  isSupportedModernGeminiModel,
  mapAdaptiveThinkingLevel,
  type AdaptiveThinkingLevel,
  type GenerateWithFallbackOptions,
  type GenerateWithFallbackResult,
} from './ai-client';
import {
  buildExtractionResponseSchema,
  resolveUiLanguage,
} from './ai-prompt-schemas';
import {
  extractTextMedicineCandidates,
} from './verification-guard';
import { containsBangla } from './medex-normalizer';
import type {
  VerificationRequestPayload,
  MultimodalExtractionResult,
  ExtractedPrescriptionDrug,
} from '@/types/kurenix';

export {
  DEFAULT_FREE_TIER_CASCADE,
  buildHydrogenCompatibleConfig,
  createServerGeminiClient,
  generateWithFallback,
  getModelRotationQueue,
  isSupportedModernGeminiModel,
  mapAdaptiveThinkingLevel,
  type AdaptiveThinkingLevel,
  type GenerateWithFallbackOptions,
  type GenerateWithFallbackResult,
};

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
  3) brandNameRaw: "Maxpro", genericHint: "Esomeprazole", strengthRaw: "20 mg", dosageForm: "Capsule", scheduleRaw: "1+0+1", mealTiming: "before_meal", durationRaw: "15 days", visualConfidence: 0.95

================================================================================
6. STRICT INPUT RELEVANCE GATE, TEXT-ONLY SUPPORT & BILINGUAL DOCTOR QUESTIONS
================================================================================
- INPUT RELEVANCE CLASSIFICATION (inputStatus):
  • "VALID": At least one photo is a prescription, medicine strip/box/bottle, or lab report — OR the user typed/spoke medicine names or clinical text (even with zero photos).
  • "WRONG_TAB_SYMPTOM": The uploaded photo(s) show ONLY a physical body symptom (e.g., skin rash, wound, swelling, eye redness) with NO prescription, NO medicine strip/box, NO lab report, and NO typed medicine names. Set prescribedDrugs = [], dispensedStrips = [], labBiomarkers = [], questionsForDoctorEn = [], questionsForDoctorBn = [], and explain clearly in userMessageEn and userMessageBn to switch to Check-Up.
  • "IRRELEVANT": ALL uploaded photos are non-medical (selfies, group photos, scenery, food, pets, furniture, random objects, blank pages) AND no valid medicine or symptom text was provided. Set isIrrelevantPhoto = true, prescribedDrugs = [], dispensedStrips = [], labBiomarkers = [], questionsForDoctorEn = [], questionsForDoctorBn = [], and provide helpful retry guidance in userMessageEn and userMessageBn.
  • MIXED PHOTOS: If the user uploaded both a valid prescription/strip/lab photo AND accidental non-medical photo(s), ignore the non-medical photo(s), process ONLY the valid medical photo(s), set inputStatus = "VALID", and set skippedPhotoCount to the exact number of non-medical photos ignored.
- TEXT-ONLY INPUTS (zero photos):
  • When zero photos are attached and the user typed medicine names (with or without strengths, e.g., "Napa, Sergel 20mg" or "Rolac and Amlodipine"), extract every typed medicine cleanly into prescribedDrugs.
- BILINGUAL DOCTOR QUESTIONS (ALWAYS BOTH EN AND BN WHEN VALID):
  • Whenever inputStatus is "VALID", ALWAYS return BOTH questionsForDoctorEn (2–4 concise plain English questions tailored to the actual medicines/warnings) AND questionsForDoctorBn (the exact same 2–4 questions written in natural, clear Bangla script — NEVER untranslated English).
  • Whenever inputStatus is "IRRELEVANT" or "WRONG_TAB_SYMPTOM", ALWAYS return empty arrays [] for both questionsForDoctorEn and questionsForDoctorBn.`;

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

  // Supplement with general text medicine candidates if user typed medicine names (TEXT_ONLY)
  if (text.length >= 3 && (!payload.images || payload.images.length === 0)) {
    const existingKeys = new Set(
      textDrugs.map((d) => d.brandNameRaw.toLowerCase())
    );
    const candidates = extractTextMedicineCandidates(text);
    for (const cand of candidates) {
      if (!existingKeys.has(cand.brandName.toLowerCase())) {
        existingKeys.add(cand.brandName.toLowerCase());
        textDrugs.push(
          normalizeExtractedDrugFields({
            brandNameRaw: cand.brandName,
            strengthRaw: cand.strength || '',
            dosageForm: 'Tablet',
            scheduleRaw: '1+0+1',
            mealTiming: 'after_meal',
            durationRaw: 'চিকিৎসকের পরামর্শ অনুযায়ী',
            visualConfidence: 0.9,
          })
        );
      }
    }
  }

  // If the user uploaded images and no text drugs were found, return IRRELEVANT so the hard-stop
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
      inputStatus: 'IRRELEVANT',
      isIrrelevantPhoto: true,
      skippedPhotoCount: payload.images.length,
      questionsForDoctorEn: [],
      questionsForDoctorBn: [],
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
      inputStatus: 'VALID',
      isIrrelevantPhoto: false,
      skippedPhotoCount: 0,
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
 * optional Bangla voice note, and symptom text using Gemini 4 Hydrogen ("gemini-4-hydrogen")
 * and the 5-tier Free-Tier model fallback cascade.
 */
export async function extractMultimodalMedicalData(
  payload: VerificationRequestPayload,
  thinkingLevel: AdaptiveThinkingLevel = 'medium',
  options?: { extractOnly?: boolean }
): Promise<MultimodalExtractionResult> {
  const defaultPrimaryModel =
    getModelRotationQueue()[0] || 'gemini-4-hydrogen';
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    return buildFallbackExtraction(payload, defaultPrimaryModel);
  }

  const uiLang = resolveUiLanguage(payload.uiLang, payload.language);
  const extractOnly = Boolean(options?.extractOnly);
  const parts: Array<Record<string, unknown>> = [];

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

  // Static instructions & brand lexicon live in systemInstruction for prefix caching;
  // dynamic patient profile and symptom text appear strictly at the end.
  const outputLanguageDirective =
    uiLang === 'bn'
      ? 'Write patient-facing notes and explanations in natural Bangla (বাংলা). ALWAYS fill BOTH questionsForDoctorEn (plain English) and questionsForDoctorBn (natural Bangla script) when inputStatus is VALID.'
      : 'Write patient-facing notes and explanations in plain English. ALWAYS fill BOTH questionsForDoctorEn (plain English) and questionsForDoctorBn (natural Bangla script) when inputStatus is VALID.';

  const photoCount = (payload.images || []).length;
  const promptText = `${outputLanguageDirective}
Uploaded photo count: ${photoCount}.
${photoCount === 0 ? 'TEXT-ONLY MODE: Extract every medicine name (and optional strength) mentioned in Query Text into prescribedDrugs, and check against PATIENT CONTEXT.' : `Classify relevance strictly via inputStatus ("VALID", "WRONG_TAB_SYMPTOM", or "IRRELEVANT"). If some photos are medical and some are non-medical, ignore the non-medical ones and set skippedPhotoCount. Extract all readable medicines from any prescription pad or physical strip/box${extractOnly ? '' : ', plus any lab values and triage guidance when symptoms or lab reports are present'}. Never guess half-cut or blurry items; mark them unclear while extracting all legible medicines.`}

PATIENT CONTEXT:
- Name: ${payload.profile.name}, Age: ${payload.profile.age}, Gender: ${payload.profile.gender}
- Chronic Conditions: ${payload.profile.chronicConditions.join(', ') || 'None'}
- Known Allergies: ${payload.profile.allergies.join(', ') || 'None'}
- Health Notes: ${payload.profile.healthNotes || 'None'}
- Pregnant/Lactating: ${isPregnant ? 'Yes' : 'No'}
- Query Text: "${payload.symptomText || 'None provided'}"`;

  parts.push({ text: promptText });

  try {
    const { data: parsed, modelUsed } =
      await generateValidatedJsonWithFallback({
        apiKey,
        contents: { parts },
        thinkingLevel,
        timeoutMs: 25000,
        schema: MultimodalExtractionZodSchema,
        config: {
          systemInstruction: BANGLADESHI_CLINICAL_SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseSchema: buildExtractionResponseSchema(uiLang, extractOnly),
        },
      });

    let prescribedDrugs: ExtractedPrescriptionDrug[] = parsed.prescribedDrugs.map(
      (d) => {
        const scheduleCandidate = d.scheduleRaw || d.frequencyRaw || '1+0+1';
        const mealCandidate = (d.mealTiming ||
          d.mealInstructionRaw ||
          'after_meal') as ExtractedPrescriptionDrug['mealTiming'];
        return {
          ...normalizeExtractedDrugFields({
            brandNameRaw: d.brandNameRaw,
            genericHint: d.genericHint,
            strengthRaw: d.strengthRaw,
            dosageForm: d.dosageForm,
            scheduleRaw: scheduleCandidate,
            mealTiming: mealCandidate,
            durationRaw: d.durationRaw || undefined,
            visualConfidence: d.visualConfidence,
            isCutOrUnclear: d.isCutOrUnclear,
          }),
          isCutOrUnclear: Boolean(d.isCutOrUnclear || d.visualConfidence < 0.82),
        };
      }
    );
    const dispensedStrips = parsed.dispensedStrips.map((s) => ({
      ...s,
      isCutOrUnclear: Boolean(s.isCutOrUnclear || s.visualConfidence < 0.82),
    }));

    const mappedLabBiomarkers = Array.isArray(parsed.labBiomarkers)
      ? parsed.labBiomarkers.map((l) => {
          const localizedNote =
            l.clinicalNote ||
            (uiLang === 'bn' ? l.clinicalNoteBn : l.clinicalNoteEn) ||
            '';
          return {
            testName: l.testName,
            value: l.value,
            unit: l.unit,
            flag: l.flag,
            clinicalNoteBn:
              uiLang === 'bn'
                ? localizedNote
                : l.clinicalNoteBn || localizedNote,
            clinicalNoteEn:
              uiLang === 'en'
                ? localizedNote
                : l.clinicalNoteEn || localizedNote,
          };
        })
      : [];

    const topQuestionsEn = Array.isArray(parsed.questionsForDoctorEn)
      ? parsed.questionsForDoctorEn.filter((q) => !containsBangla(q))
      : [];
    const topQuestionsBn = Array.isArray(parsed.questionsForDoctorBn)
      ? parsed.questionsForDoctorBn.filter((q) => containsBangla(q))
      : [];

    const triageRawQEn = parsed.triage
      ? [
          ...(parsed.triage.questionsForDoctorEn || []),
          ...(parsed.triage.questionsForDoctor || []).filter(
            (q) => !containsBangla(q)
          ),
        ]
      : [];
    const triageRawQBn = parsed.triage
      ? [
          ...(parsed.triage.questionsForDoctorBn || []).filter((q) =>
            containsBangla(q)
          ),
          ...(parsed.triage.questionsForDoctor || []).filter((q) =>
            containsBangla(q)
          ),
        ]
      : [];

    const mergedQuestionsEn =
      topQuestionsEn.length > 0 ? topQuestionsEn : triageRawQEn;
    const mergedQuestionsBn =
      topQuestionsBn.length > 0 ? topQuestionsBn : triageRawQBn;

    const mappedTriage = parsed.triage
      ? {
          possibleConditionCategories: (
            parsed.triage.possibleConditionCategories || []
          ).map((c) => {
            const localizedName =
              c.name || (uiLang === 'bn' ? c.nameBn : c.nameEn) || '';
            const localizedProb =
              c.probabilityNote ||
              (uiLang === 'bn' ? c.probabilityNoteBn : c.probabilityNoteEn) ||
              '';
            return {
              nameBn: uiLang === 'bn' ? localizedName : c.nameBn || localizedName,
              nameEn: uiLang === 'en' ? localizedName : c.nameEn || localizedName,
              probabilityNoteBn:
                uiLang === 'bn'
                  ? localizedProb
                  : c.probabilityNoteBn || localizedProb,
              probabilityNoteEn:
                uiLang === 'en'
                  ? localizedProb
                  : c.probabilityNoteEn || localizedProb,
            };
          }),
          recommendedSpecialistBn:
            uiLang === 'bn'
              ? parsed.triage.recommendedSpecialist ||
                parsed.triage.recommendedSpecialistBn ||
                'মেডিসিন বিশেষজ্ঞ'
              : parsed.triage.recommendedSpecialistBn ||
                parsed.triage.recommendedSpecialist ||
                'মেডিসিন বিশেষজ্ঞ',
          recommendedSpecialistEn:
            uiLang === 'en'
              ? parsed.triage.recommendedSpecialist ||
                parsed.triage.recommendedSpecialistEn ||
                'Internal Medicine Specialist'
              : parsed.triage.recommendedSpecialistEn ||
                parsed.triage.recommendedSpecialist ||
                'Internal Medicine Specialist',
          urgencyLevel: parsed.triage.urgencyLevel,
          questionsForDoctorBn: mergedQuestionsBn,
          questionsForDoctorEn: mergedQuestionsEn,
        }
      : undefined;

    const parsedInputStatus =
      parsed.inputStatus === 'WRONG_TAB_SYMPTOM'
        ? 'WRONG_TAB_SYMPTOM'
        : parsed.inputStatus === 'IRRELEVANT' || parsed.isIrrelevantPhoto
          ? 'IRRELEVANT'
          : 'VALID';

    // If Gemini didn't extract prescribedDrugs from text when user explicitly typed medicine names, merge them
    if (
      prescribedDrugs.length === 0 &&
      dispensedStrips.length === 0 &&
      payload.symptomText &&
      payload.symptomText.trim().length >= 3
    ) {
      const textExtracted = extractDrugsFromSymptomText(payload.symptomText);
      if (textExtracted.length > 0) {
        prescribedDrugs = textExtracted;
      }
    }

    const hasValidMedicalData =
      prescribedDrugs.length > 0 ||
      dispensedStrips.length > 0 ||
      mappedLabBiomarkers.length > 0 ||
      Boolean(payload.symptomText && payload.symptomText.trim().length >= 3 && photoCount === 0);

    const finalInputStatus = hasValidMedicalData
      ? 'VALID'
      : parsedInputStatus;

    const isIrrelevantPhoto = finalInputStatus !== 'VALID';
    const rawSkipped = Math.max(
      0,
      Math.min(photoCount, Math.floor(Number(parsed.skippedPhotoCount) || 0))
    );

    return {
      prescribedDrugs: isIrrelevantPhoto ? [] : prescribedDrugs,
      dispensedStrips: isIrrelevantPhoto ? [] : dispensedStrips,
      labBiomarkers: isIrrelevantPhoto ? [] : mappedLabBiomarkers,
      structuredSymptoms: {
        normalizedSymptoms: isIrrelevantPhoto
          ? []
          : Array.isArray(parsed.structuredSymptoms?.normalizedSymptoms)
            ? parsed.structuredSymptoms.normalizedSymptoms
            : [],
        voiceTranscriptBangla: isIrrelevantPhoto
          ? undefined
          : parsed.structuredSymptoms?.voiceTranscriptBangla || undefined,
        doctorDiagnosisOnPad: isIrrelevantPhoto
          ? undefined
          : parsed.structuredSymptoms?.doctorDiagnosisOnPad || undefined,
      },
      triage: isIrrelevantPhoto ? undefined : mappedTriage,
      inputStatus: finalInputStatus,
      skippedPhotoCount: isIrrelevantPhoto ? photoCount : rawSkipped,
      userMessageEn: parsed.userMessageEn || undefined,
      userMessageBn: parsed.userMessageBn || undefined,
      questionsForDoctorEn: isIrrelevantPhoto ? [] : mergedQuestionsEn,
      questionsForDoctorBn: isIrrelevantPhoto ? [] : mergedQuestionsBn,
      isIrrelevantPhoto,
      usedProfileContext: isIrrelevantPhoto
        ? []
        : Array.isArray(parsed.usedProfileContext)
          ? parsed.usedProfileContext
          : [],
      modelUsed,
      imagesAnalyzed: photoCount,
    };
  } catch {
    return buildFallbackExtraction(payload, defaultPrimaryModel);
  }
}
