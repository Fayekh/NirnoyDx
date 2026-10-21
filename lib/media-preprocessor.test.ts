import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBytes,
  stripDataUrlPrefix,
  detectSlotHintFromFilename,
} from './media-preprocessor.ts';

test('formatBytes formats byte sizes with clean tabular precision', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(86016), '84 KB');
  assert.equal(formatBytes(5452595), '5.2 MB');
});

test('stripDataUrlPrefix removes data:image/webp;base64 prefix cleanly', () => {
  const sampleDataUrl = 'data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=';
  assert.equal(
    stripDataUrlPrefix(sampleDataUrl),
    'UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA='
  );
  assert.equal(stripDataUrlPrefix('PLAIN_BASE64_STRING'), 'PLAIN_BASE64_STRING');
});

test('detectSlotHintFromFilename classifies prescription, strip, and lab report filenames', () => {
  assert.equal(
    detectSlotHintFromFilename('dr_prescription_dhaka.jpg', 0),
    'Prescription (প্রেসক্রিপশন)'
  );
  assert.equal(
    detectSlotHintFromFilename('maxpro_20mg_foil_strip.png', 0),
    'Medicine Strip (ওষুধের পাতা)'
  );
  assert.equal(
    detectSlotHintFromFilename('serum_creatinine_lab_report.png', 0),
    'Lab Report (টেস্ট রিপোর্ট)'
  );
});
