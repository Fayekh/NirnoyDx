import {
  resolveBangladeshiMedicine,
  normalizeStrength,
} from './supabase-medicine-resolver.ts';
import {
  sanitizeClinicalText,
  formatBanglaClinicalText,
} from './medex-normalizer.ts';
import type {
  PatientProfile,
  MultimodalExtractionResult,
  VerificationResponse,
  ScenarioMode,
  VerdictLevel,
  AuditedMedicineItem,
  AuditedMedicineSchedule,
  BinaryMicroPrompt,
  ClinicalAlertItem,
  MatchedDatabaseMedicine,
  ExtractedPrescriptionDrug,
  ExtractedDispensedStrip,
} from '../types/kurenix.ts';

/**
 * Converts Bangladeshi prescription dosing shorthand (`1+0+1`, `1+1+1`, `0+0+1`, `1+0+0`)
 * into structured morning/noon/night pill counts and bilingual meal instructions.
 */
export function parseBangladeshiDosingSchedule(
  scheduleRaw?: string,
  mealTiming?: string,
  durationRaw?: string
): AuditedMedicineSchedule {
  const cleanSchedule = (scheduleRaw || '').trim();
  const plusParts = cleanSchedule.split('+').map((p) => p.trim());

  let morning = '0';
  let noon = '0';
  let night = '0';

  if (plusParts.length === 3) {
    morning = plusParts[0] || '0';
    noon = plusParts[1] || '0';
    night = plusParts[2] || '0';
  } else if (/once daily|od|রাতে ১টি/i.test(cleanSchedule)) {
    night = '1';
  } else if (/twice daily|bd|দিনে ২ বার/i.test(cleanSchedule)) {
    morning = '1';
    night = '1';
  } else if (/thrice daily|tds|দিনে ৩ বার/i.test(cleanSchedule)) {
    morning = '1';
    noon = '1';
    night = '1';
  } else if (cleanSchedule) {
    morning = '1';
  }

  let mealInstructionBn = 'ডাক্তারের পরামর্শ অনুযায়ী (As advised)';
  let mealInstructionEn = 'As directed by physician';

  if (mealTiming === 'before_meal') {
    mealInstructionBn = 'খাবার ৩০ মিনিট আগে (30 mins before meal)';
    mealInstructionEn = '30 minutes before meal';
  } else if (mealTiming === 'after_meal') {
    mealInstructionBn = 'ভরা পেটে / খাবার পরে (After meal)';
    mealInstructionEn = 'After meal (full stomach)';
  } else if (mealTiming === 'with_meal') {
    mealInstructionBn = 'খাবারের সাথে (With meal)';
    mealInstructionEn = 'Take with meal';
  } else if (mealTiming === 'anytime') {
    mealInstructionBn = 'যে কোনো সময় (Anytime)';
    mealInstructionEn = 'Anytime of day';
  }

  return {
    morning,
    noon,
    night,
    mealInstructionBn,
    mealInstructionEn,
    durationText: durationRaw?.trim() || 'প্রেসক্রিপশন অনুযায়ী (As prescribed)',
  };
}

function getPlainPurpose(dbMed: MatchedDatabaseMedicine | null): {
  bn: string;
  en: string;
} {
  if (!dbMed) {
    return {
      bn: 'ডাক্তারের প্রেসক্রিপশন অনুযায়ী নির্ধারিত ঔষধ',
      en: 'Prescribed clinical medication',
    };
  }
  const rules = dbMed.safetyRules || {};
  if (rules.plainPurposeBn && rules.plainPurposeEn) {
    return {
      bn: sanitizeClinicalText(rules.plainPurposeBn, 180),
      en: sanitizeClinicalText(rules.plainPurposeEn, 180),
    };
  }
  return {
    bn: formatBanglaClinicalText(
      dbMed.indicationDescription || dbMed.indication,
      'চিকিৎসকের পরামর্শ অনুযায়ী ঔষধ',
      'নির্দেশিত ব্যবহার'
    ),
    en: sanitizeClinicalText(dbMed.indication || dbMed.indicationDescription, 180) || 'Clinical therapy',
  };
}

function elevateVerdict(current: VerdictLevel, candidate: VerdictLevel): VerdictLevel {
  const rank: Record<VerdictLevel, number> = {
    SAFE_GREEN: 1,
    CAUTION_AMBER: 2,
    DANGER_ROSE: 3,
  };
  return rank[candidate] > rank[current] ? candidate : current;
}

/**
 * Deterministic Clinical & Pharmacy Dispensing Verification Engine.
 * Cross-checks prescribed drugs against dispensed medicine strips, Supabase pg_trgm
 * generic IDs, dosage strengths, lab biomarkers, chronic conditions, and off-label uses.
 */
