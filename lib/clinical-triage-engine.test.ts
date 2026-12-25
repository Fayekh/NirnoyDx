import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeToMemberProfile,
  mergeProfileAutoUpdates,
  extractSilentEntitiesRound0,
  detectRedFlagShortCircuit,
  detectSilentVideoCheckTrigger,
  evaluateMedicineReactionRisk,
  formatLabValuesForProfileNote,
  runDeterministicAdaptiveTriageStep,
  filterSpecialistsByKeyAndCity,
  normalizeBangladeshDivision,
  parseLiveWebSpecialistsJson,
  rephraseClutteredSymptomText,
  rephraseAndEnsureChiefComplaints,
  formatRephrasedSymptomsSummary,
} from './clinical-triage-engine';

test('normalizeToMemberProfile and mergeProfileAutoUpdates enrich Tier 1 MemberProfile and backgroundVault', () => {
  const base = normalizeToMemberProfile({
    id: 'mother-1',
    name: 'Rahima Begum',
    age: 48,
    sex: 'Female',
    conditions: ['Gastric'],
    allergies: ['Penicillin'],
    regularMedications: ['Sergel 20'],
    baselineLabNotes: 'Serum Creatinine 1.4 mg/dL',
  });

  assert.equal(base.sex, 'Female');
  assert.equal(base.gender, 'Female');
  assert.ok(base.conditions.includes('Gastric/PUD'));
  assert.equal(base.backgroundVault.city, 'Rajshahi');

  const { updatedProfile, updatedFieldsLabels } = mergeProfileAutoUpdates(
    base,
    {
      conditionsToAdd: ['Hypertension (HTN)'],
      pastSurgicalHistoryToAdd: ['LUCS (C-Section)'],
      personalHabitsToAdd: ['Betel leaf (Paan/Jorda)'],
      lmpDate: 'Post-menopausal',
      maritalStatus: 'Married',
      occupation: 'Homemaker',
      waterSupply: 'Filtered',
    }
  );

  assert.ok(updatedProfile.conditions.includes('Hypertension (HTN)'));
  assert.ok(
    updatedProfile.backgroundVault.pastSurgicalHistory.includes(
      'LUCS (C-Section)'
    )
  );
  assert.ok(
    updatedProfile.backgroundVault.personalHabits.includes(
      'Betel leaf (Paan/Jorda)'
    )
  );
  assert.equal(
    updatedProfile.backgroundVault.femaleHistory.lmpDate,
    'Post-menopausal'
  );
  assert.equal(updatedProfile.backgroundVault.maritalStatus, 'Married');
  assert.equal(updatedProfile.backgroundVault.occupation, 'Homemaker');
  assert.equal(
    updatedProfile.backgroundVault.socioeconomicWater.waterSupply,
    'Filtered'
  );
  assert.ok(updatedFieldsLabels.length >= 6);
});

test('Round 0 Silent Entity Extraction parses Bangla RHC pain + bilious vomiting and skips already-answered questions', () => {
  const motherProfile = normalizeToMemberProfile({
    id: 'mother-1',
    name: 'Ayesha Mother',
    age: 48,
    sex: 'Female',
    conditions: ['Gastric/PUD'],
    baselineLabNotes: 'Serum Creatinine 1.4 mg/dL, Mild Fatty Liver on USG',
  });

  const statement =
    'আমার মায়ের ১ ঘন্টা ধরে পেটের ডান দিকে প্রচন্ড ব্যথা হচ্ছে এবং সবুজ রঙের বমি হয়েছে';

  const extracted = extractSilentEntitiesRound0(statement, motherProfile);
  assert.equal(
    extracted.hpiStructured.painAnalysis?.site,
    'Right hypochondrium (Upper right abdomen)'
  );
  assert.equal(extracted.hpiStructured.vomiting.present, true);
  assert.ok(
    extracted.hpiStructured.vomiting.contentAndColor?.includes('Bilious')
  );

  // Run Round 0 via orchestrator: should NOT ask pain.site or vomiting.details again
  const step0 = runDeterministicAdaptiveTriageStep({
    memberProfile: motherProfile,
    initialStatement: statement,
    currentRound: 0,
    language: 'bn',
  });

  assert.equal(step0.isComplete, false);
  assert.equal(step0.currentRound, 1);
  assert.ok(step0.nextQuestions.length > 0 && step0.nextQuestions.length <= 3);
  const askedTargets = step0.nextQuestions.map((q) => q.targetField);
  assert.ok(!askedTargets.includes('pain.site'));
  assert.ok(!askedTargets.includes('vomiting.details'));
});

