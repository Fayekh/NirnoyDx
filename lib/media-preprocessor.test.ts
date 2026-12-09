import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePixelDataQuality,
  formatBytes,
  stripDataUrlPrefix,
  detectSlotHintFromFilename,
} from './media-preprocessor';

test('analyzePixelDataQuality detects TOO_DARK when mean luminance < 42', () => {
  const size = 64;
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    rgba[i * 4] = 18;
    rgba[i * 4 + 1] = 20;
    rgba[i * 4 + 2] = 18;
    rgba[i * 4 + 3] = 255;
  }

  const res = analyzePixelDataQuality(rgba, size, size);
  assert.equal(res.status, 'TOO_DARK');
  assert.equal(res.warningEn, 'Too dark · Turn on room light or flash');
  assert.equal(res.warningBn, 'অতিরিক্ত অন্ধকার · আলোতে ছবি তুলুন');
});

test('analyzePixelDataQuality detects FOIL_GLARE when metallic strip has median luminance < 205 and > 11% specular highlights', () => {
  const size = 64;
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    // Base metallic grey ~120 luminance
    rgba[i * 4] = 120;
    rgba[i * 4 + 1] = 120;
    rgba[i * 4 + 2] = 125;
    rgba[i * 4 + 3] = 255;
  }

  // Inject ~20% clipped specular glare pixels (R>=252, G>=252, B>=252) in the center 70% region
  for (let y = 12; y < 52; y++) {
    for (let x = 12; x < 52; x++) {
      if ((x + y) % 5 === 0) {
        const idx = (y * size + x) * 4;
        rgba[idx] = 255;
        rgba[idx + 1] = 255;
        rgba[idx + 2] = 255;
      }
    }
  }

  const res = analyzePixelDataQuality(rgba, size, size);
  assert.equal(res.status, 'FOIL_GLARE');
  assert.ok(res.glarePercent > 11);
  assert.equal(res.warningEn, 'Tube-light glare on foil · Tilt strip 15°');
  assert.equal(
    res.warningBn,
    'ওষুধের পাতায় আলোর ঝলকানি · পাতাটি সামান্য বাঁকা করে ছবি তুলুন'
  );
});

test('analyzePixelDataQuality detects BLURRY when Laplacian variance < 75 on normal luminance image', () => {
  const size = 64;
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    rgba[i * 4] = 150;
    rgba[i * 4 + 1] = 152;
    rgba[i * 4 + 2] = 150;
    rgba[i * 4 + 3] = 255;
  }

  const res = analyzePixelDataQuality(rgba, size, size);
  assert.equal(res.status, 'BLURRY');
  assert.ok(res.sharpnessScore < 75);
  assert.equal(
    res.warningEn,
    'Blurry photo · Hold steady so mg numbers are sharp'
  );
  assert.equal(
    res.warningBn,
    'ছবিটি ঝাপসা · ওষুধের mg স্পষ্ট করতে হাত স্থির রাখুন'
  );
});

test('analyzePixelDataQuality distinguishes sharp white prescription paper (median >= 205) from foil glare and returns GOOD', () => {
  const size = 64;
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // Sharp dark handwriting lines on bright white paper (R=254, G=254, B=254)
      const isInkStroke = y % 6 === 0 && x % 2 === 0;
      const val = isInkStroke ? 20 : 254;
      rgba[idx] = val;
      rgba[idx + 1] = val;
      rgba[idx + 2] = val;
      rgba[idx + 3] = 255;
    }
  }

  const res = analyzePixelDataQuality(rgba, size, size);
  assert.equal(res.status, 'GOOD');
  assert.ok(res.sharpnessScore >= 75);
});

test('formatBytes, stripDataUrlPrefix, and detectSlotHintFromFilename work deterministically', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1024 * 85), '85 KB');
  assert.equal(
    stripDataUrlPrefix('data:image/webp;base64,UklGRg=='),
    'UklGRg=='
  );
  assert.equal(
    detectSlotHintFromFilename('Maxpro_strip.jpg'),
    'Medicine Strip (ঔষধের পাতা)'
  );
  assert.equal(
    detectSlotHintFromFilename('Dr_Rahman_Rx.jpg'),
    'Prescription (প্রেসক্রিপশন)'
  );
});

test('validateCombinedPayloadSize enforces 3.2 MB combined limit and returns clear patient message', async () => {
  const {
    validateCombinedPayloadSize,
    FILE_TOO_LARGE_MESSAGE_EN,
    MAX_COMBINED_PAYLOAD_BYTES,
  } = await import('./media-preprocessor');

  const smallRes = validateCombinedPayloadSize(
    [{ compressedSizeBytes: 250 * 1024 }, { compressedSizeBytes: 300 * 1024 }],
    undefined,
    'en'
  );
  assert.equal(smallRes.valid, true);

  const oversizedRes = validateCombinedPayloadSize(
    [{ compressedSizeBytes: MAX_COMBINED_PAYLOAD_BYTES + 1024 }],
    undefined,
    'en'
  );
  assert.equal(oversizedRes.valid, false);
  assert.equal(oversizedRes.errorMessage, FILE_TOO_LARGE_MESSAGE_EN);
});

test('measureSerializedJsonBytes and ensureJsonPayloadUnderLimit block payloads exceeding 3.8 MB', async () => {
  const {
    measureSerializedJsonBytes,
    ensureJsonPayloadUnderLimit,
    MAX_SERIALIZED_JSON_PAYLOAD_BYTES,
  } = await import('./media-preprocessor');

  const smallBody = JSON.stringify({ text: 'Fever for 2 days' });
  assert.equal(measureSerializedJsonBytes(smallBody), smallBody.length);

  const okResult = await ensureJsonPayloadUnderLimit({
    photos: [
      {
        base64Data: 'AAAA',
        mimeType: 'image/webp',
      },
    ],
    buildBody: (photos) => ({ images: photos }),
  });
  assert.equal(okResult.ok, true);
  assert.ok(okResult.byteSize <= MAX_SERIALIZED_JSON_PAYLOAD_BYTES);

  const hugeBase64 = 'A'.repeat(MAX_SERIALIZED_JSON_PAYLOAD_BYTES + 4096);
  const tooBigResult = await ensureJsonPayloadUnderLimit({
    photos: [
      {
        base64Data: hugeBase64,
        mimeType: 'image/webp',
      },
    ],
    buildBody: (photos) => ({ images: photos }),
  });
  assert.equal(tooBigResult.ok, false);
  assert.ok(tooBigResult.errorEn && tooBigResult.errorEn.length > 0);
});