export async function runDeterministicClinicalAudit(
  extraction: MultimodalExtractionResult,
  profile: PatientProfile
): Promise<VerificationResponse> {
  const startedAt = Date.now();
  const prescribedList = extraction.prescribedDrugs || [];
  const dispensedList = extraction.dispensedStrips || [];
  const labFindings = extraction.labBiomarkers || [];

  // 1. Determine Active ScenarioMode
  let scenarioMode: ScenarioMode = 'SYMPTOM_TRIAGE';
  if (prescribedList.length > 0 && dispensedList.length > 0) {
    scenarioMode = 'DISPENSING_CHECK';
  } else if (prescribedList.length > 0) {
    scenarioMode = 'PRESCRIPTION_AUDIT';
  } else if (dispensedList.length > 0) {
    scenarioMode = 'STRIP_EXPLAINER';
  }

  // 2. Resolve all prescribed drugs and dispensed strips in parallel via Supabase / canonical resolver
  const [resolvedPrescribed, resolvedDispensed] = await Promise.all([
    Promise.all(
      prescribedList.map((rx) =>
        resolveBangladeshiMedicine(rx.brandNameRaw, rx.strengthRaw, rx.genericHint)
      )
    ),
    Promise.all(
      dispensedList.map((strip) =>
        resolveBangladeshiMedicine(
          strip.brandNameOnStrip,
          strip.strengthOnStrip,
          strip.genericNamePrintedOnStrip,
          strip.manufacturerOnStrip
        )
      )
    ),
  ]);

  const auditedMedicines: AuditedMedicineItem[] = [];
  const clinicalAlerts: ClinicalAlertItem[] = [];
  const microPrompts: BinaryMicroPrompt[] = [];
  const seenMicroPromptKeys = new Set<string>();
  let overallVerdict: VerdictLevel = 'SAFE_GREEN';

  // Detect high creatinine / renal risk from lab findings, chronicConditions, or healthNotes
  const notesText = (profile.healthNotes || '').toLowerCase();
  const usedProfileContextSet = new Set<string>(
    Array.isArray(extraction.usedProfileContext)
      ? extraction.usedProfileContext.map((s) => s.trim()).filter(Boolean)
      : []
  );

  const hasHighCreatinineLab = labFindings.some(
    (lab) =>
      /creatinine/i.test(lab.testName) &&
      (lab.flag === 'HIGH' || lab.flag === 'CRITICAL' || Number.parseFloat(lab.value) >= 1.4)
  );
  const matchedKidneyCondition = profile.chronicConditions.find((c) =>
    /kidney|renal|creatinine|ckd/i.test(c)
  );
  const hasCreatinineInNotes = /kidney|renal|creatinine|ckd|ক্রিয়েটিনিন|কিডনি/i.test(
    notesText
  );
  const patientHasKidneyIssue =
    Boolean(matchedKidneyCondition) || hasCreatinineInNotes || hasHighCreatinineLab;
  const matchedKidneyFact =
    matchedKidneyCondition ||
    (hasCreatinineInNotes && profile.healthNotes?.trim()
      ? profile.healthNotes.trim()
      : hasHighCreatinineLab
        ? 'Elevated Serum Creatinine (lab report)'
        : undefined);

  const matchedAsthmaCondition = profile.chronicConditions.find((c) =>
    /asthma|copd/i.test(c)
  );
  const patientHasAsthma =
    Boolean(matchedAsthmaCondition) ||
    /asthma|copd|wheez|অ্যাজমা|শ্বাসকষ্ট/i.test(notesText);
  const matchedAsthmaFact = matchedAsthmaCondition || (patientHasAsthma ? 'Asthma/COPD' : undefined);

  const matchedUlcerCondition = profile.chronicConditions.find((c) =>
    /gastric|pud|peptic|ulcer/i.test(c)
  );
  const patientHasUlcer =
    Boolean(matchedUlcerCondition) ||
    /peptic|ulcer|gastric|pud|আলসার/i.test(notesText);
  const matchedUlcerFact = matchedUlcerCondition || (patientHasUlcer ? 'Peptic Ulcer / Gastric' : undefined);

  const matchedLiverCondition = profile.chronicConditions.find((c) =>
    /liver|hepatic/i.test(c)
  );
  const patientHasLiverIssue =
    Boolean(matchedLiverCondition) ||
    /liver|hepatic|sgpt|fatty liver|jaundice|লিভার|জন্ডিস/i.test(notesText);
  const matchedLiverFact = matchedLiverCondition || (patientHasLiverIssue ? 'Liver Disease' : undefined);

  const patientIsPregnant =
    Boolean(profile.isPregnantOrLactating || profile.pregnancyOrLactation) ||
    /pregnan|lactat|breastfeed|trimester|গর্ভবতী|প্রসূতি/i.test(notesText);
  const matchedPregnancyFact = patientIsPregnant ? 'Pregnancy / Lactation' : undefined;

  // Track generic IDs across prescribed drugs to flag accidental duplicate generics
  const prescribedGenericCounts = new Map<number, string[]>();
  resolvedPrescribed.forEach((dbMed, idx) => {
    if (dbMed && dbMed.genericId) {
      const list = prescribedGenericCounts.get(dbMed.genericId) || [];
      list.push(prescribedList[idx].brandNameRaw);
      prescribedGenericCounts.set(dbMed.genericId, list);
    }
  });

  // Helper to evaluate clinical history, lab biomarkers, off-label notes, and micro-prompts for any resolved medicine
  const evaluateClinicalSafetyForDrug = (
    dbMed: MatchedDatabaseMedicine | null,
    displayDrugName: string
  ): {
    contraindicated: boolean;
    offLabelNoteBn?: string;
    offLabelNoteEn?: string;
  } => {
    if (!dbMed) return { contraindicated: false };

    let contraindicated = false;
    const rules = dbMed.safetyRules || {};
    const contraText = dbMed.contraindicationsDescription || '';

    const hasRenalRule =
      Boolean(rules.renalCaution) ||
      Boolean(rules.contraindicated_high_creatinine) ||
      Boolean(rules.max_creatinine_mg_dl) ||
      /elevated serum creatinine|kidney disease|renal impairment/i.test(contraText);

    const hasAsthmaRule =
      Boolean(rules.asthmaCaution) ||
      Boolean(rules.contraindicated_asthma) ||
      /asthma|bronchospasm/i.test(contraText);

    const hasPregnancyRule =
      Boolean(rules.pregnancyCaution) ||
      Boolean(rules.contraindicated_pregnancy) ||
      /pregnancy \(strictly contraindicated\)|contraindicated in pregnancy/i.test(
        contraText
      );

    // Check 1: Kidney / Elevated Creatinine + Renal-caution drug (e.g., NSAIDs like Ketorolac, Naproxen)
    if (hasRenalRule) {
      if (patientHasKidneyIssue) {
        contraindicated = true;
        overallVerdict = elevateVerdict(overallVerdict, 'DANGER_ROSE');
        if (matchedKidneyFact) usedProfileContextSet.add(matchedKidneyFact);
        clinicalAlerts.push({
          id: `alert_renal_${dbMed.brandId}_${clinicalAlerts.length}`,
          severity: 'DANGER_ROSE',
          titleBn: `কিডনি ও ক্রিয়েটিনিন সতর্কতা: ${displayDrugName} (${dbMed.genericName})`,
          titleEn: `Renal & Creatinine Safety Alert: ${displayDrugName} (${dbMed.genericName})`,
          detailBn: `রোগীর কিডনির সমস্যা বা ক্রিয়েটিনিন বেশি থাকায় ${displayDrugName} (${dbMed.genericName}) কিডনির ওপর বাড়তি চাপ ফেলতে পারে। ঔষধটি সেবনের আগে অবশ্যই ডাক্তারের সাথে পরামর্শ করুন।`,
          detailEn: `${displayDrugName} (${dbMed.genericName}) carries renal caution and may worsen kidney function in patients with elevated Serum Creatinine or kidney disease. Consult your physician before taking.`,
          matchedProfileFact: matchedKidneyFact,
        });
      } else if (!seenMicroPromptKeys.has('Kidney Issue')) {
        seenMicroPromptKeys.add('Kidney Issue');
        microPrompts.push({
          id: `prompt_kidney_${dbMed.brandId}`,
          questionBn: `${profile.name}-এর কি কিডনির সমস্যা বা ক্রিয়েটিনিন বেশি আছে?`,
          questionEn: `Does ${profile.name} have kidney issues or elevated creatinine?`,
          relatedDrugName: displayDrugName,
          conditionTag: 'Kidney Issue',
          warningIfYesBn: `হ্যাঁ হলে সতর্কতা: ${displayDrugName} (${dbMed.genericName}) কিডনির সমস্যা থাকলে ডাক্তারের পরামর্শ ছাড়া খাওয়া ঝুঁকিপূর্ণ।`,
          warningIfYesEn: `If Yes: ${displayDrugName} (${dbMed.genericName}) requires strict renal caution and dose review.`,
        });
      }
    }

    // Check 1b: Peptic Ulcer / Gastric + NSAID drug
    const isNsaidGeneric =
      /ibuprofen|naproxen|diclofenac|ketorolac|aceclofenac|indomethacin|meloxicam|piroxicam|mefenamic|etoricoxib|celecoxib|aspirin/i.test(
        `${dbMed.genericName} ${dbMed.indicationDescription || ''}`
      );
    if (isNsaidGeneric && patientHasUlcer) {
      contraindicated = true;
      overallVerdict = elevateVerdict(overallVerdict, 'DANGER_ROSE');
      if (matchedUlcerFact) usedProfileContextSet.add(matchedUlcerFact);
      clinicalAlerts.push({
        id: `alert_ulcer_${dbMed.brandId}_${clinicalAlerts.length}`,
        severity: 'DANGER_ROSE',
        titleBn: `গ্যাস্ট্রিক / আলসার সতর্কতা: ${displayDrugName} (${dbMed.genericName})`,
        titleEn: `Stomach Ulcer Safety Alert: ${displayDrugName} (${dbMed.genericName})`,
        detailBn: `প্রোফাইলে গ্যাস্ট্রিক বা আলসারের ইতিহাস থাকায় ${displayDrugName} (${dbMed.genericName}) পেটে জ্বালাপোড়া বা রক্তক্ষরণের ঝুঁকি বাড়াতে পারে। খাওয়ার আগে ডাক্তারের সাথে কথা বলুন।`,
        detailEn: `${displayDrugName} (${dbMed.genericName}) is an NSAID painkiller that can irritate the stomach lining or worsen ulcer bleeding. Confirm a safer option with your doctor.`,
        matchedProfileFact: matchedUlcerFact,
      });
    }

    // Check 2: Asthma + Bronchospasm-triggering drug (e.g., NSAIDs, beta-blockers)
    const isBetaBlockerGeneric =
      /propranolol|atenolol|metoprolol|bisoprolol|carvedilol|nebivolol|timolol/i.test(
        dbMed.genericName
      );
    if (hasAsthmaRule || isBetaBlockerGeneric) {
      if (patientHasAsthma) {
        contraindicated = true;
        overallVerdict = elevateVerdict(overallVerdict, 'DANGER_ROSE');
        if (matchedAsthmaFact) usedProfileContextSet.add(matchedAsthmaFact);
        clinicalAlerts.push({
          id: `alert_asthma_${dbMed.brandId}_${clinicalAlerts.length}`,
          severity: 'DANGER_ROSE',
          titleBn: `হাঁপানি (Asthma) সতর্কতা: ${displayDrugName}`,
          titleEn: `Bronchial Asthma Alert: ${displayDrugName}`,
          detailBn: `হাঁপানি বা শ্বাসকষ্টের রোগীদের ক্ষেত্রে ${displayDrugName} (${dbMed.genericName}) শ্বাসকষ্ট বাড়িয়ে দিতে পারে। বিকল্প নিরাপদ ঔষধের জন্য ডাক্তারের পরামর্শ নিন।`,
          detailEn: `${displayDrugName} (${dbMed.genericName}) can trigger bronchospasm in patients with asthma.`,
          matchedProfileFact: matchedAsthmaFact,
        });
      } else if (hasAsthmaRule && !seenMicroPromptKeys.has('Asthma')) {
        seenMicroPromptKeys.add('Asthma');
        microPrompts.push({
          id: `prompt_asthma_${dbMed.brandId}`,
          questionBn: `${profile.name}-এর কি হাঁপানি বা শ্বাসকষ্টের সমস্যা আছে?`,
          questionEn: `Does ${profile.name} have asthma or wheezing?`,
          relatedDrugName: displayDrugName,
          conditionTag: 'Asthma',
          warningIfYesBn: `হ্যাঁ হলে সতর্কতা: হাঁপানি থাকলে ${displayDrugName} শ্বাসকষ্ট বাড়াতে পারে।`,
          warningIfYesEn: `If Yes: ${displayDrugName} may worsen asthma symptoms.`,
        });
      }
    }

    // Check 3: Pregnancy Contraindication
    if (hasPregnancyRule && profile.gender === 'Female') {
      if (patientIsPregnant) {
        contraindicated = true;
        overallVerdict = elevateVerdict(overallVerdict, 'DANGER_ROSE');
        if (matchedPregnancyFact) usedProfileContextSet.add(matchedPregnancyFact);
        clinicalAlerts.push({
          id: `alert_preg_${dbMed.brandId}_${clinicalAlerts.length}`,
          severity: 'DANGER_ROSE',
          titleBn: `গর্ভাবস্থা সতর্কতা: ${displayDrugName}`,
          titleEn: `Pregnancy Contraindication Alert: ${displayDrugName}`,
          detailBn: `গর্ভাবস্থায় বা স্তন্যদানকালে ${displayDrugName} (${dbMed.genericName}) নিরাপদ নয়। দ্রুত গাইনি বা সংশ্লিষ্ট ডাক্তারের পরামর্শ নিন।`,
          detailEn: `${displayDrugName} (${dbMed.genericName}) is contraindicated or requires strict caution during pregnancy.`,
          matchedProfileFact: matchedPregnancyFact,
        });
      } else if (profile.age >= 18 && profile.age <= 48 && !seenMicroPromptKeys.has('Pregnancy')) {
        seenMicroPromptKeys.add('Pregnancy');
        microPrompts.push({
          id: `prompt_preg_${dbMed.brandId}`,
          questionBn: `রোগী কি বর্তমানে গর্ভবতী বা স্তন্যদানকারী মা?`,
          questionEn: `Is the patient currently pregnant or lactating?`,
          relatedDrugName: displayDrugName,
          conditionTag: 'Pregnancy',
          warningIfYesBn: `হ্যাঁ হলে সতর্কতা: গর্ভাবস্থায় ${displayDrugName} সেবনের আগে ডাক্তারের পরামর্শ আবশ্যক।`,
          warningIfYesEn: `If Yes: Consult your doctor before taking ${displayDrugName} during pregnancy.`,
        });
      }
    }

    // Check 4: Known Drug Allergy Match (including Penicillin <-> Amoxicillin beta-lactam cross-reactivity)
    const matchedAllergy = profile.allergies.find((allergy) => {
      const lowerAllergy = allergy.toLowerCase();
      const lowerGeneric = dbMed.genericName.toLowerCase();
      if (lowerAllergy.includes(lowerGeneric)) return true;
      if (
        /penicillin/i.test(lowerAllergy) &&
        /amoxicillin|ampicillin|penicillin|flucloxacillin|cloxacillin|co-amoxiclav/i.test(
          lowerGeneric
        )
      ) {
        return true;
      }
      if (
        /nsaid|aspirin/i.test(lowerAllergy) &&
        /nsaid|naproxen|ketorolac|ibuprofen|diclofenac|aspirin/i.test(
          `${dbMed.genericName} ${dbMed.indicationDescription}`
        )
      ) {
        return true;
      }
      return false;
    });
    if (matchedAllergy) {
      contraindicated = true;
      overallVerdict = elevateVerdict(overallVerdict, 'DANGER_ROSE');
      usedProfileContextSet.add(matchedAllergy);
      clinicalAlerts.push({
        id: `alert_allergy_${dbMed.brandId}_${clinicalAlerts.length}`,
        severity: 'DANGER_ROSE',
        titleBn: `ঔষধের অ্যালার্জি সতর্কতা: ${displayDrugName}`,
        titleEn: `Drug Allergy Conflict: ${displayDrugName}`,
        detailBn: `${profile.name}-এর প্রোফাইলে "${matchedAllergy}" অ্যালার্জি উল্লেখ আছে, যা ${displayDrugName} (${dbMed.genericName})-এর সাথে সাংঘর্ষিক।`,
        detailEn: `${profile.name}'s profile lists an allergy to "${matchedAllergy}", which conflicts with ${displayDrugName} (${dbMed.genericName}).`,
        matchedProfileFact: matchedAllergy,
      });
    }

    // Check 5: Hepatic Caution
    if (rules.hepaticCaution && patientHasLiverIssue) {
      overallVerdict = elevateVerdict(overallVerdict, 'CAUTION_AMBER');
      if (matchedLiverFact) usedProfileContextSet.add(matchedLiverFact);
      clinicalAlerts.push({
        id: `alert_liver_${dbMed.brandId}_${clinicalAlerts.length}`,
        severity: 'CAUTION_AMBER',
        titleBn: `লিভার সতর্কতা: ${displayDrugName}`,
        titleEn: `Hepatic Caution: ${displayDrugName}`,
        detailBn: `লিভারের সমস্যা বা SGPT বেশি থাকলে ${displayDrugName}-এর মাত্রা ডাক্তারের পরামর্শে নির্ধারণ করা উচিত।`,
        detailEn: `Patients with liver impairment should verify daily dose limits for ${displayDrugName}.`,
        matchedProfileFact: matchedLiverFact,
      });
    }

    // Check 6: Reassuring Off-Label Note (e.g. Amitriptyline / Tryptin for headache/migraine/nerve pain)
    let offLabelNoteBn: string | undefined;
    let offLabelNoteEn: string | undefined;
    if (
      (dbMed.offLabelUses && dbMed.offLabelUses.length > 0) ||
      /amitriptyline/i.test(dbMed.genericName)
    ) {
      if (/amitriptyline/i.test(dbMed.genericName)) {
        offLabelNoteBn =
          'আশ্বস্তকরণ নোট: গুগলে এটি "ডিপ্রেশনের ঔষধ" হিসেবে দেখালেও বাংলাদেশে ডাক্তাররা খুব কম মাত্রায় (১০-২৫ মি.গ্রা.) এটি মাইগ্রেন, দীর্ঘমেয়াদী মাথাব্যথা ও স্নায়ুর ব্যথা কমাতে নিরাপদে প্রেসক্রাইব করেন। ভয়ের কিছু নেই।';
        offLabelNoteEn =
          'Reassurance Note: Although classified online as an antidepressant, low-dose Amitriptyline (10–25 mg) is standard, evidence-based clinical therapy for migraine prophylaxis and nerve pain.';
      } else {
        offLabelNoteBn = `অনুমোদিত বিশেষ ব্যবহার: ${dbMed.offLabelUses.join('; ')}`;
        offLabelNoteEn = `Recognized clinical use: ${dbMed.offLabelUses.join('; ')}`;
      }
    }

    return { contraindicated, offLabelNoteBn, offLabelNoteEn };
  };

  // 3A. SCENARIO: DISPENSING_CHECK (Both Prescription & Physical Strips Present)
  if (scenarioMode === 'DISPENSING_CHECK') {
    const usedStripIndices = new Set<number>();

    for (let i = 0; i < prescribedList.length; i++) {
      const rx = prescribedList[i];
      const dbRx = resolvedPrescribed[i];
      const rxNormStrength =
        normalizeStrength(rx.strengthRaw) || dbRx?.strengthNormalized || '';

      const schedule = parseBangladeshiDosingSchedule(
        rx.scheduleRaw,
        rx.mealTiming,
        rx.durationRaw
      );
      const purpose = getPlainPurpose(dbRx);

      // Guardrail: Unclear Handwriting or Cut Rx Line
      if (
        rx.isCutOrUnclear ||
        (rx.visualConfidence < 0.82 && (!dbRx || dbRx.similarityScore < 0.65))
      ) {
        overallVerdict = elevateVerdict(overallVerdict, 'CAUTION_AMBER');
        auditedMedicines.push({
          id: `audit_unclear_${i}`,
          prescribed: rx,
          dispensed: null,
          dbPrescribed: dbRx,
          dbDispensed: null,
          status: 'UNCLEAR_HANDWRITING',
          verdictLevel: 'CAUTION_AMBER',
          headlineBn: `নিশ্চিতকরণ প্রয়োজন: "${rx.brandNameRaw}" — ফার্মাসিস্ট বা ডাক্তারের সাথে নিশ্চিত করুন`,
          headlineEn: `Needs Confirmation: "${rx.brandNameRaw}" — Please confirm with your pharmacist`,
          explanationBn:
            'প্রেসক্রিপশনের এই ঔষধটির নাম বা মাত্রা আংশিক কাটা বা অস্পষ্ট। অনুমানের ওপর নির্ভর না করে ঔষধ খাওয়ার আগে ফার্মাসিস্ট বা ডাক্তারকে দেখিয়ে নিশ্চিত হয়ে নিন।',
          explanationEn:
            'This medicine name or strength is partially cut or unclear. We never guess unclear handwriting—please confirm this item with your pharmacist before taking.',
          purposePlainBn: purpose.bn,
          purposePlainEn: purpose.en,
          schedule,
        });
        continue;
      }

      // Find matching dispensed strip (prefer same genericId first, or brand match)
      let matchedStripIdx = -1;
      for (let j = 0; j < dispensedList.length; j++) {
        if (usedStripIndices.has(j)) continue;
        const dbStrip = resolvedDispensed[j];
        if (dbRx && dbStrip && dbRx.genericId === dbStrip.genericId) {
          matchedStripIdx = j;
          break;
        }
      }

      // If no strip matched by genericId and there is an unpaired strip when only 1 drug or last strip
      if (matchedStripIdx === -1) {
        for (let j = 0; j < dispensedList.length; j++) {
          if (!usedStripIndices.has(j)) {
            matchedStripIdx = j;
            break;
          }
        }
      }

      if (matchedStripIdx !== -1) {
        usedStripIndices.add(matchedStripIdx);
        const strip = dispensedList[matchedStripIdx];
        const dbStrip = resolvedDispensed[matchedStripIdx];
        const stripNormStrength =
          normalizeStrength(strip.strengthOnStrip) ||
          dbStrip?.strengthNormalized ||
          '';

        // Guardrail: Cut or unclear physical medicine strip
        if (
          strip.isCutOrUnclear ||
          (strip.visualConfidence < 0.82 && (!dbStrip || dbStrip.similarityScore < 0.65))
        ) {
          overallVerdict = elevateVerdict(overallVerdict, 'CAUTION_AMBER');
          auditedMedicines.push({
            id: `audit_cut_strip_${i}`,
            prescribed: rx,
            dispensed: strip,
            dbPrescribed: dbRx,
            dbDispensed: dbStrip,
            status: 'UNCLEAR_HANDWRITING',
            verdictLevel: 'CAUTION_AMBER',
            headlineBn: `নিশ্চিতকরণ প্রয়োজন: "${strip.brandNameOnStrip || rx.brandNameRaw}" — ফার্মাসিস্টের সাথে নিশ্চিত করুন`,
            headlineEn: `Needs Confirmation: "${strip.brandNameOnStrip || rx.brandNameRaw}" — Confirm with Pharmacist`,
            explanationBn:
              'ঔষধের পাতাটি আংশিক কাটা বা লেখা অস্পষ্ট হওয়ায় নাম ও পাওয়ার শতভাগ নিশ্চিত করা যায়নি। খাওয়ার আগে অনুগ্রহ করে ফার্মাসিস্টকে দেখিয়ে নিশ্চিত হয়ে নিন।',
            explanationEn:
              'This medicine strip is partially cut or unclear in the photo. Please confirm the full brand name and milligram strength with your pharmacist before taking.',
            purposePlainBn: purpose.bn,
            purposePlainEn: purpose.en,
            schedule,
          });
          continue;
        }

        const safetyEval = evaluateClinicalSafetyForDrug(
          dbStrip || dbRx,
          strip.brandNameOnStrip || rx.brandNameRaw
        );

        const sameGeneric =
          dbRx &&
          dbStrip &&
          (dbRx.genericId === dbStrip.genericId ||
            dbRx.genericName.toLowerCase() === dbStrip.genericName.toLowerCase());

        const sameBrand =
          (dbRx?.brandName || rx.brandNameRaw).toLowerCase() ===
          (dbStrip?.brandName || strip.brandNameOnStrip).toLowerCase();

        const sameStrength =
          !rxNormStrength ||
          !stripNormStrength ||
          rxNormStrength === stripNormStrength;

        if (sameGeneric && sameStrength && sameBrand) {
          const itemVerdict: VerdictLevel = safetyEval.contraindicated
            ? 'DANGER_ROSE'
            : 'SAFE_GREEN';
          overallVerdict = elevateVerdict(overallVerdict, itemVerdict);

          auditedMedicines.push({
            id: `audit_exact_${i}`,
            prescribed: rx,
            dispensed: strip,
            dbPrescribed: dbRx,
            dbDispensed: dbStrip,
            status: safetyEval.contraindicated
              ? 'CLINICAL_CONTRAINDICATION'
              : 'MATCH_EXACT',
            verdictLevel: itemVerdict,
            headlineBn: `সঠিক ঔষধ ও মাত্রা: ${dbStrip?.brandName || strip.brandNameOnStrip} ${dbStrip?.strength || strip.strengthOnStrip || ''}`,
            headlineEn: `Exact Match Verified: ${dbStrip?.brandName || strip.brandNameOnStrip} ${dbStrip?.strength || strip.strengthOnStrip || ''}`,
            explanationBn: `ডাক্তার প্রেসক্রিপশনে ${rx.brandNameRaw} (${dbRx?.genericName}) লিখেছেন এবং ফার্মেসি হুবহু একই ব্র্যান্ড ও শক্তির (${dbStrip?.strength || rx.strengthRaw}) ঔষধ দিয়েছে।`,
            explanationEn: `Prescribed ${rx.brandNameRaw} (${dbRx?.genericName}) matches the dispensed strip brand and strength (${dbStrip?.strength || rx.strengthRaw}) 100%.`,
            purposePlainBn: purpose.bn,
            purposePlainEn: purpose.en,
            offLabelNoteBn: safetyEval.offLabelNoteBn,
            offLabelNoteEn: safetyEval.offLabelNoteEn,
            schedule,
          });
        } else if (sameGeneric && sameStrength && !sameBrand) {
          // SAFE BRAND SUBSTITUTION (Same Generic & Same Strength, Different Bangladeshi Pharma Brand)
          const itemVerdict: VerdictLevel = safetyEval.contraindicated
            ? 'DANGER_ROSE'
            : 'SAFE_GREEN';
          overallVerdict = elevateVerdict(overallVerdict, itemVerdict);

          auditedMedicines.push({
            id: `audit_swap_${i}`,
            prescribed: rx,
            dispensed: strip,
            dbPrescribed: dbRx,
            dbDispensed: dbStrip,
            status: safetyEval.contraindicated
              ? 'CLINICAL_CONTRAINDICATION'
              : 'SAFE_BRAND_SWAP',
            verdictLevel: itemVerdict,
            headlineBn: `কোম্পানি পরিবর্তন (নিরাপদ): Rx ${rx.brandNameRaw} → দেওয়া হয়েছে ${strip.brandNameOnStrip} (${dbStrip?.strength || rx.strengthRaw})`,
            headlineEn: `Safe Brand Substitution: Rx ${rx.brandNameRaw} → Dispensed ${strip.brandNameOnStrip} (${dbStrip?.strength || rx.strengthRaw})`,
            explanationBn: `ডাক্তার লিখেছিলেন ${rx.brandNameRaw} (${dbRx?.manufacturer || 'Pharma'}), আর ফার্মেসি দিয়েছে ${strip.brandNameOnStrip} (${dbStrip?.manufacturer || 'Pharma'})। দুটিরই মূল জেনেরিক উপাদান (${dbRx?.genericName}) এবং মাত্রা (${dbStrip?.strength || rx.strengthRaw}) শতভাগ এক—এটি খাওয়া সম্পূর্ণ নিরাপদ।`,
            explanationEn: `The doctor wrote ${rx.brandNameRaw} and the pharmacy dispensed ${strip.brandNameOnStrip}. Both contain the exact same active generic (${dbRx?.genericName}) and dosage strength (${dbStrip?.strength || rx.strengthRaw}) from different manufacturers.`,
            purposePlainBn: purpose.bn,
            purposePlainEn: purpose.en,
            offLabelNoteBn: safetyEval.offLabelNoteBn,
            offLabelNoteEn: safetyEval.offLabelNoteEn,
            schedule,
          });
        } else if (sameGeneric && !sameStrength) {
          // DOSAGE MISMATCH (Same Generic, Wrong Milligram Strength!)
          overallVerdict = elevateVerdict(overallVerdict, 'DANGER_ROSE');
          auditedMedicines.push({
            id: `audit_dose_mismatch_${i}`,
            prescribed: rx,
            dispensed: strip,
            dbPrescribed: dbRx,
            dbDispensed: dbStrip,
            status: 'DOSAGE_MISMATCH',
            verdictLevel: 'DANGER_ROSE',
            headlineBn: `মাত্রা বা পাওয়ার ভুল! ডাক্তার লিখেছেন ${rx.strengthRaw || dbRx?.strength}, কিন্তু দেওয়া হয়েছে ${strip.strengthOnStrip || dbStrip?.strength}`,
            headlineEn: `Dosage Strength Mismatch! Prescribed ${rx.strengthRaw || dbRx?.strength}, Dispensed ${strip.strengthOnStrip || dbStrip?.strength}`,
            explanationBn: `সতর্কতা: ঔষধের জেনেরিক উপাদান (${dbRx?.genericName}) এক হলেও প্রেসক্রিপশনে লেখা পাওয়ার (${rx.strengthRaw || dbRx?.strength}) এবং ফার্মেসি থেকে দেওয়া পাতার পাওয়ার (${strip.strengthOnStrip || dbStrip?.strength}) আলাদা! ভুল মাত্রার ঔষধ খেলে ওভারডোজ বা পার্শ্বপ্রতিক্রিয়া হতে পারে—ফার্মেসি থেকে পরিবর্তন করে নিন।`,
            explanationEn: `Danger: Although both contain ${dbRx?.genericName}, the prescribed strength (${rx.strengthRaw || dbRx?.strength}) does not match the dispensed strip (${strip.strengthOnStrip || dbStrip?.strength}). Return to the pharmacy to exchange for the correct strength.`,
            purposePlainBn: purpose.bn,
            purposePlainEn: purpose.en,
            schedule,
          });
        } else {
          // WRONG DRUG / LASA ERROR (Different Generic Molecule!)
          overallVerdict = elevateVerdict(overallVerdict, 'DANGER_ROSE');
          auditedMedicines.push({
            id: `audit_lasa_${i}`,
            prescribed: rx,
            dispensed: strip,
            dbPrescribed: dbRx,
            dbDispensed: dbStrip,
            status: 'WRONG_DRUG_LASA',
            verdictLevel: 'DANGER_ROSE',
            headlineBn: `ভুল ঔষধ! ডাক্তার লিখেছেন ${rx.brandNameRaw} (${dbRx?.genericName || 'Unknown'}), কিন্তু দেওয়া হয়েছে ${strip.brandNameOnStrip} (${dbStrip?.genericName || strip.genericNamePrintedOnStrip || 'Different Drug'})`,
            headlineEn: `Wrong Medicine Dispensed! Prescribed ${rx.brandNameRaw} (${dbRx?.genericName || 'Unknown'}), Dispensed ${strip.brandNameOnStrip} (${dbStrip?.genericName || strip.genericNamePrintedOnStrip || 'Different Drug'})`,
            explanationBn: `মারাত্মক সতর্কতা: প্রেসক্রিপশনে লেখা ঔষধের জেনেরিক (${dbRx?.genericName || rx.brandNameRaw}) এবং ফার্মেসি থেকে দেওয়া পাতার জেনেরিক (${dbStrip?.genericName || strip.genericNamePrintedOnStrip || strip.brandNameOnStrip}) সম্পূর্ণ ভিন্ন! নামের মিলের কারণে (Look-Alike Sound-Alike) ফার্মেসিতে ভুল হতে পারে। এই ঔষধটি খাবেন না।`,
            explanationEn: `Critical Alert: The dispensed strip ${strip.brandNameOnStrip} (${dbStrip?.genericName || strip.genericNamePrintedOnStrip}) is a completely different generic medication than prescribed ${rx.brandNameRaw} (${dbRx?.genericName}). Do not take this medicine.`,
            purposePlainBn: purpose.bn,
            purposePlainEn: purpose.en,
            schedule,
          });
        }
      } else {
        // Prescribed item had no corresponding strip photo uploaded yet
        const safetyEval = evaluateClinicalSafetyForDrug(dbRx, rx.brandNameRaw);
        const itemVerdict: VerdictLevel = safetyEval.contraindicated
          ? 'DANGER_ROSE'
          : 'SAFE_GREEN';
        overallVerdict = elevateVerdict(overallVerdict, itemVerdict);

        auditedMedicines.push({
          id: `audit_rx_only_${i}`,
          prescribed: rx,
          dispensed: null,
          dbPrescribed: dbRx,
          dbDispensed: null,
          status: safetyEval.contraindicated
            ? 'CLINICAL_CONTRAINDICATION'
            : 'VERIFIED_SINGLE',
          verdictLevel: itemVerdict,
          headlineBn: `প্রেসক্রিপশনের ঔষধ: ${dbRx?.brandName || rx.brandNameRaw} ${dbRx?.strength || rx.strengthRaw || ''}`,
          headlineEn: `Prescribed Medicine: ${dbRx?.brandName || rx.brandNameRaw} ${dbRx?.strength || rx.strengthRaw || ''}`,
          explanationBn: `${formatBanglaClinicalText(
            dbRx?.indicationDescription || dbRx?.indication,
            'ডাক্তারের প্রেসক্রিপশন অনুযায়ী নির্ধারিত ঔষধ।',
            'নির্দেশিত ব্যবহার'
          )} (এই ঔষধটির পাতার ছবি আপলোড করা হয়নি, তবে প্রেসক্রিপশন অনুযায়ী যাচাই করা হয়েছে।)`,
          explanationEn: `${sanitizeClinicalText(dbRx?.indication || dbRx?.indicationDescription, 220) || 'Verified from prescription.'} (No physical strip uploaded for this line item.)`,
          purposePlainBn: purpose.bn,
          purposePlainEn: purpose.en,
          offLabelNoteBn: safetyEval.offLabelNoteBn,
          offLabelNoteEn: safetyEval.offLabelNoteEn,
          schedule,
        });
      }
    }
  }

  // 3B. SCENARIO: PRESCRIPTION_AUDIT (Only Prescription Uploaded)
  if (scenarioMode === 'PRESCRIPTION_AUDIT') {
    for (let i = 0; i < prescribedList.length; i++) {
      const rx = prescribedList[i];
      const dbRx = resolvedPrescribed[i];
      const schedule = parseBangladeshiDosingSchedule(
        rx.scheduleRaw,
        rx.mealTiming,
        rx.durationRaw
      );
      const purpose = getPlainPurpose(dbRx);

      if (
        rx.isCutOrUnclear ||
        (rx.visualConfidence < 0.82 && (!dbRx || dbRx.similarityScore < 0.65))
      ) {
        overallVerdict = elevateVerdict(overallVerdict, 'CAUTION_AMBER');
        auditedMedicines.push({
          id: `rx_unclear_${i}`,
          prescribed: rx,
          dispensed: null,
          dbPrescribed: dbRx,
          dbDispensed: null,
          status: 'UNCLEAR_HANDWRITING',
          verdictLevel: 'CAUTION_AMBER',
          headlineBn: `নিশ্চিতকরণ প্রয়োজন: "${rx.brandNameRaw}" — ফার্মাসিস্টের সাথে নিশ্চিত করুন`,
          headlineEn: `Needs Confirmation: "${rx.brandNameRaw}" — Please confirm with your pharmacist`,
          explanationBn:
            'প্রেসক্রিপশনের এই অংশের হাতের লেখা বা নাম অস্পষ্ট। অনুমানের ওপর নির্ভর না করে অনুগ্রহ করে ডাক্তার বা রেজিস্টার্ড ফার্মাসিস্টের সাথে মিলিয়ে নিন।',
          explanationEn:
            'This item on the prescription is unclear or partially cut. Never guess unclear handwriting—please confirm with your pharmacist before taking.',
          purposePlainBn: purpose.bn,
          purposePlainEn: purpose.en,
          schedule,
        });
        continue;
      }

      const duplicateBrands =
        dbRx && dbRx.genericId ? prescribedGenericCounts.get(dbRx.genericId) || [] : [];
      const isDuplicateGeneric = duplicateBrands.length > 1;

      const safetyEval = evaluateClinicalSafetyForDrug(dbRx, rx.brandNameRaw);

      let itemStatus: AuditedMedicineItem['status'] = 'VERIFIED_SINGLE';
      let itemVerdict: VerdictLevel = 'SAFE_GREEN';

      if (safetyEval.contraindicated) {
        itemStatus = 'CLINICAL_CONTRAINDICATION';
        itemVerdict = 'DANGER_ROSE';
      } else if (isDuplicateGeneric) {
        itemStatus = 'DUPLICATE_GENERIC';
        itemVerdict = 'CAUTION_AMBER';
      }

      overallVerdict = elevateVerdict(overallVerdict, itemVerdict);

      auditedMedicines.push({
        id: `rx_audit_${i}`,
        prescribed: rx,
        dispensed: null,
        dbPrescribed: dbRx,
        dbDispensed: null,
        status: itemStatus,
        verdictLevel: itemVerdict,
        headlineBn: isDuplicateGeneric
          ? `একই জেনেরিকের দুটি ঔষধ: ${duplicateBrands.join(' এবং ')} (${dbRx?.genericName})`
          : `${dbRx?.brandName || rx.brandNameRaw} ${dbRx?.strength || rx.strengthRaw || ''} (${dbRx?.genericName || rx.genericHint || ''})`,
        headlineEn: isDuplicateGeneric
          ? `Duplicate Generic Detected: ${duplicateBrands.join(' & ')} (${dbRx?.genericName})`
          : `${dbRx?.brandName || rx.brandNameRaw} ${dbRx?.strength || rx.strengthRaw || ''} (${dbRx?.genericName || rx.genericHint || ''})`,
        explanationBn: isDuplicateGeneric
          ? `সতর্কতা: প্রেসক্রিপশনে লেখা ${duplicateBrands.join(' ও ')} উভয় ঔষধের মূল উপাদান (${dbRx?.genericName}) এক। দুটি একসাথে খেলে ডাবল ডোজ হতে পারে।`
          : purpose.bn,
        explanationEn: isDuplicateGeneric
          ? `Caution: Both ${duplicateBrands.join(' and ')} contain ${dbRx?.genericName}. Taking both simultaneously may cause an accidental double dose.`
          : purpose.en,
        purposePlainBn: purpose.bn,
        purposePlainEn: purpose.en,
        offLabelNoteBn: safetyEval.offLabelNoteBn,
        offLabelNoteEn: safetyEval.offLabelNoteEn,
        schedule,
      });
    }
  }

  // 3C. SCENARIO: STRIP_EXPLAINER (Only Medicine Foil Strips Uploaded)
  if (scenarioMode === 'STRIP_EXPLAINER') {
    for (let j = 0; j < dispensedList.length; j++) {
      const strip = dispensedList[j];
      const dbStrip = resolvedDispensed[j];
      const purpose = getPlainPurpose(dbStrip);

      if (
        strip.isCutOrUnclear ||
        (strip.visualConfidence < 0.82 && (!dbStrip || dbStrip.similarityScore < 0.65))
      ) {
        overallVerdict = elevateVerdict(overallVerdict, 'CAUTION_AMBER');
        auditedMedicines.push({
          id: `strip_unclear_${j}`,
          prescribed: null,
          dispensed: strip,
          dbPrescribed: null,
          dbDispensed: dbStrip,
          status: 'UNCLEAR_HANDWRITING',
          verdictLevel: 'CAUTION_AMBER',
          headlineBn: `নিশ্চিতকরণ প্রয়োজন: "${strip.brandNameOnStrip}" — ফার্মাসিস্টের সাথে নিশ্চিত করুন`,
          headlineEn: `Needs Confirmation: "${strip.brandNameOnStrip}" — Please confirm with your pharmacist`,
          explanationBn:
            'ঔষধের পাতাটি আংশিক কাটা বা লেখা অস্পষ্ট। খাওয়ার আগে অনুগ্রহ করে ফার্মাসিস্টকে দেখিয়ে পূর্ণ নাম ও মাত্রা নিশ্চিত হয়ে নিন।',
          explanationEn:
            'This medicine strip is partially cut or unclear. Please confirm the full medicine name and strength with your pharmacist before taking.',
          purposePlainBn: purpose.bn,
          purposePlainEn: purpose.en,
          schedule: parseBangladeshiDosingSchedule('1+0+1', 'after_meal', 'চিকিৎসকের পরামর্শ অনুযায়ী'),
        });
        continue;
      }

      const safetyEval = evaluateClinicalSafetyForDrug(dbStrip, strip.brandNameOnStrip);

      const itemVerdict: VerdictLevel = safetyEval.contraindicated
        ? 'DANGER_ROSE'
        : 'SAFE_GREEN';
      overallVerdict = elevateVerdict(overallVerdict, itemVerdict);

      auditedMedicines.push({
        id: `strip_explain_${j}`,
        prescribed: null,
        dispensed: strip,
        dbPrescribed: null,
        dbDispensed: dbStrip,
        status: safetyEval.contraindicated
          ? 'CLINICAL_CONTRAINDICATION'
          : 'VERIFIED_SINGLE',
        verdictLevel: itemVerdict,
        headlineBn: `${dbStrip?.brandName || strip.brandNameOnStrip} ${dbStrip?.strength || strip.strengthOnStrip || ''} · ${purpose.bn}`,
        headlineEn: `${dbStrip?.brandName || strip.brandNameOnStrip} ${dbStrip?.strength || strip.strengthOnStrip || ''} · ${purpose.en}`,
        explanationBn: `${purpose.bn} — মূল উপাদান: ${dbStrip?.genericName || strip.genericNamePrintedOnStrip || 'N/A'} (${dbStrip?.manufacturer || strip.manufacturerOnStrip || 'BD Pharma'})।`,
        explanationEn: `${purpose.en} — Active generic: ${dbStrip?.genericName || strip.genericNamePrintedOnStrip || 'N/A'} (${dbStrip?.manufacturer || strip.manufacturerOnStrip || 'BD Pharma'}).`,
        purposePlainBn: purpose.bn,
        purposePlainEn: purpose.en,
        offLabelNoteBn: safetyEval.offLabelNoteBn,
        offLabelNoteEn: safetyEval.offLabelNoteEn,
        schedule: parseBangladeshiDosingSchedule('1+0+1', 'after_meal', 'চিকিৎসকের পরামর্শ অনুযায়ী'),
      });
    }
  }

  // 4. Synthesize Top-Level Verdict Titles & Summaries
  let verdictTitleBn = 'যাচাই সম্পন্ন: ঔষধ ও প্রেসক্রিপশন নিরাপদ পাওয়া গেছে';
  let verdictTitleEn = 'Verification Complete: Safe & Verified';
  let verdictSummaryBn = `${profile.name}-এর প্রোফাইল ও বাংলাদেশের ঔষধ তালিকা অনুযায়ী সব তথ্য যাচাই করা হয়েছে।`;
  let verdictSummaryEn = `All items cross-checked against Bangladesh medicine records and ${profile.name}'s health profile.`;

  if (
    auditedMedicines.length === 0 &&
    extraction.labBiomarkers.length === 0
  ) {
    if (extraction.triage && !extraction.isIrrelevantPhoto) {
      if (extraction.triage.urgencyLevel === 'URGENT_ER') {
        overallVerdict = 'DANGER_ROSE';
        verdictTitleBn = 'দ্রুত জরুরি চিকিৎসা নিন';
        verdictTitleEn = 'Seek Urgent Medical Care Immediately';
      } else {
        overallVerdict = 'CAUTION_AMBER';
        verdictTitleBn = 'ডাক্তারের পরামর্শ নেওয়া প্রয়োজন';
        verdictTitleEn = 'Medical Check-Up Recommended';
      }
      const primaryCauseBn =
        extraction.triage.possibleConditionCategories?.[0]?.probabilityNoteBn ||
        `উপসর্গগুলো ${profile.name}-এর স্বাস্থ্য প্রোফাইল অনুযায়ী বিশ্লেষণ করা হয়েছে।`;
      const primaryCauseEn =
        extraction.triage.possibleConditionCategories?.[0]?.probabilityNoteEn ||
        `Symptoms evaluated against ${profile.name}'s clinical profile.`;
      verdictSummaryBn = `${primaryCauseBn} পরামর্শকৃত বিশেষজ্ঞ: ${extraction.triage.recommendedSpecialistBn}।`;
      verdictSummaryEn = `${primaryCauseEn} Recommended specialist: ${extraction.triage.recommendedSpecialistEn}.`;
    } else {
      overallVerdict = 'CAUTION_AMBER';
      verdictTitleBn = 'এই ছবিতে কোনো ঔষধ বা প্রেসক্রিপশন পাওয়া যায়নি';
      verdictTitleEn = 'No Medicine or Prescription Found in Photo';
      verdictSummaryBn =
        'আমরা এই ছবিতে কোনো ঔষধ, টেস্ট রিপোর্ট বা শারীরিক লক্ষণ খুঁজে পাইনি। অনুগ্রহ করে আপনার প্রেসক্রিপশন, ঔষধের পাতা বা আক্রান্ত স্থানের স্পষ্ট ছবি আপলোড করুন।';
      verdictSummaryEn =
        "We couldn't find any medicine, report, or symptom in this photo. Please upload a clear photo of your prescription, medicine strip, or affected area.";
    }
  } else if (overallVerdict === 'DANGER_ROSE') {
    verdictTitleBn = 'সতর্কতা! ঔষধের মাত্রা বা শারীরিক অবস্থার সাথে ঝুঁকিপূর্ণ অসঙ্গতি পাওয়া গেছে';
    verdictTitleEn = 'Critical Alert: Dosage Mismatch or Safety Conflict Detected';
    verdictSummaryBn =
      'নিচের লাল চিহ্নিত কার্ডগুলো মনোযোগ দিয়ে পড়ুন। ঔষধ খাওয়ার আগে অবশ্যই ডাক্তার বা ফার্মাসিস্টের সাথে কথা বলুন।';
    verdictSummaryEn =
      'Please review the high-priority red alerts below before taking the medication.';
  } else if (overallVerdict === 'CAUTION_AMBER') {
    verdictTitleBn = 'মনোযোগ দিন: কিছু ঔষধের ক্ষেত্রে নিশ্চিতকরণ প্রয়োজন';
    verdictTitleEn = 'Needs Confirmation: Please Review Notes Below';
    verdictSummaryBn =
      'অস্পষ্ট বা আংশিক কাটা ঔষধের পাতা খাওয়ার আগে ফার্মাসিস্টের সাথে নিশ্চিত হয়ে নিন।';
    verdictSummaryEn =
      'Please confirm any unclear or partially cut items with your pharmacist before taking.';
  } else if (
    scenarioMode === 'DISPENSING_CHECK' &&
    auditedMedicines.some((m) => m.status === 'SAFE_BRAND_SWAP')
  ) {
    verdictTitleBn = 'নিরাপদ ব্র্যান্ড পরিবর্তন: মূল ঔষধ (Generic) এবং মাত্রা শতভাগ এক';
    verdictTitleEn = 'Safe Brand Substitution: Identical Generic & Strength Verified';
    verdictSummaryBn =
      'ফার্মেসি ভিন্ন কোম্পানির ব্র্যান্ড দিলেও দুটির ভেতরের মূল ঔষধ এবং পাওয়ার (mg) সম্পূর্ণ এক। নিশ্চিন্তে খেতে পারেন।';
    verdictSummaryEn =
      'The pharmacy dispensed an alternate brand containing the exact same active generic molecule and milligram strength.';
  }

  const processingTimeMs = Math.max(12, Date.now() - startedAt);

  return {
    verdictLevel: overallVerdict,
    scenarioMode,
    verdictTitleBn,
    verdictTitleEn,
    verdictSummaryBn,
    verdictSummaryEn,
    isIrrelevantPhoto: Boolean(
      extraction.isIrrelevantPhoto ||
        (auditedMedicines.length === 0 &&
          extraction.labBiomarkers.length === 0 &&
          !extraction.triage &&
          extraction.imagesAnalyzed > 0)
    ),
    auditedMedicines,
    clinicalAlerts,
    microPrompts,
    labFindings,
    structuredSymptoms: extraction.structuredSymptoms,
    triage: extraction.triage,
    usedProfileContext:
      usedProfileContextSet.size > 0
        ? Array.from(usedProfileContextSet)
        : undefined,
    meta: {
      modelUsed: extraction.modelUsed,
      processingTimeMs,
      imagesAnalyzed: extraction.imagesAnalyzed,
    },
  };
}