test('Red-Flag Short-Circuit immediately completes on Round 0 with urgency RED for crushing chest pain radiating to left arm', () => {
  const fatherProfile = normalizeToMemberProfile({
    id: 'father-1',
    name: 'Rahim Uddin',
    age: 58,
    sex: 'Male',
    conditions: ['Hypertension (HTN)', 'Type-2 Diabetes (DM)'],
  });

  const statement =
    'Severe crushing chest pain radiating to left arm and jaw with sweating for 30 minutes';

  assert.equal(
    detectRedFlagShortCircuit(
      statement,
      extractSilentEntitiesRound0(statement, fatherProfile).hpiStructured,
      fatherProfile
    ),
    true
  );

  const step0 = runDeterministicAdaptiveTriageStep({
    memberProfile: fatherProfile,
    initialStatement: statement,
    currentRound: 0,
    language: 'en',
  });

  assert.equal(step0.isComplete, true);
  assert.equal(step0.redFlagShortCircuit, true);
  assert.equal(step0.nextQuestions.length, 0);
  assert.equal(step0.caseSheet?.triageOutput.urgency, 'RED');
  assert.equal(
    step0.caseSheet?.triageOutput.recommendedSpecialtyKey,
    'CARDIOLOGY'
  );
});

test('Multi-round completion generates MBBS HPI prose, filters baseline Creatinine from workup, and warns against NSAIDs', () => {
  const motherProfile = normalizeToMemberProfile({
    id: 'mother-1',
    name: 'Fatema Begum',
    age: 48,
    sex: 'Female',
    conditions: ['Gastric/PUD', 'Kidney Disease (CKD)'],
    allergies: ['Aspirin/NSAIDs'],
    regularMedications: ['Sergel 20', 'Bizoran 5/20'],
    baselineLabNotes: 'Serum Creatinine 1.4 mg/dL, Mild Fatty Liver on USG',
  });

  const statement =
    'My mother has severe upper right stomach pain for 1.5 hours and vomited greenish liquid';

  const finalStep = runDeterministicAdaptiveTriageStep({
    memberProfile: motherProfile,
    initialStatement: statement,
    currentRound: 2,
    forceComplete: true,
    roundAnswers: [
      {
        questionId: 'q_pain_character_radiation',
        targetField: 'pain.characterAndRadiation',
        targetTier: 'HPI',
        selectedValues: [
          'Colicky cramping pain',
          'Radiating to back and right shoulder',
        ],
      },
      {
        questionId: 'q_fever_check',
        targetField: 'fever',
        targetTier: 'HPI',
        selectedValues: ['No fever'],
      },
      {
        questionId: 'q_episode_self_med',
        targetField: 'episodeSelfMedication',
        targetTier: 'HPI',
        selectedValues: ['Tab. Sergel 20mg'],
      },
      {
        questionId: 'q_profile_surgery',
        targetField: 'profile.pastSurgicalHistory',
        targetTier: 'PROFILE',
        selectedValues: ['LUCS (C-Section)'],
      },
    ],
    language: 'en',
  });

  assert.equal(finalStep.isComplete, true);
  assert.ok(finalStep.caseSheet);
  const sheet = finalStep.caseSheet!;
  assert.match(sheet.shareCode, /^CS-\d{4}[A-Z]$/);
  assert.ok(sheet.hpiClinicalProse.includes('48-year-old'));
  assert.ok(sheet.hpiClinicalProse.includes('right hypochondrium'));
  assert.ok(sheet.hpiClinicalProse.includes('No history of'));
  assert.ok(sheet.hpiClinicalProse.includes('Sergel 20mg'));

  // NSAID safety warning and fasting USG note must be present
  assert.ok(
    sheet.triageOutput.preConsultationSafetyNotesEn.some((n) =>
      n.includes('NSAID')
    )
  );
  assert.ok(
    sheet.triageOutput.preConsultationSafetyNotesEn.some((n) =>
      n.includes('NPO')
    )
  );

  // Profile auto-updates should capture LUCS surgery
  assert.ok(
    finalStep.profileAutoUpdates.pastSurgicalHistoryToAdd?.includes(
      'LUCS (C-Section)'
    )
  );
});

