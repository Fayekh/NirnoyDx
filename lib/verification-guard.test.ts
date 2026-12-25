import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractTextMedicineCandidates,
  determineVerificationMode,
  buildVerifierHardStopPayload,
  buildCheckupHardStopPayload,
  ensureBilingualDoctorQuestions,
  buildContextualVerifierDoctorQuestions,
  buildContextualCheckupDoctorQuestions,
} from './verification-guard.ts';
import { containsBangla } from './medex-normalizer.ts';

test('extractTextMedicineCandidates extracts comma-separated and prose medicine names with/without strength', () => {
  const simple = extractTextMedicineCandidates('Napa 500mg, Sergel 20mg');
  assert.equal(simple.length, 2);
  assert.equal(simple[0].brandName, 'Napa');
  assert.equal(simple[0].strength, '500mg');
  assert.equal(simple[1].brandName, 'Sergel');
  assert.equal(simple[1].strength, '20mg');

  const prose = extractTextMedicineCandidates(
    'Taking Rolac 10mg and Amlodipine 5mg for knee pain'
  );
  const names = prose.map((c) => c.brandName.toLowerCase());
  assert.ok(names.includes('rolac'));
  assert.ok(names.includes('amlodipine'));
  assert.ok(!names.includes('pain'));
  assert.ok(!names.includes('knee'));

  const bareList = extractTextMedicineCandidates('Napa Extra, Seclo, Monas 10');
  assert.deepEqual(
    bareList.map((c) => c.brandName),
    ['Napa Extra', 'Seclo', 'Monas']
  );
  assert.equal(bareList[2].strength, '10 mg');
});

test('determineVerificationMode maps every input combination accurately', () => {
  assert.equal(
    determineVerificationMode({
      inputStatus: 'IRRELEVANT',
      imagesCount: 1,
      hasRxItems: false,
      hasStripItems: false,
      hasTextInput: false,
    }),
    'IRRELEVANT'
  );
  assert.equal(
    determineVerificationMode({
      inputStatus: 'WRONG_TAB_SYMPTOM',
      imagesCount: 1,
      hasRxItems: false,
      hasStripItems: false,
      hasTextInput: false,
    }),
    'WRONG_TAB_SYMPTOM'
  );
  assert.equal(
    determineVerificationMode({
      inputStatus: 'VALID',
      imagesCount: 0,
      hasRxItems: true,
      hasStripItems: false,
      hasTextInput: true,
    }),
    'TEXT_ONLY'
  );
  assert.equal(
    determineVerificationMode({
      inputStatus: 'VALID',
      imagesCount: 2,
      hasRxItems: true,
      hasStripItems: true,
      hasTextInput: false,
    }),
    'FULL_MATCH'
  );
  assert.equal(
    determineVerificationMode({
      inputStatus: 'VALID',
      imagesCount: 1,
      hasRxItems: true,
      hasStripItems: false,
      hasTextInput: false,
    }),
    'RX_ONLY'
  );
  assert.equal(
    determineVerificationMode({
      inputStatus: 'VALID',
      imagesCount: 1,
      hasRxItems: false,
      hasStripItems: true,
      hasTextInput: false,
    }),
    'STRIPS_ONLY'
  );
});

test('buildVerifierHardStopPayload strips ALL clinical templates on IRRELEVANT and WRONG_TAB_SYMPTOM', () => {
  const dirtyPayload = {
    detectedMode: 'PRESCRIPTION_ONLY',
    medicines: [{ brandName: 'Napa' }],
    auditedMedicines: [{ brandName: 'Napa' }],
    auditItems: [{ brandName: 'Napa' }],
    warnings: [{ titleEn: 'Fake warning' }],
    clinicalAlerts: [{ titleEn: 'Fake alert' }],
    interactions: ['Fake interaction'],
    questionsForDoctor: ['Should I take this?'],
    questionsForDoctorEn: ['Should I take this?'],
    questionsForDoctorBn: ['এটা কি খাব?'],
    labSummary: [{ testName: 'Creatinine' }],
    labFindings: [{ testName: 'Creatinine' }],
    binarySafetyCheck: { passed: true },
    triage: { urgency: 'SOON' },
  };

  const blocked = buildVerifierHardStopPayload(dirtyPayload, 'IRRELEVANT');
  assert.equal(blocked.inputStatus, 'IRRELEVANT');
  assert.equal(blocked.verificationMode, 'IRRELEVANT');
  assert.equal(blocked.isIrrelevant, true);
  assert.equal(blocked.isIrrelevantPhoto, true);
  assert.deepEqual(blocked.medicines, []);
  assert.deepEqual(blocked.auditedMedicines, []);
  assert.deepEqual(blocked.auditItems, []);
  assert.deepEqual(blocked.warnings, []);
  assert.deepEqual(blocked.clinicalAlerts, []);
  assert.deepEqual(blocked.interactions, []);
  assert.deepEqual(blocked.questionsForDoctor, []);
  assert.deepEqual(blocked.questionsForDoctorEn, []);
  assert.deepEqual(blocked.questionsForDoctorBn, []);
  assert.deepEqual(blocked.labSummary, []);
  assert.deepEqual(blocked.labFindings, []);
  assert.equal(blocked.binarySafetyCheck, null);
  assert.equal(blocked.triage, undefined);
  assert.ok(blocked.userMessageEn.length > 10);
  assert.ok(containsBangla(blocked.userMessageBn));

  const wrongTab = buildVerifierHardStopPayload(
    dirtyPayload,
    'WRONG_TAB_SYMPTOM'
  );
  assert.equal(wrongTab.inputStatus, 'WRONG_TAB_SYMPTOM');
  assert.equal(wrongTab.verificationMode, 'WRONG_TAB_SYMPTOM');
  assert.deepEqual(wrongTab.questionsForDoctorBn, []);
  assert.ok(wrongTab.userMessageEn.toLowerCase().includes('check-up'));
  assert.ok(containsBangla(wrongTab.userMessageBn));
});

