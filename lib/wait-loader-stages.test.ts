import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WAIT_LOADER_STAGES,
  SLOW_WAIT_HELPER_COPY,
  SLOW_WAIT_HELPER_THRESHOLD_MS,
  getWaitLoaderStages,
  getStageLabel,
  clampWaitStageIndex,
  getWaitStageProgress,
  shouldShowSlowWaitHelper,
} from './wait-loader-stages.ts';

test('WAIT_LOADER_STAGES defines 4 plain-language bilingual stages for checkup and prescription', () => {
  const checkup = getWaitLoaderStages('checkup');
  const prescription = getWaitLoaderStages('prescription');

  assert.equal(checkup.length, 4);
  assert.equal(prescription.length, 4);

  assert.equal(getStageLabel(checkup[0], 'en'), 'Preparing details...');
  assert.equal(getStageLabel(checkup[1], 'en'), 'Reviewing your symptoms & reports...');
  assert.equal(getStageLabel(checkup[2], 'en'), 'Checking medicine safety...');
  assert.equal(getStageLabel(checkup[3], 'en'), 'Preparing your summary...');

  assert.equal(getStageLabel(prescription[0], 'en'), 'Preparing photos...');
  assert.equal(getStageLabel(prescription[1], 'en'), 'Reading prescription & strips...');
  assert.equal(getStageLabel(prescription[2], 'en'), 'Matching medicines & prices...');
  assert.equal(getStageLabel(prescription[3], 'en'), 'Checking safety...');

  // Verify every stage has non-empty Bangla copy without technical jargon
  for (const stage of [...WAIT_LOADER_STAGES.checkup, ...WAIT_LOADER_STAGES.prescription]) {
    assert.ok(stage.labelBn.trim().length > 0);
    assert.equal(/api|gemini|supabase|json|llm|rpc/i.test(stage.labelEn), false);
  }
});

test('clampWaitStageIndex and getWaitStageProgress stay cleanly bounded without negative or >1 values', () => {
  assert.equal(clampWaitStageIndex(-3, 'checkup'), 0);
  assert.equal(clampWaitStageIndex(Number.NaN, 'checkup'), 0);
  assert.equal(clampWaitStageIndex(99, 'checkup'), 3);
  assert.equal(clampWaitStageIndex(2.8, 'prescription'), 2);

  const p0 = getWaitStageProgress(0, 'checkup');
  const p1 = getWaitStageProgress(1, 'checkup');
  const p2 = getWaitStageProgress(2, 'checkup');
  const p3 = getWaitStageProgress(3, 'checkup');

  assert.equal(p0, 0.18);
  assert.ok(p1 > p0 && p2 > p1 && p3 > p2);
  assert.equal(p3, 0.94);
});

test('shouldShowSlowWaitHelper triggers calmly at 10 seconds with plain bilingual copy', () => {
  assert.equal(SLOW_WAIT_HELPER_THRESHOLD_MS, 10000);
  assert.equal(shouldShowSlowWaitHelper(0), false);
  assert.equal(shouldShowSlowWaitHelper(9999), false);
  assert.equal(shouldShowSlowWaitHelper(10000), true);
  assert.equal(shouldShowSlowWaitHelper(15000), true);
  assert.equal(
    SLOW_WAIT_HELPER_COPY.en,
    'Taking a few extra seconds to double-check everything...'
  );
  assert.equal(
    SLOW_WAIT_HELPER_COPY.bn,
    'সবকিছু ভালোভাবে যাচাই করতে আরও কয়েক সেকেন্ড সময় লাগছে...'
  );
});