test('filterSpecialistsByKeyAndCity returns matching Rajshahi and Dhaka specialists', () => {
  const rajGastro = filterSpecialistsByKeyAndCity(
    'GASTROENTEROLOGY',
    'Rajshahi'
  );
  assert.ok(rajGastro.length >= 2);
  assert.ok(rajGastro.every((d) => d.city === 'Rajshahi'));

  const dhakaCardio = filterSpecialistsByKeyAndCity('CARDIOLOGY', 'Dhaka');
  assert.ok(dhakaCardio.length >= 1);
  assert.equal(dhakaCardio[0].city, 'Dhaka');
});

test('normalizeBangladeshDivision and parseLiveWebSpecialistsJson support all 8 Divisions and strip markdown JSON fences', () => {
  assert.equal(normalizeBangladeshDivision('Chittagong'), 'Chattogram');
  assert.equal(normalizeBangladeshDivision('ময়মনসিংহ'), 'Mymensingh');
  assert.equal(normalizeBangladeshDivision('Barisal'), 'Barishal');
  assert.equal(normalizeBangladeshDivision('Rangpur'), 'Rangpur');
  assert.equal(normalizeBangladeshDivision('Khulna'), 'Khulna');
  assert.equal(normalizeBangladeshDivision('Sylhet'), 'Sylhet');

  const rawGroundedMarkdown = `Here are the top gastroenterologists in Khulna Division:
\`\`\`json
[
  {
    "doctor_name": "Prof. Dr. S.M. Kamal",
    "qualifications": "MBBS, FCPS (Medicine), MD (Gastroenterology)",
    "designation": "Professor & Head, Dept. of Gastroenterology",
    "institute": "Khulna Medical College & Hospital",
    "chamber_name": "Popular Diagnostic Centre, Khulna",
    "chamber_address": "37 KDA Avenue, Moylapota, Khulna",
    "visiting_hours": "4:00 PM – 8:30 PM (Closed Friday)",
    "appointment_phone": "+8801711298841",
    "source_url": "https://www.doctorbangladesh.com/dr-sm-kamal/"
  }
]
\`\`\``;

  const doctors = parseLiveWebSpecialistsJson(
    rawGroundedMarkdown,
    'Khulna',
    'GASTROENTEROLOGY',
    'Gastroenterology Specialist'
  );

  assert.equal(doctors.length, 1);
  assert.equal(doctors[0].doctor_name, 'Prof. Dr. S.M. Kamal');
  assert.equal(doctors[0].division, 'Khulna');
  assert.equal(doctors[0].appointment_phone, '+8801711298841');
  assert.equal(
    doctors[0].source_url,
    'https://www.doctorbangladesh.com/dr-sm-kamal/'
  );
});

test('Case sheet never fabricates unasked clinical details and explicitly discloses triage assumptions', () => {
  const unconfiguredProfile = normalizeToMemberProfile({
    id: 'guest-1',
    name: 'Karim Ahmed',
    age: 34,
    sex: 'Male',
    conditions: [],
    allergies: [],
    regularMedications: [],
    conditionsConfirmedNone: false,
    allergiesConfirmedNone: false,
    regularMedsConfirmedNone: false,
    surgeriesConfirmedNone: false,
  });

  // Statement without duration, without bowel/bladder, without hematemesis/melena
  const statement = 'I have upper stomach pain';
  const extracted = extractSilentEntitiesRound0(statement, unconfiguredProfile);

  // Duration was not stated so it must be marked durationAssumed = true
  assert.equal(extracted.chiefComplaints[0].durationAssumed, true);
  assert.ok(
    extracted.chiefComplaints[0].duration.includes('Not specified')
  );

  // Force complete without answering any follow-up questions
  const step = runDeterministicAdaptiveTriageStep({
    memberProfile: unconfiguredProfile,
    initialStatement: statement,
    currentRound: 1,
    forceComplete: true,
    roundAnswers: [],
    language: 'en',
  });

  const sheet = step.caseSheet!;
  assert.ok(sheet);

  // HPI prose must NOT fabricate unasked negatives like hematemesis, melena, normal bowel/bladder, or "previously healthy"
  assert.ok(!sheet.hpiClinicalProse.includes('hematemesis'));
  assert.ok(!sheet.hpiClinicalProse.includes('melena'));
  assert.ok(!sheet.hpiClinicalProse.includes('Bowel and bladder habits are normal'));
  assert.ok(!sheet.hpiClinicalProse.includes('previously healthy'));
  assert.ok(sheet.hpiClinicalProse.includes('duration not mentioned'));

  // Plain-language disclosure of assumptions & unasked items must be populated
  assert.ok(Array.isArray(sheet.clinicalAssumptions));
  assert.ok(sheet.clinicalAssumptions!.length >= 3);
  assert.ok(
    sheet.clinicalAssumptions!.some((a) =>
      a.includes("didn't mention how long")
    )
  );
  assert.ok(
    sheet.clinicalAssumptions!.some((a) =>
      a.includes('drug allergies') || a.includes("weren't mentioned")
    )
  );
});