test('buildCheckupHardStopPayload strips ALL triage templates on IRRELEVANT photo', () => {
  const dirty = {
    currentRound: 0,
    isComplete: true,
    chiefComplaints: [{ symptom: 'Pain' }],
    nextQuestions: [{ id: 'q1' }],
    caseSheet: { id: 'cs-1' },
    questionsForDoctor: ['Ask doctor'],
    questionsForDoctorEn: ['Ask doctor'],
    questionsForDoctorBn: ['ডাক্তারকে জিজ্ঞেস করুন'],
  };

  const blocked = buildCheckupHardStopPayload(dirty);
  assert.equal(blocked.inputStatus, 'IRRELEVANT');
  assert.equal(blocked.isIrrelevant, true);
  assert.equal(blocked.isComplete, false);
  assert.deepEqual(blocked.chiefComplaints, []);
  assert.deepEqual(blocked.nextQuestions, []);
  assert.equal(blocked.caseSheet, null);
  assert.deepEqual(blocked.questionsForDoctor, []);
  assert.deepEqual(blocked.questionsForDoctorEn, []);
  assert.deepEqual(blocked.questionsForDoctorBn, []);
  assert.ok(containsBangla(blocked.userMessageBn));
});

test('ensureBilingualDoctorQuestions rejects English leaked into questionsForDoctorBn and uses real Bangla fallback', () => {
  const ctxFallback = buildContextualVerifierDoctorQuestions({
    medicineNames: ['Rolac 10 mg', 'Sergel 20 mg'],
    hasDangerAlert: true,
    hasMismatch: false,
    hasProfileConflict: true,
    usedProfileContext: ['Peptic Ulcer', 'Serum Creatinine: 1.7 mg/dL'],
    verificationMode: 'TEXT_ONLY',
  });

  // Simulate LLM accidentally returning English inside questionsForDoctorBn
  const result = ensureBilingualDoctorQuestions({
    modelQuestionsEn: ['Is Rolac safe with my kidney lab value?'],
    modelQuestionsBn: ['Is Rolac safe with my kidney lab value?'],
    fallbackEn: ctxFallback.en,
    fallbackBn: ctxFallback.bn,
  });

  assert.deepEqual(result.questionsForDoctorEn, [
    'Is Rolac safe with my kidney lab value?',
  ]);
  assert.ok(result.questionsForDoctorBn.length >= 2);
  for (const q of result.questionsForDoctorBn) {
    assert.ok(
      containsBangla(q),
      `Expected Bangla script in questionsForDoctorBn, got: ${q}`
    );
  }
});

test('buildContextualCheckupDoctorQuestions returns bilingual EN and Bangla arrays', () => {
  const q = buildContextualCheckupDoctorQuestions({
    primaryConditionEn: 'Acute Gastritis / Peptic Ulcer',
    primaryConditionBn: 'গ্যাস্ট্রিক বা পেপটিক আলসার',
    suggestedTests: ['CBC', 'Serum Creatinine'],
    hasMedicineReaction: false,
    usedProfileContext: ['Peptic Ulcer'],
    urgency: 'AMBER',
  });
  assert.ok(q.en.length >= 3);
  assert.ok(q.bn.length >= 3);
  assert.ok(q.bn.every((item) => containsBangla(item)));
  assert.ok(q.en.every((item) => !containsBangla(item)));
});