test('detectSilentVideoCheckTrigger stays hidden by default and activates only for facial droop, hand tremor, or breathing difficulty', () => {
  assert.equal(
    detectSilentVideoCheckTrigger('Mild stomach burning after food').shouldShow,
    false
  );

  const faceCheck = detectSilentVideoCheckTrigger(
    'Sudden facial drooping and mouth crooked on one side'
  );
  assert.equal(faceCheck.shouldShow, true);
  assert.equal(faceCheck.checkType, 'FACE_STROKE');
  assert.equal(faceCheck.fps, 1);
  assert.equal(
    faceCheck.promptTitleEn,
    'Want to record an 8-second silent check for the doctor?'
  );
  assert.ok(faceCheck.instructionEn.includes('Smile wide'));

  const tremorCheck = detectSilentVideoCheckTrigger('আমার হাত কাঁপছে ২ দিন ধরে');
  assert.equal(tremorCheck.shouldShow, true);
  assert.equal(tremorCheck.checkType, 'HAND_TREMOR');
  assert.equal(tremorCheck.fps, 3);

  const breathingCheck = detectSilentVideoCheckTrigger(
    'Breathing difficulty since morning'
  );
  assert.equal(breathingCheck.shouldShow, true);
  assert.equal(breathingCheck.checkType, 'BREATHING');
  assert.equal(breathingCheck.fps, 1);
});

test('evaluateMedicineReactionRisk flags possible medicine reactions and escalates lip/eyelid swelling to RED emergency', () => {
  const member = normalizeToMemberProfile({
    id: 'm-1',
    name: 'Ayesha',
    age: 31,
    sex: 'Female',
    regularMedications: ['Comet 500', 'Bizoran 5/20'],
  });

  const rashAlert = evaluateMedicineReactionRisk({
    statement: 'Itchy red skin rash and hives on arms',
    memberProfile: member,
    recentlyVerifiedMedicines: ['Cef-3 200mg'],
  });
  assert.ok(rashAlert);
  assert.equal(rashAlert!.triggered, true);
  assert.equal(rashAlert!.severity, 'AMBER');
  assert.ok(rashAlert!.culpritMedicines.includes('Cef-3 200mg'));

  const angioedemaAlert = evaluateMedicineReactionRisk({
    statement: 'Sudden lip swelling and eyelid swelling after taking medicine',
    memberProfile: member,
  });
  assert.ok(angioedemaAlert);
  assert.equal(angioedemaAlert!.triggered, true);
  assert.equal(angioedemaAlert!.severity, 'RED');

  // Auto-saves newly read lab report values into MemberProfile.baselineLabNotes
  const labNote = formatLabValuesForProfileNote([
    {
      testName: 'Hemoglobin',
      value: '10.2',
      unit: 'g/dL',
      flag: 'LOW',
      summaryEn: 'Mild anemia',
      summaryBn: 'রক্তস্বল্পতা',
    },
    {
      testName: 'S. Creatinine',
      value: '1.6',
      unit: 'mg/dL',
      flag: 'HIGH',
      summaryEn: 'Elevated',
      summaryBn: 'বেশি',
    },
  ]);
  assert.equal(labNote, 'Hemoglobin: 10.2 g/dL (LOW), S. Creatinine: 1.6 mg/dL (HIGH)');
});

test('rephraseAndEnsureChiefComplaints rephrases cluttered patient statements and never returns empty chiefComplaints', () => {
  // 1. Cluttered Banglish + English statement rephrased into clean clinical items
  const rephrased = rephraseClutteredSymptomText(
    'amar 2 din dhore matha betha ar jor lagche bomi bomi vab'
  );
  assert.ok(rephrased.includes('Nausea and vomiting'));
  assert.ok(rephrased.includes('Fever'));
  assert.ok(rephrased.includes('Headache'));

  // 2. Empty initial statement with follow-up round answers still produces non-empty ChiefComplaints and patientStatement
  const member = normalizeToMemberProfile({
    id: 'fayekh-1',
    name: 'Fayekh',
    age: 22,
    sex: 'Male',
  });

  const stepWithEmptyInitialStatement = runDeterministicAdaptiveTriageStep({
    memberProfile: member,
    initialStatement: '',
    currentRound: 1,
    forceComplete: true,
    roundAnswers: [
      {
        questionId: 'q_symptom_duration',
        targetField: 'symptom.duration',
        targetTier: 'HPI',
        selectedValues: ['2–3 days'],
      },
      {
        questionId: 'q_fever',
        targetField: 'fever',
        targetTier: 'HPI',
        selectedValues: ['High fever with chills'],
      },
    ],
    language: 'en',
  });

  assert.ok(stepWithEmptyInitialStatement.chiefComplaints.length > 0);
  assert.ok(stepWithEmptyInitialStatement.caseSheet);
  assert.ok(stepWithEmptyInitialStatement.caseSheet!.chiefComplaints.length > 0);
  assert.ok(
    Boolean(
      stepWithEmptyInitialStatement.caseSheet!.patientStatement &&
        stepWithEmptyInitialStatement.caseSheet!.patientStatement.trim().length > 0
    )
  );
  const summaryEn = formatRephrasedSymptomsSummary(
    stepWithEmptyInitialStatement.caseSheet!.chiefComplaints,
    'en'
  );
  assert.ok(summaryEn.includes('High-grade fever with chills and rigors'));

  // 3. Totally blank input still guarantees a non-empty fallback entry
  const fallback = rephraseAndEnsureChiefComplaints({
    statement: '',
    chiefComplaints: [],
  });
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0].symptom, 'General symptom & health check-up');
});

test('Required vs. Optional Clinical History Rules: top 3 chronological focus, vague word clarification, daily activity impact, complete medicines/allergies, and permission gate', () => {
  // 1. Top 3 chronological focus when patient lists many complaints
  const manyComplaints = rephraseClutteredSymptomText(
    'First I had headache, then fever, then cough, then nausea, then joint pain'
  );
  assert.equal(manyComplaints[0], 'Headache');
  assert.equal(manyComplaints[1], 'Fever');
  assert.equal(manyComplaints[2], 'Cough and cold');

  const cappedComplaints = rephraseAndEnsureChiefComplaints({
    statement:
      'First I had headache, then fever, then cough, then nausea, then joint pain for 3 days',
    chiefComplaints: [],
  });
  assert.equal(cappedComplaints.length, 3);
  assert.equal(cappedComplaints[0].symptom, 'Headache');
  assert.equal(cappedComplaints[1].symptom, 'Fever');
  assert.equal(cappedComplaints[2].symptom, 'Cough and cold');

  // 2. Vague word ("dizziness") + unconfirmed daily activity & medicine/allergy check
  const elderlyProfile = normalizeToMemberProfile({
    id: 'elderly-1',
    name: 'Abdul Karim',
    age: 68,
    sex: 'Male',
    conditionsConfirmedNone: true,
    surgeriesConfirmedNone: true,
    regularMedsConfirmedNone: false,
    allergiesConfirmedNone: false,
  });

  const round1 = runDeterministicAdaptiveTriageStep({
    memberProfile: elderlyProfile,
    initialStatement: 'Dizziness since yesterday morning',
    informant: 'Relative / Family member (answering for elderly parent)',
    currentRound: 0,
    language: 'en',
  });

  assert.equal(round1.isComplete, false);
  const round1Ids = round1.nextQuestions.map((q) => q.id);
  // Should ask to clarify vague word "dizziness" and daily activity impact
  assert.ok(round1Ids.includes('q_clarify_dizziness'));
  assert.ok(round1Ids.includes('q_daily_activity_impact'));

  // 3. Intimate question permission gate for urinary/genital symptoms
  const urinaryProfile = normalizeToMemberProfile({
    id: 'u-1',
    name: 'Salma',
    age: 29,
    sex: 'Female',
    conditionsConfirmedNone: true,
    surgeriesConfirmedNone: true,
    regularMedsConfirmedNone: true,
    allergiesConfirmedNone: true,
    backgroundVault: {
      ...normalizeToMemberProfile({ id: 'tmp', name: 'tmp', age: 29, sex: 'Female' })
        .backgroundVault,
      femaleHistory: {
        lmpDate: '2 weeks ago',
        cycleRegularity: 'Regular',
        flowDurationDays: '4 days',
      },
    },
  });

  const urinaryStep = runDeterministicAdaptiveTriageStep({
    memberProfile: urinaryProfile,
    initialStatement: 'Frequent urination for 3 days',
    informant: 'Self (Patient)',
    currentRound: 1,
    roundAnswers: [
      {
        questionId: 'q_daily_activity_impact',
        targetField: 'hpi.dailyActivityImpact',
        targetTier: 'HPI',
        selectedValues: ['Normal routine'],
      },
      {
        questionId: 'q_episode_self_med',
        targetField: 'episodeSelfMedication',
        targetTier: 'HPI',
        selectedValues: ['None taken yet'],
      },
    ],
    language: 'en',
  });

  const intimateQ = urinaryStep.nextQuestions.find(
    (q) => q.id === 'q_personal_intimate'
  );
  assert.ok(intimateQ);
  assert.equal(intimateQ!.requiresPermissionFirst, true);
  assert.ok(
    intimateQ!.permissionPromptEn?.includes(
      'Because of your symptoms, I need to ask a few personal questions—is that okay?'
    )
  );

  // 4. Final Case Sheet generation records informant, clarified symptoms, daily activity impact, inhalers/creams, adherence, allergy reaction type, and patient main concern
  const completedStep = runDeterministicAdaptiveTriageStep({
    memberProfile: elderlyProfile,
    initialStatement: 'Dizziness since yesterday morning',
    informant: 'Relative / Family member (answering for elderly parent)',
    patientMainConcern: 'Worried about a minor stroke or blood pressure drop',
    currentRound: 2,
    forceComplete: true,
    roundAnswers: [
      {
        questionId: 'q_clarify_dizziness',
        targetField: 'hpi.clarifyVague',
        targetTier: 'HPI',
        selectedValues: ['Feeling faint / lightheaded on standing'],
      },
      {
        questionId: 'q_daily_activity_impact',
        targetField: 'hpi.dailyActivityImpact',
        targetTier: 'HPI',
        selectedValues: ['Trouble walking or working'],
      },
      {
        questionId: 'q_profile_complete_medicines',
        targetField: 'profile.completeMedicines',
        targetTier: 'PROFILE',
        selectedValues: [
          'Uses inhaler, drops, or medicated skin cream',
          'Sometimes misses regular medicine doses',
        ],
      },
      {
        questionId: 'q_profile_allergies',
        targetField: 'profile.allergies',
        targetTier: 'PROFILE',
        selectedValues: [
          'True allergy (skin rash/hives): Penicillin / Sulfa',
        ],
      },
    ],
    language: 'en',
  });

  assert.equal(completedStep.isComplete, true);
  const sheet = completedStep.caseSheet!;
  assert.equal(
    sheet.hpiStructured.informant,
    'Relative / Family member (answering for elderly parent)'
  );
  assert.ok(
    sheet.hpiStructured.clarifiedSymptoms?.includes(
      'Feeling faint / lightheaded on standing'
    )
  );
  assert.equal(
    sheet.hpiStructured.dailyActivityImpact,
    'Trouble walking or working'
  );
  assert.equal(
    sheet.hpiStructured.patientMainConcern,
    'Worried about a minor stroke or blood pressure drop'
  );
  assert.ok(sheet.hpiClinicalProse.includes('History provided by'));
  assert.ok(sheet.hpiClinicalProse.includes('Daily activity impact'));
  assert.ok(sheet.hpiClinicalProse.includes("Patient's main concern"));
  assert.ok(
    completedStep.profileAutoUpdates.topicalInhalerDropsMedsToAdd?.includes(
      'Uses inhaler, drops, or medicated skin cream'
    )
  );
  assert.equal(
    completedStep.profileAutoUpdates.medicationAdherence,
    'Sometimes misses regular medicine doses'
  );
  assert.ok(
    completedStep.profileAutoUpdates.allergyReactionDetails?.includes(
      'True allergy'
    )
  );
});

